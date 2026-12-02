import { useState } from "react";
import { Download, FileText, LoaderCircle, Paperclip } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { talk } from "@/lib/ariiatalk/api";
import { fileSizeLabel } from "@/lib/ariiatalk/media";
import { attachmentLabel } from "../../../supabase/functions/_shared/ariiatalkLifecycle";
import type { Message } from "@/lib/ariiatalk/types";

/**
 * A file of a message, loaded by the browser straight from the server's MinIO.
 * Photos load when they scroll into view; video and audio only when played.
 */
export default function MessageAttachment({ message: m }: { message: Message }) {
  const [fresh, setFresh] = useState<string | null>(null);
  const [state, setState] = useState<"ok" | "renewing" | "failed">("ok");
  const [open, setOpen] = useState(false);
  const url = fresh ?? m.anexo_url ?? null;
  const label = attachmentLabel(m.anexo_tipo, m.anexo_nome);

  // The address is temporary: when it stops working, one new address is requested, once.
  const renew = async () => {
    if (state !== "ok" || fresh) { setState("failed"); return; }
    setState("renewing");
    try {
      const data = await talk<{ url: string | null }>("mensagens", { action: "media_url", conversa_id: m.conversa_id, mensagem_id: m.id });
      if (!data.url) throw new Error("no_url");
      setFresh(data.url);
      setState("ok");
    } catch {
      setState("failed");
    }
  };

  if (!url || state === "failed") {
    return (
      <p className="flex items-center gap-1.5 rounded border border-dashed bg-muted/50 px-2 py-1.5 text-xs text-muted-foreground">
        <Paperclip className="h-3.5 w-3.5 shrink-0" />
        <span className="break-all">{label}{state === "failed" ? " · arquivo indisponível" : ""}</span>
      </p>
    );
  }
  if (state === "renewing") {
    return <p className="flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Carregando arquivo...</p>;
  }

  if (m.anexo_tipo === "foto" || m.anexo_tipo === "figurinha") {
    const alt = m.anexo_nome ?? (m.anexo_tipo === "foto" ? "Foto da conversa" : "Figurinha");
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} aria-label={`Ampliar ${m.anexo_tipo}`} className="block overflow-hidden rounded-md bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <img src={url} alt={alt} loading="lazy" decoding="async" onError={() => void renew()} className={m.anexo_tipo === "figurinha" ? "h-32 w-32 object-contain" : "max-h-72 min-h-24 w-auto max-w-full object-cover"} />
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-4xl border-0 bg-transparent p-0 shadow-none">
            <DialogTitle className="sr-only">{alt}</DialogTitle>
            <DialogDescription className="sr-only">Visualização ampliada do arquivo da conversa.</DialogDescription>
            <img src={url} alt={alt} className="mx-auto max-h-[85vh] w-auto max-w-full rounded-md object-contain" />
          </DialogContent>
        </Dialog>
      </>
    );
  }
  if (m.anexo_tipo === "vídeo") {
    return <video src={url} controls preload="none" onError={() => void renew()} aria-label={m.anexo_nome ?? "Vídeo da conversa"} className="max-h-72 w-full max-w-sm rounded-md bg-muted" />;
  }
  if (m.anexo_tipo === "áudio") {
    return <audio src={url} controls preload="none" onError={() => void renew()} aria-label={m.anexo_nome ?? "Áudio da conversa"} className="h-10 w-64 max-w-full" />;
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md border bg-muted/50 px-2.5 py-2 text-xs hover:bg-muted">
      <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block break-all font-medium text-foreground">{m.anexo_nome ?? "Documento"}</span>
        {fileSizeLabel(m.anexo_tamanho) && <span className="text-muted-foreground">{fileSizeLabel(m.anexo_tamanho)}</span>}
      </span>
      <Download className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Baixar" />
    </a>
  );
}
