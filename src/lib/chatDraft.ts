// A room's editor subscribes to its own draft. Typing doesn't redraw the
// conversation, and backgrounding the PWA can flush any pending disk write.
export class ChatDraft {
  private readonly key: string;
  private text = "";
  private dirty = false;
  private timer?: ReturnType<typeof setTimeout>;
  private listeners = new Set<() => void>();

  constructor(userId: string, channelId: string) {
    this.key = `dh_chat_draft_v1:${userId}:${channelId}`;
    this.read();
  }

  private read() {
    try {
      this.text = localStorage.getItem(this.key) ?? "";
    } catch {
      /* Storage is optional. */
    }
  }

  getSnapshot = () => this.text;

  subscribe = (notify: () => void) => {
    // Reopening an editor can pick up a draft saved in another tab.
    if (!this.listeners.size && !this.dirty) this.read();
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
      if (!this.listeners.size) this.flush();
    };
  };

  set = (text: string) => {
    if (this.text === text) return;
    this.text = text;
    this.dirty = true;
    this.listeners.forEach((notify) => notify());
    clearTimeout(this.timer);
    this.timer = setTimeout(this.flush, 200);
  };

  replace(expected: string, next: string) {
    if (!this.listeners.size && !this.dirty) this.read();
    if (this.text !== expected) return false;
    this.set(next);
    this.flush();
    return true;
  }

  flush = () => {
    clearTimeout(this.timer);
    if (!this.dirty) return;
    try {
      if (this.text.trim()) localStorage.setItem(this.key, this.text);
      else localStorage.removeItem(this.key);
      this.dirty = false;
    } catch {
      /* Keep the draft in this session when storage is unavailable. */
    }
  };
}
