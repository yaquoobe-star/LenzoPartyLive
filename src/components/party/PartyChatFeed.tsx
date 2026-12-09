import React, { useRef, useState } from 'react';
import {
  AtSign,
  CornerUpLeft,
  Crown,
  Pencil,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { PartyChatMessage } from '../../services/partyRoomService';
import { ModBadge } from './PartyModerationModals';

interface PartyChatFeedProps {
  messages: PartyChatMessage[];
  announcement?: string;
  hostId: string;
  vipUserId?: string | null;
  currentUserId: string;
  moderatorIds: Set<string>;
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

function getInitial(name?: string): string {
  const clean = (name || 'U').trim();
  return clean ? clean.charAt(0).toUpperCase() : 'U';
}

function renderMessageTextWithMentions(text: string): React.ReactNode {
  const parts = text.split(/(@[A-Za-z0-9_\u0600-\u06FF.\-]+)/g);
  return parts.map((part, idx) =>
    part.startsWith('@') && part.length > 1 ? (
      <span
        key={idx}
        className="text-cyan-300 font-bold bg-cyan-500/15 px-1 rounded"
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
          className="absolute left-0 top-1/2 -translate-y-1/2 flex items-center gap-1 text-cyan-300 text-[10px] font-bold pointer-events-none"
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
          className="shrink-0 mt-0.5 rounded-full focus:outline-none"
          title={`View ${message.userName}`}
        >
          {message.userAvatar ? (
            <img
              src={message.userAvatar}
              alt={message.userName}
              className="w-6 h-6 rounded-full object-cover ring-1 ring-purple-300/35"
            />
          ) : (
            <div className="w-6 h-6 rounded-full bg-purple-600/50 border border-purple-300/30 flex items-center justify-center text-[10px] font-bold text-white">
              {getInitial(message.userName)}
            </div>
          )}
        </button>

        <div
          onClick={onToggleSelect}
          className={`min-w-0 flex-1 rounded-2xl rounded-tl-md px-2.5 py-1.5 border cursor-pointer transition-colors ${
            isSelected
              ? 'bg-purple-500/20 border-purple-300/45'
              : 'bg-white/[0.06] hover:bg-white/[0.09] border-white/[0.08]'
          }`}
        >
          {/* Quoted Reply Preview */}
          {message.replyTo && (
            <div
              data-testid={`party-chat-reply-quote-${message.id}`}
              className="mb-1 pl-2 border-l-2 border-cyan-400/80 bg-black/25 rounded-r-lg py-0.5 pr-1.5 text-[10px] text-purple-100/80 truncate"
            >
              <span className="font-bold text-cyan-300">@{message.replyTo.userName}</span>:{' '}
              <span className="text-white/75">{message.replyTo.text}</span>
            </div>
          )}

          {/* Author Metadata Row */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-[9px] font-extrabold text-amber-200 tabular-nums shrink-0">
              LV.{typeof message.userLevel === 'number' ? message.userLevel : 1}
            </span>
            {(message.vipLevel || 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 px-1 py-[1px] rounded bg-amber-400/25 border border-amber-300/40 text-[8.5px] font-black text-amber-200 shrink-0">
                <Crown className="w-2 h-2 fill-current" />
                VIP{message.vipLevel}
              </span>
            )}
            {isHostAuthor && (
              <span className="px-1 py-[1px] rounded bg-amber-500/25 border border-amber-300/40 text-[8.5px] font-black uppercase text-amber-300 shrink-0">
                HOST
              </span>
            )}
            {isModAuthor && <ModBadge size="xs" />}
            {isVipAuthor && (
              <span className="text-[8.5px] font-extrabold uppercase text-fuchsia-300 shrink-0">
                VIP SEAT
              </span>
            )}
            <span className="font-bold text-amber-100 text-[11px] truncate max-w-[140px]">
              {message.userName}
            </span>
          </div>

          {/* Comment Body */}
          <p className="text-white/95 text-xs mt-0.5 whitespace-pre-wrap break-words">
            {renderMessageTextWithMentions(message.text)}
            {message.isEdited && (
              <span
                data-testid={`party-chat-edited-${message.id}`}
                className="ml-1.5 text-[9px] italic text-purple-200/65"
              >
                (edited)
              </span>
            )}
          </p>

          {/* Compact Action Strip (Always accessible on tap or desktop hover) */}
          <div
            className={`mt-1.5 pt-1 border-t border-white/10 flex items-center gap-1.5 flex-wrap ${
              isSelected ? 'flex' : 'hidden sm:group-hover:flex'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              data-testid={`chat-reply-btn-${message.id}`}
              onClick={onReply}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-cyan-200"
            >
              <CornerUpLeft className="w-2.5 h-2.5" />
              Reply
            </button>
            {!isMine && (
              <button
                type="button"
                data-testid={`chat-mention-btn-${message.id}`}
                onClick={onMention}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-purple-200"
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
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-[10px] font-bold text-amber-200"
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
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-[10px] font-bold text-rose-200"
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

  return (
    <section
      aria-label="Room Chat"
      className="flex-1 min-h-[104px] flex flex-col rounded-2xl bg-white/[0.05] backdrop-blur-md border border-purple-300/15 overflow-hidden"
    >
      {/* Announcement / Chat Control Header */}
      {(announcement || canManage) && (
        <div className="shrink-0 px-3 py-1.5 bg-purple-500/15 border-b border-purple-300/15 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 text-[11px] text-purple-100/90 truncate">
            {announcement ? `📢 ${announcement}` : '💬 Live Room Chat · Swipe right on any comment to reply'}
          </div>
          {canManage && (
            <button
              type="button"
              data-testid="party-clear-chat-btn"
              onClick={onClearHistory}
              title="Clear Chat History"
              className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-[10px] font-bold text-rose-200 transition-colors"
            >
              <Trash2 className="w-2.5 h-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      )}

      <div
        ref={scrollRef}
        data-testid="party-chat-feed"
        className="flex-1 overflow-y-auto px-3 py-2 space-y-2 text-xs"
      >
        {messages.map((m) => {
          if (m.type === 'system') {
            return (
              <div key={m.id} className="leading-snug break-words">
                <p className="inline-block px-2.5 py-1 rounded-xl bg-white/[0.06] text-[11px] text-purple-200/90">
                  {m.text}
                </p>
              </div>
            );
          }

          if (m.type === 'join') {
            const joinIsMod = Boolean(m.isModerator || moderatorIds.has(m.userId));
            return (
              <div
                key={m.id}
                data-testid={`party-join-feed-${m.userId}`}
                className="leading-snug break-words"
              >
                <div className="inline-flex items-center gap-1.5 flex-wrap px-2.5 py-1 rounded-full bg-gradient-to-r from-violet-500/25 via-fuchsia-500/20 to-indigo-500/15 border border-fuchsia-300/25 text-[11px]">
                  <span className="px-1.5 py-[1px] rounded-full bg-black/40 text-[9px] font-black text-cyan-200 tabular-nums">
                    LV.{typeof m.userLevel === 'number' ? m.userLevel : 1}
                  </span>
                  {(m.vipLevel || 0) > 0 && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-amber-400/90 text-black text-[8.5px] font-black">
                      <Crown className="w-2 h-2 fill-current" />
                      VIP{m.vipLevel}
                    </span>
                  )}
                  {joinIsMod && <ModBadge size="xs" />}
                  <strong className="font-extrabold text-white">{m.userName}</strong>
                  <span className="text-purple-100/85">joined the party</span>
                  <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                </div>
              </div>
            );
          }

          if (m.type === 'gift') {
            return (
              <div key={m.id} className="leading-snug break-words">
                <p className="inline-block px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-300/25 text-xs text-amber-100">
                  🎁 <strong className="font-bold text-white">{m.userName}</strong> {m.text}
                </p>
              </div>
            );
          }

          const isHostAuthor = m.userId === hostId;
          const isVipAuthor = Boolean(vipUserId && m.userId === vipUserId);
          const isModAuthor = Boolean(m.isModerator || moderatorIds.has(m.userId));
          const isMine = m.userId === currentUserId;
          // Author can delete own comment; Host can delete anyone's; Moderator can delete non-Host comments
          const canDelete = isMine || isHost || (canManage && !isHostAuthor);

          return (
            <SwipeableChatItem
              key={m.id}
              message={m}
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
