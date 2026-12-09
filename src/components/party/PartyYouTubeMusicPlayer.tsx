import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Disc3,
  ListMusic,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PartyMusicState, PartyMusicTrackMeta } from '../../types';
import {
  partyRoomService,
  type PartyMusicControlPayload,
  type YouTubeSearchResultItem,
} from '../../services/partyRoomService';

// ============================================================================
// YOUTUBE IFRAME API SINGLETON LOADER
// ============================================================================
declare global {
  interface Window {
    YT?: {
      Player?: new (
        element: HTMLElement | string,
        options: Record<string, any>
      ) => any;
      PlayerState?: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const finish = () => resolve();
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // ignore previous handler error
      }
      finish();
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        finish();
      };
      document.head.appendChild(script);
    }

    // Safety poll in case callback fired before listener attached
    const poll = window.setInterval(() => {
      if (window.YT?.Player) {
        window.clearInterval(poll);
        finish();
      }
    }, 200);
    window.setTimeout(() => window.clearInterval(poll), 12000);
  });

  return ytApiPromise;
}

export function formatMusicTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function computeExpectedMusicPosition(
  musicState: PartyMusicState | null | undefined,
  clockOffsetMs = 0
): number {
  if (!musicState || !musicState.activeTrack) return 0;
  let pos = Number.isFinite(musicState.positionSec) ? Math.max(0, musicState.positionSec) : 0;
  if (musicState.status === 'playing') {
    const refTime = musicState.serverTime || musicState.updatedAt || Date.now();
    const localNowAdjusted = Date.now() + clockOffsetMs;
    const elapsedSec = Math.max(0, (localNowAdjusted - refTime) / 1000);
    pos += elapsedSec;
    if (musicState.activeTrack.durationSec > 0) {
      pos = Math.min(musicState.activeTrack.durationSec, pos);
    }
  }
  return pos;
}

// ============================================================================
// PERSISTENT SYNCHRONIZED YOUTUBE AUDIO ENGINE (VOICE-SAFE)
// ============================================================================
export interface PartyYouTubeAudioSyncHandle {
  unlockPlayback: () => void;
}

interface PartyYouTubeAudioSyncProps {
  musicState?: PartyMusicState | null;
  isSpeakerMuted: boolean;
  isLocalMusicMuted: boolean;
  localVolumePercent: number;
  canManage: boolean;
  onAutoplayBlockedChange?: (blocked: boolean) => void;
  onTrackEnded?: () => void;
  onProgressUpdate?: (positionSec: number, durationSec: number) => void;
}

export const PartyYouTubeAudioSync = forwardRef<
  PartyYouTubeAudioSyncHandle,
  PartyYouTubeAudioSyncProps
>(
  (
    {
      musicState,
      isSpeakerMuted,
      isLocalMusicMuted,
      localVolumePercent,
      canManage,
      onAutoplayBlockedChange,
      onTrackEnded,
      onProgressUpdate,
    },
    ref
  ) => {
    const hostDivRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<any>(null);
    const playerReadyRef = useRef(false);
    const loadedVideoIdRef = useRef<string | null>(null);
    const clockOffsetMsRef = useRef(0);
    const latestStateRef = useRef<PartyMusicState | null | undefined>(musicState);
    const endedGuardRef = useRef<string>('');
    const autoplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const onAutoplayBlockedRef = useRef(onAutoplayBlockedChange);
    const onTrackEndedRef = useRef(onTrackEnded);
    const onProgressUpdateRef = useRef(onProgressUpdate);
    const canManageRef = useRef(canManage);

    useEffect(() => {
      onAutoplayBlockedRef.current = onAutoplayBlockedChange;
    }, [onAutoplayBlockedChange]);

    useEffect(() => {
      onTrackEndedRef.current = onTrackEnded;
    }, [onTrackEnded]);

    useEffect(() => {
      onProgressUpdateRef.current = onProgressUpdate;
    }, [onProgressUpdate]);

    useEffect(() => {
      canManageRef.current = canManage;
    }, [canManage]);

    // Track server-to-client clock offset for accurate sync
    useEffect(() => {
      latestStateRef.current = musicState;
      if (musicState?.serverTime && Number.isFinite(musicState.serverTime)) {
        clockOffsetMsRef.current = musicState.serverTime - Date.now();
      }
    }, [musicState]);

    const effectiveVolume =
      isSpeakerMuted || isLocalMusicMuted
        ? 0
        : Math.max(
            0,
            Math.min(
              100,
              Math.round(((musicState?.volume ?? 55) * localVolumePercent) / 100)
            )
          );
    const effectiveVolumeRef = useRef(effectiveVolume);
    effectiveVolumeRef.current = effectiveVolume;

    const applyVolumeToPlayer = useCallback(() => {
      const player = playerRef.current;
      if (!player || !playerReadyRef.current) return;
      try {
        const vol = effectiveVolumeRef.current;
        if (vol <= 0) {
          player.mute?.();
          player.setVolume?.(0);
        } else {
          player.unMute?.();
          player.setVolume?.(vol);
        }
      } catch {
        // ignore transient player error
      }
    }, []);

    const syncPlayerToState = useCallback(
      (forceSeek = false) => {
        const player = playerRef.current;
        const ms = latestStateRef.current;
        if (!player || !playerReadyRef.current) return;

        const videoId = ms?.activeTrack?.youtubeVideoId || null;
        if (!ms || !videoId || ms.status === 'idle' || ms.status === 'stopped') {
          if (autoplayTimerRef.current) {
            clearTimeout(autoplayTimerRef.current);
            autoplayTimerRef.current = null;
          }
          onAutoplayBlockedRef.current?.(false);
          if (loadedVideoIdRef.current) {
            try {
              player.stopVideo?.();
            } catch {
              // ignore
            }
            loadedVideoIdRef.current = null;
          }
          return;
        }

        const targetPos = computeExpectedMusicPosition(ms, clockOffsetMsRef.current);
        applyVolumeToPlayer();

        try {
          if (loadedVideoIdRef.current !== videoId) {
            loadedVideoIdRef.current = videoId;
            endedGuardRef.current = '';
            if (ms.status === 'playing') {
              player.loadVideoById?.({
                videoId,
                startSeconds: Math.max(0, Math.floor(targetPos)),
              });
            } else {
              player.cueVideoById?.({
                videoId,
                startSeconds: Math.max(0, Math.floor(targetPos)),
              });
            }
          } else {
            const currentPos = Number(player.getCurrentTime?.() || 0);
            const drift = Math.abs(currentPos - targetPos);
            if (forceSeek || drift > 2.4) {
              player.seekTo?.(Math.max(0, targetPos), true);
            }
            const ytState = player.getPlayerState?.();
            if (ms.status === 'playing' && ytState !== 1 && ytState !== 3) {
              player.playVideo?.();
            } else if (ms.status === 'paused' && ytState === 1) {
              player.pauseVideo?.();
            }
          }

          // Detect browser autoplay gate for late joiners/listeners
          if (autoplayTimerRef.current) clearTimeout(autoplayTimerRef.current);
          if (ms.status === 'playing') {
            autoplayTimerRef.current = setTimeout(() => {
              const p = playerRef.current;
              const currentMs = latestStateRef.current;
              if (!p || !playerReadyRef.current || currentMs?.status !== 'playing') return;
              const st = p.getPlayerState?.();
              if (st !== 1 && st !== 3) {
                onAutoplayBlockedRef.current?.(true);
              }
            }, 1800);
          } else {
            onAutoplayBlockedRef.current?.(false);
          }
        } catch {
          // ignore transient iframe error
        }
      },
      [applyVolumeToPlayer]
    );

    useImperativeHandle(
      ref,
      () => ({
        unlockPlayback: () => {
          const player = playerRef.current;
          onAutoplayBlockedRef.current?.(false);
          if (!player || !playerReadyRef.current) return;
          try {
            applyVolumeToPlayer();
            const ms = latestStateRef.current;
            if (ms?.status === 'playing' && ms.activeTrack?.youtubeVideoId) {
              const targetPos = computeExpectedMusicPosition(ms, clockOffsetMsRef.current);
              player.seekTo?.(Math.max(0, targetPos), true);
              player.playVideo?.();
            }
          } catch {
            // ignore
          }
        },
      }),
      [applyVolumeToPlayer]
    );

    const activeVideoId = musicState?.activeTrack?.youtubeVideoId || null;

    // Lazily initialize YT.Player the first time a room actually has an active YouTube track
    useEffect(() => {
      if (!activeVideoId) return;
      if (playerRef.current) {
        syncPlayerToState(false);
        return;
      }

      let cancelled = false;
      void loadYouTubeIframeApi().then(() => {
        if (cancelled || !hostDivRef.current || !window.YT?.Player || playerRef.current) {
          return;
        }
        const mountEl = document.createElement('div');
        hostDivRef.current.innerHTML = '';
        hostDivRef.current.appendChild(mountEl);

        const initialMs = latestStateRef.current;
        const startSec = Math.max(
          0,
          Math.floor(computeExpectedMusicPosition(initialMs, clockOffsetMsRef.current))
        );
        const startVid = initialMs?.activeTrack?.youtubeVideoId || activeVideoId;

        loadedVideoIdRef.current = startVid;
        playerRef.current = new window.YT.Player(mountEl, {
          width: '200',
          height: '112',
          videoId: startVid,
          playerVars: {
            autoplay: initialMs?.status === 'playing' ? 1 : 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            start: startSec,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              playerReadyRef.current = true;
              applyVolumeToPlayer();
              syncPlayerToState(true);
            },
            onStateChange: (event: any) => {
              if (cancelled) return;
              const st = event?.data;
              if (st === 1) {
                // PLAYING -> clear autoplay blocked notice
                onAutoplayBlockedRef.current?.(false);
              } else if (st === 0) {
                // ENDED -> host advances queue automatically once per track
                const curMs = latestStateRef.current;
                const key = `${curMs?.activeTrack?.youtubeVideoId || ''}:${curMs?.updatedAt || 0}`;
                if (canManageRef.current && curMs?.status === 'playing' && endedGuardRef.current !== key) {
                  endedGuardRef.current = key;
                  onTrackEndedRef.current?.();
                }
              }
            },
            onError: () => {
              // On embed-restricted YouTube video, host skips to next track if queue has more
              const curMs = latestStateRef.current;
              if (
                canManageRef.current &&
                curMs?.status === 'playing' &&
                (curMs.queue?.length || 0) > 1
              ) {
                onTrackEndedRef.current?.();
              }
            },
          },
        });
      });

      return () => {
        cancelled = true;
      };
    }, [activeVideoId, applyVolumeToPlayer, syncPlayerToState]);

    // Sync whenever authoritative musicState changes
    useEffect(() => {
      syncPlayerToState(false);
    }, [
      musicState?.status,
      musicState?.activeTrack?.youtubeVideoId,
      musicState?.positionSec,
      musicState?.updatedAt,
      musicState?.volume,
      syncPlayerToState,
    ]);

    // Update volume immediately when local mute/volume or speaker mute changes
    useEffect(() => {
      applyVolumeToPlayer();
    }, [effectiveVolume, applyVolumeToPlayer]);

    // Smooth 500ms progress reporter for UI seek bar & elapsed timer
    useEffect(() => {
      const timer = setInterval(() => {
        const ms = latestStateRef.current;
        if (!ms || !ms.activeTrack || ms.status === 'idle' || ms.status === 'stopped') {
          onProgressUpdateRef.current?.(0, 0);
          return;
        }
        let pos = computeExpectedMusicPosition(ms, clockOffsetMsRef.current);
        let dur = ms.activeTrack.durationSec || 0;
        const p = playerRef.current;
        if (p && playerReadyRef.current) {
          try {
            const ytDur = Number(p.getDuration?.() || 0);
            if (Number.isFinite(ytDur) && ytDur > 0) dur = ytDur;
            const ytCur = Number(p.getCurrentTime?.() || 0);
            const ytSt = p.getPlayerState?.();
            if (ytSt === 1 && Number.isFinite(ytCur) && ytCur >= 0) {
              pos = ytCur;
            }
          } catch {
            // fallback to server clock
          }
        }
        onProgressUpdateRef.current?.(pos, dur);
      }, 500);
      return () => clearInterval(timer);
    }, []);

    // Cleanup YT.Player on unmount
    useEffect(() => {
      return () => {
        if (autoplayTimerRef.current) clearTimeout(autoplayTimerRef.current);
        try {
          playerRef.current?.destroy?.();
        } catch {
          // ignore
        }
        playerRef.current = null;
        playerReadyRef.current = false;
        loadedVideoIdRef.current = null;
      };
    }, []);

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] -top-[9999px] w-[200px] h-[112px] opacity-0 overflow-hidden"
      >
        <div ref={hostDivRef} />
      </div>
    );
  }
);

PartyYouTubeAudioSync.displayName = 'PartyYouTubeAudioSync';

// ============================================================================
// YOUTUBE MUSIC DRAWER UI (SEARCH, DIRECT LINK, QUEUE, LIVE CONTROLS)
// ============================================================================
const QUICK_GENRE_CHIPS = [
  { label: 'Bollywood Hits', query: 'Bollywood party hits songs' },
  { label: 'Punjabi Beats', query: 'Punjabi hits songs 2025' },
  { label: 'Coke Studio', query: 'Coke Studio Pakistan best songs' },
  { label: 'Atif & Arijit', query: 'Atif Aslam Arijit Singh songs' },
  { label: 'Lofi Chill', query: 'Lofi Hindi chill beats' },
  { label: 'Sufi Night', query: 'Qawwali Sufi songs Nusrat Fateh Ali Khan' },
  { label: 'English Pop', query: 'Top English pop party hits' },
];

interface PartyYouTubeMusicDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  actorId: string;
  canManage: boolean;
  musicState?: PartyMusicState | null;
  livePositionSec: number;
  liveDurationSec: number;
  isLocalMusicMuted: boolean;
  localVolumePercent: number;
  autoplayBlocked: boolean;
  onToggleLocalMusicMute: () => void;
  onChangeLocalVolume: (percent: number) => void;
  onUnlockAutoplay: () => void;
  onMusicControl: (payload: PartyMusicControlPayload) => Promise<void>;
  onToast: (msg: string) => void;
}

export const PartyYouTubeMusicDrawer: React.FC<PartyYouTubeMusicDrawerProps> = ({
  isOpen,
  onClose,
  canManage,
  musicState,
  livePositionSec,
  liveDurationSec,
  isLocalMusicMuted,
  localVolumePercent,
  autoplayBlocked,
  onToggleLocalMusicMute,
  onChangeLocalVolume,
  onUnlockAutoplay,
  onMusicControl,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'search' | 'queue'>('search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<YouTubeSearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [draggingSeek, setDraggingSeek] = useState<number | null>(null);
  const [roomVolDraft, setRoomVolDraft] = useState<number>(musicState?.volume ?? 55);

  useEffect(() => {
    if (typeof musicState?.volume === 'number') {
      setRoomVolDraft(musicState.volume);
    }
  }, [musicState?.volume]);

  const runSearch = useCallback(async (searchText: string) => {
    const clean = searchText.trim();
    if (!clean) return;
    setSearching(true);
    setSearchError(null);
    setHasSearched(true);
    try {
      const items = await partyRoomService.searchYouTube(clean);
      setResults(items);
      if (items.length === 0) {
        setSearchError('No YouTube tracks found. Try another song name or paste a YouTube link.');
      }
    } catch (err: any) {
      setSearchError(err?.message || 'Could not reach YouTube search right now.');
    } finally {
      setSearching(false);
    }
  }, []);

  // Load popular initial suggestions the first time host opens the drawer
  useEffect(() => {
    if (isOpen && !hasSearched && results.length === 0 && canManage) {
      void runSearch('Coke Studio Bollywood top songs');
    }
  }, [isOpen, hasSearched, results.length, canManage, runSearch]);

  if (!isOpen) return null;

  const activeTrack: PartyMusicTrackMeta | null = musicState?.activeTrack || null;
  const queue: PartyMusicTrackMeta[] = musicState?.queue || [];
  const isPlaying = musicState?.status === 'playing' && Boolean(activeTrack);
  const isPaused = musicState?.status === 'paused' && Boolean(activeTrack);
  const effectiveDuration = Math.max(liveDurationSec, activeTrack?.durationSec || 0);
  const displayPos = draggingSeek !== null ? draggingSeek : livePositionSec;

  const execControl = async (key: string, payload: PartyMusicControlPayload, successMsg?: string) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await onMusicControl(payload);
      if (successMsg) onToast(successMsg);
    } catch (err: any) {
      onToast(err?.message || 'Could not update room music.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePlayItem = (item: YouTubeSearchResultItem) => {
    if (!canManage) {
      onToast('Only the Host can play or change room music.');
      return;
    }
    void execControl(
      `play_${item.videoId}`,
      {
        action: 'play_track',
        track: {
          id: `yt_${item.videoId}`,
          title: item.title,
          artist: item.artist,
          durationSec: item.durationSec,
          youtubeVideoId: item.videoId,
          thumbnailUrl: item.thumbnailUrl,
        },
      },
      `Now playing: ${item.title}`
    );
  };

  const handleEnqueueItem = (item: YouTubeSearchResultItem) => {
    if (!canManage) {
      onToast('Only the Host can add songs to the queue.');
      return;
    }
    void execControl(
      `queue_${item.videoId}`,
      {
        action: 'enqueue',
        track: {
          id: `yt_${item.videoId}`,
          title: item.title,
          artist: item.artist,
          durationSec: item.durationSec,
          youtubeVideoId: item.videoId,
          thumbnailUrl: item.thumbnailUrl,
        },
      },
      `Added to queue: ${item.title}`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={onClose}
      data-testid="party-music-drawer"
    >
      <div
        className="w-full max-w-lg max-h-[86vh] flex flex-col bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-purple-300/15 bg-gradient-to-r from-[#2A1154]/80 via-[#1C0B3B]/80 to-[#2F104A]/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-rose-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-rose-500/25 shrink-0">
              <Music2 className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-white truncate">
                YouTube Party Music
              </h3>
              <p className="text-[10px] text-purple-200/75 truncate">
                {canManage
                  ? 'Search songs or paste any YouTube link · Synced for everyone'
                  : 'Live room music synced with the Host · Voice audio stays clear'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="party-music-close-btn"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/90 transition-colors"
            aria-label="Close Music Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Autoplay Unlock Banner */}
        {autoplayBlocked && isPlaying && (
          <button
            type="button"
            onClick={onUnlockAutoplay}
            className="shrink-0 mx-4 mt-3 py-2 px-3 rounded-2xl bg-amber-500/20 border border-amber-300/40 text-amber-100 text-xs font-bold flex items-center justify-center gap-2"
          >
            <Volume2 className="w-4 h-4" />
            <span>Tap to Hear Synced YouTube Music</span>
          </button>
        )}

        {/* Now Playing Stage Card */}
        <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-purple-300/15 bg-white/[0.03]">
          {activeTrack ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <div className="relative w-14 h-14 rounded-2xl overflow-hidden bg-black/50 border border-purple-300/25 shrink-0">
                  <img
                    src={
                      activeTrack.thumbnailUrl ||
                      `https://i.ytimg.com/vi/${activeTrack.youtubeVideoId}/hqdefault.jpg`
                    }
                    alt={activeTrack.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {isPlaying && (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-rose-600/95 text-[8px] font-black tracking-wider uppercase text-white">
                      LIVE
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p
                    data-testid="party-music-now-playing-title"
                    className="text-xs sm:text-sm font-extrabold text-white truncate"
                  >
                    {activeTrack.title}
                  </p>
                  <p className="text-[11px] text-purple-200/75 truncate">
                    {activeTrack.artist || 'YouTube'}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5 text-[10px] font-bold">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        isPlaying ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      <Disc3 className={`w-3 h-3 ${isPlaying ? 'animate-spin' : ''}`} />
                      {isPlaying ? 'Playing for all' : isPaused ? 'Paused' : 'Ready'}
                    </span>
                    <span className="text-white/30">·</span>
                    <span className="text-purple-200/70 tabular-nums">
                      {formatMusicTime(displayPos)}
                      {effectiveDuration > 0 ? ` / ${formatMusicTime(effectiveDuration)}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Seek Bar */}
              {effectiveDuration > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-purple-200/70 tabular-nums w-9 text-right">
                    {formatMusicTime(displayPos)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, Math.floor(effectiveDuration))}
                    value={Math.min(Math.floor(effectiveDuration), Math.floor(displayPos))}
                    disabled={!canManage}
                    onChange={(e) => setDraggingSeek(Number(e.target.value))}
                    onMouseUp={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      setDraggingSeek(null);
                      if (canManage) void execControl('seek', { action: 'seek', positionSec: val });
                    }}
                    onTouchEnd={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      setDraggingSeek(null);
                      if (canManage) void execControl('seek', { action: 'seek', positionSec: val });
                    }}
                    className="flex-1 h-1.5 accent-pink-500 cursor-pointer disabled:cursor-default"
                    aria-label="Seek music position"
                  />
                  <span className="text-[10px] text-purple-200/70 tabular-nums w-9">
                    {formatMusicTime(effectiveDuration)}
                  </span>
                </div>
              )}

              {/* Playback Transport + Volume Row */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                {canManage ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(busyAction) || queue.length === 0}
                      onClick={() => void execControl('prev', { action: 'previous' })}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center text-white transition-colors"
                      aria-label="Previous track"
                      title="Previous"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      data-testid="party-music-playpause-btn"
                      onClick={() =>
                        void execControl('playpause', {
                          action: isPlaying ? 'pause' : 'play',
                        })
                      }
                      className="w-10 h-10 rounded-full bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] hover:brightness-110 disabled:opacity-50 flex items-center justify-center text-white shadow-lg shadow-fuchsia-600/30 transition-all"
                      aria-label={isPlaying ? 'Pause music' : 'Play music'}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction) || queue.length === 0}
                      onClick={() => void execControl('next', { action: 'next' })}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center text-white transition-colors"
                      aria-label="Next track"
                      title="Next"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      data-testid="party-music-stop-btn"
                      onClick={() => void execControl('stop', { action: 'stop' }, 'Music stopped.')}
                      className="w-9 h-9 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 disabled:opacity-40 flex items-center justify-center text-rose-200 transition-colors"
                      aria-label="Stop music"
                      title="Stop Music"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-semibold text-purple-200/75">
                    Host controls playback
                  </span>
                )}

                {/* Volume Control (Room Volume for Host + Personal Mute for All) */}
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={onToggleLocalMusicMute}
                    data-testid="party-music-local-mute-btn"
                    className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors shrink-0 ${
                      isLocalMusicMuted
                        ? 'bg-rose-500/25 border-rose-400/40 text-rose-200'
                        : 'bg-white/10 border-purple-300/25 text-purple-100 hover:bg-white/20'
                    }`}
                    title={isLocalMusicMuted ? 'Unmute Music for Me' : 'Mute Music for Me'}
                    aria-label={isLocalMusicMuted ? 'Unmute Music' : 'Mute Music'}
                  >
                    {isLocalMusicMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  {canManage ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-purple-200/70 hidden sm:inline">
                        Room
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={roomVolDraft}
                        onChange={(e) => setRoomVolDraft(Number(e.target.value))}
                        onMouseUp={(e) => {
                          const v = Number((e.target as HTMLInputElement).value);
                          void execControl('vol', { action: 'volume', volume: v });
                        }}
                        onTouchEnd={(e) => {
                          const v = Number((e.target as HTMLInputElement).value);
                          void execControl('vol', { action: 'volume', volume: v });
                        }}
                        className="w-20 sm:w-24 h-1.5 accent-purple-400 cursor-pointer"
                        aria-label="Room music volume"
                      />
                      <span className="text-[10px] font-bold text-purple-200/80 tabular-nums w-7 text-right">
                        {roomVolDraft}%
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={isLocalMusicMuted ? 0 : localVolumePercent}
                        onChange={(e) => onChangeLocalVolume(Number(e.target.value))}
                        className="w-20 sm:w-24 h-1.5 accent-pink-400 cursor-pointer"
                        aria-label="My music volume"
                      />
                      <span className="text-[10px] font-bold text-purple-200/80 tabular-nums w-7 text-right">
                        {isLocalMusicMuted ? 0 : localVolumePercent}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-purple-300/20 flex items-center justify-center shrink-0">
                  <Music2 className="w-5 h-5 text-purple-300/75" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">No Music Playing</p>
                  <p className="text-[11px] text-purple-200/65 truncate">
                    {canManage
                      ? 'Search YouTube below or paste a YouTube link to play for the room.'
                      : 'When the Host plays a YouTube song, you will hear it live here.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Tabs: Search YouTube | Queue */}
        <div className="shrink-0 flex items-center gap-2 px-4 pt-2.5 pb-2 border-b border-purple-300/10">
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            data-testid="party-music-tab-search"
            className={`flex-1 h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'search'
                ? 'bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white shadow'
                : 'bg-white/[0.06] text-purple-200/80 hover:bg-white/[0.12]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>YouTube Search</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            data-testid="party-music-tab-queue"
            className={`flex-1 h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'queue'
                ? 'bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white shadow'
                : 'bg-white/[0.06] text-purple-200/80 hover:bg-white/[0.12]'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Queue ({queue.length})</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
          {activeTab === 'search' ? (
            <>
              {/* Search Form (Song Name or Direct YouTube URL) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(query);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-purple-300/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    data-testid="party-music-search-input"
                    placeholder="Search YouTube song or paste YouTube link..."
                    className="w-full h-10 pl-9 pr-8 rounded-xl bg-white/[0.08] border border-purple-300/25 text-xs text-white placeholder:text-purple-200/50 focus:outline-none focus:border-pink-400/70"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-200/60 hover:text-white"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={searching || !query.trim()}
                  data-testid="party-music-search-submit"
                  className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] disabled:opacity-45 text-xs font-extrabold text-white shrink-0 flex items-center gap-1.5"
                >
                  {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
                </button>
              </form>

              {/* Quick Genre Discovery Row */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {QUICK_GENRE_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      setQuery(chip.label);
                      void runSearch(chip.query);
                    }}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] border border-purple-300/20 text-[11px] font-semibold text-purple-100 transition-colors"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Search Results List */}
              {searching ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-purple-200/70">
                  <Loader2 className="w-6 h-6 animate-spin text-pink-400" />
                  <p className="text-xs font-semibold">Searching YouTube...</p>
                </div>
              ) : searchError ? (
                <div className="py-8 text-center text-xs text-purple-200/75">{searchError}</div>
              ) : results.length === 0 ? (
                <div className="py-8 text-center text-xs text-purple-200/65">
                  Search any song, artist, or paste a YouTube URL to play live in your Party Room.
                </div>
              ) : (
                <div className="space-y-2" data-testid="party-music-search-results">
                  {results.map((item) => {
                    const isCurrent = activeTrack?.youtubeVideoId === item.videoId;
                    return (
                      <div
                        key={item.videoId}
                        data-testid={`party-music-result-${item.videoId}`}
                        className={`flex items-center gap-2.5 p-2 rounded-2xl border transition-colors ${
                          isCurrent
                            ? 'bg-fuchsia-500/20 border-fuchsia-400/45'
                            : 'bg-white/[0.05] border-purple-300/15 hover:bg-white/[0.09]'
                        }`}
                      >
                        <div className="relative w-16 h-11 rounded-xl overflow-hidden bg-black/50 shrink-0">
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          {item.durationLabel && (
                            <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded bg-black/80 text-[9px] font-bold text-white tabular-nums">
                              {item.durationLabel}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-white line-clamp-1">{item.title}</p>
                          <p className="text-[10px] text-purple-200/70 truncate">{item.artist}</p>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => handleEnqueueItem(item)}
                              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-purple-100 transition-colors"
                              title="Add to Queue"
                              aria-label={`Add ${item.title} to queue`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => handlePlayItem(item)}
                              data-testid="party-music-result-play-btn"
                              className="h-8 px-2.5 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] hover:brightness-110 text-[11px] font-extrabold text-white flex items-center gap-1 transition-all"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>{isCurrent && isPlaying ? 'Playing' : 'Play'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* Queue Tab */
            <div className="space-y-2.5">
              {canManage && queue.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-purple-200/75">
                    {queue.length} track{queue.length === 1 ? '' : 's'} in room playlist
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      void execControl('clear', { action: 'clear_queue' }, 'Playlist cleared.')
                    }
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-[11px] font-bold text-rose-200 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear All</span>
                  </button>
                </div>
              )}

              {queue.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <ListMusic className="w-8 h-8 text-purple-300/40 mx-auto" />
                  <p className="text-xs font-bold text-white/85">Queue is Empty</p>
                  <p className="text-[11px] text-purple-200/65">
                    Switch to YouTube Search to play or queue songs for the room.
                  </p>
                </div>
              ) : (
                <div className="space-y-2" data-testid="party-music-queue-list">
                  {queue.map((track, idx) => {
                    const isCurrent = idx === musicState?.currentIndex;
                    return (
                      <div
                        key={`${track.youtubeVideoId || track.id}_${idx}`}
                        className={`flex items-center gap-2.5 p-2 rounded-2xl border transition-colors ${
                          isCurrent
                            ? 'bg-fuchsia-500/20 border-fuchsia-400/45'
                            : 'bg-white/[0.05] border-purple-300/15'
                        }`}
                      >
                        <span className="w-5 text-center text-[11px] font-extrabold text-purple-200/70 tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <img
                          src={
                            track.thumbnailUrl ||
                            `https://i.ytimg.com/vi/${track.youtubeVideoId}/hqdefault.jpg`
                          }
                          alt={track.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-9 rounded-lg object-cover bg-black/40 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-white truncate">{track.title}</p>
                          <p className="text-[10px] text-purple-200/70 truncate">
                            {track.artist || 'YouTube'}
                            {track.durationSec > 0 ? ` · ${formatMusicTime(track.durationSec)}` : ''}
                          </p>
                        </div>
                        {canManage && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                void execControl(`playIdx_${idx}`, {
                                  action: 'play_index',
                                  index: idx,
                                })
                              }
                              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
                              title="Play this track"
                              aria-label={`Play ${track.title}`}
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                void execControl(`rm_${idx}`, {
                                  action: 'remove_from_queue',
                                  index: idx,
                                })
                              }
                              className="w-8 h-8 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 flex items-center justify-center text-rose-200"
                              title="Remove from queue"
                              aria-label={`Remove ${track.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
