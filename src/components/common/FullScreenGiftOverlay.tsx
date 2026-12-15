import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import SVGA from 'svgaplayerweb';
import { GiftCelebrationEvent } from '../../types';
import { hydrateGiftMetadata, isBuiltinSilentGiftVideoUrl, isSvgaAssetUrl } from '../../data/giftCatalog';
import { GiftSoundHandle, playGiftSound } from '../../utils/giftSoundEngine';
import {
  getCachedGiftBlobUrl,
  getGiftMediaFallbackUrl,
  getInstantGiftVideoSrc,
  isAnimatedImageMediaUrl,
  isFirestoreGiftMediaUrl,
  resolveGiftMediaToBlobUrl,
  resolveGiftMediaUrl,
} from '../../utils/giftMediaCache';

interface FullScreenGiftOverlayProps {
  /** Single incoming event (e.g. from local optimistic send or WS) — deduplicated automatically by event.id */
  latestEvent?: GiftCelebrationEvent | null;
  /** Optional batch/list of incoming events — deduplicated automatically by event.id */
  incomingEvents?: GiftCelebrationEvent[];
  /** Respects room/stream speaker mute without affecting Agora voice audio */
  isAppMuted?: boolean;
  /** Preview mode for Super Admin live configuration testing */
  previewEvent?: GiftCelebrationEvent | null;
  loopPreview?: boolean;
  /** Container positioning mode (absolute inside room root or fixed on viewport) */
  positionMode?: 'absolute' | 'fixed';
  /** Room / stream / screen identifier so switching rooms immediately clears playback and prevents cross-room replay */
  scopeId?: string;
  /** When false (e.g. minimized room), suppresses playback and stops active video/sound immediately */
  isVisible?: boolean;
  /** When true (inside Party Room / Live Stream), uses voice-safe audio headroom and prevents media focus theft */
  voiceSafeAudio?: boolean;
  /** Optional callback fired when gift media starts or stops playing so voice engines can keep live audio active */
  onPlaybackStateChange?: (isPlaying: boolean) => void;
  /** Optional callback when an event finishes playing */
  onEventFinished?: (eventId: string) => void;
}

const MAX_QUEUE_SIZE = 36;
const MAX_REPEAT_PLAYS_PER_EVENT = 500;
const GLOBAL_SEEN_ID_LIMIT = 600;
const EMOJI_GIFT_DURATION_MS = 3200;
const VIDEO_SAFETY_TIMEOUT_MS = 14000;

function computeEventRepeatPlays(ev: GiftCelebrationEvent | null | undefined): number {
  if (!ev) return 1;
  const raw =
    typeof ev.repeatCount === 'number' && Number.isFinite(ev.repeatCount) && ev.repeatCount >= 1
      ? Math.floor(ev.repeatCount)
      : Math.max(1, Math.floor(Number(ev.quantity) || 1));
  return Math.max(1, Math.min(MAX_REPEAT_PLAYS_PER_EVENT, raw));
}

/**
 * Module-level registry of consumed gift event IDs across ALL FullScreenGiftOverlay mounts.
 * Guarantees that a gift sent in Room A can NEVER replay when exiting to Home or entering Room B.
 */
const globalPlayedGiftEventIds = new Set<string>();

function markGiftEventConsumed(eventId: string) {
  if (!eventId) return;
  globalPlayedGiftEventIds.add(eventId);
  if (globalPlayedGiftEventIds.size > GLOBAL_SEEN_ID_LIMIT) {
    const oldest = globalPlayedGiftEventIds.values().next().value;
    if (oldest) globalPlayedGiftEventIds.delete(oldest);
  }
}

/**
 * Production Full-Screen Semi-Transparent Blended Gift Animation Engine
 *
 * Layering contract (inside Party Room / Live Stream):
 *   Layer 1: Party Room Background
 *   Layer 2: Host & Audience Seats
 *   Layer 3: Party Room UI (z-10 .. z-30)
 *   Layer 4: Full-Screen Gift Animation Video (z-[42], pointer-events-none)
 *   Layer 5: Gift Name, Thumbnail & Sender -> Receiver Banner (z-[45], pointer-events-none)
 */
export const FullScreenGiftOverlay: React.FC<FullScreenGiftOverlayProps> = ({
  latestEvent = null,
  incomingEvents,
  isAppMuted = false,
  previewEvent = null,
  loopPreview = false,
  positionMode = 'absolute',
  scopeId,
  isVisible = true,
  voiceSafeAudio = false,
  onPlaybackStateChange,
  onEventFinished,
}) => {
  const [queue, setQueue] = useState<GiftCelebrationEvent[]>([]);
  const [activeEvent, setActiveEvent] = useState<GiftCelebrationEvent | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [mediaErrorDetail, setMediaErrorDetail] = useState<string>('');
  const [lockedVideoSrc, setLockedVideoSrc] = useState<string | undefined>(undefined);
  const [retryCount, setRetryCount] = useState(0);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [playIndex, setPlayIndex] = useState(1);
  const [totalPlays, setTotalPlays] = useState(1);
  const [repeatCycleKey, setRepeatCycleKey] = useState(0);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  });
  const [videoDimensions, setVideoDimensions] = useState<{ width: number; height: number }>({
    width: 480,
    height: 880,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const svgaContainerRef = useRef<HTMLDivElement | null>(null);
  const svgaPlayerRef = useRef<InstanceType<typeof SVGA.Player> | null>(null);
  const soundHandleRef = useRef<GiftSoundHandle | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishedEventIdRef = useRef<string | null>(null);
  const fallbackTriedRef = useRef<Set<string>>(new Set());
  const notifiedPlayingIdRef = useRef<string | null>(null);
  const audioProbeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmuteGestureCleanupRef = useRef<(() => void) | null>(null);
  const [detectedSilentVideoId, setDetectedSilentVideoId] = useState<string | null>(null);
  const previewEventRef = useRef<GiftCelebrationEvent | null>(previewEvent);
  previewEventRef.current = previewEvent;
  const onEventFinishedRef = useRef(onEventFinished);
  onEventFinishedRef.current = onEventFinished;

  const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);
  onPlaybackStateChangeRef.current = onPlaybackStateChange;

  const isVisibleRef = useRef(isVisible);
  isVisibleRef.current = isVisible;

  const activeEventRef = useRef<GiftCelebrationEvent | null>(activeEvent);
  activeEventRef.current = activeEvent;

  const playIndexRef = useRef<number>(1);
  const totalPlaysRef = useRef<number>(1);
  const svgaDurationMsRef = useRef<number>(VIDEO_SAFETY_TIMEOUT_MS);
  const isAppMutedRef = useRef<boolean>(isAppMuted);
  isAppMutedRef.current = isAppMuted;
  const voiceSafeAudioRef = useRef<boolean>(voiceSafeAudio);
  voiceSafeAudioRef.current = voiceSafeAudio;
  const shouldUseNativeVideoAudioRef = useRef<boolean>(false);

  // Track container dimensions dynamically for aspect-preserving cover/contain scaling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const stopGiftSound = useCallback(() => {
    if (soundHandleRef.current) {
      soundHandleRef.current.stop();
      soundHandleRef.current = null;
    }
  }, []);

  const releaseVideoResources = useCallback(() => {
    stopGiftSound();
    if (svgaPlayerRef.current) {
      try {
        svgaPlayerRef.current.stopAnimation(true);
        svgaPlayerRef.current.clear();
      } catch {
        // ignore SVGA cleanup errors
      }
      svgaPlayerRef.current = null;
    }
    if (svgaContainerRef.current) {
      svgaContainerRef.current.innerHTML = '';
    }
    const vid = videoRef.current;
    if (!vid) return;
    try {
      vid.pause();
    } catch {
      // ignore cleanup errors on detached elements
    }
  }, [stopGiftSound]);

  const clearTimers = useCallback(() => {
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (audioProbeTimerRef.current) {
      clearTimeout(audioProbeTimerRef.current);
      audioProbeTimerRef.current = null;
    }
    if (unmuteGestureCleanupRef.current) {
      unmuteGestureCleanupRef.current();
      unmuteGestureCleanupRef.current = null;
    }
  }, []);

  // Immediately clear any in-flight animation, sound & queue if the room/stream scope changes or visibility drops
  useEffect(() => {
    if (previewEvent) return;
    if (!isVisible) {
      clearTimers();
      releaseVideoResources();
      setVideoReady(false);
      setIsFadingOut(false);
      setActiveEvent((curr) => {
        if (curr?.id) {
          markGiftEventConsumed(curr.id);
          onEventFinishedRef.current?.(curr.id);
        }
        return null;
      });
      setQueue((prev) => {
        prev.forEach((item) => {
          if (item?.id) markGiftEventConsumed(item.id);
        });
        return [];
      });
    }
  }, [isVisible, previewEvent, clearTimers, releaseVideoResources]);

  useEffect(() => {
    if (previewEvent) return;
    clearTimers();
    releaseVideoResources();
    setVideoReady(false);
    setIsFadingOut(false);
    setActiveEvent((curr) => {
      if (curr?.id) {
        markGiftEventConsumed(curr.id);
        onEventFinishedRef.current?.(curr.id);
      }
      return null;
    });
    setQueue((prev) => {
      prev.forEach((item) => {
        if (item?.id) markGiftEventConsumed(item.id);
      });
      return [];
    });
  }, [scopeId, previewEvent, clearTimers, releaseVideoResources]);

  const enqueueEvents = useCallback(
    (items: GiftCelebrationEvent[]) => {
      if (!items.length || previewEvent) return;
      const fresh: GiftCelebrationEvent[] = [];

      for (const raw of items) {
        if (!raw || !raw.id) continue;
        if (globalPlayedGiftEventIds.has(raw.id)) continue;

        // Always mark globally consumed immediately so no other mounted overlay can ever replay it
        markGiftEventConsumed(raw.id);

        // If this room/stream overlay is currently hidden (minimized), consume silently and do not play
        if (!isVisibleRef.current) {
          onEventFinishedRef.current?.(raw.id);
          continue;
        }

        fresh.push({
          ...raw,
          gift: hydrateGiftMetadata(raw.gift),
        });
      }

      if (!fresh.length) return;

      // Live Combo Accumulation: when incoming combo taps match the currently playing comboGroupId,
      // add their exact replay count to totalPlays so EVERY single combo tap replays back-to-back!
      const remainingFresh: GiftCelebrationEvent[] = [];
      for (const item of fresh) {
        const itemRepeats = computeEventRepeatPlays(item);
        const curr = activeEventRef.current;
        if (
          curr &&
          item.comboGroupId &&
          curr.comboGroupId &&
          item.comboGroupId === curr.comboGroupId &&
          item.gift.id === curr.gift.id &&
          (!item.senderId || !curr.senderId || item.senderId === curr.senderId) &&
          (!item.recipientId || !curr.recipientId || item.recipientId === curr.recipientId) &&
          finishedEventIdRef.current !== curr.id
        ) {
          const nextTotalPlays = Math.min(
            MAX_REPEAT_PLAYS_PER_EVENT,
            totalPlaysRef.current + itemRepeats
          );
          totalPlaysRef.current = nextTotalPlays;
          setTotalPlays(nextTotalPlays);

          const mergedRecipientNames = [
            ...(curr.recipientNames || []),
            ...(item.recipientNames || []),
          ];
          const merged: GiftCelebrationEvent = {
            ...curr,
            quantity: (curr.quantity || 1) + (item.quantity || 1),
            repeatCount: nextTotalPlays,
            ...(mergedRecipientNames.length > 0 ? { recipientNames: mergedRecipientNames } : {}),
            comboCount: Math.max((curr.comboCount || 1) + 1, item.comboCount || 1),
            timestamp: item.timestamp || Date.now(),
          };
          activeEventRef.current = merged;
          setIsFadingOut(false);
          setActiveEvent(merged);
          continue;
        }
        remainingFresh.push({
          ...item,
          repeatCount: itemRepeats,
        });
      }

      if (!remainingFresh.length) return;

      // Instant zero-tick promotion when overlay is idle (avoids extra queue -> effect render lag)
      if (!activeEventRef.current) {
        const [first, ...rest] = remainingFresh;
        const firstRepeats = computeEventRepeatPlays(first);
        activeEventRef.current = first;
        finishedEventIdRef.current = null;
        playIndexRef.current = 1;
        totalPlaysRef.current = firstRepeats;
        setPlayIndex(1);
        setTotalPlays(firstRepeats);
        setRepeatCycleKey(0);
        setVideoReady(false);
        setIsFadingOut(false);
        setActiveEvent(first);
        if (rest.length > 0) {
          setQueue((prev) => [...prev, ...rest].slice(-MAX_QUEUE_SIZE));
        }
        return;
      }

      setQueue((prev) => {
        const next = [...prev];
        for (const item of remainingFresh) {
          const itemRepeats = computeEventRepeatPlays(item);
          if (item.comboGroupId) {
            const matchIdx = next.findIndex(
              (q) =>
                q.comboGroupId === item.comboGroupId &&
                q.gift.id === item.gift.id &&
                (!item.senderId || !q.senderId || q.senderId === item.senderId) &&
                (!item.recipientId || !q.recipientId || q.recipientId === item.recipientId)
            );
            if (matchIdx >= 0) {
              const existingRepeats = computeEventRepeatPlays(next[matchIdx]);
              const combinedRepeats = Math.min(
                MAX_REPEAT_PLAYS_PER_EVENT,
                existingRepeats + itemRepeats
              );
              const mergedRecipientNames = [
                ...(next[matchIdx].recipientNames || []),
                ...(item.recipientNames || []),
              ];
              next[matchIdx] = {
                ...next[matchIdx],
                quantity: (next[matchIdx].quantity || 1) + (item.quantity || 1),
                repeatCount: combinedRepeats,
                ...(mergedRecipientNames.length > 0 ? { recipientNames: mergedRecipientNames } : {}),
                comboCount: Math.max((next[matchIdx].comboCount || 1) + 1, item.comboCount || 1),
                timestamp: item.timestamp || Date.now(),
              };
              continue;
            }
          }
          next.push({ ...item, repeatCount: itemRepeats });
        }
        return next.slice(-MAX_QUEUE_SIZE);
      });
    },
    [previewEvent]
  );

  // Ingest latestEvent (globally deduplicated)
  useEffect(() => {
    if (latestEvent) {
      enqueueEvents([latestEvent]);
    }
  }, [latestEvent, enqueueEvents]);

  // Ingest incomingEvents batch (globally deduplicated)
  useEffect(() => {
    if (incomingEvents && incomingEvents.length > 0) {
      enqueueEvents(incomingEvents);
    }
  }, [incomingEvents, enqueueEvents]);

  // Promote next queued item when idle (ignored in preview mode or when hidden)
  useEffect(() => {
    if (previewEvent || !isVisible) return;
    if (!activeEvent && queue.length > 0) {
      const [next, ...rest] = queue;
      const nextRepeats = computeEventRepeatPlays(next);
      setQueue(rest);
      playIndexRef.current = 1;
      totalPlaysRef.current = nextRepeats;
      setPlayIndex(1);
      setTotalPlays(nextRepeats);
      setRepeatCycleKey(0);
      setVideoReady(false);
      setIsFadingOut(false);
      finishedEventIdRef.current = null;
      setActiveEvent(next);
    }
  }, [activeEvent, queue, previewEvent, isVisible]);

  const currentEvent: GiftCelebrationEvent | null = useMemo(() => {
    if (previewEvent) {
      return {
        ...previewEvent,
        gift: hydrateGiftMetadata(previewEvent.gift),
      };
    }
    if (!isVisible) return null;
    return activeEvent;
  }, [previewEvent, activeEvent, isVisible]);

  const svgaSrc = useMemo(() => {
    const g = currentEvent?.gift;
    if (!g) return undefined;
    if (g.svgaUrl?.trim()) return resolveGiftMediaUrl(g.svgaUrl);
    if (g.animationFormat === 'svga' && g.videoUrl?.trim()) return resolveGiftMediaUrl(g.videoUrl);
    if (isSvgaAssetUrl(g.videoUrl)) return resolveGiftMediaUrl(g.videoUrl);
    return undefined;
  }, [currentEvent?.gift]);

  const rawVideoSrc = useMemo(() => {
    if (svgaSrc) return undefined;
    const g = currentEvent?.gift;
    if (!g?.videoUrl?.trim()) return undefined;
    return resolveGiftMediaUrl(g.videoUrl);
  }, [currentEvent?.gift, svgaSrc]);

  const hasSvga = Boolean(svgaSrc && !mediaFailed);
  const hasVideo = Boolean(!svgaSrc && rawVideoSrc && !mediaFailed);
  const hasFullScreenMedia = hasVideo || hasSvga;

  const isAnimatedImageEarly = Boolean(
    hasVideo && (isAnimatedImageMediaUrl(rawVideoSrc) || isAnimatedImageMediaUrl(lockedVideoSrc))
  );
  // Play the video's REAL embedded audio track for every custom / admin-uploaded WebM or MP4 gift,
  // unless it's one of the 7 bundled silent VP9 WebMs or runtime-verified as having zero audio tracks.
  const shouldUseNativeVideoAudio = Boolean(
    hasVideo &&
      !isAnimatedImageEarly &&
      currentEvent &&
      detectedSilentVideoId !== currentEvent.id &&
      (currentEvent.gift.hasNativeAudio === true || !isBuiltinSilentGiftVideoUrl(rawVideoSrc))
  );
  shouldUseNativeVideoAudioRef.current = shouldUseNativeVideoAudio;

  const isPreviewMode = Boolean(previewEvent);

  const completeCurrentEvent = useCallback(
    (eventId: string) => {
      if (previewEventRef.current) return;
      if (finishedEventIdRef.current === eventId) return;

      // Immediate back-to-back replay when remaining combo / multi-recipient plays exist
      const currEv = activeEventRef.current;
      if (currEv && currEv.id === eventId && playIndexRef.current < totalPlaysRef.current) {
        const nextPlay = playIndexRef.current + 1;
        playIndexRef.current = nextPlay;
        setPlayIndex(nextPlay);
        setIsFadingOut(false);

        if (finishTimerRef.current) {
          clearTimeout(finishTimerRef.current);
          finishTimerRef.current = null;
        }

        const restartSyntheticSound = (durSec: number) => {
          stopGiftSound();
          const g = currEv.gift;
          const soundEnabled = g.soundEnabled !== false;
          const rawVol = typeof g.volume === 'number' ? g.volume : 0.85;
          const clampedVol = Math.max(0, Math.min(1, rawVol));
          if (!isAppMutedRef.current && soundEnabled && clampedVol > 0) {
            soundHandleRef.current = playGiftSound(g.id || g.name, {
              volume: clampedVol,
              durationSec: durSec,
              voiceSafeMix: voiceSafeAudioRef.current,
            });
          }
        };

        // 1. SVGA instant replay
        if (svgaPlayerRef.current) {
          try {
            svgaPlayerRef.current.startAnimation();
            restartSyntheticSound(Math.max(1.5, svgaDurationMsRef.current / 1000));
            finishTimerRef.current = setTimeout(() => {
              completeCurrentEvent(eventId);
            }, Math.min(VIDEO_SAFETY_TIMEOUT_MS, svgaDurationMsRef.current + 1500));
            return;
          } catch {
            // Fall through if SVGA player unavailable
          }
        }

        // 2. HTML5 <video> instant replay from 0s with zero unmount/flicker
        const vid = videoRef.current;
        if (vid && vid.getAttribute('src')) {
          try {
            const g = currEv.gift;
            const soundEnabled = g.soundEnabled !== false;
            const rawVol = typeof g.volume === 'number' ? g.volume : 0.85;
            const clampedVol = Math.max(0, Math.min(1, rawVol));
            const shouldMute = Boolean(isAppMutedRef.current || !soundEnabled || clampedVol <= 0);
            const effectiveVideoVol = voiceSafeAudioRef.current
              ? Math.min(clampedVol, 0.72)
              : clampedVol;
            vid.volume = effectiveVideoVol;
            vid.muted = shouldUseNativeVideoAudioRef.current ? shouldMute : true;
            vid.currentTime = 0;
            void vid.play().catch(() => {
              vid.muted = true;
              void vid.play().catch(() => {});
            });
            const durMs =
              Number.isFinite(vid.duration) && vid.duration > 0.5
                ? Math.min(VIDEO_SAFETY_TIMEOUT_MS, Math.ceil(vid.duration * 1000) + 1500)
                : VIDEO_SAFETY_TIMEOUT_MS;
            if (!shouldUseNativeVideoAudioRef.current) {
              restartSyntheticSound(
                Number.isFinite(vid.duration) && vid.duration > 0.5 ? vid.duration : 5.5
              );
            }
            finishTimerRef.current = setTimeout(() => {
              completeCurrentEvent(eventId);
            }, durMs);
            return;
          } catch {
            // Fall through
          }
        }

        // 3. Animated image (GIF/WebP) or Emoji gift instant replay
        setRepeatCycleKey((k) => k + 1);
        restartSyntheticSound(3.5);
        const nextDelay = currEv.gift.videoUrl ? 5000 : EMOJI_GIFT_DURATION_MS;
        finishTimerRef.current = setTimeout(() => {
          completeCurrentEvent(eventId);
        }, nextDelay);
        return;
      }

      finishedEventIdRef.current = eventId;
      clearTimers();
      stopGiftSound();
      setIsFadingOut(true);

      fadeTimerRef.current = setTimeout(() => {
        releaseVideoResources();
        setVideoReady(false);
        setIsFadingOut(false);
        setActiveEvent((curr) => (curr?.id === eventId ? null : curr));
        onPlaybackStateChangeRef.current?.(false);
        onEventFinishedRef.current?.(eventId);
      }, 320);
    },
    [clearTimers, stopGiftSound, releaseVideoResources]
  );

  // Lock a single stable video source per event ID so <video> NEVER remounts mid-playback
  useEffect(() => {
    setMediaFailed(false);
    setMediaErrorDetail('');
    setVideoReady(false);
    setRetryCount(0);
    fallbackTriedRef.current.clear();
    notifiedPlayingIdRef.current = null;

    if (!currentEvent || !rawVideoSrc || svgaSrc) {
      setLockedVideoSrc(undefined);
      return;
    }

    // 1. If already cached in RAM as a blob URL, lock it immediately (0ms playback, zero stutter)
    const cachedBlob = getCachedGiftBlobUrl(rawVideoSrc);
    if (cachedBlob) {
      setLockedVideoSrc(cachedBlob);
      return;
    }

    // 2. For standard HTTP/relative URLs, lock the instant playback URL once (never swap mid-play)
    if (!isFirestoreGiftMediaUrl(rawVideoSrc)) {
      const instant = getInstantGiftVideoSrc(rawVideoSrc);
      setLockedVideoSrc(instant || rawVideoSrc);
      return;
    }

    // 3. For Firestore-chunked animations not yet in RAM, decode chunks into a blob URL cleanly
    let cancelled = false;
    setLockedVideoSrc(undefined);
    resolveGiftMediaToBlobUrl(rawVideoSrc, 'high')
      .then((blobUrl) => {
        if (!cancelled) {
          setLockedVideoSrc(blobUrl);
        }
      })
      .catch((err: any) => {
        console.warn('[Gift Overlay] Failed to resolve cloud gift video:', err);
        if (!cancelled) {
          setMediaErrorDetail(err?.message || 'Cloud animation chunks could not be loaded');
          setMediaFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentEvent?.id, rawVideoSrc, svgaSrc]);

  // Lifecycle & playback watchdog for active event (strictly stable dependencies — never resets when Admin sliders/price change!)
  useEffect(() => {
    clearTimers();
    if (!currentEvent) {
      releaseVideoResources();
      return;
    }

    const eventId = currentEvent.id;

    // Non-video / non-SVGA (or graceful fallback after media load failure) gift celebration timer
    if ((!rawVideoSrc && !svgaSrc) || mediaFailed) {
      if (!isPreviewMode) {
        finishTimerRef.current = setTimeout(() => {
          completeCurrentEvent(eventId);
        }, EMOJI_GIFT_DURATION_MS);
      }
      return () => {
        clearTimers();
        stopGiftSound();
      };
    }

    // Video / SVGA gift safety watchdog (tightened once media reports true duration)
    if (!isPreviewMode) {
      finishTimerRef.current = setTimeout(() => {
        completeCurrentEvent(eventId);
      }, VIDEO_SAFETY_TIMEOUT_MS);
    }

    return () => {
      clearTimers();
      if (!previewEventRef.current) {
        releaseVideoResources();
      }
    };
  }, [currentEvent?.id, rawVideoSrc, svgaSrc, mediaFailed, isPreviewMode, clearTimers, releaseVideoResources, stopGiftSound, completeCurrentEvent]);

  // Synchronized Gift Sound Playback:
  // - Custom/uploaded WebM & MP4 gifts play their REAL embedded video audio unmuted at voice-safe headroom.
  // - Bundled video-only WebMs, SVGA, or verified-silent files use the synchronized Web Audio soundscape.
  useEffect(() => {
    if (!currentEvent) {
      stopGiftSound();
      return;
    }

    const gift = currentEvent.gift;
    const soundEnabled = gift.soundEnabled !== false;
    const rawVol = typeof gift.volume === 'number' ? gift.volume : 0.85;
    const clampedVol = Math.max(0, Math.min(1, rawVol));
    const shouldMute = Boolean(isAppMuted || !soundEnabled || clampedVol <= 0);
    // In live Party Rooms / Live Streams, cap native gift video audio at 0.72 headroom so host & seated
    // guest voices stay loud, clear, and never get suppressed by mobile OS AEC/AGC.
    const effectiveVideoVol = voiceSafeAudio ? Math.min(clampedVol, 0.72) : clampedVol;

    const vid = videoRef.current;
    if (vid && gift.videoUrl) {
      vid.volume = effectiveVideoVol;
      vid.muted = shouldUseNativeVideoAudio ? shouldMute : true;
    }

    if (shouldUseNativeVideoAudio) {
      // Stop any synthetic chime when real native video audio is active
      stopGiftSound();
    } else {
      if (shouldMute) {
        stopGiftSound();
      } else if (!soundHandleRef.current) {
        const estDuration =
          vid && Number.isFinite(vid.duration) && vid.duration > 0.8 ? vid.duration : 5.5;
        soundHandleRef.current = playGiftSound(gift.id || gift.name, {
          volume: clampedVol,
          durationSec: estDuration,
          voiceSafeMix: voiceSafeAudio,
        });
      } else {
        soundHandleRef.current.setVolume(clampedVol);
      }
    }
  }, [
    currentEvent?.id,
    currentEvent?.gift.id,
    currentEvent?.gift.name,
    currentEvent?.gift.hasNativeAudio,
    currentEvent?.gift.soundEnabled,
    currentEvent?.gift.volume,
    currentEvent?.gift.videoUrl,
    shouldUseNativeVideoAudio,
    isAppMuted,
    voiceSafeAudio,
    stopGiftSound,
  ]);

  // Restart synthesized sound cleanly when a new non-native-audio event starts
  useEffect(() => {
    stopGiftSound();
    setDetectedSilentVideoId(null);
    if (!currentEvent) return;
    if (shouldUseNativeVideoAudio) return;
    const gift = currentEvent.gift;

    const soundEnabled = gift.soundEnabled !== false;
    const rawVol = typeof gift.volume === 'number' ? gift.volume : 0.85;
    const clampedVol = Math.max(0, Math.min(1, rawVol));
    if (isAppMuted || !soundEnabled || clampedVol <= 0) return;

    soundHandleRef.current = playGiftSound(gift.id || gift.name, {
      volume: clampedVol,
      durationSec: 5.5,
      voiceSafeMix: voiceSafeAudio,
    });

    return () => {
      stopGiftSound();
    };
    // Trigger strictly on event switch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEvent?.id]);

  // Trigger hardware-accelerated playback once locked video URL mounts
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !hasVideo || !lockedVideoSrc || mediaFailed) return;

    let cancelled = false;
    const soundEnabled = currentEvent?.gift.soundEnabled !== false;
    const rawVol = typeof currentEvent?.gift.volume === 'number' ? currentEvent.gift.volume : 0.85;
    const clampedVol = Math.max(0, Math.min(1, rawVol));
    const shouldMute = Boolean(isAppMuted || !soundEnabled || clampedVol <= 0);
    const effectiveVideoVol = voiceSafeAudio ? Math.min(clampedVol, 0.72) : clampedVol;

    vid.volume = effectiveVideoVol;
    vid.muted = shouldUseNativeVideoAudio ? shouldMute : true;

    const armOneTapUnmute = () => {
      if (unmuteGestureCleanupRef.current) {
        unmuteGestureCleanupRef.current();
        unmuteGestureCleanupRef.current = null;
      }
      if (!shouldUseNativeVideoAudio || shouldMute || typeof window === 'undefined') return;
      const unlockNow = () => {
        if (!cancelled && videoRef.current && shouldUseNativeVideoAudio && !shouldMute) {
          try {
            videoRef.current.muted = false;
            videoRef.current.volume = effectiveVideoVol;
            onPlaybackStateChangeRef.current?.(true);
          } catch {
            // ignore
          }
        }
        cleanup();
      };
      const cleanup = () => {
        window.removeEventListener('pointerdown', unlockNow, true);
        window.removeEventListener('touchstart', unlockNow, true);
        window.removeEventListener('click', unlockNow, true);
      };
      window.addEventListener('pointerdown', unlockNow, { passive: true, capture: true });
      window.addEventListener('touchstart', unlockNow, { passive: true, capture: true });
      window.addEventListener('click', unlockNow, { passive: true, capture: true });
      unmuteGestureCleanupRef.current = cleanup;
    };

    const startPlayback = async () => {
      try {
        await vid.play();
        if (!cancelled && shouldUseNativeVideoAudio && !shouldMute) {
          vid.muted = false;
          vid.volume = effectiveVideoVol;
        }
      } catch (err: any) {
        if (cancelled) return;
        // AbortError occurs harmlessly while media is still loading; onCanPlay will start it
        if (err?.name === 'AbortError') return;
        // Fallback to muted playback ONLY if browser autoplay policy strictly blocks unmuted media,
        // and immediately arm one-tap unmute so the real video sound activates on first touch.
        try {
          vid.muted = true;
          await vid.play();
          armOneTapUnmute();
        } catch {
          // Do not prematurely set mediaFailed here — onCanPlay will start when buffered,
          // and onError will handle genuine 404 / decode failures with fallback recovery.
        }
      }
    };

    void startPlayback();
    return () => {
      cancelled = true;
      if (unmuteGestureCleanupRef.current) {
        unmuteGestureCleanupRef.current();
        unmuteGestureCleanupRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEvent?.id, lockedVideoSrc, retryCount, hasVideo, mediaFailed]);

  // Trigger SVGA Canvas playback when active gift uses .svga animation
  useEffect(() => {
    if (!currentEvent || !hasSvga || !svgaSrc || mediaFailed) return;
    const hostEl = svgaContainerRef.current;
    if (!hostEl) return;

    let cancelled = false;
    const eventId = currentEvent.id;
    hostEl.innerHTML = '';

    const SVGAMod = (SVGA as any)?.Player ? SVGA : (SVGA as any)?.default || SVGA;
    if (!SVGAMod?.Player || !SVGAMod?.Parser) {
      console.warn('[SVGA Gift Player] SVGA library unavailable.');
      setMediaFailed(true);
      return;
    }

    const player = new SVGAMod.Player(hostEl);
    const parser = new SVGAMod.Parser();
    svgaPlayerRef.current = player;

    player.loops = previewEvent && loopPreview ? 0 : 1;
    player.clearsAfterStop = true;
    try {
      player.setContentMode('AspectFit');
    } catch {
      // ignore if unsupported by build
    }

    player.onFinished(() => {
      if (!cancelled && !previewEvent) {
        completeCurrentEvent(eventId);
      }
    });

    // Resolve SVGA to a validated local blob: URL first (supports Firestore chunks, /api/gift-media/*, and Android WebView)
    resolveGiftMediaToBlobUrl(svgaSrc, 'high')
      .then((blobUrl) => {
        if (cancelled) return;
        parser.load(
          blobUrl,
          (videoItem: any) => {
            if (cancelled) return;
            try {
              if (videoItem?.videoSize?.width && videoItem?.videoSize?.height) {
                setVideoDimensions({
                  width: videoItem.videoSize.width,
                  height: videoItem.videoSize.height,
                });
              }
              const fps = typeof videoItem?.FPS === 'number' && videoItem.FPS > 0 ? videoItem.FPS : 20;
              const frames = typeof videoItem?.frames === 'number' && videoItem.frames > 0 ? videoItem.frames : 0;
              const durationSec = frames > 0 ? frames / fps : 0;
              svgaDurationMsRef.current =
                durationSec > 0.5 ? Math.ceil(durationSec * 1000) : VIDEO_SAFETY_TIMEOUT_MS;
              if (!previewEvent && durationSec > 0.5) {
                if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
                finishTimerRef.current = setTimeout(() => {
                  completeCurrentEvent(eventId);
                }, Math.min(VIDEO_SAFETY_TIMEOUT_MS, Math.ceil(durationSec * 1000) + 1500));
              }
              player.setVideoItem(videoItem);
              player.startAnimation();
              setVideoReady(true);
              if (notifiedPlayingIdRef.current !== eventId) {
                notifiedPlayingIdRef.current = eventId;
                onPlaybackStateChangeRef.current?.(true);
              }
            } catch (err) {
              console.warn('[SVGA Gift Player] Failed to start SVGA playback:', err);
              setMediaFailed(true);
            }
          },
          (err: any) => {
            console.warn('[SVGA Gift Player] Failed to parse SVGA file:', err);
            if (!cancelled) {
              setMediaFailed(true);
            }
          }
        );
      })
      .catch((err) => {
        console.warn('[SVGA Gift Player] Failed to fetch SVGA asset:', err);
        if (!cancelled) {
          setMediaFailed(true);
        }
      });

    return () => {
      cancelled = true;
      try {
        player.stopAnimation(true);
        player.clear();
      } catch {
        // ignore cleanup errors
      }
      if (svgaPlayerRef.current === player) {
        svgaPlayerRef.current = null;
      }
      hostEl.innerHTML = '';
    };
  }, [currentEvent?.id, hasSvga, svgaSrc, mediaFailed, Boolean(previewEvent), loopPreview, completeCurrentEvent]);

  // Clean up everything on unmount
  useEffect(() => {
    return () => {
      clearTimers();
      releaseVideoResources();
    };
  }, [clearTimers, releaseVideoResources]);

  const posClass = positionMode === 'fixed' ? 'fixed' : 'absolute';

  // Compute responsive scaling strategy so portrait WebM (480x880 / 480x864) fills mobile screens cleanly
  // without stretching, distortion, or black bars — and blends organically on wide desktop screens too.
  const containerAspect = containerSize.width / Math.max(1, containerSize.height);
  const videoAspect = videoDimensions.width / Math.max(1, videoDimensions.height);
  const isWideViewport = containerAspect > videoAspect * 1.42;

  const gift = currentEvent?.gift;
  const resolvedThumbUrl = useMemo(
    () => (gift?.thumbnailUrl ? resolveGiftMediaUrl(gift.thumbnailUrl) : undefined),
    [gift?.thumbnailUrl]
  );
  const effectiveVideoSrc = lockedVideoSrc;
  const isAnimatedImage = Boolean(
    hasVideo && (isAnimatedImageMediaUrl(rawVideoSrc) || isAnimatedImageMediaUrl(effectiveVideoSrc))
  );
  const configuredAnimatedMedia = Boolean(rawVideoSrc || svgaSrc);
  const opacity = Math.max(0.35, Math.min(1, typeof gift?.opacity === 'number' ? gift.opacity : 0.84));
  const blendMode = gift?.blendMode || 'normal';
  const featherEdges = gift?.featherEdges !== false;

  // Multi-stop elliptical radial mask removes all hard rectangular video boundaries
  // while preserving razor-sharp clarity across the central subject.
  const featheredMaskStyle: React.CSSProperties = featherEdges
    ? isWideViewport
      ? {
          WebkitMaskImage:
            'radial-gradient(ellipse 68% 88% at 50% 50%, rgba(0,0,0,1) 46%, rgba(0,0,0,0.85) 64%, rgba(0,0,0,0.35) 82%, rgba(0,0,0,0) 100%)',
          maskImage:
            'radial-gradient(ellipse 68% 88% at 50% 50%, rgba(0,0,0,1) 46%, rgba(0,0,0,0.85) 64%, rgba(0,0,0,0.35) 82%, rgba(0,0,0,0) 100%)',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
        }
      : {
          WebkitMaskImage:
            'radial-gradient(ellipse 88% 86% at 50% 50%, rgba(0,0,0,1) 56%, rgba(0,0,0,0.88) 72%, rgba(0,0,0,0.42) 86%, rgba(0,0,0,0) 100%)',
          maskImage:
            'radial-gradient(ellipse 88% 86% at 50% 50%, rgba(0,0,0,1) 56%, rgba(0,0,0,0.88) 72%, rgba(0,0,0,0.42) 86%, rgba(0,0,0,0) 100%)',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
        }
    : {};

  return (
    <div
      ref={containerRef}
      className={`${posClass} inset-0 z-[42] pointer-events-none overflow-hidden select-none`}
      aria-hidden="true"
    >
      {currentEvent && gift && (
        <>
          {/* LAYER 4: FULL-SCREEN SEMI-TRANSPARENT BLENDED VIDEO OR SVGA ANIMATION */}
          {hasSvga && svgaSrc ? (
            <div
              className="absolute inset-0 transition-opacity duration-300 ease-out"
              style={{
                opacity: !videoReady || isFadingOut ? 0 : opacity,
                mixBlendMode: blendMode,
              }}
            >
              {/* IMPORTANT: SVGA.Player._resize() applies a matrix() CSS transform assuming block top-left (0,0) flow */}
              <div
                ref={svgaContainerRef}
                className="relative w-full h-full block overflow-hidden"
                style={featherEdges ? featheredMaskStyle : undefined}
              />
            </div>
          ) : hasVideo && rawVideoSrc ? (
            <div
              className="absolute inset-0 flex items-center justify-center transition-opacity duration-300 ease-out"
              style={{
                opacity: !videoReady || isFadingOut ? 0 : opacity,
                mixBlendMode: blendMode,
              }}
            >
              {/* Masked full-screen aspect-preserving video frame */}
              <div
                className={
                  isWideViewport
                    ? 'relative h-full flex items-center justify-center overflow-hidden'
                    : 'relative w-full h-full flex items-center justify-center overflow-hidden'
                }
                style={{
                  ...(isWideViewport
                    ? {
                        width: `${Math.min(
                          containerSize.width,
                          Math.round(containerSize.height * videoAspect * 1.18)
                        )}px`,
                      }
                    : {}),
                  ...featheredMaskStyle,
                }}
              >
                {effectiveVideoSrc && isAnimatedImage ? (
                  <img
                    key={`${currentEvent.id}:img:${retryCount}:${repeatCycleKey}`}
                    src={effectiveVideoSrc}
                    alt={gift.name}
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setVideoDimensions({ width: img.naturalWidth, height: img.naturalHeight });
                      }
                      setVideoReady(true);
                      if (!previewEventRef.current) {
                        if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
                        const eventId = currentEvent.id;
                        finishTimerRef.current = setTimeout(() => {
                          completeCurrentEvent(eventId);
                        }, 5500);
                      }
                      if (notifiedPlayingIdRef.current !== currentEvent.id) {
                        notifiedPlayingIdRef.current = currentEvent.id;
                        onPlaybackStateChangeRef.current?.(true);
                      }
                    }}
                    onError={() => {
                      setMediaErrorDetail('Animated image failed to decode');
                      setMediaFailed(true);
                    }}
                    className={
                      isWideViewport
                        ? 'h-full w-full object-contain will-change-transform'
                        : 'w-full h-full object-contain will-change-transform'
                    }
                  />
                ) : effectiveVideoSrc ? (
                  <video
                    key={`${currentEvent.id}:${retryCount}`}
                    ref={videoRef}
                    src={effectiveVideoSrc}
                    muted={!shouldUseNativeVideoAudio || isAppMuted || gift.soundEnabled === false}
                    playsInline
                    autoPlay
                    loop={Boolean(previewEvent && loopPreview)}
                    preload="auto"
                    disablePictureInPicture
                    disableRemotePlayback
                    controlsList="nodownload nofullscreen noremoteplayback"
                    style={{ transform: 'translateZ(0)', backfaceVisibility: 'hidden' }}
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (v.videoWidth > 0 && v.videoHeight > 0) {
                        setVideoDimensions({ width: v.videoWidth, height: v.videoHeight });
                      }
                      // Tighten safety watchdog to actual video duration + 1.5s so overlay & top banner can never hang
                      if (!previewEvent && Number.isFinite(v.duration) && v.duration > 0.5) {
                        if (finishTimerRef.current) {
                          clearTimeout(finishTimerRef.current);
                        }
                        const eventId = currentEvent.id;
                        finishTimerRef.current = setTimeout(() => {
                          completeCurrentEvent(eventId);
                        }, Math.min(VIDEO_SAFETY_TIMEOUT_MS, Math.ceil(v.duration * 1000) + 1500));
                      }
                    }}
                    onLoadedData={() => setVideoReady(true)}
                    onCanPlay={(e) => {
                      setVideoReady(true);
                      const v = e.currentTarget;
                      const shouldMuteNow = Boolean(
                        !shouldUseNativeVideoAudio || isAppMuted || gift.soundEnabled === false
                      );
                      const rawVol = typeof gift.volume === 'number' ? gift.volume : 0.85;
                      const clampedVol = Math.max(0, Math.min(1, rawVol));
                      v.volume = voiceSafeAudio ? Math.min(clampedVol, 0.72) : clampedVol;
                      v.muted = shouldMuteNow;
                      if (v.paused && !isFadingOut) {
                        void v.play().catch(() => {
                          v.muted = true;
                          void v.play().catch(() => {});
                        });
                      }
                    }}
                    onPlaying={() => {
                      setVideoReady(true);
                      const eventId = currentEvent.id;
                      if (notifiedPlayingIdRef.current !== eventId) {
                        notifiedPlayingIdRef.current = eventId;
                        onPlaybackStateChangeRef.current?.(true);
                      }
                      // If this custom video file genuinely contains 0 embedded audio tracks,
                      // detect it cleanly after 450ms and fall back to synthesized soundscape + muted video.
                      if (shouldUseNativeVideoAudio && !isAppMuted && gift.soundEnabled !== false) {
                        if (audioProbeTimerRef.current) clearTimeout(audioProbeTimerRef.current);
                        audioProbeTimerRef.current = setTimeout(() => {
                          const liveEl = videoRef.current as (HTMLVideoElement & {
                            mozHasAudio?: boolean;
                            webkitAudioDecodedByteCount?: number;
                            audioTracks?: { length: number };
                          }) | null;
                          if (!liveEl || liveEl.paused || liveEl.ended) return;
                          if (activeEventRef.current?.id !== eventId && previewEventRef.current?.id !== eventId) {
                            return;
                          }
                          const hasTrackList = Boolean(liveEl.audioTracks && liveEl.audioTracks.length > 0);
                          const mozNoAudio = liveEl.mozHasAudio === false;
                          const webkitNoAudio =
                            typeof liveEl.webkitAudioDecodedByteCount === 'number' &&
                            liveEl.webkitAudioDecodedByteCount === 0 &&
                            liveEl.currentTime > 0.35;
                          if (!hasTrackList && (mozNoAudio || webkitNoAudio)) {
                            liveEl.muted = true;
                            setDetectedSilentVideoId(eventId);
                          }
                        }, 450);
                      }
                    }}
                    onTimeUpdate={(e) => {
                      if (previewEvent) return;
                      // Only fade out on the FINAL replay pass — keep full vivid opacity between back-to-back repeats
                      if (playIndexRef.current < totalPlaysRef.current) return;
                      const v = e.currentTarget;
                      if (
                        Number.isFinite(v.duration) &&
                        v.duration > 1 &&
                        v.duration - v.currentTime <= 0.35 &&
                        !isFadingOut
                      ) {
                        setIsFadingOut(true);
                      }
                    }}
                    onEnded={() => {
                      if (!previewEvent) {
                        completeCurrentEvent(currentEvent.id);
                      }
                    }}
                    onError={(e) => {
                      // Ignore synthetic error events from detached / cleared <video> elements
                      const el = e.currentTarget;
                      if (!el.getAttribute('src')) return;
                      const activeId = currentEvent.id;
                      const code = el.error?.code;
                      const errDesc =
                        code === 2
                          ? 'Network error loading video'
                          : code === 3
                            ? 'Video decode error'
                            : code === 4
                              ? 'Format/codec unsupported or file not found (404)'
                              : el.error?.message || 'Video playback error';
                      // 1. Try production API media fallback URL if local container lacks /api/gift-media file
                      if (rawVideoSrc && !fallbackTriedRef.current.has('fallback_url')) {
                        fallbackTriedRef.current.add('fallback_url');
                        const fallbackUrl = getGiftMediaFallbackUrl(rawVideoSrc);
                        if (fallbackUrl && fallbackUrl !== effectiveVideoSrc) {
                          setLockedVideoSrc(fallbackUrl);
                          setRetryCount((c) => c + 1);
                          return;
                        }
                      }
                      // 2. Try strict blob fetch (with automatic HTTP / Firestore fallback & magic-byte MIME sniffing)
                      if (rawVideoSrc && !fallbackTriedRef.current.has('blob_fetch')) {
                        fallbackTriedRef.current.add('blob_fetch');
                        resolveGiftMediaToBlobUrl(rawVideoSrc, 'high')
                          .then((blobUrl) => {
                            if (activeEventRef.current?.id === activeId || previewEventRef.current?.id === activeId) {
                              if (blobUrl && blobUrl !== effectiveVideoSrc) {
                                setLockedVideoSrc(blobUrl);
                                setRetryCount((c) => c + 1);
                              } else {
                                setMediaErrorDetail(errDesc);
                                setMediaFailed(true);
                              }
                            }
                          })
                          .catch((fetchErr: any) => {
                            if (activeEventRef.current?.id === activeId || previewEventRef.current?.id === activeId) {
                              setMediaErrorDetail(fetchErr?.message || errDesc);
                              setMediaFailed(true);
                            }
                          });
                        return;
                      }
                      setMediaErrorDetail(errDesc);
                      setMediaFailed(true);
                    }}
                    className={
                      isWideViewport
                        ? 'h-full w-full object-cover will-change-transform'
                        : 'w-full h-full object-cover will-change-transform'
                    }
                  />
                ) : null}
              </div>
            </div>
          ) : !configuredAnimatedMedia ? (
            /* Standard visual celebration for emoji-only gifts without video/SVGA animation */
            <div
              className={`absolute inset-0 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] transition-opacity duration-300 ${
                isFadingOut ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <div className="flex flex-col items-center animate-bounce">
                {resolvedThumbUrl ? (
                  <img
                    src={resolvedThumbUrl}
                    alt={gift.name}
                    className="w-28 h-28 rounded-2xl object-cover shadow-2xl border border-white/25 mb-3"
                  />
                ) : (
                  <span className="text-7xl sm:text-8xl filter drop-shadow-[0_0_32px_rgba(243,40,213,0.9)] mb-3">
                    {gift.icon}
                  </span>
                )}
              </div>
            </div>
          ) : previewEvent && mediaFailed ? (
            /* Admin preview diagnostic notice only — never show a bouncing PNG thumbnail for animated gifts */
            <div className="absolute inset-0 flex items-center justify-center bg-black/45 p-6">
              <div className="px-4 py-3 rounded-2xl bg-[#1A0B2E]/95 border border-rose-400/40 text-center max-w-xs shadow-2xl">
                <p className="text-xs font-black text-rose-300">Animation video file unavailable</p>
                <p className="text-[11px] text-[#C8B9E6] mt-1">
                  Please re-upload the WebM, MP4, or SVGA file in Admin and save to store it permanently in cloud storage.
                </p>
                {mediaErrorDetail && (
                  <p className="text-[10px] font-mono text-rose-200/80 mt-1.5 break-all">
                    {mediaErrorDetail}
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {/* LAYER 5: GIFT NAME, THUMBNAIL & SENDER -> RECEIVER BANNER (FLOATING CLEANLY ABOVE OVERLAY) */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 z-[45] w-[92%] max-w-sm transition-all duration-300 ${
              hasFullScreenMedia ? 'top-[calc(var(--safe-top,0px)+4.5rem)]' : 'bottom-[26%]'
            } ${isFadingOut ? 'opacity-0 -translate-y-2 scale-95' : 'opacity-100 translate-y-0 scale-100'}`}
          >
            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-[#120722]/85 backdrop-blur-xl border border-white/20 shadow-[0_12px_40px_rgba(0,0,0,0.55)]">
              {/* Gift PNG Thumbnail or Emoji Icon */}
              <div
                className={`w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-white/25 bg-gradient-to-br ${gift.imageColor} flex items-center justify-center shadow-lg`}
              >
                {resolvedThumbUrl ? (
                  <img
                    src={resolvedThumbUrl}
                    alt={gift.name}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-2xl">{gift.icon}</span>
                )}
              </div>

              {/* Sender -> Receiver & Gift Info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-white truncate max-w-[140px]">
                    {currentEvent.sender}
                  </span>
                  <span className="text-[10px] text-[#C8B9E6]">sent to</span>
                  <span className="text-xs font-bold text-[#FFC84A] truncate max-w-[120px]">
                    {currentEvent.recipientNames && currentEvent.recipientNames.length > 1
                      ? currentEvent.recipientNames[(playIndex - 1) % currentEvent.recipientNames.length]
                      : currentEvent.recipient}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <Sparkles className="w-3 h-3 text-[#F328D5] shrink-0" />
                  <span className="text-xs font-extrabold text-white truncate">
                    {gift.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#8B20FF] to-[#F328D5] text-[10px] font-black text-white font-mono tabular-nums">
                    x{currentEvent.quantity}
                  </span>
                  {!previewEvent && totalPlays > 1 && (
                    <span
                      key={`play-${playIndex}-${totalPlays}`}
                      className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#00F0FF] via-[#8B20FF] to-[#F328D5] text-white text-[10px] font-black font-mono tabular-nums shadow-[0_0_12px_rgba(0,240,255,0.6)]"
                    >
                      {playIndex}/{totalPlays}
                    </span>
                  )}
                  {typeof currentEvent.comboCount === 'number' && currentEvent.comboCount > 1 && (
                    <span
                      key={`combo-${currentEvent.comboCount}`}
                      className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#FFC84A] via-[#FF7A00] to-[#FA26A0] text-[#090611] text-[10px] font-black font-mono tabular-nums shadow-[0_0_14px_rgba(255,200,74,0.85)] animate-bounce"
                    >
                      COMBO ×{currentEvent.comboCount}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-[10px] font-bold text-[#FFC84A] font-mono">
                    🪙 {(gift.coins * currentEvent.quantity).toLocaleString()} Coins
                  </span>
                  <div className="flex items-center gap-1.5">
                    {hasFullScreenMedia && (
                      <span className="text-[#C8B9E6]">
                        {isAppMuted || gift.soundEnabled === false ? (
                          <VolumeX className="w-3 h-3" />
                        ) : (
                          <Volume2 className="w-3 h-3 text-emerald-400" />
                        )}
                      </span>
                    )}
                    {!previewEvent && queue.length > 0 && (
                      <span className="text-[10px] font-bold text-[#00F0FF] font-mono">
                        +{queue.length} queued
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
