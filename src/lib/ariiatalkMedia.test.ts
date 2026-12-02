import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES, evolutionMediaRequest, isSafeKey, isUploadKeyOf, mediaConfigFrom, mediaKind, objectKeyFromUrl,
  presignUrl, safeFileName, uploadKey, uploadProblem,
} from "../../supabase/functions/_shared/ariiatalkMedia";

const env = (values: Record<string, string>) => (name: string) => values[name];
const full = { MINIO_ENDPOINT: "https://s3.exemplo.com.br/", MINIO_BUCKET: "evolution", MINIO_ACCESS_KEY: "chave", MINIO_SECRET_KEY: "segredo" };

describe("arquivos do AriiaTalk no MinIO", () => {
  it("só considera o MinIO configurado com endereço https e as quatro informações", () => {
    expect(mediaConfigFrom(env(full))).toEqual({ endpoint: "https://s3.exemplo.com.br", bucket: "evolution", accessKey: "chave", secretKey: "segredo", region: "us-east-1" });
    expect(mediaConfigFrom(env({ ...full, MINIO_SECRET_KEY: "" }))).toBeNull();
    expect(mediaConfigFrom(env({ ...full, MINIO_ENDPOINT: "http://s3.exemplo.com.br" }))).toBeNull();
    expect(mediaConfigFrom(env({ ...full, MINIO_ENDPOINT: "https://s3.exemplo.com.br/painel" }))).toBeNull();
  });

  it("guarda só o caminho do arquivo dentro do nosso bucket, nunca o endereço temporário", () => {
    expect(objectKeyFromUrl("http://minio:9000/evolution/inst-1/5511%40s.whatsapp.net/imageMessage/ABC.jpeg?X-Amz-Signature=x", "evolution"))
      .toBe("inst-1/5511@s.whatsapp.net/imageMessage/ABC.jpeg");
    expect(objectKeyFromUrl("https://evolution.s3.exemplo.com/inst/a.pdf", "evolution")).toBe("inst/a.pdf");
    expect(objectKeyFromUrl("https://outro.com/outro-bucket/a.pdf", "evolution")).toBeNull();
    expect(objectKeyFromUrl("https://s3.exemplo.com/evolution/../segredo", "evolution")).toBeNull();
    expect(objectKeyFromUrl(undefined, "evolution")).toBeNull();
  });

  it("recusa caminhos que saem da pasta", () => {
    expect(isSafeKey("a/b.jpg")).toBe(true);
    for (const bad of ["", "/a", "a/../b", "a//b", "a\\b", null]) expect(isSafeKey(bad)).toBe(false);
  });

  it("um arquivo só pode ser enviado na conversa para a qual foi carregado", () => {
    const key = uploadKey("conversa-1", "id-1", "Relatório final (v2).pdf");
    expect(key).toBe("ariiatalk/envios/conversa-1/id-1/Relatorio_final_v2_.pdf");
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

  it("gera endereço temporário estável para o mesmo instante, com prazo e nome de download", async () => {
    const config = mediaConfigFrom(env(full))!;
    const now = new Date("2026-12-02T16:00:00.000Z");
    const a = await presignUrl(config, { key: "inst/a b.pdf", method: "GET", expires: 7200, downloadName: "nota fiscal.pdf", now });
    const b = await presignUrl(config, { key: "inst/a b.pdf", method: "GET", expires: 7200, downloadName: "nota fiscal.pdf", now });
    expect(a).toBe(b);
    const url = new URL(a);
    expect(url.origin + url.pathname).toBe("https://s3.exemplo.com.br/evolution/inst/a%20b.pdf");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("7200");
    expect(url.searchParams.get("X-Amz-Date")).toBe("20261202T160000Z");
    expect(url.searchParams.get("response-content-disposition")).toBe('attachment; filename="nota_fiscal.pdf"');
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("segredo");
    const put = await presignUrl(config, { key: "inst/a b.pdf", method: "PUT", expires: 7200, now });
    expect(new URL(put).searchParams.get("X-Amz-Signature")).not.toBe(url.searchParams.get("X-Amz-Signature"));
  });
});
