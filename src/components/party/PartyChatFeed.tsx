import React, { useRef, useState } from 'react';
import {
  AtSign,
  CornerUpLeft,
  Crown,
  LogIn,
  LogOut,
  Pencil,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { PartyChatMessage } from '../../services/partyRoomService';
import { ModBadge } from './PartyModerationModals';
import { StaffRoleTag } from '../common/StaffRoleTag';
import { LevelBadge } from '../common/LevelBadge';

interface PartyChatFeedProps {
  messages: PartyChatMessage[];
  announcement?: string;
  hostId: string;
  vipUserId?: string | null;
  currentUserId: string;
  moderatorIds: Set<string>;
  participantLevels?: Map<string, number>;
  canManage: boolean;
  isHost: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onReply: (message: PartyChatMessage) => void;
  onMentionUser: (userId: string, userName: string) => void;
  onStartEdit: (message: PartyChatMessage) => void;
  onDeleteMessage: (message: PartyChatMessage) => void;
  onClearHistory: () => void;
  onSelectUserFromMessage?: (message: PartyChatMessage) => void;
}

const READABLE_TEXT_SHADOW =
  '[text-shadow:0_1px_4px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.92)]';

function getInitial(name?: string): string {
  const clean = (name || 'U').trim();
  return clean ? clean.charAt(0).toUpperCase() : 'U';
}

function formatMessageTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderMessageTextWithMentions(text: string): React.ReactNode {
  const parts = text.split(/(@[A-Za-z0-9_\u0600-\u06FF.\-]+)/g);
  return parts.map((part, idx) =>
    part.startsWith('@') && part.length > 1 ? (
      <span
        key={idx}
        className={`text-cyan-300 font-extrabold ${READABLE_TEXT_SHADOW}`}
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

interface SwipeableChatItemProps {
  message: PartyChatMessage;
  resolvedLevel: number;
  isHostAuthor: boolean;
  isVipAuthor: boolean;
  isModAuthor: boolean;
  isMine: boolean;
  canDelete: boolean;
  isSelected: boolean;
  onToggleSelect: () => void;
  onReply: () => void;
  onMention: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTapAuthor?: () => void;
}

const SwipeableChatItem: React.FC<SwipeableChatItemProps> = ({
  message,
  resolvedLevel,
  isHostAuthor,
  isVipAuthor,
  isModAuthor,
  isMine,
  canDelete,
  isSelected,
  onToggleSelect,
  onReply,
  onMention,
  onEdit,
  onDelete,
  onTapAuthor,
}) => {
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const [swipeX, setSwipeX] = useState(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartX.current = t.clientX;
    touchStartY.current = t.clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - touchStartX.current;
    const dy = Math.abs(t.clientY - touchStartY.current);
    if (dy > 28 && dx < 24) return;
    if (dx > 0) {
      setSwipeX(Math.min(72, dx * 0.72));
    }
  };

  const handleTouchEnd = () => {
    if (swipeX >= 42) {
      onReply();
    }
    setSwipeX(0);
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const timeLabel = formatMessageTime(message.timestamp);

  return (
    <div
      data-testid={`party-chat-msg-${message.id}`}
      className="relative group"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Swipe-to-Reply Reveal Indicator */}
      {swipeX > 10 && (
        <div
          className={`absolute left-0 top-1/2 -translate-y-1/2 flex items-center gap-1 text-cyan-300 text-[10px] font-bold pointer-events-none ${READABLE_TEXT_SHADOW}`}
          style={{ opacity: Math.min(1, swipeX / 42) }}
        >
          <CornerUpLeft className="w-3.5 h-3.5" />
          <span>Reply</span>
        </div>
      )}

      <div
        className="flex items-start gap-2 transition-transform duration-150"
        style={{ transform: swipeX > 0 ? `translateX(${swipeX}px)` : undefined }}
      >
        <button
          type="button"
          onClick={onTapAuthor}
          className="shrink-0 mt-0.5 rounded-full focus:outline-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
          title={`View ${message.userName}`}
        >
          {message.userAvatar ? (
            <img
              src={message.userAvatar}
              alt={message.userName}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-cover ring-1 ring-white/55"
            />
          ) : (
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#8B20FF] to-[#FA26A0] flex items-center justify-center text-[10px] font-bold text-white ring-1 ring-white/50">
              {getInitial(message.userName)}
            </div>
          )}
        </button>

        <div
          onClick={onToggleSelect}
          className={`min-w-0 flex-1 py-0.5 px-1 rounded-xl cursor-pointer transition-colors ${
            isSelected ? 'bg-black/25' : 'bg-transparent'
          }`}
        >
          {/* Quoted Reply Preview */}
          {message.replyTo && (
            <div
              data-testid={`party-chat-reply-quote-${message.id}`}
              className={`mb-0.5 pl-2 border-l-2 border-cyan-300 text-[10px] text-white/90 truncate ${READABLE_TEXT_SHADOW}`}
            >
              <span className="font-bold text-cyan-300">@{message.replyTo.userName}</span>:{' '}
              <span className="text-white/85">{message.replyTo.text}</span>
            </div>
          )}

          {/* Author Metadata Row */}
          <div className="flex items-center gap-1 flex-wrap">
            <LevelBadge level={resolvedLevel} size="xs" className="shrink-0" />
            {(message.vipLevel || 0) > 0 && (
              <span
                className={`inline-flex items-center gap-0.5 text-[9px] font-black text-amber-200 shrink-0 ${READABLE_TEXT_SHADOW}`}
              >
                <Crown className="w-2.5 h-2.5 fill-current" />
                VIP{message.vipLevel}
              </span>
            )}
            {isHostAuthor && (
              <span
                className={`text-[9px] font-black uppercase text-amber-300 shrink-0 ${READABLE_TEXT_SHADOW}`}
              >
                HOST
              </span>
            )}
            {isModAuthor && <ModBadge size="xs" />}
            <StaffRoleTag userId={message.userId} size="xs" />
            {isVipAuthor && (
              <span
                className={`text-[9px] font-extrabold uppercase text-fuchsia-300 shrink-0 ${READABLE_TEXT_SHADOW}`}
              >
                VIP SEAT
              </span>
            )}
            <span
              className={`font-extrabold text-amber-100 text-[11.5px] truncate max-w-[150px] ${READABLE_TEXT_SHADOW}`}
            >
              {message.userName}
            </span>
            {timeLabel && (
              <span
                className={`text-[9px] font-medium text-white/65 tabular-nums ml-auto shrink-0 ${READABLE_TEXT_SHADOW}`}
              >
                {timeLabel}
              </span>
            )}
          </div>

          {/* Comment Body */}
          <p
            className={`text-white text-[12.5px] font-medium mt-0.5 whitespace-pre-wrap break-words leading-snug ${READABLE_TEXT_SHADOW}`}
          >
            {renderMessageTextWithMentions(message.text)}
            {message.isEdited && (
              <span
                data-testid={`party-chat-edited-${message.id}`}
                className="ml-1.5 text-[9.5px] italic text-white/75"
              >
                (edited)
              </span>
            )}
          </p>

          {/* Compact Action Strip (Visible on tap or desktop hover) */}
          <div
            className={`mt-1 pt-1 flex items-center gap-1.5 flex-wrap ${
              isSelected ? 'flex' : 'hidden sm:group-hover:flex'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              data-testid={`chat-reply-btn-${message.id}`}
              onClick={onReply}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/45 hover:bg-black/65 text-[10px] font-bold text-cyan-200"
            >
              <CornerUpLeft className="w-2.5 h-2.5" />
              Reply
            </button>
            {!isMine && (
              <button
                type="button"
                data-testid={`chat-mention-btn-${message.id}`}
                onClick={onMention}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/45 hover:bg-black/65 text-[10px] font-bold text-purple-200"
              >
                <AtSign className="w-2.5 h-2.5" />
                Tag
              </button>
            )}
            {isMine && (
              <button
                type="button"
                data-testid={`chat-edit-btn-${message.id}`}
                onClick={onEdit}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-600/65 hover:bg-amber-600/85 text-[10px] font-bold text-white"
              >
                <Pencil className="w-2.5 h-2.5" />
                Edit
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                data-testid={`chat-delete-btn-${message.id}`}
                onClick={onDelete}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-600/65 hover:bg-rose-600/85 text-[10px] font-bold text-white"
              >
                <Trash2 className="w-2.5 h-2.5" />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const PartyChatFeed: React.FC<PartyChatFeedProps> = ({
  messages,
  announcement,
  hostId,
  vipUserId,
  currentUserId,
  moderatorIds,
  participantLevels,
  canManage,
  isHost,
  scrollRef,
  onReply,
  onMentionUser,
  onStartEdit,
  onDeleteMessage,
  onClearHistory,
  onSelectUserFromMessage,
}) => {
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);

  const resolveUserLevel = (userId?: string, msgLevel?: number): number => {
    const live = userId ? participantLevels?.get(userId) : undefined;
    const raw =
      typeof live === 'number' && Number.isFinite(live)
        ? Math.max(live, typeof msgLevel === 'number' && Number.isFinite(msgLevel) ? msgLevel : 0)
        : typeof msgLevel === 'number' && Number.isFinite(msgLevel)
          ? msgLevel
          : 0;
    return Math.max(0, Math.min(100, Math.floor(raw)));
  };

  return (
    <section
      aria-label="Room Chat"
      data-testid="party-chat-section"
      className="flex-1 min-h-[104px] flex flex-col bg-transparent overflow-hidden"
    >
      {/* Transparent Announcement / Chat Control Bar */}
      {(announcement || canManage) && (
        <div className="shrink-0 px-1.5 py-1 bg-transparent flex items-center justify-between gap-2">
          <div
            className={`min-w-0 flex-1 text-[11px] font-semibold text-white/95 truncate ${READABLE_TEXT_SHADOW}`}
          >
            {announcement
              ? `📢 ${announcement}`
              : '💬 Live Room Chat · Swipe right on any comment to reply'}
          </div>
          {canManage && (
            <button
              type="button"
              data-testid="party-clear-chat-btn"
              onClick={onClearHistory}
              title="Clear Chat History"
              className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/30 hover:bg-rose-600/50 text-[10px] font-bold text-rose-200 transition-colors ${READABLE_TEXT_SHADOW}`}
            >
              <Trash2 className="w-2.5 h-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      )}

      {/* Fully Transparent Scrollable Messages & Activity Feed */}
      <div
        ref={scrollRef}
        data-testid="party-chat-feed"
        className="flex-1 overflow-y-auto px-1.5 py-1 space-y-1.5 text-xs bg-transparent"
      >
        {messages.map((m) => {
          const timeLabel = formatMessageTime(m.timestamp);

          if (m.type === 'system') {
            return (
              <div key={m.id} className="leading-snug break-words px-0.5">
                <p
                  className={`text-[11px] font-semibold text-purple-100/95 ${READABLE_TEXT_SHADOW}`}
                >
                  {m.text}
                </p>
              </div>
            );
          }

          if (m.type === 'join') {
            const joinIsMod = Boolean(m.isModerator || moderatorIds.has(m.userId));
            const joinLevel = resolveUserLevel(m.userId, m.userLevel);
            return (
              <div
                key={m.id}
                data-testid={`party-join-feed-${m.userId}`}
                className="leading-snug break-words px-0.5"
              >
                <div
                  className={`inline-flex items-center gap-1.5 flex-wrap text-[11.5px] ${READABLE_TEXT_SHADOW}`}
                >
                  <LogIn className="w-3 h-3 text-emerald-300 shrink-0 drop-shadow" />
                  <LevelBadge level={joinLevel} size="xs" className="shrink-0" />
                  {(m.vipLevel || 0) > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-amber-300">
                      <Crown className="w-2.5 h-2.5 fill-current" />
                      VIP{m.vipLevel}
                    </span>
                  )}
                  {joinIsMod && <ModBadge size="xs" />}
                  <StaffRoleTag userId={m.userId} size="xs" />
                  <strong className="font-extrabold text-white">{m.userName}</strong>
                  <span className="text-emerald-200 font-semibold">joined the room.</span>
                  <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                  {timeLabel && (
                    <span className="text-[9px] text-white/60 tabular-nums">{timeLabel}</span>
                  )}
                </div>
              </div>
            );
          }

          if (m.type === 'leave') {
            const leaveIsMod = Boolean(m.isModerator || moderatorIds.has(m.userId));
            const leaveLevel = resolveUserLevel(m.userId, m.userLevel);
            return (
              <div
                key={m.id}
                data-testid={`party-leave-feed-${m.userId}`}
                className="leading-snug break-words px-0.5"
              >
                <div
                  className={`inline-flex items-center gap-1.5 flex-wrap text-[11.5px] ${READABLE_TEXT_SHADOW}`}
                >
                  <LogOut className="w-3 h-3 text-rose-300 shrink-0 drop-shadow" />
                  <LevelBadge level={leaveLevel} size="xs" className="shrink-0" />
                  {(m.vipLevel || 0) > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-amber-200/85">
                      <Crown className="w-2.5 h-2.5 fill-current" />
                      VIP{m.vipLevel}
                    </span>
                  )}
                  {leaveIsMod && <ModBadge size="xs" />}
                  <StaffRoleTag userId={m.userId} size="xs" />
                  <strong className="font-extrabold text-white/95">{m.userName}</strong>
                  <span className="text-rose-200/95 font-semibold">left the room.</span>
                  {timeLabel && (
                    <span className="text-[9px] text-white/60 tabular-nums">{timeLabel}</span>
                  )}
                </div>
              </div>
            );
          }

          if (m.type === 'gift') {
            const giftSenderLevel = resolveUserLevel(m.userId, m.userLevel);
            return (
              <div key={m.id} className="leading-snug break-words px-0.5">
                <div
                  className={`inline-flex items-center gap-1.5 flex-wrap text-xs font-semibold text-amber-200 ${READABLE_TEXT_SHADOW}`}
                >
                  <span>🎁</span>
                  <LevelBadge level={giftSenderLevel} size="xs" className="shrink-0" />
                  <strong className="font-extrabold text-white">{m.userName}</strong>
                  <span>{m.text}</span>
                </div>
              </div>
            );
          }

          const isHostAuthor = m.userId === hostId;
          const isVipAuthor = Boolean(vipUserId && m.userId === vipUserId);
          const isModAuthor = Boolean(m.isModerator || moderatorIds.has(m.userId));
          const isMine = m.userId === currentUserId;
          // Author can delete own comment; Host can delete anyone's; Moderator can delete non-Host comments
          const canDelete = isMine || isHost || (canManage && !isHostAuthor);
          const msgResolvedLevel = resolveUserLevel(m.userId, m.userLevel);

          return (
            <SwipeableChatItem
              key={m.id}
              message={m}
              resolvedLevel={msgResolvedLevel}
              isHostAuthor={isHostAuthor}
              isVipAuthor={isVipAuthor}
              isModAuthor={isModAuthor}
              isMine={isMine}
              canDelete={canDelete}
              isSelected={selectedMsgId === m.id}
              onToggleSelect={() =>
                setSelectedMsgId((prev) => (prev === m.id ? null : m.id))
              }
              onReply={() => {
                setSelectedMsgId(null);
                onReply(m);
              }}
              onMention={() => {
                setSelectedMsgId(null);
                onMentionUser(m.userId, m.userName);
              }}
              onEdit={() => {
                setSelectedMsgId(null);
                onStartEdit(m);
              }}
              onDelete={() => {
                setSelectedMsgId(null);
                onDeleteMessage(m);
              }}
              onTapAuthor={() => onSelectUserFromMessage?.(m)}
            />
          );
        })}
      </div>
    </section>
  );
};
