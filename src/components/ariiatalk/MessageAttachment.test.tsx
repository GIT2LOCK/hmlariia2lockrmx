import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MessageAttachment from './MessageAttachment';
import { MediaCacheProvider } from './MediaCacheProvider';
import type { Message } from '@/lib/ariiatalk/types';
const mocks = vi.hoisted(() => ({ talk: vi.fn(), fetch: vi.fn(), id: 7 }));
vi.mock('@/contexts/UserContext', () => ({ useUser: () => ({ user: { id: mocks.id } }) }));
vi.mock('@/lib/ariiatalk/api', async (original) => ({ ...await original<object>(), talk: mocks.talk }));
const message = (id: string, kind: string, preview = false) => ({ id, conversa_id: 'conversation', anexo_tipo: kind, anexo_nome: `${id}.file`, anexo_estado: 'guardado', tem_miniatura: preview, anexo_tamanho: 8 } as Message);
let visible: IntersectionObserverCallback[] = [];
beforeEach(() => {
  visible = []; mocks.talk.mockReset(); mocks.fetch.mockReset(); mocks.id = 7;
  mocks.talk.mockImplementation(async (_fn, body) => body.action === 'thumb_urls' ? { urls: Object.fromEntries(body.mensagem_ids.map((id: string) => [id, `https://storage.test/thumb/${id}`])), validade_s: 3600 } : { url: `https://storage.test/original/${body.mensagem_id}`, validade_s: 3600 });
  mocks.fetch.mockImplementation(async () => new Response(new Blob(['arquivo'])));
  vi.stubGlobal('fetch', mocks.fetch);
  vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { visible.push(cb); } observe() {} disconnect() {} });
  URL.createObjectURL = vi.fn(() => 'blob:loaded'); URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('arquivos na conversa', () => {
  it('nenhum original de foto, vídeo, áudio ou documento é carregado antes de clicar', () => {
    render(<MediaCacheProvider>{['foto', 'vídeo', 'áudio', 'documento'].map((kind, i) => <MessageAttachment key={i} message={message(String(i), kind)} />)}</MediaCacheProvider>);
    expect(mocks.talk).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it('só miniaturas visíveis são carregadas, em um pedido agrupado, sem originais', async () => {
    render(<MediaCacheProvider><MessageAttachment message={message('a', 'foto', true)} /><MessageAttachment message={message('b', 'vídeo', true)} /></MediaCacheProvider>);
    expect(mocks.talk).not.toHaveBeenCalled();
    visible.forEach(cb => cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    expect(mocks.talk).toHaveBeenCalledTimes(1); expect(mocks.talk.mock.calls[0][1].action).toBe('thumb_urls');
    expect(mocks.fetch.mock.calls.every(([url]) => url.includes('/thumb/'))).toBe(true);
  });
  it('ampliação de imagem reabre sem nova URL nem novo download', async () => {
    render(<MediaCacheProvider><MessageAttachment message={message('foto', 'foto')} /></MediaCacheProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto: foto.file' }));
    await screen.findByRole('dialog'); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto: foto.file' })); await screen.findByRole('dialog');
    expect(mocks.talk).toHaveBeenCalledTimes(1); expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it.each([['vídeo', 'Reproduzir vídeo'], ['áudio', 'Reproduzir áudio']])('o %s só recebe arquivo após clicar', async (kind, command) => {
    const { container } = render(<MediaCacheProvider><MessageAttachment message={message('a', kind)} /></MediaCacheProvider>);
    expect(container.querySelector('video,audio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${command}: a.file` }));
    await waitFor(() => expect(container.querySelector('video,audio')?.getAttribute('src')).toBe('blob:loaded'));
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it('documento baixa só a pedido e a segunda vez reaproveita a cópia', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<MediaCacheProvider><MessageAttachment message={message('nota', 'documento')} /></MediaCacheProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Baixar documento: nota.file' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Baixar documento: nota.file' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2)); expect(mocks.fetch).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});
