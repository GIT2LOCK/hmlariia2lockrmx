import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useUser } from '@/contexts/UserContext';
import { talk } from '@/lib/ariiatalk/api';
import { MediaCache } from '@/lib/ariiatalk/mediaCache';
const Context = createContext<MediaCache | null>(null);
export function MediaCacheProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const cache = useMemo(() => new MediaCache({
    original: (conversation, id) => talk('mensagens', { action: 'media_url', conversa_id: conversation, mensagem_id: id }),
    thumbnails: (conversation, ids) => talk('mensagens', { action: 'thumb_urls', conversa_id: conversation, mensagem_ids: ids }),
    fetch: url => fetch(url, { cache: 'default' }),
    create: blob => URL.createObjectURL(blob), revoke: url => URL.revokeObjectURL(url), now: Date.now,
  }), [user?.id]);
  useEffect(() => () => cache.dispose(), [cache]);
  return <Context.Provider value={cache}>{children}</Context.Provider>;
}
export function useMediaCache() { return useContext(Context); }
