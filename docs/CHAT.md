# Chat refinement

Chat uses one full-screen conversation surface across phones, tablets and desktop. The installed Chat asset, club membership and channel visibility govern access.

Home and Chat are fixed mobile navigation destinations; usage only chooses the remaining two slots. The bar stays available inside Chat, with its measured height reserved below the composer. It hides while the software keyboard is open and returns when it closes. Desktop and immersive game shells retain their existing navigation.

Channel loading no longer depends on optional category labels or message previews. Rooms become usable before preview/read-marker enrichment finishes; required channel failures retain an explicit retry. Inline markdown avoids RegExp lookbehind so older iOS/WebKit can load the Chat module.

Chat opens General on all screen sizes. If the club has renamed or removed it, members land in the configured default or first accessible room. A channel or message link opens its target directly. The header’s channel menu shows the current selection, unread activity and mute settings. Administrators can open channel management from the same menu. The conversation has a consistent reading lane, 15px message text, distinct theme-aware own/incoming bubbles, direct search access, and an optional member panel. Mobile actions use portaled sheets; desktop composer accessories and autocomplete use anchored portals that escape the scroll area. Primary controls remain 44px. Reduced motion is respected.

Each room’s text editor updates independently of the timeline. Drafts save after a short typing pause and flush when the editor closes or the app backgrounds. A delayed send only clears or restores the text it submitted in its original room. Text drafts keep the existing `dh_chat_draft_v1:<user>:<channel>` device storage. Pending attachment drafts stay with their room during the open chat session. Upload and send failures retain attachments and successful uploads are reused on retry. Composition and phone Return do not accidentally send a message; desktop Enter sends and Shift+Enter inserts a line break. Chat feedback appears above the conversation rather than covering Send.

Up to four attachments can travel together in a message. The composer shows how many files are ready, keeps a successful upload on retry, and posts the group once all files are ready. Original file names appear on document cards. Photos open in a swipeable gallery. A file link is ready before a member taps it, including on mobile browsers that require a user gesture to open a new tab.

Private attachment signatures are shared within the active member, club and role. Signing times out and can be retried. The storage policy in `20261202110000_chat_attachment_audience.sql` grants uploaders access to their own drafts and gives other members access through a readable message and channel. Existing messages are backfilled. `20261202112000_chat_reaction_integrity.sql` binds reactions to the parent message’s club and restricts member writes to their own reactions.

Both chat permission migrations were applied together and verified against their exact source in the production Supabase migration ledger. Lovable maintains a separate Drizzle journal. These two migrations are tracked under `supabase/migrations`.

Editing a caption preserves its private attachments without showing storage addresses. The timeline offers a keyboard entry point: Up/Down moves through messages and Enter opens the same message actions used on touch.

Message pages use `(created_at, id)` cursors and ID deduplication. Request generations and the shared active-channel reference discard stale asynchronous work. Returning to a room restores its first visible message and offset, loading older context if needed. Opening a different room immediately replaces the previous timeline with the new room’s loading state. Older pages preserve the reading position, edits/reactions/server acknowledgements do not count as arrivals, and a conversation's position survives opening and closing search. Older search/quoted-message context has an explicit return to the actual latest server window. Reconnect refreshes preserve loaded history. Own messages from another device are included.

A Like is the 👍 reaction. Each tap updates the chip immediately, and queued taps settle on the member’s last choice. Realtime inserts and deletes are reconciled by reaction ID, including deletes that carry only a primary key. Failed saves preserve other members’ counts. Typing appears in a fixed-height header subtitle so it does not move the conversation or the Send button. Leaving the editor or backgrounding the app clears local presence. Typing labels come from the verified member roster; unknown broadcasters are ignored. Private-session visibility continues to come from the server policies.

Home, the drawer and the bottom tabs share a club- and member-scoped unread query. After the server confirms a read, the badge clears only through the acknowledged timestamp. The Home search shortcut opens all-channel search on phones and desktops.

The first timeline request brings back messages and reactions together. Quotes on that page resolve immediately. A missing quoted message loads separately. Categories, previews and the member roster load independently. Search and member lookup each expose their own retry.

The composer assigns the database message ID before sending. A retry in the same browser tab can verify a committed insert against its author, room, club and payload. Two devices sending the same text retain separate message IDs. Pending send receipts use session storage and clear on confirmation.

## Verification

- `npx tsc -p tsconfig.app.json --noEmit`, scoped ESLint, `npm run test:unit`, `npm run build`.
- `node scripts/check-chat.mjs` uses production components, hooks and the app shell with an isolated Supabase transport. It creates no live messages, notifications or uploads. Set `CHAT_QA_URL` when Vite uses a port other than 8080. Use `CHAT_QA_BROWSER=webkit` to run with Playwright WebKit installed. `CHAT_QA_INTERACTIONS_ONLY=1` runs the conversation-state checks without repeating the viewport matrix.
- `node scripts/test-chat-attachment-db.mjs` and `node scripts/test-chat-reaction-db.mjs` exercise the actual migrations in disposable PostgreSQL databases, including historic content, room permissions and legacy clients.
- `node scripts/check-chat-loading.mjs` verifies category/preview failures, required-channel retry, pinned Chat despite other high-usage destinations, and composer clearance above the tab bar.
- Delayed-response checks exercise simultaneous typing and room changes, failed sends in inactive rooms, and restoration of a partially visible message outside the newest page. The browser matrix covers nine screen sizes in both themes, touch targets, search, autocomplete, accessories, mobile/IME input, room drafts, failed attachment retries, older-history continuity, genuine arrival counts, saved reading position, old-result navigation, reconnect state and a simulated visual-viewport keyboard.
- `chatTimeline`, `chatMessages`, `chatComposer`, `chatActions` and `chatRealtime` unit suites cover the data and mutation boundaries, including API errors, same-time messages, stale requests, mixed asynchronous updates and private typing identity exclusion.
