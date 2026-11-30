import * as XLSX from "xlsx";
import { CONFIG_REDE_OPTIONS, TIPO_LINK_OPTIONS } from "@/lib/operadoras";
import { formatCnpjMask } from "@/lib/validators";

export interface ExportUnidade {
  id: number;
  nome_unidade: string;
  codigo_unidade?: string | null;
  cnpj?: string | null;
  antiga_razao?: string | null;
  telefone?: string | null;
  email?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  observacoes?: string | null;
  empresas?: { nome_fantasia?: string | null; razao_social?: string | null; cnpj?: string | null } | null;
}

export interface ExportLink {
  id: number;
  unidade_id: number;
  finalidade?: string | null;
  tipo_link?: string | null;
  tipo_autenticacao?: string | null;
  velocidade_download?: string | null;
  velocidade_upload?: string | null;
  ip_estatico?: string | null;
  telefone_operadora?: string | null;
  observacoes?: string | null;
  operadoras?: { nome?: string | null; telefone?: string | null } | null;
  dados_abertura_chamado?: Array<{
    designacao?: string | null;
    numero_contrato?: string | null;
    numero_cliente?: string | null;
    razao_social_abertura?: string | null;
    cnpj_abertura?: string | null;
  }> | null;
}

export type ExportRow = Record<string, string>;

const text = (v?: string | null) => (v ?? "").toString().trim();
const label = (opts: { value: string; label: string }[], v?: string | null) =>
  opts.find((o) => o.value === v)?.label ?? text(v);
const cnpj = (v?: string | null) => (text(v) ? formatCnpjMask(text(v)) : "");

export const formatEndereco = (u: ExportUnidade) => {
  const rua = [text(u.logradouro), text(u.numero)].filter(Boolean).join(", ");
  const cidade = [text(u.cidade), text(u.estado)].filter(Boolean).join("/");
  const cep = text(u.cep) ? `CEP ${text(u.cep)}` : "";
  return [rua, text(u.complemento), text(u.bairro), cidade, cep].filter(Boolean).join(" - ");
};

/** WAN order: the link marked "principal" first, then the order they were registered. */
export const orderLinks = (links: ExportLink[]) =>
  [...links].sort((a, b) => {
    const pa = a.finalidade === "principal" ? 0 : 1;
    const pb = b.finalidade === "principal" ? 0 : 1;
    return pa - pb || a.id - b.id;
  });

const WAN_FIELDS: Array<[string, (l: ExportLink) => string]> = [
  ["Operadora", (l) => text(l.operadoras?.nome)],
  ["Tipo de link", (l) => label(TIPO_LINK_OPTIONS, l.tipo_link)],
  ["Configuração de rede", (l) => label(CONFIG_REDE_OPTIONS, l.tipo_autenticacao)],
  ["Velocidade (down/up)", (l) => [text(l.velocidade_download), text(l.velocidade_upload)].filter(Boolean).join(" / ")],
  ["IP fixo", (l) => text(l.ip_estatico)],
  ["Nº do circuito (designação)", (l) => text(l.dados_abertura_chamado?.[0]?.designacao)],
  ["Nº do contrato", (l) => text(l.dados_abertura_chamado?.[0]?.numero_contrato)],
  ["Nº do cliente", (l) => text(l.dados_abertura_chamado?.[0]?.numero_cliente)],
  ["Razão social do contrato", (l) => text(l.dados_abertura_chamado?.[0]?.razao_social_abertura)],
  ["CNPJ do contrato", (l) => cnpj(l.dados_abertura_chamado?.[0]?.cnpj_abertura)],
  ["Contato da operadora", (l) => text(l.operadoras?.telefone) || text(l.telefone_operadora)],
  ["Observação", (l) => text(l.observacoes)],
];

/** One row per unit, with a block of columns per WAN. Never includes internal IDs or passwords. */
export const buildUnidadesExportRows = (unidades: ExportUnidade[], links: ExportLink[]): ExportRow[] => {
  const byUnit = new Map<number, ExportLink[]>();
  links.forEach((l) => byUnit.set(l.unidade_id, [...(byUnit.get(l.unidade_id) || []), l]));
  const wanCount = Math.max(2, ...unidades.map((u) => (byUnit.get(u.id) || []).length));

  return unidades.map((u) => {
    const unitLinks = orderLinks(byUnit.get(u.id) || []);
    const contratos = unitLinks.map((l) => l.dados_abertura_chamado?.[0]).filter(Boolean);
    // The unit's own registration comes first; the link contract and the company only fill gaps.
    const razao = text(u.antiga_razao)
      || text(contratos.find((c) => text(c.razao_social_abertura))?.razao_social_abertura)
      || text(u.empresas?.razao_social);
    const cnpjUnidade = cnpj(u.cnpj)
      || cnpj(contratos.find((c) => text(c.cnpj_abertura))?.cnpj_abertura)
      || cnpj(u.empresas?.cnpj);
    const row: ExportRow = {
      "Unidade": text(u.nome_unidade).toUpperCase(),
      "Código (UDM)": text(u.codigo_unidade),
      "Empresa": text(u.empresas?.nome_fantasia),
      "Razão social": razao,
      "CNPJ": cnpjUnidade,
      "Endereço": formatEndereco(u),
      "Telefone": text(u.telefone),
      "E-mail": text(u.email),
      "Observações da unidade": text(u.observacoes),
    };
    for (let i = 0; i < wanCount; i++) {
      const link = unitLinks[i];
      WAN_FIELDS.forEach(([name, get]) => {
        const value = link ? get(link) : "";
        row[`WAN ${i + 1} - ${name}`] = link && !value && name === "Razão social do contrato" ? razao : value;
      });
    }
    return row;
  });
};

export const buildUnidadesWorkbook = (rows: ExportRow[]) => {
  const sheet = XLSX.utils.json_to_sheet(rows);
  const headers = Object.keys(rows[0] || {});
  sheet["!cols"] = headers.map((h) => ({
    wch: Math.min(50, Math.max(h.length, ...rows.map((r) => (r[h] || "").length)) + 2),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Unidades");
  return wb;
};

export const downloadUnidadesExcel = (rows: ExportRow[]) => {
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(buildUnidadesWorkbook(rows), `unidades-${stamp}.xlsx`);
};
