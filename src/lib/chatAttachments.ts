/**
 * Chat attachment helpers — supports legacy public URLs and new private bucket
 * with on-demand signed URLs (cached in memory).
 *
 * Sentinel scheme for private attachments stored inside message content:
 *   lovable-private://chat-attachments-private/<storage-path>
 *
 * Legacy messages keep using the original Supabase public URL untouched.
 */
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

export const PRIVATE_BUCKET = 'chat-attachments-private';
export const PRIVATE_URL_PREFIX = `lovable-private://${PRIVATE_BUCKET}/`;
const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour
const REFRESH_BEFORE_MS = 5 * 60 * 1000; // refresh when within 5 min of expiry

const MAX_SIGNED_URLS = 192;

// Attachment extensions that are images (rendered inline as <img>). Anything
// else stored under the private bucket is a file attachment (rendered as a
// download card). Classification is by extension so legacy image URLs keep
// behaving exactly as before.
const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|avif|svg|heic|heif)$/i;

export function isPrivateAttachmentUrl(url: string): boolean {
  return url.startsWith(PRIVATE_URL_PREFIX);
}

/**
 * Storage path from a private sentinel URL. Strips any `#…` metadata fragment
 * (display name) so the value is safe to hand to the storage signer.
 */
export function pathFromPrivateUrl(url: string): string | null {
  if (!isPrivateAttachmentUrl(url)) return null;
  const rest = url.slice(PRIVATE_URL_PREFIX.length);
  const hash = rest.indexOf('#');
  return hash === -1 ? rest : rest.slice(0, hash);
}

/**
 * Build a private sentinel URL, optionally carrying the original display name
 * in a `#n=` fragment (used for the file-attachment card label). The fragment
 * is metadata only — it never reaches storage (see pathFromPrivateUrl).
 */
export function buildPrivateAttachmentUrl(path: string, name?: string): string {
  const base = `${PRIVATE_URL_PREFIX}${path}`;
  return name ? `${base}#n=${encodeURIComponent(name)}` : base;
}

/** True if a private attachment URL points at an image (by extension). */
export function isImageAttachmentUrl(url: string): boolean {
  const path = pathFromPrivateUrl(url);
  return path != null && IMAGE_EXT_RE.test(path);
}

/** Original display name carried in a `#n=` fragment, if present. */
export function attachmentDisplayName(url: string): string | null {
  const i = url.indexOf('#n=');
  if (i === -1) return null;
  try { return decodeURIComponent(url.slice(i + 3)); } catch { return null; }
}

export interface ChatAttachmentAccess {
  resolve(url: string): Promise<string | null>;
  invalidate(url: string): void;
}

export const publicAttachmentAccess: ChatAttachmentAccess = {
  resolve: async url => isPrivateAttachmentUrl(url) ? null : url,
  invalidate: () => {},
};

// One cache per mounted member/club/role. Thumbnails, the gallery and file
// links share pending signatures without retaining them across a session change.
export function createChatAttachmentAccess(): ChatAttachmentAccess {
  const signed = new Map<string, { url: string; expiresAt: number }>();
  const pending = new Map<string, Promise<string | null>>();
  return {
    async resolve(url) {
      if (!isPrivateAttachmentUrl(url)) return url;
      const path = pathFromPrivateUrl(url);
      if (!path) return null;
      const cached = signed.get(path);
      if (cached && cached.expiresAt - Date.now() > REFRESH_BEFORE_MS) return cached.url;
      const inflight = pending.get(path);
      if (inflight) return inflight;
      signed.delete(path);
      const request: Promise<string | null> = Promise.resolve()
        .then(() => withTimeout(
          supabase.storage.from(PRIVATE_BUCKET).createSignedUrl(path, SIGNED_URL_TTL_SECONDS),
          QUERY_TIMEOUT_MS,
          'Load chat attachment',
        ))
        .then(({ data, error }) => {
          if (pending.get(path) !== request || error || !data?.signedUrl) return null;
          if (signed.size >= MAX_SIGNED_URLS) {
            const oldest = signed.keys().next().value;
            if (oldest !== undefined) signed.delete(oldest);
          }
          signed.set(path, { url: data.signedUrl, expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000 });
          return data.signedUrl;
        })
        .catch(() => null)
        .finally(() => {
          if (pending.get(path) === request) pending.delete(path);
        });
      pending.set(path, request);
      return request;
    },
    invalidate(url) {
      const path = pathFromPrivateUrl(url);
      if (!path) return;
      signed.delete(path);
      pending.delete(path);
    },
  };
}
