import { 
  UserProfile, 
  GiftItem, 
  PKMatchSession, 
  PKMatchInvitation, 
  PKMatchHistoryItem, 
  PKGiftEvent,
} from '../types';
import { apiFetch, getWsUrl } from './apiConfig';

type PKEventCallback = (event: string, payload: any) => void;

class PKService {
  private socket: WebSocket | null = null;
  private currentUserId: string | null = null;
  private currentMatchId: string | null = null;
  private listeners: Set<PKEventCallback> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isConnecting: boolean = false;
  private reconnectAttempts: number = 0;
  private readonly maxReconnectAttempts: number = 10;
  private hasConnectedOnce: boolean = false;

  constructor() {
    this.initWebSocket();
    this.installNetworkRecoveryListeners();
  }

  private installNetworkRecoveryListeners() {
    if (typeof window === 'undefined') return;
    const recover = () => {
      if (
        this.socket &&
        (this.socket.readyState === WebSocket.OPEN ||
          this.socket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.reconnectAttempts = 0;
      if (!this.isConnecting) {
        this.initWebSocket();
      }
    };
    window.addEventListener('online', recover);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          recover();
        }
      });
    }
  }

  private safeSocketSend(socket: WebSocket | null, serialized: string): boolean {
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(serialized);
      return true;
    } catch {
      return false;
    }
  }

  public setCurrentUser(userId: string) {
    this.currentUserId = userId;
    this.safeSocketSend(this.socket, JSON.stringify({ type: 'auth', userId }));
  }

  public subscribeToMatch(matchId: string) {
    this.currentMatchId = matchId;
    this.safeSocketSend(this.socket, JSON.stringify({ type: 'subscribe_match', matchId }));
  }

  public unsubscribeFromMatch() {
    this.currentMatchId = null;
    this.safeSocketSend(this.socket, JSON.stringify({ type: 'unsubscribe_match' }));
  }

  public addEventListener(cb: PKEventCallback): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(event: string, payload: any) {
    this.listeners.forEach((cb) => {
      try {
        cb(event, payload);
      } catch (err) {
        console.error('PK event listener error:', err);
      }
    });
  }

  private initWebSocket() {
    if (typeof window === 'undefined' || this.isConnecting) return;
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (this.socket) {
      const prevSocket = this.socket;
      this.socket = null;
      try {
        prevSocket.onopen = null;
        prevSocket.onmessage = null;
        prevSocket.onclose = null;
        prevSocket.onerror = null;
        if (prevSocket.readyState < WebSocket.CLOSING) {
          prevSocket.close();
        }
      } catch {
        // ignore
      }
    }

    this.isConnecting = true;

    try {
      const wsUrl = getWsUrl('/ws/pk');
      const socket = new WebSocket(wsUrl);
      this.socket = socket;

      socket.onopen = () => {
        if (this.socket !== socket) {
          try {
            socket.close();
          } catch {
            // ignore
          }
          return;
        }
        const wasReconnect = this.hasConnectedOnce;
        this.hasConnectedOnce = true;
        this.isConnecting = false;
        this.reconnectAttempts = 0;

        if (socket.readyState !== WebSocket.OPEN) return;

        if (this.currentUserId) {
          this.safeSocketSend(socket, JSON.stringify({ type: 'auth', userId: this.currentUserId }));
        }
        if (this.currentMatchId) {
          this.safeSocketSend(
            socket,
            JSON.stringify({ type: 'subscribe_match', matchId: this.currentMatchId })
          );
        }
        if (wasReconnect && this.currentMatchId) {
          this.notify('pk:reconnected', { matchId: this.currentMatchId, reconnectedAt: Date.now() });
        }
      };

      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        try {
          const data = JSON.parse(event.data);
          if (data && data.event) {
            this.notify(data.event, data.payload);
          }
        } catch (e) {
          // ignore invalid json
        }
      };

      socket.onclose = () => {
        if (this.socket !== socket) return;
        this.isConnecting = false;
        this.socket = null;
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        if (this.socket !== socket) return;
        // Let onclose reset state and trigger reconnect cleanly without racing.
      };
    } catch (e) {
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.reconnectAttempts >= this.maxReconnectAttempts) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    const baseDelay = Math.min(45000, 2000 * Math.pow(1.8, this.reconnectAttempts));
    const jitter = Math.round(Math.random() * 600);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.initWebSocket();
    }, baseDelay + jitter);
  }

  // --- REST API Calls with graceful fallbacks ---

  public async fetchEligibleHosts(): Promise<any[]> {
    try {
      const res = await apiFetch('/api/pk/hosts');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        return Array.isArray(data.hosts) ? data.hosts : [];
      }
    } catch (err) {
      console.warn('Eligible PK hosts unavailable:', err);
    }

    return [];
  }

  public async sendPKInvite(
    fromHost: UserProfile, 
    toHost: any, 
    note?: string, 
    autoAccept: boolean = false
  ): Promise<{ invitation: PKMatchInvitation; session?: PKMatchSession }> {
    const res = await apiFetch('/api/pk/invite', {
      method: 'POST',
      body: JSON.stringify({ fromHost, toHost, note, autoAccept })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to send invite' }));
      throw new Error(err.error || 'Failed to send invite');
    }

    const data = await res.json();
    return { invitation: data.invitation, session: data.session };
  }

  public async respondPKInvite(inviteId: string, accept: boolean, responderId: string): Promise<{ success: boolean; session?: PKMatchSession }> {
    const res = await apiFetch('/api/pk/respond', {
      method: 'POST',
      body: JSON.stringify({ inviteId, accept, responderId })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to respond to invite' }));
      throw new Error(err.error || 'Failed to respond to invite');
    }

    return await res.json();
  }

  public async cancelPKInvite(inviteId: string, hostId: string): Promise<boolean> {
    const res = await apiFetch('/api/pk/cancel_invite', {
      method: 'POST',
      body: JSON.stringify({ inviteId, hostId })
    });
    return res.ok;
  }

  public async fetchMatchSession(matchId: string): Promise<{ session: PKMatchSession; serverTime: number }> {
    const res = await apiFetch(`/api/pk/session/${matchId}`);
    if (!res.ok) {
      throw new Error('Session not found');
    }
    return await res.json();
  }

  public async sendPKGift(
    matchId: string,
    sender: UserProfile,
    recipientId: string,
    gift: GiftItem,
    quantity: number = 1
  ): Promise<{ success: boolean; host1Score: number; host2Score: number; giftEvent: PKGiftEvent }> {
    const txId = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const res = await apiFetch('/api/pk/gift', {
      method: 'POST',
      body: JSON.stringify({
        matchId,
        sender,
        recipientId,
        gift,
        quantity,
        txId
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to drop gift in PK match' }));
      throw new Error(err.error || 'Failed to drop gift in PK match');
    }

    return await res.json();
  }

  public async sendPKLike(
    matchId: string,
    recipientId: string,
    count: number = 1,
    x?: number,
    y?: number
  ): Promise<void> {
    try {
      await apiFetch('/api/pk/like', {
        method: 'POST',
        body: JSON.stringify({ matchId, recipientId, count, x, y })
      });
    } catch (e) {
      // Likes are non-blocking fire-and-forget
    }
  }

  public async forfeitMatch(matchId: string, hostId: string, reason?: string): Promise<void> {
    await apiFetch('/api/pk/forfeit', {
      method: 'POST',
      body: JSON.stringify({ matchId, hostId, reason })
    });
  }

  public async fetchMatchHistory(userId: string): Promise<PKMatchHistoryItem[]> {
    try {
      const res = await apiFetch(`/api/pk/history/${userId}`);
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        if (data.history && data.history.length > 0) {
          // Sync to localStorage
          localStorage.setItem(`lenzo_pk_history_${userId}`, JSON.stringify(data.history));
          return data.history;
        }
      }
    } catch (e) {
      console.warn('Server history fetch error, reading local storage:', e);
    }

    // LocalStorage fallback
    const local = localStorage.getItem(`lenzo_pk_history_${userId}`);
    if (local) {
      try {
        return JSON.parse(local);
      } catch (err) {
        // ignore
      }
    }

    return [];
  }

  public saveMatchHistoryLocally(userId: string, item: PKMatchHistoryItem) {
    const key = `lenzo_pk_history_${userId}`;
    const local = localStorage.getItem(key);
    let list: PKMatchHistoryItem[] = [];
    if (local) {
      try {
        list = JSON.parse(local);
      } catch (e) {
        list = [];
      }
    }
    // Prevent duplicate matchId
    if (!list.some((h) => h.matchId === item.matchId)) {
      list = [item, ...list];
      localStorage.setItem(key, JSON.stringify(list));
    }
  }
}

export const pkService = new PKService();
