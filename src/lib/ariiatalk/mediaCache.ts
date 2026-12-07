/** Session-only media cache. No device storage: leaving AriiaTalk or changing user revokes every blob.
 * URL requests and downloads are coalesced. Thumbnails visible together share a single signing request.
 */
type Address = { url: string; expires: number };
type Loaded = { url: string; bytes: number };
type Waiter = { id: string; resolve: (a: Address) => void; reject: (e: unknown) => void };
export type MediaTransport = {
  original: (conversation: string, id: string) => Promise<{ url: string; validade_s: number }>;
  thumbnails: (conversation: string, ids: string[]) => Promise<{ urls: Record<string, string>; validade_s: number }>;
  fetch: (url: string) => Promise<Response>;
  create: (blob: Blob) => string;
  revoke: (url: string) => void;
  now: () => number;
};
export class MediaCache {
  private addresses = new Map<string, Address>();
  private loaded = new Map<string, Loaded>();
  private pending = new Map<string, Promise<string>>();
  private queues = new Map<string, Waiter[]>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  private total = 0;
  constructor(private transport: MediaTransport, private maxBytes = 80 * 1024 * 1024) {}
  private key(conversation: string, id: string, thumb: boolean) { return `${conversation}:${id}:${thumb ? 'thumb' : 'original'}`; }
  private async address(conversation: string, id: string, thumb: boolean): Promise<Address> {
    if (this.disposed) throw new Error('media_session_ended');
    const key = this.key(conversation, id, thumb);
    const existing = this.addresses.get(key);
    if (existing && existing.expires > this.transport.now() + 30000) return existing;
    if (!thumb) {
      const a = await this.transport.original(conversation, id);
      const entry = { url: a.url, expires: this.transport.now() + a.validade_s * 1000 };
      this.addresses.set(key, entry);
      return entry;
    }
    return new Promise((resolve, reject) => {
      const list = this.queues.get(conversation) ?? [];
      list.push({ id, resolve, reject });
      this.queues.set(conversation, list);
      if (!this.timer) this.timer = setTimeout(() => { this.timer = undefined; void this.flush(); }, 30);
    });
  }
  private async flush() {
    const queues = this.queues;
    this.queues = new Map();
    for (const [conversation, waiters] of queues) {
      for (let i = 0; i < waiters.length; i += 40) {
        const group = waiters.slice(i, i + 40);
        try {
          const result = await this.transport.thumbnails(conversation, group.map(w => w.id));
          if (this.disposed) throw new Error('media_session_ended');
          for (const w of group) {
            const url = result.urls[w.id];
            if (!url) { w.reject(new Error('media_not_found')); continue; }
            const entry = { url, expires: this.transport.now() + result.validade_s * 1000 };
            this.addresses.set(this.key(conversation, w.id, true), entry);
            w.resolve(entry);
          }
        } catch (e) { for (const w of group) w.reject(e); }
      }
    }
  }
  /** Fetch only after a click (original) or visibility (thumbnail). Repeat visits reuse the blob. */
  get(conversation: string, id: string, thumb = false): Promise<string> {
    if (this.disposed) return Promise.reject(new Error('media_session_ended'));
    const key = this.key(conversation, id, thumb);
    const saved = this.loaded.get(key);
    if (saved) { this.loaded.delete(key); this.loaded.set(key, saved); return Promise.resolve(saved.url); }
    const pending = this.pending.get(key);
    if (pending) return pending;
    const work = this.load(conversation, id, thumb, key).finally(() => this.pending.delete(key));
    this.pending.set(key, work);
    return work;
  }
  private async load(conversation: string, id: string, thumb: boolean, key: string) {
    let a = await this.address(conversation, id, thumb);
    let response = await this.transport.fetch(a.url);
    // An expired or invalid signature is renewed once, never in a loop.
    if (response.status === 401 || response.status === 403) {
      this.addresses.delete(key);
      a = await this.address(conversation, id, thumb);
      response = await this.transport.fetch(a.url);
    }
    if (!response.ok) throw new Error('media_unreachable');
    const blob = await response.blob();
    if (this.disposed) throw new Error('media_session_ended');
    while (this.total + blob.size > this.maxBytes && this.loaded.size) {
      const oldest = this.loaded.keys().next().value;
      if (!oldest) break;
      const old = this.loaded.get(oldest);
      if (old) { this.transport.revoke(old.url); this.total -= old.bytes; }
      this.loaded.delete(oldest);
    }
    const url = this.transport.create(blob);
    this.loaded.set(key, { url, bytes: blob.size });
    this.total += blob.size;
    return url;
  }
  dispose() {
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    for (const list of this.queues.values()) for (const w of list) w.reject(new Error('media_session_ended'));
    this.queues.clear();
    for (const value of this.loaded.values()) this.transport.revoke(value.url);
    this.loaded.clear(); this.addresses.clear(); this.total = 0;
  }
}
