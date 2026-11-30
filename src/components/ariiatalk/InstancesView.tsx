import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, LoaderCircle, MoreVertical, Pencil, Plug, Plus, QrCode, RefreshCw, Smartphone, Trash2, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import type { Instance, Team } from "@/lib/ariiatalk/types";

const STATUS: Record<string, { label: string; className: string }> = {
  connected: { label: "Conectado", className: "border-primary/30 bg-primary/10 text-primary dark:text-foreground" },
  connecting: { label: "Aguardando leitura", className: "border-[hsl(var(--stage-ambar)/0.5)] bg-[hsl(var(--stage-ambar)/0.15)] text-foreground" },
  disconnected: { label: "Desconectado", className: "border-border bg-muted text-muted-foreground" },
  error: { label: "Com problema", className: "border-destructive/30 bg-destructive/10 text-destructive" },
};
const NO_TEAM = "none";
// While the QR code is on screen the connection is checked every 5 s, for at most 2 minutes.
const QR_POLL_MS = 5000;
const QR_POLL_LIMIT = 24;

function qrImageSource(value: string) {
  if (value.startsWith("data:image/") || value.startsWith("http://") || value.startsWith("https://")) return value;
  return `data:image/png;base64,${value}`;
}

function checkedAt(iso: string | null | undefined) {
  if (!iso) return "Ainda não verificado";
  return `Verificado em ${new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`;
}

function TeamSelect({ value, teams, onChange, id }: { value: number | null; teams: Team[]; onChange: (v: number | null) => void; id?: string }) {
  return (
    <Select value={value === null ? NO_TEAM : String(value)} onValueChange={(v) => onChange(v === NO_TEAM ? null : Number(v))}>
      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_TEAM}>Sem equipe</SelectItem>
        {teams.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.nome}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export default function InstancesView({ userId, teams, onChanged }: { userId: number | undefined; teams: Team[]; onChanged: () => void }) {
  const qc = useQueryClient();
  const key = ["ariiatalk", "instances", userId];
  const [name, setName] = useState("");
  const [team, setTeam] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qr, setQr] = useState<{ instance: Instance; code: string | null } | null>(null);
  const [removing, setRemoving] = useState<Instance | null>(null);
  const [editing, setEditing] = useState<{ instance: Instance; nome: string; equipe_id: number | null } | null>(null);
  const list = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: 30 * 1000,
    queryFn: async () => (await talk<{ instances: Instance[] }>("instancias", undefined, "GET")).instances,
  });
  const refresh = () => { void qc.invalidateQueries({ queryKey: key }); onChanged(); };
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  const run = async (id: string, action: () => Promise<void>, fallback: string) => {
    setBusyId(id);
    try { await action(); } catch (e) { toast.error(talkErrorMessage(e, fallback)); } finally { setBusyId(null); }
  };

  // Closes the QR dialog by itself once the phone has read the code.
  const qrId = qr?.instance.id;
  const qrName = qr?.instance.nome;
  useEffect(() => {
    if (!qrId) return;
    let checks = 0;
    let stopped = false;
    const timer = setInterval(async () => {
      if (stopped || document.hidden) return;
      if (++checks > QR_POLL_LIMIT) { clearInterval(timer); return; }
      try {
        const data = await talk<{ status: string }>("instancias", { action: "status", id: qrId });
        if (!stopped && data.status === "connected") {
          clearInterval(timer);
          toast.success(`${qrName}: conectado.`);
          setQr(null);
          refreshRef.current();
        }
      } catch { /* the next check tries again */ }
    }, QR_POLL_MS);
    return () => { stopped = true; clearInterval(timer); };
  }, [qrId, qrName]);

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void run("new", async () => {
      const data = await talk<{ instance: Instance; qrcode: string | null }>("instancias", { action: "create", nome: name.trim(), equipe_id: team });
      setName("");
      setTeam(null);
      setQr({ instance: data.instance, code: data.qrcode });
      if (!data.instance.recebimento_ok) toast.warning("Número cadastrado, mas o recebimento de mensagens não foi ativado. Use Ativar recebimento.");
      refresh();
    }, "Não foi possível cadastrar o número.");
  };
  const connect = (instance: Instance) => run(instance.id, async () => {
    const data = await talk<{ qrcode: string | null; status: string }>("instancias", { action: "connect", id: instance.id });
    if (data.status === "connected") toast.success(`${instance.nome}: já está conectado.`);
    else setQr({ instance, code: data.qrcode });
    refresh();
  }, "Não foi possível gerar o QR Code.");
  const checkStatus = (instance: Instance) => run(instance.id, async () => {
    const data = await talk<{ status: string }>("instancias", { action: "status", id: instance.id });
    toast.success(`${instance.nome}: ${STATUS[data.status]?.label ?? data.status}.`);
    if (data.status === "connected") setQr(null);
    refresh();
  }, "Não foi possível consultar a conexão.");
  const syncAll = () => run("sync", async () => {
    const data = await talk<{ instances: Instance[] }>("instancias", { action: "sync" });
    qc.setQueryData(key, data.instances);
    onChanged();
    toast.success("Situação dos números atualizada.");
  }, "Não foi possível consultar os números agora.");
  const enableReceiving = (instance: Instance) => run(instance.id, async () => {
    await talk("instancias", { action: "webhook", id: instance.id });
    toast.success(`${instance.nome}: recebimento de mensagens ativado.`);
    refresh();
  }, "Não foi possível ativar o recebimento.");
  const disconnect = (instance: Instance) => run(instance.id, async () => {
    await talk("instancias", { action: "disconnect", id: instance.id });
    toast.success(`${instance.nome}: desconectado.`);
    refresh();
  }, "Não foi possível desconectar o número.");
  const saveEdit = () => editing && run(editing.instance.id, async () => {
    await talk("instancias", { action: "update", id: editing.instance.id, nome: editing.nome.trim(), equipe_id: editing.equipe_id });
    toast.success("Número atualizado.");
    setEditing(null);
    refresh();
  }, "Não foi possível salvar o número.");
  const remove = (instance: Instance) => run(instance.id, async () => {
    await talk("instancias", { action: "delete", id: instance.id });
    toast.success("Número excluído.");
    setRemoving(null);
    refresh();
  }, "Não foi possível excluir o número.");

  const teamName = (id: number | null | undefined) => teams.find((t) => t.id === id)?.nome ?? null;

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Números de WhatsApp</h2>
            <p className="text-sm text-muted-foreground">Cada número conectado recebe e envia as conversas do AriiaTalk.</p>
          </div>
          {(list.data ?? []).length > 0 && (
            <Button variant="outline" size="sm" disabled={busyId === "sync"} onClick={() => void syncAll()}>
              {busyId === "sync" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Atualizar situação
            </Button>
          )}
        </div>
        <form onSubmit={create} className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
          <div className="min-w-0 flex-1 basis-48 space-y-1">
            <Label htmlFor="novo-numero-nome">Nome do número</Label>
            <Input id="novo-numero-nome" placeholder="Ex.: Suporte" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="min-w-0 flex-1 basis-40 space-y-1">
            <Label htmlFor="novo-numero-equipe">Equipe das novas conversas</Label>
            <TeamSelect id="novo-numero-equipe" value={team} teams={teams} onChange={setTeam} />
          </div>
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
                <li key={instance.id} data-testid={`numero-${instance.id}`} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Smartphone className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate font-medium">{instance.nome}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {instance.telefone ? `+${instance.telefone}` : "Telefone aparece após conectar"}
                        {teamName(instance.equipe_id) && ` · Equipe ${teamName(instance.equipe_id)}`}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{checkedAt(instance.ultima_sincronizacao_em)}</p>
                    </div>
                    <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", status.className)}>{status.label}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {instance.status !== "connected" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void connect(instance)}><QrCode className="h-4 w-4" />Conectar</Button>}
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void checkStatus(instance)}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Verificar</Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="h-9 w-9" disabled={busy} aria-label={`Mais ações de ${instance.nome}`}><MoreVertical className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing({ instance, nome: instance.nome, equipe_id: instance.equipe_id ?? null })}><Pencil className="h-4 w-4" />Editar nome e equipe</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => void enableReceiving(instance)}><Plug className="h-4 w-4" />Reativar recebimento</DropdownMenuItem>
                          {instance.status !== "disconnected" && <DropdownMenuItem onSelect={() => void disconnect(instance)}><Unplug className="h-4 w-4" />Desconectar</DropdownMenuItem>}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setRemoving(instance)}><Trash2 className="h-4 w-4" />Excluir número</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  {!instance.recebimento_ok && (
                    <p role="alert" className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 flex-1">Recebimento inativo: as mensagens que chegam neste número não aparecem no AriiaTalk.</span>
                      <button type="button" disabled={busy} onClick={() => void enableReceiving(instance)} className="font-medium underline underline-offset-2 disabled:opacity-50">Ativar recebimento</button>
                    </p>
                  )}
                  {instance.status === "error" && (
                    <p className="mt-2 text-xs text-destructive">Este número não foi encontrado no serviço do WhatsApp. Exclua e cadastre de novo se o problema continuar.</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={!!qr} onOpenChange={(open) => !open && setQr(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Conectar {qr?.instance.nome}</DialogTitle><DialogDescription>No aparelho, abra o WhatsApp, vá em Aparelhos conectados e leia o código. Esta janela fecha sozinha quando conectar.</DialogDescription></DialogHeader>
          {qr?.code
            ? <img src={qrImageSource(qr.code)} alt="QR Code para conectar o WhatsApp" className="mx-auto h-64 w-64 rounded-md border bg-white p-2" />
            : <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">O WhatsApp não devolveu um QR Code. O número pode já estar conectado: use Verificar.</p>}
          <DialogFooter>
            {qr && <Button variant="outline" disabled={busyId === qr.instance.id} onClick={() => void connect(qr.instance)}>Gerar novo código</Button>}
            {qr && <Button disabled={busyId === qr.instance.id} onClick={() => void checkStatus(qr.instance)}>Já li o código</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Editar número</DialogTitle><DialogDescription>A equipe escolhida recebe as novas conversas deste número. As conversas que já existem não mudam.</DialogDescription></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="editar-numero-nome">Nome</Label>
                <Input id="editar-numero-nome" maxLength={50} value={editing.nome} onChange={(e) => setEditing({ ...editing, nome: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="editar-numero-equipe">Equipe das novas conversas</Label>
                <TeamSelect id="editar-numero-equipe" value={editing.equipe_id} teams={teams} onChange={(equipe_id) => setEditing({ ...editing, equipe_id })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button disabled={!editing?.nome.trim() || (!!editing && busyId === editing.instance.id)} onClick={() => void saveEdit()}>Salvar</Button>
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
