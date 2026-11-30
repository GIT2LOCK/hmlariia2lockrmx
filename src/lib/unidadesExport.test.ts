import { describe, expect, it } from "vitest";
import { buildUnidadesExportRows } from "./unidadesExport";

const unidade = {
  id: 7, nome_unidade: "loja centro", codigo_unidade: "101", cnpj: "12345678000190",
  logradouro: "Rua A", numero: "10", bairro: "Centro", cidade: "São Paulo", estado: "SP", cep: "01000-000",
  empresas: { nome_fantasia: "ACME", razao_social: "ACME LTDA", cnpj: "99999999000199" },
};
const link = (id: number, extra: object = {}) => ({
  id, unidade_id: 7, operadoras: { nome: `OP${id}`, telefone: `0800-${id}` },
  observacoes: `obs ${id}`, dados_abertura_chamado: [{ designacao: `CIRC-${id}` }], ...extra,
});

describe("exportação de unidades", () => {
  it("traz os dados da unidade e uma coluna por WAN, com circuito, observação e contato da operadora", () => {
    const [row] = buildUnidadesExportRows([unidade], [link(2), link(1)]);
    expect(row["Unidade"]).toBe("LOJA CENTRO");
    expect(row["Razão social"]).toBe("ACME LTDA");
    expect(row["CNPJ"]).toBe("12.345.678/0001-90");
    expect(row["Endereço"]).toBe("Rua A, 10 - Centro - São Paulo/SP - CEP 01000-000");
    expect(row["WAN 1 - Operadora"]).toBe("OP1");
    expect(row["WAN 1 - Nº do circuito (designação)"]).toBe("CIRC-1");
    expect(row["WAN 1 - Observação"]).toBe("obs 1");
    expect(row["WAN 1 - Contato da operadora"]).toBe("0800-1");
    expect(row["WAN 2 - Operadora"]).toBe("OP2");
    expect(row["WAN 2 - Contato da operadora"]).toBe("0800-2");
  });

  it("coloca o link principal como WAN 1 e deixa a WAN 2 vazia quando só há um link", () => {
    const [a] = buildUnidadesExportRows([unidade], [link(1), link(2, { finalidade: "principal" })]);
    expect(a["WAN 1 - Operadora"]).toBe("OP2");
    const [b] = buildUnidadesExportRows([unidade], [link(1)]);
    expect(b["WAN 2 - Operadora"]).toBe("");
  });

  it("usa a razão social da unidade e, sem CNPJ na unidade, o CNPJ do contrato do link", () => {
    const u = { id: 7, nome_unidade: "x", antiga_razao: "LOJA X LTDA", empresas: { nome_fantasia: "ACME", razao_social: null, cnpj: null } };
    const [row] = buildUnidadesExportRows([u], [link(1, { dados_abertura_chamado: [{ cnpj_abertura: "11222333000144" }] })]);
    expect(row["Razão social"]).toBe("LOJA X LTDA");
    expect(row["CNPJ"]).toBe("11.222.333/0001-44");
    expect(row["WAN 1 - Razão social do contrato"]).toBe("LOJA X LTDA");
  });

  it("não exporta códigos internos nem senhas", () => {
    const [row] = buildUnidadesExportRows([unidade], [link(1, { pppoe_senha: "segredo" })]);
    const keys = Object.keys(row).join("|").toLowerCase();
    expect(keys).not.toMatch(/\bid\b|senha/);
    expect(Object.values(row)).not.toContain("segredo");
    expect(Object.values(row)).not.toContain("7");
  });
});
