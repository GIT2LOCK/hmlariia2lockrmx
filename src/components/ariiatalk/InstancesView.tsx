import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Plus, QrCode, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import type { Instance } from "@/lib/ariiatalk/types";

const STATUS: Record<string, { label: string; className: string }> = {
  connected: { label: "Conectado", className: "border-primary/30 bg-primary/10 text-primary dark:text-foreground" },
  connecting: { label: "Conectando", className: "border-[hsl(var(--stage-ambar)/0.5)] bg-[hsl(var(--stage-ambar)/0.15)] text-foreground" },
  disconnected: { label: "Desconectado", className: "border-border bg-muted text-muted-foreground" },
  error: { label: "Erro", className: "border-destructive/30 bg-destructive/10 text-destructive" },
};

function qrImageSource(value: string) {
  if (value.startsWith("data:image/") || value.startsWith("http://") || value.startsWith("https://")) return value;
  return `data:image/png;base64,${value}`;
}

export default function InstancesView({ userId, onChanged }: { userId: number | undefined; onChanged: () => void }) {
  const qc = useQueryClient();
  const key = ["ariiatalk", "instances", userId];
  const [name, setName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qr, setQr] = useState<{ instance: Instance; code: string | null } | null>(null);
  const [removing, setRemoving] = useState<Instance | null>(null);
  const list = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: 30 * 1000,
    queryFn: async () => (await talk<{ instances: Instance[] }>("instancias", undefined, "GET")).instances,
  });
  const refresh = () => { void qc.invalidateQueries({ queryKey: key }); onChanged(); };

  const run = async (id: string, action: () => Promise<void>, fallback: string) => {
    setBusyId(id);
    try { await action(); } catch (e) { toast.error(talkErrorMessage(e, fallback)); } finally { setBusyId(null); }
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void run("new", async () => {
      const data = await talk<{ instance: Instance; qrcode: string | null }>("instancias", { action: "create", nome: name.trim() });
      setName("");
      setQr({ instance: data.instance, code: data.qrcode });
      refresh();
    }, "Não foi possível cadastrar o número.");
  };
  const connect = (instance: Instance) => run(instance.id, async () => {
    const data = await talk<{ qrcode: string | null }>("instancias", { action: "connect", id: instance.id });
    setQr({ instance, code: data.qrcode });
    refresh();
  }, "Não foi possível gerar o QR Code.");
  const checkStatus = (instance: Instance) => run(instance.id, async () => {
    const data = await talk<{ status: string }>("instancias", { action: "status", id: instance.id });
    toast.success(`${instance.nome}: ${STATUS[data.status]?.label ?? data.status}.`);
    if (data.status === "connected") setQr(null);
    refresh();
  }, "Não foi possível consultar a conexão.");
  const remove = (instance: Instance) => run(instance.id, async () => {
    await talk("instancias", { action: "delete", id: instance.id });
    toast.success("Número excluído.");
    setRemoving(null);
    refresh();
  }, "Não foi possível excluir o número.");

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mx-auto max-w-3xl space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Números de WhatsApp</h2>
          <p className="text-sm text-muted-foreground">Cada número conectado recebe e envia as conversas do AriiaTalk.</p>
        </div>
        <form onSubmit={create} className="flex flex-wrap gap-2 rounded-lg border p-3">
          <Input aria-label="Nome do novo número" placeholder="Nome do número (ex.: Suporte)" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 basis-56" />
          <Button type="submit" disabled={busyId === "new" || !name.trim()}>{busyId === "new" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Cadastrar número</Button>
        </form>

        {list.isLoading ? (
          <p className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Carregando números...</p>
        ) : list.isError ? (
          <div className="p-8 text-center text-sm"><p className="text-destructive">Não foi possível carregar os números.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => void list.refetch()}>Tentar novamente</Button></div>
        ) : (list.data ?? []).length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center">
            <Smartphone className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 font-medium">Nenhum número cadastrado</p>
            <p className="text-sm text-muted-foreground">Cadastre um número acima e leia o QR Code com o WhatsApp do aparelho.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {list.data!.map((instance) => {
              const status = STATUS[instance.status] ?? STATUS.disconnected;
              const busy = busyId === instance.id;
              return (
                <li key={instance.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                  <Smartphone className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate font-medium">{instance.nome}</p>
                    <p className="truncate text-xs text-muted-foreground">{instance.telefone ?? instance.evolution_instance_name}</p>
                  </div>
                  <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", status.className)}>{status.label}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {instance.status !== "connected" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void connect(instance)}><QrCode className="h-4 w-4" />Conectar</Button>}
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void checkStatus(instance)}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Verificar</Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive hover:text-destructive" disabled={busy} aria-label={`Excluir número ${instance.nome}`} onClick={() => setRemoving(instance)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={!!qr} onOpenChange={(open) => !open && setQr(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Conectar {qr?.instance.nome}</DialogTitle><DialogDescription>No aparelho, abra o WhatsApp, vá em Aparelhos conectados e leia o código.</DialogDescription></DialogHeader>
          {qr?.code
            ? <img src={qrImageSource(qr.code)} alt="QR Code para conectar o WhatsApp" className="mx-auto h-64 w-64 rounded-md border bg-white p-2" />
            : <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">O WhatsApp não devolveu um QR Code. O número pode já estar conectado: use Verificar.</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setQr(null)}>Fechar</Button>
            {qr && <Button disabled={busyId === qr.instance.id} onClick={() => void checkStatus(qr.instance)}>Já li o código</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Excluir {removing?.nome}?</DialogTitle><DialogDescription>O número é desconectado e todas as conversas e mensagens dele são apagadas. Não dá para desfazer.</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={!!removing && busyId === removing.id} onClick={() => removing && void remove(removing)}>Excluir número</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
