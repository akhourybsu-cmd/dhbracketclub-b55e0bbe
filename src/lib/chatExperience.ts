import type { Channel } from '@/components/chat/types';
import { attachmentDisplayName, isImageAttachmentUrl, isPrivateAttachmentUrl } from '@/lib/chatAttachments';

const URL_RE = /(?:https?|lovable-private):\/\/[^\s<]+/gi;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Match an @mention as a complete display name. The right-hand boundary keeps
 * a member named "Ann" from matching "@Anna" while still allowing punctuation
 * immediately after a mention.
 */
export function messageMentionsDisplayName(content: string, displayName?: string | null): boolean {
  const name = displayName?.trim();
  if (!name) return false;
  return new RegExp(`@${escapeRegExp(name)}(?=$|[\\s.,!?;:()\\[\\]{}])`, 'i').test(content);
}

/** Escape SQL LIKE wildcards so a handle or percentage is searched literally. */
export function chatSearchPattern(query: string): string {
  return `%${query.trim().replace(/[\\%_]/g, character => '\\' + character)}%`;
}

/** Human-readable one-line copy for channel previews and search results. */
export function chatMessagePreview(content: string, maxLength = 140): string {
  let photos = 0;
  let files = 0;
  let fileName: string | null = null;
  const text = content
    .replace(URL_RE, (url) => {
      if (isPrivateAttachmentUrl(url)) {
        if (isImageAttachmentUrl(url)) photos++;
        else {
          files++;
          fileName = attachmentDisplayName(url);
        }
        return '';
      }
      if (/\.(?:jpe?g|png|gif|webp|avif|heic|heif)(?:\?.*)?$/i.test(url)) {
        photos++;
        return '';
      }
      return url;
    })
    .replace(/```[a-zA-Z0-9_-]*\r?\n?/g, '')
    .replace(/```/g, '')
    .replace(/[*_~`|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  let value = text;
  if (!value) {
    const summary = [];
    if (photos) summary.push(photos === 1 ? 'Photo' : `${photos} photos`);
    if (files === 1 && !photos) summary.push(fileName?.replace(/\s+/g, ' ').trim() || 'File');
    else if (files) summary.push(`${files} ${files === 1 ? 'file' : 'files'}`);
    value = summary.join(' · ') || 'Message';
  }
  return value.length > maxLength ? `${value.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…` : value;
}

export function buildChatMessagePermalink(origin: string, channelId: string, messageId: string): string {
  const url = new URL('/chat', origin);
  url.searchParams.set('channel', channelId);
  url.searchParams.set('message', messageId);
  return url.toString();
}

interface ChatUnreadMessage {
  channel_id: string;
  user_id: string;
  created_at: string;
}

/** Count channels containing unread messages authored by someone else. */
export function countUnreadChatChannels(
  messages: ChatUnreadMessage[],
  readAtByChannel: Map<string, string>,
  currentUserId: string,
): number {
  const channels = new Set<string>();
  for (const message of messages) {
    if (message.user_id === currentUserId || channels.has(message.channel_id)) continue;
    const lastReadAt = readAtByChannel.get(message.channel_id);
    if (!lastReadAt || new Date(message.created_at) > new Date(lastReadAt)) {
      channels.add(message.channel_id);
    }
  }
  return channels.size;
}

/** Choose the landing room from the current member's accessible channel order. */
export function defaultChatChannel(channels: readonly Channel[]): Channel | undefined {
  return channels.find(room => room.name.trim().toLowerCase() === 'general')
    ?? channels.find(room => room.is_default)
    ?? channels[0];
}
