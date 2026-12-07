import { useEffect, useRef, useState } from 'react';
import { Download, FileText, ImageIcon, LoaderCircle, Music, Play, RotateCw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { talkErrorMessage } from '@/lib/ariiatalk/api';
import { fileSizeLabel } from '@/lib/ariiatalk/media';
import { useMediaCache } from './MediaCacheProvider';
import type { Message } from '@/lib/ariiatalk/types';
/** Only small previews visible in the conversation load automatically. Originals require a click. */
export default function MessageAttachment({ message: m }: { message: Message }) {
  const cache = useMediaCache();
  const ref = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [original, setOriginal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const image = m.anexo_tipo === 'foto' || m.anexo_tipo === 'figurinha';
  const video = m.anexo_tipo === 'vídeo';
  const audio = m.anexo_tipo === 'áudio';
  const label = m.anexo_nome ?? (image ? 'Foto da conversa' : video ? 'Vídeo da conversa' : audio ? 'Áudio da conversa' : 'Documento');
  useEffect(() => {
    const node = ref.current;
    if (!node || !cache || !m.tem_miniatura || (!image && !video)) return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      void cache.get(m.conversa_id, m.id, true).then(url => { if (active) setPreview(url); }).catch(() => {});
    });
    observer.observe(node);
    return () => { active = false; observer.disconnect(); };
  }, [cache, m.conversa_id, m.id, m.tem_miniatura, image, video]);
  const download = (url: string) => {
    const a = document.createElement('a'); a.href = url; a.download = m.anexo_nome ?? 'arquivo'; a.click();
  };
  const load = async () => {
    if (!cache || busy) return;
    setBusy(true); setError('');
    try {
      const url = original ?? await cache.get(m.conversa_id, m.id);
      setOriginal(url);
      if (image) setOpen(true);
      else if (!video && !audio) download(url);
    } catch (e) { setError(talkErrorMessage(e, 'Não foi possível abrir o arquivo.')); }
    finally { setBusy(false); }
  };
  const unavailable = !m.anexo_estado;
  const Icon = image ? ImageIcon : video ? Play : audio ? Music : FileText;
  return <div ref={ref} className="max-w-sm space-y-1.5">
    {original && video ? <video src={original} controls autoPlay preload="none" aria-label={label} className="max-h-72 w-full rounded-md bg-muted" /> : original && audio ? <audio src={original} controls autoPlay preload="none" aria-label={label} className="h-10 w-64 max-w-full" /> :
      <Button variant="outline" onClick={() => void load()} disabled={busy || unavailable} aria-label={`${image ? 'Ampliar foto' : video ? 'Reproduzir vídeo' : audio ? 'Reproduzir áudio' : 'Baixar documento'}: ${label}`} className="h-auto w-full flex-col items-stretch gap-0 overflow-hidden p-0 text-left">
        {(image || video) && <div className="relative flex h-36 w-64 max-w-full items-center justify-center bg-muted">
          {preview ? <img src={preview} alt={label} className="h-full w-full object-contain" /> : <Icon className="h-8 w-8 text-muted-foreground" />}
          {busy && <LoaderCircle className="absolute h-7 w-7 animate-spin text-primary" />}
        </div>}
        <span className="flex items-center gap-2 px-2.5 py-2">
          {!image && !video && <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />}
          <span className="min-w-0 flex-1 whitespace-normal break-all text-xs"><span className="block font-medium">{label}</span><span className="text-muted-foreground">{fileSizeLabel(m.anexo_tamanho)}{unavailable ? ' · arquivo indisponível' : ''}</span></span>
          {!image && !video && (busy ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />)}
        </span>
      </Button>}
    {error && <div className="flex items-center gap-2 text-xs text-destructive"><span className="min-w-0 flex-1">{error}</span><Button variant="ghost" size="icon" title="Tentar novamente" aria-label="Tentar novamente" onClick={() => void load()} className="h-7 w-7"><RotateCw className="h-3.5 w-3.5" /></Button></div>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-4xl border-0 bg-transparent p-0 shadow-none">
        <DialogTitle className="sr-only">{label}</DialogTitle><DialogDescription className="sr-only">Visualização ampliada do anexo.</DialogDescription>
        {original && <img src={original} alt={label} className="mx-auto max-h-[85vh] w-auto max-w-full rounded-md object-contain" />}
      </DialogContent>
    </Dialog>
  </div>;
}
