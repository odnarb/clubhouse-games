import {
  Firestore,
  FieldPath,
  type Transaction as FirestoreTransaction,
} from "@google-cloud/firestore";

export type Filter = { field: string; op: "==" | "array-contains" | ">=" | "<="; value: unknown };
export type Query = {
  filters?: Filter[];
  orderBy?: string;
  direction?: "asc" | "desc";
  limit?: number;
  /** Document-ID cursor; use only without another orderBy. */
  afterId?: string;
};
export interface Reader {
  get<T>(collection: string, id: string): Promise<T | null>;
  list<T>(collection: string, query?: Query): Promise<T[]>;
}
export interface Transaction extends Reader {
  set<T extends object>(collection: string, id: string, value: T): void;
  delete(collection: string, id: string): void;
}
export interface Store extends Reader {
  kind: "memory" | "firestore";
  transact<T>(run: (tx: Transaction) => Promise<T>): Promise<T>;
}
const copy = <T>(x: T): T => structuredClone(x);
const key = (collection: string, id: string) => `${collection}/${id}`;
const fieldValue = (value: unknown, field: string): any =>
  field.split(".").reduce((v: any, p) => v?.[p], value);
function select<T>(values: T[], query: Query = {}): T[] {
  let result = values.filter((value) =>
    (query.filters ?? []).every((f) => {
      const item = fieldValue(value, f.field);
      if (f.op === "array-contains") return Array.isArray(item) && item.includes(f.value);
      if (f.op === ">=") return item >= (f.value as any);
      if (f.op === "<=") return item <= (f.value as any);
      return item === f.value;
    }),
  );
  if (query.orderBy)
    result = result.sort((a, b) => {
      const av = fieldValue(a, query.orderBy!),
        bv = fieldValue(b, query.orderBy!);
      return (av === bv ? 0 : av < bv ? -1 : 1) * (query.direction === "desc" ? -1 : 1);
    });
  else
    result = result.sort((a, b) => {
      const av = String(fieldValue(a, "id")),
        bv = String(fieldValue(b, "id"));
      return av === bv ? 0 : av < bv ? -1 : 1;
    });
  if (query.afterId) {
    if (query.orderBy) throw new Error("Document cursor cannot be combined with another sort.");
    result = result.filter((value) => String(fieldValue(value, "id")) > query.afterId!);
  }
  return result.slice(0, query.limit ?? 200);
}

/** Test/local adapter: serializes transactions and rolls back unsuccessful operations. Never select in deployed environments. */
export class MemoryStore implements Store {
  kind = "memory" as const;
  private data = new Map<string, object>();
  private tail: Promise<unknown> = Promise.resolve();
  async get<T>(collection: string, id: string) {
    return copy((this.data.get(key(collection, id)) as T) ?? null);
  }
  async list<T>(collection: string, query?: Query) {
    return copy(
      select(
        [...this.data.entries()]
          .filter(([k]) => k.startsWith(`${collection}/`))
          .map(([, v]) => v as T),
        query,
      ),
    );
  }
  transact<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
    const job = this.tail.then(async () => {
      const draft = new Map([...this.data].map(([k, v]) => [k, copy(v)]));
      const tx: Transaction = {
        get: async <V>(c: string, id: string) => copy((draft.get(key(c, id)) as V) ?? null),
        list: async <V>(c: string, q?: Query) =>
          copy(
            select(
              [...draft.entries()].filter(([k]) => k.startsWith(`${c}/`)).map(([, v]) => v as V),
              q,
            ),
          ),
        set: (c, id, value) => {
          draft.set(key(c, id), copy(value));
        },
        delete: (c, id) => {
          draft.delete(key(c, id));
        },
      };
      const result = await run(tx);
      this.data = draft;
      return result;
    });
    this.tail = job.catch(() => {});
    return job;
  }
}

export class FirestoreStore implements Store {
  kind = "firestore" as const;
  constructor(
    readonly db = new Firestore({
      projectId: process.env.FIRESTORE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT,
      ignoreUndefinedProperties: false,
    }),
  ) {}
  private query(collection: string, options: Query = {}) {
    let query: FirebaseFirestore.Query = this.db.collection(collection);
    for (const f of options.filters ?? []) query = query.where(f.field, f.op, f.value);
    if (options.orderBy) query = query.orderBy(options.orderBy, options.direction ?? "asc");
    if (options.afterId) {
      if (options.orderBy) throw new Error("Document cursor cannot be combined with another sort.");
      query = query
        .orderBy(FieldPath.documentId())
        .startAfter(this.db.collection(collection).doc(options.afterId));
    }
    return query.limit(options.limit ?? 200);
  }
  async get<T>(collection: string, id: string) {
    const doc = await this.db.collection(collection).doc(id).get();
    return doc.exists ? (doc.data() as T) : null;
  }
  async list<T>(collection: string, query?: Query) {
    return (await this.query(collection, query).get()).docs.map((d) => d.data() as T);
  }
  transact<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.runTransaction(async (native: FirestoreTransaction) => {
      const pending = new Map<string, object | null>();
      const tx: Transaction = {
        get: async <V>(c: string, id: string) => {
          if (pending.has(key(c, id))) return copy(pending.get(key(c, id)) as V | null);
          const doc = await native.get(this.db.collection(c).doc(id));
          return doc.exists ? (doc.data() as V) : null;
        },
        list: async <V>(c: string, q?: Query) =>
          (await native.get(this.query(c, q))).docs.map((d) => d.data() as V),
        set: (c, id, value) => {
          pending.set(key(c, id), copy(value));
        },
        delete: (c, id) => {
          pending.set(key(c, id), null);
        },
      };
      const result = await run(tx);
      // All native reads precede all writes, including reads requested after a logical set.
      for (const [path, value] of pending)
        value === null ? native.delete(this.db.doc(path)) : native.set(this.db.doc(path), value);
      return result;
    });
  }
}
