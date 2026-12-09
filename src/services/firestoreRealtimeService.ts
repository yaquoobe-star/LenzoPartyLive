import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ChatMessage, GiftItem, LiveViewerInfo, UserProfile } from '../types';

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function isValidFirestoreId(id: string | undefined | null): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && VALID_ID_REGEX.test(id);
}

export interface FirestoreRtcSignalPayload {
  type?: 'offer' | 'answer';
  sdp?: RTCSessionDescriptionInit | null;
  ice?: RTCIceCandidateInit[];
  sessionId?: string;
  updatedAt?: number;
}

export interface FirestoreLiveViewerDoc {
  userId: string;
  name?: string;
  username?: string;
  avatar?: string;
  level?: number;
  vipLevel?: number;
  isVIP?: boolean;
  isHost?: boolean;
  joinedAt?: number;
  lastSeen?: number;
  // WebRTC Viewer -> Host signaling fields
  rtcSessionId?: string;
  rtcReadyAt?: number;
  rtcAnswer?: RTCSessionDescriptionInit | null;
  rtcAnswerSessionId?: string;
  rtcViewerIce?: RTCIceCandidateInit[];
  // WebRTC Host -> Viewer signaling fields
  rtcOffer?: RTCSessionDescriptionInit | null;
  rtcOfferSessionId?: string;
  rtcHostIce?: RTCIceCandidateInit[];
  rtcHostUpdatedAt?: number;
  rtcHostCameraOn?: boolean;
}

export interface FirestoreRoomParticipantDoc {
  userId: string;
  name?: string;
  username?: string;
  avatar?: string;
  level?: number;
  vipLevel?: number;
  superVipLevel?: number;
  isVIP?: boolean;
  isSuperVIP?: boolean;
  isHost?: boolean;
  isSpeaker?: boolean;
  joinedAt?: number;
  lastSeen?: number;
  // Map of targetPeerId -> outbound WebRTC signaling envelope written by this participant
  rtcSignals?: Record<string, FirestoreRtcSignalPayload>;
}

const ACTIVE_PRESENCE_TTL_MS = 90000; // 90 seconds stale cutoff (safe against mobile WebView timer throttling)

function mapViewerInfo(raw: any, fallbackId: string): LiveViewerInfo {
  const now = Date.now();
  return {
    userId: String(raw?.userId || fallbackId),
    name: String(raw?.name || 'User'),
    username: String(raw?.username || ''),
    avatar: String(raw?.avatar || ''),
    level: typeof raw?.level === 'number' ? raw.level : 0,
    vipLevel: typeof raw?.vipLevel === 'number' ? raw.vipLevel : 0,
    superVipLevel: typeof raw?.superVipLevel === 'number' ? raw.superVipLevel : 0,
    isVIP: Boolean(raw?.isVIP || (typeof raw?.vipLevel === 'number' && raw.vipLevel > 0)),
    isSuperVIP: Boolean(raw?.isSuperVIP || (typeof raw?.superVipLevel === 'number' && raw.superVipLevel > 0)),
    isHost: Boolean(raw?.isHost),
    joinedAt: typeof raw?.joinedAt === 'number' ? raw.joinedAt : now,
    lastSeen: typeof raw?.lastSeen === 'number' ? raw.lastSeen : now,
  };
}

// ============================================================================
// 1. LIVE STREAMING: PRESENCE, COMMENTS & WEBRTC SIGNALING OVER FIRESTORE
// ============================================================================

export async function joinFirestoreLiveViewer(
  streamId: string,
  user: UserProfile,
  isHost = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidFirestoreId(streamId) || !isValidFirestoreId(uid)) return;
  try {
    const now = Date.now();
    await setDoc(
      doc(db, 'live_streams', streamId, 'viewers', uid),
      {
        userId: uid,
        name: user.name || 'Viewer',
        username: user.username || '',
        avatar: user.avatar || '',
        level: typeof user.level === 'number' ? user.level : 0,
        vipLevel: user.vipLevel || 0,
        isVIP: Boolean(user.isVIP),
        isHost: Boolean(isHost),
        joinedAt: now,
        lastSeen: now,
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('[Firestore Live] joinViewer notice:', err);
  }
}

export async function heartbeatFirestoreLiveViewer(
  streamId: string,
  user: UserProfile,
  isHost = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidFirestoreId(streamId) || !isValidFirestoreId(uid)) return;
  try {
    await setDoc(
      doc(db, 'live_streams', streamId, 'viewers', uid),
      {
        userId: uid,
        name: user.name || 'Viewer',
        avatar: user.avatar || '',
        isHost: Boolean(isHost),
        lastSeen: Date.now(),
      },
      { merge: true }
    );
  } catch {
    // Ignore transient heartbeat errors (e.g., stream just ended)
  }
}

export async function leaveFirestoreLiveViewer(streamId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidFirestoreId(streamId) || !isValidFirestoreId(uid)) return;
  try {
    await deleteDoc(doc(db, 'live_streams', streamId, 'viewers', uid));
  } catch {
    // Ignore if already deleted
  }
}

export async function updateFirestoreLiveViewerCount(
  streamId: string,
  count: number
): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(streamId)) return;
  try {
    const safeCount = Math.max(0, Math.floor(count));
    await updateDoc(doc(db, 'live_streams', streamId), {
      numericViewers: safeCount,
      viewerCount: String(safeCount),
      viewersCount: safeCount,
    });
  } catch {
    // Stream doc may have been deleted
  }
}

export async function syncFirestoreLiveStreamLifecycle(
  streamId: string,
  patch: {
    numericViewers?: number;
    hostPresent?: boolean;
    hostLastSeen?: number;
    updatedAt?: number;
    status?: 'active' | 'empty' | 'closed';
    emptySince?: number | null;
    closesAt?: number | null;
  }
): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(streamId)) return;
  try {
    const payload: Record<string, any> = {};
    if (typeof patch.numericViewers === 'number') {
      const safe = Math.max(0, Math.floor(patch.numericViewers));
      payload.numericViewers = safe;
      payload.viewerCount = String(safe);
      payload.viewersCount = safe;
    }
    if (typeof patch.hostPresent === 'boolean') {
      payload.hostPresent = patch.hostPresent;
    }
    if (typeof patch.hostLastSeen === 'number') {
      payload.hostLastSeen = patch.hostLastSeen;
    }
    if (typeof patch.updatedAt === 'number') {
      payload.updatedAt = patch.updatedAt;
    }
    if (patch.status) {
      payload.status = patch.status;
    }
    if (patch.emptySince !== undefined) {
      payload.emptySince = patch.emptySince;
    }
    if (patch.closesAt !== undefined) {
      payload.closesAt = patch.closesAt;
    }
    if (Object.keys(payload).length === 0) return;
    await updateDoc(doc(db, 'live_streams', streamId), payload);
  } catch {
    // Non-fatal if stream doc was deleted
  }
}

export async function updateFirestoreLiveLikes(
  streamId: string,
  likesCount: number
): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(streamId)) return;
  try {
    await updateDoc(doc(db, 'live_streams', streamId), {
      likesCount: Math.max(0, Math.floor(likesCount)),
    });
  } catch {
    // ignore
  }
}

export function subscribeFirestoreLiveViewers(
  streamId: string,
  onUpdate: (viewers: LiveViewerInfo[], rawDocs: Map<string, FirestoreLiveViewerDoc>) => void
): () => void {
  if (!auth.currentUser || !isValidFirestoreId(streamId)) {
    return () => {};
  }

  return onSnapshot(
    collection(db, 'live_streams', streamId, 'viewers'),
    (snap) => {
      const now = Date.now();
      const viewers: LiveViewerInfo[] = [];
      const rawDocs = new Map<string, FirestoreLiveViewerDoc>();

      snap.docs.forEach((docSnap) => {
        const data = docSnap.data() as FirestoreLiveViewerDoc;
        const lastSeen = typeof data.lastSeen === 'number' ? data.lastSeen : data.joinedAt || now;
        if (now - lastSeen > ACTIVE_PRESENCE_TTL_MS) {
          return;
        }
        rawDocs.set(docSnap.id, { ...data, userId: String(data.userId || docSnap.id) });
        if (!data.isHost) {
          viewers.push(mapViewerInfo(data, docSnap.id));
        }
      });

      viewers.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
      onUpdate(viewers, rawDocs);
    },
    (err) => {
      console.warn('[Firestore Live] Viewers subscription notice:', err?.message || err);
    }
  );
}

export function subscribeFirestoreLiveViewerDoc(
  streamId: string,
  viewerId: string,
  onData: (data: FirestoreLiveViewerDoc | null) => void
): () => void {
  if (!auth.currentUser || !isValidFirestoreId(streamId) || !isValidFirestoreId(viewerId)) {
    return () => {};
  }

  return onSnapshot(
    doc(db, 'live_streams', streamId, 'viewers', viewerId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as FirestoreLiveViewerDoc);
    },
    (err) => {
      console.warn('[Firestore Live] Viewer doc subscription notice:', err?.message || err);
    }
  );
}

export async function writeFirestoreLiveViewerSignal(
  streamId: string,
  viewerUser: Partial<UserProfile> | null,
  patch: Partial<FirestoreLiveViewerDoc>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidFirestoreId(streamId) || !isValidFirestoreId(uid)) return;
  try {
    const payload: Record<string, any> = {
      userId: uid,
      isHost: false,
      lastSeen: Date.now(),
      ...patch,
    };
    if (viewerUser?.name) payload.name = viewerUser.name;
    if (viewerUser?.username) payload.username = viewerUser.username;
    if (viewerUser?.avatar) payload.avatar = viewerUser.avatar;
    if (typeof viewerUser?.level === 'number') payload.level = viewerUser.level;
    if (typeof viewerUser?.vipLevel === 'number') payload.vipLevel = viewerUser.vipLevel;
    if (typeof viewerUser?.isVIP === 'boolean') payload.isVIP = viewerUser.isVIP;

    await setDoc(doc(db, 'live_streams', streamId, 'viewers', uid), payload, { merge: true });
  } catch (err) {
    console.warn('[Firestore Live] writeViewerSignal notice:', err);
  }
}

export async function writeFirestoreLiveHostSignal(
  streamId: string,
  viewerId: string,
  patch: Partial<FirestoreLiveViewerDoc>
): Promise<void> {
  if (!auth.currentUser || !isValidFirestoreId(streamId) || !isValidFirestoreId(viewerId)) return;
  try {
    await setDoc(
      doc(db, 'live_streams', streamId, 'viewers', viewerId),
      {
        userId: viewerId,
        rtcHostUpdatedAt: Date.now(),
        ...patch,
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('[Firestore Live] writeHostSignal notice:', err);
  }
}

export async function sendFirestoreLiveComment(
  streamId: string,
  sender: UserProfile,
  text: string,
  isHost: boolean,
  customId?: string
): Promise<ChatMessage | null> {
  const uid = auth.currentUser?.uid;
  const trimmed = text.trim().slice(0, 500);
  if (!uid || !trimmed || !isValidFirestoreId(streamId)) return null;

  const rawId = customId && isValidFirestoreId(customId)
    ? customId
    : `cm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const now = Date.now();
  const msg: ChatMessage = {
    id: rawId,
    senderId: uid,
    senderName: sender.name || 'User',
    senderAvatar: sender.avatar || '',
    senderLevel: typeof sender.level === 'number' ? sender.level : 0,
    senderVip: typeof sender.vipLevel === 'number' ? sender.vipLevel : 0,
    senderSuperVip: typeof sender.superVipLevel === 'number' ? sender.superVipLevel : 0,
    senderIsVip: Boolean(sender.isVIP || (sender.vipLevel || 0) > 0),
    text: trimmed,
    timestamp: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    isHost,
  };

  try {
    await setDoc(doc(db, 'live_streams', streamId, 'comments', rawId), {
      ...msg,
      userId: uid,
      createdAt: now,
    });
    return msg;
  } catch (err) {
    console.warn('[Firestore Live] sendComment notice:', err);
    return null;
  }
}

export async function sendFirestoreLiveGiftEvent(
  streamId: string,
  sender: UserProfile,
  recipient: UserProfile,
  gift: GiftItem,
  quantity: number,
  eventId: string,
  isHost: boolean
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidFirestoreId(streamId)) return false;

  const cleanId = isValidFirestoreId(eventId)
    ? eventId
    : `gift_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const qty = Math.max(1, Math.floor(quantity || 1));
  const now = Date.now();
  const recipientName = recipient?.name || 'Host';
  const text = `sent ${qty}x ${gift.name} to ${recipientName}`.slice(0, 500);

  try {
    await setDoc(doc(db, 'live_streams', streamId, 'comments', cleanId), {
      id: cleanId,
      userId: uid,
      senderId: uid,
      senderName: sender.name || 'User',
      senderAvatar: sender.avatar || '',
      senderLevel: typeof sender.level === 'number' ? sender.level : 0,
      senderVip: typeof sender.vipLevel === 'number' ? sender.vipLevel : 0,
      senderSuperVip: typeof sender.superVipLevel === 'number' ? sender.superVipLevel : 0,
      senderIsVip: Boolean(sender.isVIP || (sender.vipLevel || 0) > 0),
      text,
      timestamp: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isHost: Boolean(isHost),
      createdAt: now,
      gift: {
        id: gift.id,
        eventId: cleanId,
        name: gift.name,
        icon: gift.icon || '🎁',
        coins: gift.coins,
        ...(typeof gift.levelValue === 'number' ? { levelValue: gift.levelValue } : {}),
        quantity: qty,
        recipientId: recipient?.id || '',
        recipientName,
        ...(gift.thumbnailUrl && gift.thumbnailUrl.length <= 4000
          ? { thumbnailUrl: gift.thumbnailUrl }
          : {}),
        ...(gift.videoUrl ? { videoUrl: gift.videoUrl } : {}),
        ...(gift.svgaUrl ? { svgaUrl: gift.svgaUrl } : {}),
        ...(gift.animationFormat ? { animationFormat: gift.animationFormat } : {}),
      },
    });
    return true;
  } catch (err) {
    console.warn('[Firestore Live] sendGiftEvent notice:', err);
    return false;
  }
}

export function subscribeFirestoreLiveComments(
  streamId: string,
  onUpdate: (messages: ChatMessage[]) => void
): () => void {
  if (!auth.currentUser || !isValidFirestoreId(streamId)) {
    return () => {};
  }

  return onSnapshot(
    collection(db, 'live_streams', streamId, 'comments'),
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          const rawGift = data.gift && typeof data.gift === 'object' ? data.gift : null;
          const mappedGift = rawGift
            ? {
                ...(rawGift.id ? { id: String(rawGift.id) } : {}),
                ...(rawGift.eventId ? { eventId: String(rawGift.eventId) } : {}),
                name: String(rawGift.name || 'Gift'),
                icon: String(rawGift.icon || '🎁'),
                ...(typeof rawGift.coins === 'number' ? { coins: rawGift.coins } : {}),
                ...(typeof rawGift.levelValue === 'number' ? { levelValue: rawGift.levelValue } : {}),
                quantity: Math.max(1, Number(rawGift.quantity || 1)),
                ...(rawGift.recipientId ? { recipientId: String(rawGift.recipientId) } : {}),
                ...(rawGift.recipientName ? { recipientName: String(rawGift.recipientName) } : {}),
                ...(rawGift.thumbnailUrl ? { thumbnailUrl: String(rawGift.thumbnailUrl) } : {}),
                ...(rawGift.videoUrl ? { videoUrl: String(rawGift.videoUrl) } : {}),
                ...(rawGift.svgaUrl ? { svgaUrl: String(rawGift.svgaUrl) } : {}),
                ...(rawGift.animationFormat ? { animationFormat: rawGift.animationFormat } : {}),
              }
            : undefined;
          return {
            createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
            msg: {
              id: d.id,
              senderId: String(data.senderId || data.userId || ''),
              senderName: String(data.senderName || 'User'),
              senderAvatar: String(data.senderAvatar || ''),
              text: String(data.text || ''),
              timestamp: String(data.timestamp || 'Now'),
              createdAtMillis: typeof data.createdAt === 'number' ? data.createdAt : 0,
              isHost: Boolean(data.isHost),
              senderLevel: typeof data.senderLevel === 'number' ? data.senderLevel : typeof data.level === 'number' ? data.level : 0,
              senderVip: typeof data.senderVip === 'number' ? data.senderVip : typeof data.vipLevel === 'number' ? data.vipLevel : 0,
              senderSuperVip: typeof data.senderSuperVip === 'number' ? data.senderSuperVip : typeof data.superVipLevel === 'number' ? data.superVipLevel : 0,
              senderIsVip: Boolean(data.senderIsVip || data.isVIP || (typeof data.senderVip === 'number' && data.senderVip > 0)),
              isSystem: Boolean(data.isSystem),
              ...(mappedGift ? { gift: mappedGift } : {}),
            } as ChatMessage,
          };
        })
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(-80)
        .map((x) => x.msg);

      onUpdate(items);
    },
    (err) => {
      console.warn('[Firestore Live] Comments subscription notice:', err?.message || err);
    }
  );
}

export function subscribeFirestoreLiveStreamDoc(
  streamId: string,
  onStatus: (exists: boolean, data: any | null) => void
): () => void {
  if (!auth.currentUser || !isValidFirestoreId(streamId)) {
    return () => {};
  }
  return onSnapshot(
    doc(db, 'live_streams', streamId),
    (snap) => {
      onStatus(snap.exists(), snap.exists() ? snap.data() : null);
    },
    () => {}
  );
}

// Party Room Firestore realtime services removed.
