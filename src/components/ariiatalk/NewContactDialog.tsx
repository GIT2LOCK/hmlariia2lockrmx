import { useState } from "react";
import { LoaderCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { talk, talkErrorMessage } from "@/lib/ariiatalk/api";
import { maskPhoneInput, phoneDigits } from "@/lib/ariiatalkPhoneMask";
import { CATEGORIAS_SUGERIDAS } from "@/lib/ariiatalkTags";
import type { TalkContact } from "@/lib/ariiatalk/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  empresas: { id: number; nome_fantasia: string }[];
  unidades: { id: number; nome_unidade: string; empresa_id: number | null }[];
  onCreated: (contact: TalkContact) => void;
};

const EMPTY = { nome: "", telefone: "", empresa_id: "", unidade_id: "", categoria: "" };
const selectClass = "mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm";

export default function NewContactDialog({ open, onOpenChange, empresas, unidades, onCreated }: Props) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phoneDigits(form.telefone);
    if (form.nome.trim().length < 2) return setError("Informe o nome do contato.");
    if (digits.length < 10 || digits.length > 15) return setError("Informe um telefone válido com DDD, com 10 a 15 dígitos.");
    setSaving(true);
    setError(null);
    try {
      const { contact } = await talk<{ contact: TalkContact }>("conversas", {
        action: "create_contact", nome: form.nome, telefone: digits,
        empresa_id: form.empresa_id ? Number(form.empresa_id) : null,
        unidade_id: form.unidade_id ? Number(form.unidade_id) : null,
        categoria: form.categoria,
      });
      setForm(EMPTY);
      onCreated(contact);
      onOpenChange(false);
    } catch (err) {
      setError(talkErrorMessage(err, "Não foi possível salvar o contato. Tente novamente."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Adicionar contato</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <div><Label htmlFor="novo-contato-nome">Nome</Label><Input id="novo-contato-nome" className="mt-1" maxLength={120} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
          <div><Label htmlFor="novo-contato-telefone">Telefone (WhatsApp)</Label><Input id="novo-contato-telefone" className="mt-1" inputMode="tel" placeholder="(11) 91234-5678" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: maskPhoneInput(e.target.value) })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label htmlFor="novo-contato-empresa">Empresa</Label>
              <select id="novo-contato-empresa" className={selectClass} value={form.empresa_id} onChange={(e) => setForm({ ...form, empresa_id: e.target.value, unidade_id: "" })}>
                <option value="">Sem empresa</option>{empresas.map((em) => <option key={em.id} value={em.id}>{em.nome_fantasia}</option>)}
              </select></div>
            <div><Label htmlFor="novo-contato-unidade">Unidade</Label>
              <select id="novo-contato-unidade" className={selectClass} value={form.unidade_id} onChange={(e) => setForm({ ...form, unidade_id: e.target.value })}>
                <option value="">Sem unidade</option>{unidades.filter((u) => !form.empresa_id || String(u.empresa_id) === form.empresa_id).map((u) => <option key={u.id} value={u.id}>{u.nome_unidade}</option>)}
              </select></div>
          </div>
          <div><Label htmlFor="novo-contato-categoria">Categoria</Label>
            <Input id="novo-contato-categoria" className="mt-1" list="novo-contato-categorias" maxLength={40} value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
            <datalist id="novo-contato-categorias">{CATEGORIAS_SUGERIDAS.map((c) => <option key={c} value={c} />)}</datalist></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}Salvar contato</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
