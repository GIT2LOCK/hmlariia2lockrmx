// In-memory stand-in for the database client, for tests only (never imported by a function).
// It behaves like the calls AriiaTalk makes: filters, ordering, single rows, unique rules,
// conditional updates and joined rows. No real database, no network.
// deno-lint-ignore-file no-explicit-any
type Row = Record<string, any>;
type Tables = Record<string, Row[]>;
type DbError = { code: string; message: string };
type Options = {
  /** Unique rules per table, like the real indexes; rows with a null in the rule are ignored. */
  unique?: Record<string, string[][]>;
  /** Joined rows: table -> name used in select -> how to find it. */
  embed?: Record<string, Record<string, (row: Row, tables: Tables) => Row | null>>;
  /** Column defaults per table. */
  defaults?: Record<string, () => Row>;
  rpc?: Record<string, (args: Row, tables: Tables) => unknown>;
};

export function createFakeDb(seed: Tables, options: Options = {}) {
  const tables: Tables = structuredClone(seed);
  const failures = new Map<string, DbError>();
  const log: string[] = [];
  const rows = (table: string) => (tables[table] ??= []);

  const collides = (table: string, candidate: Row, self?: Row) =>
    (options.unique?.[table] ?? []).some((cols) =>
      cols.every((c) => candidate[c] !== null && candidate[c] !== undefined) &&
      rows(table).some((r) => r !== self && cols.every((c) => r[c] === candidate[c])));

  class Query {
    private filters: Array<(r: Row) => boolean> = [];
    private sort: Array<{ col: string; asc: boolean }> = [];
    private max: number | null = null;
    private one: "single" | "maybeSingle" | null = null;
    private returning = false;
    private columns = "*";
    constructor(private table: string, private op: "select" | "insert" | "update" | "upsert" | "delete", private payload?: any, private conflict?: string[]) {}

    select(columns = "*") { this.returning = true; this.columns = columns; return this; }
    eq(col: string, value: unknown) { this.filters.push((r) => r[col] === value); return this; }
    neq(col: string, value: unknown) { this.filters.push((r) => r[col] !== value); return this; }
    in(col: string, values: unknown[]) { this.filters.push((r) => values.includes(r[col])); return this; }
    is(col: string, value: unknown) { this.filters.push((r) => (r[col] ?? null) === value); return this; }
    not(col: string, operator: string, value: unknown) {
      if (operator !== "is") throw new Error(`fake db: not(${operator}) not supported`);
      this.filters.push((r) => (r[col] ?? null) !== value); return this;
    }
    gt(col: string, value: any) { this.filters.push((r) => r[col] > value); return this; }
    gte(col: string, value: any) { this.filters.push((r) => r[col] >= value); return this; }
    lt(col: string, value: any) { this.filters.push((r) => r[col] < value); return this; }
    order(col: string, opts?: { ascending?: boolean }) { this.sort.push({ col, asc: opts?.ascending !== false }); return this; }
    limit(n: number) { this.max = n; return this; }
    single() { this.one = "single"; return this.run(); }
    maybeSingle() { this.one = "maybeSingle"; return this.run(); }
    then<A, B>(ok: (value: { data: any; error: DbError | null }) => A, fail?: (reason: unknown) => B) { return this.run().then(ok, fail); }

    private matching() { return rows(this.table).filter((r) => this.filters.every((f) => f(r))); }

    private shape(found: Row[]) {
      let out = found.map((r) => {
        const copy = structuredClone(r);
        for (const [name, find] of Object.entries(options.embed?.[this.table] ?? {})) {
          if (this.columns.includes(`${name}(`)) copy[name] = structuredClone(find(r, tables));
        }
        return copy;
      });
      for (const { col, asc } of [...this.sort].reverse()) {
        out = [...out].sort((a, b) => (a[col] === b[col] ? 0 : (a[col] ?? "") > (b[col] ?? "") ? 1 : -1) * (asc ? 1 : -1));
      }
      if (this.max !== null) out = out.slice(0, this.max);
      if (!this.one) return { data: out, error: null };
      if (out.length === 1) return { data: out[0], error: null };
      if (out.length === 0 && this.one === "maybeSingle") return { data: null, error: null };
      return { data: null, error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" } };
    }

    private insertRow(values: Row): Row | DbError {
      const row = { id: crypto.randomUUID(), criado_em: new Date().toISOString(), ...(options.defaults?.[this.table]?.() ?? {}), ...structuredClone(values) };
      if (collides(this.table, row)) return { code: "23505", message: `duplicate key value violates unique constraint on ${this.table}` };
      rows(this.table).push(row);
      return row;
    }

    private async run(): Promise<{ data: any; error: DbError | null }> {
      log.push(`${this.op}:${this.table}`);
      const failure = failures.get(`${this.op}:${this.table}`);
      if (failure) { failures.delete(`${this.op}:${this.table}`); return { data: null, error: failure }; }

      if (this.op === "select") return this.shape(this.matching());

      let changed: Row[] = [];
      if (this.op === "insert") {
        for (const values of Array.isArray(this.payload) ? this.payload : [this.payload]) {
          const row = this.insertRow(values);
          if ("code" in row && "message" in row && !("id" in row)) return { data: null, error: row as DbError };
          changed.push(row as Row);
        }
      } else if (this.op === "upsert") {
        const existing = rows(this.table).find((r) => (this.conflict ?? ["id"]).every((c) => r[c] === this.payload[c]));
        if (existing) { Object.assign(existing, structuredClone(this.payload)); changed = [existing]; }
        else {
          const row = this.insertRow(this.payload);
          if (!("id" in row)) return { data: null, error: row as DbError };
          changed = [row as Row];
        }
      } else if (this.op === "update") {
        const targets = this.matching();
        for (const row of targets) if (collides(this.table, { ...row, ...this.payload }, row)) return { data: null, error: { code: "23505", message: `duplicate key value violates unique constraint on ${this.table}` } };
        for (const row of targets) Object.assign(row, structuredClone(this.payload));
        changed = targets;
      } else {
        changed = this.matching();
        tables[this.table] = rows(this.table).filter((r) => !changed.includes(r));
      }
      return this.returning ? this.shape(changed) : { data: null, error: null };
    }
  }

  // Pretend private Storage: files in memory, with the same answers the real one gives.
  const files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const storageLog: string[] = [];
  let storageDown = false;
  const down = { data: null, error: { message: "storage unavailable", statusCode: "503" } };
  const storage = {
    from(bucket: string) {
      const address = (path: string) => `https://storage.test/object/sign/${bucket}/${path}?token=t${storageLog.length}`;
      return {
        upload(path: string, body: Uint8Array, opts: { contentType?: string; upsert?: boolean } = {}) {
          storageLog.push(`upload:${path}`);
          if (storageDown) return Promise.resolve(down);
          if (files.has(path) && !opts.upsert) return Promise.resolve({ data: null, error: { message: "The resource already exists", statusCode: "409" } });
          files.set(path, { bytes: body, contentType: opts.contentType ?? "application/octet-stream" });
          return Promise.resolve({ data: { path }, error: null });
        },
        createSignedUrl(path: string) {
          storageLog.push(`sign:${path}`);
          if (storageDown) return Promise.resolve(down);
          return Promise.resolve(files.has(path) ? { data: { signedUrl: address(path) }, error: null } : { data: null, error: { message: "Object not found", statusCode: "404" } });
        },
        createSignedUrls(paths: string[]) {
          storageLog.push(`sign-many:${paths.length}`);
          if (storageDown) return Promise.resolve(down);
          return Promise.resolve({ data: paths.map((path) => ({ path, signedUrl: files.has(path) ? address(path) : null, error: files.has(path) ? null : "not found" })), error: null });
        },
        createSignedUploadUrl(path: string) {
          storageLog.push(`sign-upload:${path}`);
          if (storageDown) return Promise.resolve(down);
          return Promise.resolve({ data: { path, token: `up:${path}`, signedUrl: address(path) }, error: null });
        },
        list(folder: string, opts: { search?: string } = {}) {
          storageLog.push(`list:${folder}`);
          if (storageDown) return Promise.resolve(down);
          const found = [...files.entries()].filter(([path]) => path.startsWith(`${folder}/`) && !path.slice(folder.length + 1).includes("/"))
            .map(([path, file]) => ({ name: path.slice(folder.length + 1), metadata: { size: file.bytes.length, mimetype: file.contentType } }))
            .filter((f) => !opts.search || f.name.includes(opts.search));
          return Promise.resolve({ data: found, error: null });
        },
      };
    },
  };

  return {
    tables,
    storage,
    /** Files in the pretend Storage, by path. */
    files,
    /** Every Storage call made, as "operation:path". */
    storageLog,
    setStorageDown(value: boolean) { storageDown = value; },
    /** Every database call made, as "operation:table". */
    log,
    /** Makes the next call of this kind fail once, like a database outage. */
    failNext(operation: "select" | "insert" | "update" | "upsert" | "delete", table: string, error: DbError = { code: "57P01", message: "terminating connection" }) {
      failures.set(`${operation}:${table}`, error);
    },
    from(table: string) {
      return {
        select: (columns = "*") => new Query(table, "select").select(columns),
        insert: (values: Row | Row[]) => new Query(table, "insert", values),
        update: (values: Row) => new Query(table, "update", values),
        upsert: (values: Row, opts?: { onConflict?: string }) => new Query(table, "upsert", values, opts?.onConflict?.split(",").map((c) => c.trim())),
        delete: () => new Query(table, "delete"),
      };
    },
    rpc(name: string, args: Row) {
      const fn = options.rpc?.[name];
      return Promise.resolve(fn ? { data: fn(args, tables), error: null } : { data: null, error: { code: "PGRST202", message: `function ${name} not found` } });
    },
  };
}

/** The unique rules, defaults and joins of the real AriiaTalk tables. */
export function ariiatalkFakeDb(seed: Tables, rpc: Options["rpc"] = {}) {
  return createFakeDb(seed, {
    unique: {
      ariiatalk_conversas: [["instancia_id", "remote_jid"]],
      ariiatalk_mensagens: [["instancia_id", "evolution_message_id"]],
      ariiatalk_leituras: [["conversa_id", "usuario_id"]],
      ariiatalk_pastas: [["criado_por", "nome"]],
    },
    defaults: {
      ariiatalk_conversas: () => ({ status: "aberta", prioridade: "normal", responsavel_id: null, equipe_id: null, contato_id: null, is_grupo: false, primeira_resposta_em: null, ultima_mensagem: null, ultima_mensagem_em: null }),
      ariiatalk_mensagens: () => ({ tentativas: 0, evolution_message_id: null, erro_codigo: null, enviada_em: null, enviado_por: null }),
    },
    embed: {
      ariiatalk_conversas: { ariiatalk_instancias: (row, t) => (t.ariiatalk_instancias ?? []).find((i) => i.id === row.instancia_id) ?? null },
    },
    rpc: {
      fn_ariiatalk_claim_attachment: ({ _id }, t) => {
        const row = (t.ariiatalk_mensagens ?? []).find(r => r.id === _id);
        if (!row || !["pendente", "falha", "importando"].includes(row.anexo_estado)) return false;
        const fresh = (r: Row) => r.anexo_estado === "importando" && Date.parse(r.anexo_estado_em ?? "") > Date.now() - 120000;
        if (fresh(row) || (row.anexo_hash && t.ariiatalk_mensagens.some(r => r.id !== _id && r.anexo_hash === row.anexo_hash && fresh(r)))) return false;
        row.anexo_estado = "importando"; row.anexo_estado_em = new Date().toISOString();
        return true;
      },
      ...rpc,
    },
  });
}
