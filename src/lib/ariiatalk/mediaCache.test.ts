import { describe, it, expect, vi } from 'vitest';
import { MediaCache, type MediaTransport } from './mediaCache';
function setup(maxBytes?: number) {
  let now = 0; let count = 0;
  const t: MediaTransport = {
    original: vi.fn(async () => ({ url: 'https://storage.test/original', validade_s: 3600 })),
    thumbnails: vi.fn(async (_c, ids) => ({ urls: Object.fromEntries(ids.map(id => [id, `https://storage.test/thumb/${id}`])), validade_s: 3600 })),
    fetch: vi.fn(async () => new Response(new Blob(['arquivo']))),
    create: vi.fn(() => `blob:${++count}`), revoke: vi.fn(), now: () => now,
  };
  return { t, cache: new MediaCache(t, maxBytes), advance: (n: number) => { now += n; } };
}
describe('cache de anexos por sessão', () => {
  it('não baixa nem assina nada antes de pedir o arquivo', () => {
    const { t, cache } = setup(); expect(t.fetch).not.toHaveBeenCalled(); expect(t.original).not.toHaveBeenCalled(); cache.dispose();
  });
  it('um arquivo visualizado não é baixado nem assinado novamente, mesmo com cliques simultâneos', async () => {
    const { t, cache, advance } = setup();
    const [a, b] = await Promise.all([cache.get('c', 'm'), cache.get('c', 'm')]);
    advance(7200000); const again = await cache.get('c', 'm');
    expect([a, b, again]).toEqual(['blob:1', 'blob:1', 'blob:1']);
    expect(t.original).toHaveBeenCalledTimes(1); expect(t.fetch).toHaveBeenCalledTimes(1); cache.dispose();
  });
  it('miniaturas visíveis são assinadas em lote sem carregar o original', async () => {
    const { t, cache } = setup();
    await Promise.all([cache.get('c', 'a', true), cache.get('c', 'b', true)]);
    expect(t.thumbnails).toHaveBeenCalledTimes(1); expect(t.thumbnails).toHaveBeenCalledWith('c', ['a', 'b']);
    expect(t.original).not.toHaveBeenCalled(); expect(t.fetch).toHaveBeenCalledTimes(2); cache.dispose();
  });
  it('reutiliza URL válida após remover arquivo do cache e renova somente quando expira', async () => {
    const { t, cache, advance } = setup(7);
    await cache.get('c', 'a'); await cache.get('c', 'b'); await cache.get('c', 'a');
    expect(t.original).toHaveBeenCalledTimes(2);
    advance(3600000); await cache.get('c', 'b');
    expect(t.original).toHaveBeenCalledTimes(3); cache.dispose();
  });
  it('renova uma assinatura recusada só uma vez, sem repetição infinita', async () => {
    const { t, cache } = setup(); vi.mocked(t.fetch).mockResolvedValue(new Response(null, { status: 403 }));
    await expect(cache.get('c', 'a')).rejects.toThrow('media_unreachable');
    expect(t.original).toHaveBeenCalledTimes(2); expect(t.fetch).toHaveBeenCalledTimes(2); cache.dispose();
  });
  it('sair da sessão revoga blobs e impede acesso de outro atendente ao cache anterior', async () => {
    const { t, cache } = setup(); await cache.get('c', 'a'); cache.dispose();
    expect(t.revoke).toHaveBeenCalledWith('blob:1'); await expect(cache.get('c', 'a')).rejects.toThrow('media_session_ended');
    const other = new MediaCache(t); await other.get('c', 'a'); expect(t.fetch).toHaveBeenCalledTimes(2); other.dispose();
  });
});
