import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Lock,
  Mail,
  MessageCircle,
  Send,
  Users,
  X,
} from 'lucide-react';
import type { ChatMessage, Conversation, UserProfile } from '../../types';
import type { PartyParticipantRecord } from '../../services/partyRoomService';
import { auth } from '../../firebase';
import {
  buildDirectChatId,
  markDirectChatRead,
  sendChatMessage,
  subscribeChatMessages,
} from '../../services/firestoreService';

interface PartyInboxDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  conversations: Conversation[];
  participants: PartyParticipantRecord[];
  initialTargetUser?: UserProfile | null;
}

function getInitial(name?: string): string {
  const clean = (name || 'U').trim();
  return clean ? clean.charAt(0).toUpperCase() : 'U';
}

export const PartyInboxDrawer: React.FC<PartyInboxDrawerProps> = ({
  isOpen,
  onClose,
  currentUser,
  conversations,
  participants,
  initialTargetUser = null,
}) => {
  const [activeTab, setActiveTab] = useState<'chats' | 'room'>('chats');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(initialTargetUser);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const threadScrollRef = useRef<HTMLDivElement | null>(null);

  const isSignedIn = Boolean(auth.currentUser && auth.currentUser.uid === currentUser.id);

  // Sync external target selection whenever drawer opens with a specific recipient
  useEffect(() => {
    if (isOpen) {
      if (initialTargetUser && initialTargetUser.id !== currentUser.id) {
        setSelectedUser(initialTargetUser);
      } else {
        setSelectedUser(null);
      }
      setSendError(null);
    }
  }, [isOpen, initialTargetUser, currentUser.id]);

  const activeChatId = useMemo(() => {
    if (!selectedUser) return null;
    return buildDirectChatId(currentUser.id, selectedUser.id);
  }, [currentUser.id, selectedUser]);

  // Subscribe to real Firestore direct chat messages for the selected recipient
  useEffect(() => {
    if (!isOpen || !activeChatId || !selectedUser || !isSignedIn) {
      setThreadMessages([]);
      return;
    }

    const unsub = subscribeChatMessages(activeChatId, (msgs) => {
      setThreadMessages(
        msgs.filter(
          (m) =>
            !m.deletedForEveryone &&
            !(Array.isArray(m.deletedForUsers) && m.deletedForUsers.includes(currentUser.id))
        )
      );
    });

    void markDirectChatRead(activeChatId, currentUser.id);

    return () => {
      unsub();
    };
  }, [isOpen, activeChatId, selectedUser, isSignedIn, currentUser.id]);

  // Auto-scroll private thread to latest message
  useEffect(() => {
    const el = threadScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [threadMessages.length, selectedUser?.id]);

  const roomPeers = useMemo(
    () => participants.filter((p) => p.user.id && p.user.id !== currentUser.id),
    [participants, currentUser.id]
  );

  const directConversations = useMemo(
    () => conversations.filter((c) => c.type !== 'group' && c.user.id !== currentUser.id),
    [conversations, currentUser.id]
  );

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean || !selectedUser || !activeChatId || sending) return;

    if (!isSignedIn) {
      setSendError('Sign in to your account to send private Inbox messages.');
      return;
    }

    setSending(true);
    setSendError(null);
    setDraftText('');

    try {
      const savedId = await sendChatMessage(activeChatId, {
        text: clean,
        senderId: currentUser.id,
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar || '',
        senderDisplayId: currentUser.displayId || `LP${currentUser.id.slice(0, 6).toUpperCase()}`,
        senderVip: currentUser.vipLevel || 0,
        recipientId: selectedUser.id,
        recipientName: selectedUser.name,
        recipientAvatar: selectedUser.avatar || '',
        recipientDisplayId:
          selectedUser.displayId || `LP${selectedUser.id.slice(0, 6).toUpperCase()}`,
        type: 'text',
      });
      if (!savedId) {
        setSendError('Could not deliver message. Please try again.');
        setDraftText(clean);
      }
    } catch {
      setSendError('Could not deliver message. Please try again.');
      setDraftText(clean);
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={onClose}
      data-testid="party-inbox-backdrop"
    >
      <div
        data-testid="party-inbox-drawer"
        className="w-full max-w-md h-[78dvh] max-h-[640px] bg-[#160A2D]/95 backdrop-blur-xl border-t sm:border border-purple-300/25 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-10 h-1 rounded-full bg-purple-200/25" />
        </div>

        {/* Header */}
        <div className="px-4 py-3 border-b border-purple-300/15 flex items-center justify-between gap-2 shrink-0">
          {selectedUser ? (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedUser(null);
                  setSendError(null);
                }}
                data-testid="party-inbox-back-btn"
                aria-label="Back to Inbox"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-white shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div className="w-9 h-9 rounded-full overflow-hidden bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-xs font-black shrink-0 ring-1 ring-purple-300/40">
                {selectedUser.avatar ? (
                  <img
                    src={selectedUser.avatar}
                    alt={selectedUser.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitial(selectedUser.name)
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-white truncate">{selectedUser.name}</p>
                <p className="text-[10px] text-emerald-300/90 flex items-center gap-1 truncate">
                  <Lock className="w-2.5 h-2.5 shrink-0" />
                  <span>Private Inbox · Hidden from room chat</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-white">Private Inbox</h2>
                <p className="text-[10px] text-purple-200/70">
                  Direct messages stay in Inbox, not in room comments
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            data-testid="party-inbox-close-btn"
            aria-label="Close Inbox"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-white/85 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* LIST VIEW: Inbox Conversations & People In Room */}
        {!selectedUser ? (
          <>
            <div className="px-4 pt-2.5 pb-2 border-b border-purple-300/15 flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="party-inbox-tab-chats"
                onClick={() => setActiveTab('chats')}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  activeTab === 'chats'
                    ? 'bg-[#8B20FF] text-white shadow'
                    : 'bg-white/[0.06] text-purple-200/80 hover:bg-white/[0.11]'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Inbox ({directConversations.length})</span>
              </button>
              <button
                type="button"
                data-testid="party-inbox-tab-room"
                onClick={() => setActiveTab('room')}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  activeTab === 'room'
                    ? 'bg-[#8B20FF] text-white shadow'
                    : 'bg-white/[0.06] text-purple-200/80 hover:bg-white/[0.11]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>In Room ({roomPeers.length})</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {!isSignedIn && (
                <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-xs text-amber-100">
                  Sign in with your Lenzo Party account to send and sync private Inbox messages.
                </div>
              )}

              {activeTab === 'chats' ? (
                directConversations.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <Mail className="w-8 h-8 text-purple-300/45 mx-auto" />
                    <p className="text-xs font-bold text-white/85">No Inbox chats yet</p>
                    <p className="text-[11px] text-purple-200/65 max-w-[240px] mx-auto">
                      Switch to &ldquo;In Room&rdquo; to message anyone currently in this Party Room privately.
                    </p>
                    {roomPeers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('room')}
                        className="mt-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-xs font-bold text-white"
                      >
                        Message Someone in Room
                      </button>
                    )}
                  </div>
                ) : (
                  directConversations.map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedUser(conv.user)}
                      className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.10] border border-purple-300/15 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-xs font-black shrink-0">
                          {conv.user.avatar ? (
                            <img
                              src={conv.user.avatar}
                              alt={conv.user.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitial(conv.user.name)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-white truncate">{conv.user.name}</p>
                            <span className="text-[10px] text-purple-200/55 shrink-0 tabular-nums">
                              {conv.timestamp}
                            </span>
                          </div>
                          <p className="text-[11px] text-purple-200/75 truncate mt-0.5">
                            {conv.lastMessage}
                          </p>
                        </div>
                      </div>
                      {conv.unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FA26A0] text-[10px] font-black text-white flex items-center justify-center shrink-0 tabular-nums">
                          {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                        </span>
                      )}
                    </button>
                  ))
                )
              ) : roomPeers.length === 0 ? (
                <p className="text-xs text-purple-200/65 text-center py-10">
                  No other participants in this Party Room right now.
                </p>
              ) : (
                roomPeers.map((p) => (
                  <div
                    key={p.user.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/[0.05] border border-purple-300/15"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-xs font-black shrink-0">
                        {p.user.avatar ? (
                          <img
                            src={p.user.avatar}
                            alt={p.user.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          getInitial(p.user.name)
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">{p.user.name}</p>
                        <p className="text-[10px] text-purple-200/70">
                          {p.role === 'host'
                            ? 'Host'
                            : p.role === 'vip'
                            ? 'VIP Speaker'
                            : p.role === 'guest' && p.seatIndex !== null
                            ? `Seat #${p.seatIndex + 1}`
                            : 'Listener'}
                          {typeof p.user.level === 'number' ? ` · LV.${p.user.level}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`party-inbox-dm-${p.user.id}`}
                      onClick={() => setSelectedUser(p.user)}
                      className="min-h-[36px] px-3 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] text-white text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Inbox</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          /* DIRECT THREAD VIEW */
          <>
            <div
              ref={threadScrollRef}
              data-testid="party-inbox-thread"
              className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5"
            >
              {!isSignedIn ? (
                <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-xs text-amber-100 text-center">
                  Sign in with your account to send and read private Inbox messages with{' '}
                  <strong>{selectedUser.name}</strong>.
                </div>
              ) : threadMessages.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-xs font-bold text-white/85">
                    Start a private Inbox chat with {selectedUser.name}
                  </p>
                  <p className="text-[11px] text-purple-200/65">
                    Messages sent here go straight to Inbox and never appear in the Party Room chat.
                  </p>
                </div>
              ) : (
                threadMessages.map((msg) => {
                  const isMine = msg.senderId === currentUser.id;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-snug break-words ${
                          isMine
                            ? 'bg-gradient-to-br from-[#8B20FF] to-[#C026D3] text-white rounded-br-sm'
                            : 'bg-white/[0.10] border border-purple-300/20 text-white/95 rounded-bl-sm'
                        }`}
                      >
                        <p>{msg.text}</p>
                        <p
                          className={`text-[9px] mt-1 tabular-nums ${
                            isMine ? 'text-white/70 text-right' : 'text-purple-200/60'
                          }`}
                        >
                          {msg.timestamp}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {sendError && (
              <div className="px-4 py-1.5 bg-rose-500/20 border-t border-rose-400/30 text-[11px] text-rose-100">
                {sendError}
              </div>
            )}

            {/* Direct Message Input with Send Arrow directly attached */}
            <form
              onSubmit={handleSendDirectMessage}
              className="p-3 border-t border-purple-300/15 bg-[#120726]/90 shrink-0"
            >
              <div className="flex items-center rounded-2xl bg-white/[0.08] border border-purple-300/25 focus-within:border-purple-300/60 transition-colors pl-3.5 pr-1 py-1 gap-1">
                <input
                  type="text"
                  maxLength={1000}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={`Message ${selectedUser.name} in Inbox...`}
                  data-testid="party-inbox-input"
                  className="flex-1 min-w-0 h-9 bg-transparent text-xs text-white placeholder:text-purple-200/50 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draftText.trim() || sending}
                  data-testid="party-inbox-send-btn"
                  aria-label="Send Inbox Message"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-opacity"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
