import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES, ATTACHMENTS_BUCKET, evolutionMediaRequest, isSafeKey, isUploadKeyOf, mediaKind,
  publicAttachment, receivedKey, receivedInfo, importClaimable, safeFileName, uploadKey, uploadProblem,
} from "../../supabase/functions/_shared/ariiatalkMedia";

describe("arquivos privados do AriiaTalk", () => {
  it("usa o bucket privado solicitado", () => expect(ATTACHMENTS_BUCKET).toBe("ariiatalk-attachments"));
  it("recusa caminhos que saem da pasta", () => {
    expect(isSafeKey("a/b.jpg")).toBe(true);
    for (const bad of ["", "/a", "a/../b", "a//b", "a\\b", null]) expect(isSafeKey(bad)).toBe(false);
  });

  it("um arquivo só pode ser enviado na conversa para a qual foi carregado", () => {
    const key = uploadKey("conversa-1", "id-1", "Relatório final (v2).pdf");
    expect(key).toBe("envios/conversa-1/id-1/Relatorio_final_v2_.pdf");
    expect(isUploadKeyOf(key, "conversa-1")).toBe(true);
    expect(isUploadKeyOf(key, "conversa-2")).toBe(false);
    expect(isUploadKeyOf("inst-1/x/imageMessage/a.jpg", "conversa-1")).toBe(false);
  });

  it("limita o envio a 20 MB e exige tipo de arquivo válido", () => {
    expect(MAX_UPLOAD_BYTES).toBe(20 * 1024 * 1024);
    expect(uploadProblem(MAX_UPLOAD_BYTES, "image/png")).toBeNull();
    expect(uploadProblem(MAX_UPLOAD_BYTES + 1, "image/png")).toBe("file_too_large");
    expect(uploadProblem(0, "image/png")).toBe("invalid_file");
    expect(uploadProblem(10, "não é tipo")).toBe("invalid_file");
  });

  it("classifica o arquivo e limpa o nome", () => {
    expect([mediaKind("image/jpeg"), mediaKind("video/mp4"), mediaKind("audio/ogg"), mediaKind("application/pdf"), mediaKind(null)])
      .toEqual(["foto", "vídeo", "áudio", "documento", "documento"]);
    expect(safeFileName("../../etc/senha.txt")).toBe("senha.txt");
    expect(safeFileName("")).toBe("arquivo");
  });

  it("monta o pedido ao WhatsApp com o endereço do arquivo, sem o arquivo em si", () => {
    const base = { number: "5511999990001", url: "https://s3/x", name: "foto.jpg" };
    expect(evolutionMediaRequest({ ...base, mime: "image/jpeg", caption: "Ana:\n\nSegue" })).toEqual({
      path: "sendMedia", body: { number: "5511999990001", mediatype: "image", media: "https://s3/x", mimetype: "image/jpeg", fileName: "foto.jpg", caption: "Ana:\n\nSegue" },
    });
    expect(evolutionMediaRequest({ ...base, mime: "application/pdf", caption: null }).body).toMatchObject({ mediatype: "document" });
    expect(evolutionMediaRequest({ ...base, mime: "audio/ogg", caption: null })).toEqual({ path: "sendWhatsAppAudio", body: { number: "5511999990001", audio: "https://s3/x" } });
    expect(evolutionMediaRequest({ ...base, mime: "audio/ogg", caption: "Ouça" }).body).toMatchObject({ mediatype: "document", caption: "Ouça" });
  });

  it("o conteúdo repetido usa o mesmo caminho sem duplicar", () => {
    const hash = "01".repeat(32);
    expect(receivedKey(hash)).toBe(`recebidos/01/${hash}`);
    expect(receivedKey(hash)).not.toBe(receivedKey("02".repeat(32)));
  });
  it("histórico contém só metadados, sem URLs nem caminhos privados", () => {
    const shown = publicAttachment({ id: "a", anexo_tipo: "foto", anexo_chave: "recebidos/a", anexo_estado: "guardado", anexo_hash: "hash", anexo_miniatura: "miniatura/a", anexo_estado_em: "2026-12-03" });
    expect(shown).toEqual({ id: "a", anexo_tipo: "foto", anexo_estado: "guardado", tem_miniatura: true });
  });
  it("usa a identificação de conteúdo recebida sem guardar base64", () => {
    const hash = btoa(String.fromCharCode(...new Uint8Array(32).fill(1)));
    expect(receivedInfo({ imageMessage: { fileSha256: hash } }).hash).toBe("01".repeat(32));
    expect(receivedInfo({ imageMessage: { fileSha256: "AAAA" } }).hash).toBeNull();
  });
  it("só recupera uma importação pendente, falha ou interrompida há mais de dois minutos", () => {
    const now = Date.parse("2026-12-03T14:00:00Z");
    expect(importClaimable({ anexo_estado: "importando", anexo_estado_em: "2026-12-03T13:59:00Z" }, now)).toBe(false);
    expect(importClaimable({ anexo_estado: "importando", anexo_estado_em: "2026-12-03T13:57:00Z" }, now)).toBe(true);
    expect(importClaimable({ anexo_estado: "guardado" }, now)).toBe(false);
    expect(importClaimable({ anexo_estado: "falha" }, now)).toBe(true);
  });
});
