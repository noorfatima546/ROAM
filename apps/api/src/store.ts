// ROAM local data store — Prisma-like subset, file-backed JSON, zero downloads.
//
// Used ONLY when the generated Prisma client is unavailable (see src/db.ts):
// the Prisma engine binaries cannot be downloaded in this environment, so for
// local dev the API runs on this store instead, persisting to dev.db.json.
// The Prisma schema in prisma/schema.prisma remains the production data model
// (Postgres via Prisma); this store mirrors its models and field names so the
// existing routes compile and behave the same against either backend.
//
// Supported per model: findMany({where, orderBy, take, include}), findUnique,
// findFirst, create (incl. nested members/budget creates on trip), update,
// updateMany, delete (trip delete cascades like the schema's onDelete:
// Cascade, and detaches saved places), deleteMany, upsert, count.
// Where supports: equality, {in}, {gte,lte,gt,lt}, {contains} (case-insensitive),
// AND/OR/NOT, and relation filters such as members: {some: {...}}.
// Only Node built-ins are used (node:fs, node:path).
import * as fs from "node:fs";
import * as path from "node:path";

export const MODELS = [
  "user",
  "trip",
  "tripMember",
  "itineraryEntry",
  "savedPlace",
  "budget",
  "budgetExpense",
  "inboxItem",
  "reminder",
  "bookingSearch",
  "traveller",
  "connection",
  "buddyReport",
  "buddyBlock",
  "message",
  "travelRequest",
  "mcpConnection",
  "mcpActivity",
  "comment",
  "tripVote",
  "passwordResetToken",
] as const;

export type ModelName = (typeof MODELS)[number];

type Row = Record<string, any>;

// dev.db.json lives next to src/ and dist/ (apps/api/dev.db.json either way).
const DB_PATH = path.join(__dirname, "..", "dev.db.json");

interface Relation {
  model: ModelName;
  /** field on the related row to match */
  foreignKey: string;
  /** field on this row to match it against */
  localKey: string;
  many: boolean;
}

// Relation map used for `include` and for relation filters in `where`.
const RELATIONS: Record<string, Record<string, Relation>> = {
  trip: {
    members: { model: "tripMember", foreignKey: "tripId", localKey: "id", many: true },
    itinerary: { model: "itineraryEntry", foreignKey: "tripId", localKey: "id", many: true },
    budget: { model: "budget", foreignKey: "tripId", localKey: "id", many: false },
    expenses: { model: "budgetExpense", foreignKey: "tripId", localKey: "id", many: true },
    comments: { model: "comment", foreignKey: "tripId", localKey: "id", many: true },
    votes: { model: "tripVote", foreignKey: "tripId", localKey: "id", many: true },
    savedPlaces: { model: "savedPlace", foreignKey: "tripId", localKey: "id", many: true },
    reminders: { model: "reminder", foreignKey: "tripId", localKey: "id", many: true },
  },
  tripMember: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
    user: { model: "user", foreignKey: "id", localKey: "userId", many: false },
  },
  itineraryEntry: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
  },
  savedPlace: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
    user: { model: "user", foreignKey: "id", localKey: "userId", many: false },
  },
  budget: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
  },
  budgetExpense: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
  },
  inboxItem: {
    user: { model: "user", foreignKey: "id", localKey: "userId", many: false },
  },
  reminder: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
    user: { model: "user", foreignKey: "id", localKey: "userId", many: false },
  },
  bookingSearch: {
    user: { model: "user", foreignKey: "id", localKey: "userId", many: false },
  },
  connection: {
    traveller: { model: "traveller", foreignKey: "id", localKey: "toTravellerId", many: false },
    fromUser: { model: "user", foreignKey: "id", localKey: "fromUserId", many: false },
    fromTraveller: { model: "traveller", foreignKey: "id", localKey: "fromTravellerId", many: false },
    toUser: { model: "user", foreignKey: "id", localKey: "toUserId", many: false },
  },
  buddyReport: {
    traveller: { model: "traveller", foreignKey: "id", localKey: "travellerId", many: false },
    reporter: { model: "user", foreignKey: "id", localKey: "reporterId", many: false },
  },
  buddyBlock: {
    traveller: { model: "traveller", foreignKey: "id", localKey: "travellerId", many: false },
    blocker: { model: "user", foreignKey: "id", localKey: "blockerId", many: false },
  },
  message: {
    fromUser: { model: "user", foreignKey: "id", localKey: "fromUserId", many: false },
  },
  travelRequest: {
    user: { model: "user", foreignKey: "id", localKey: "userId", many: false },
  },
  comment: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
  },
  tripVote: {
    trip: { model: "trip", foreignKey: "id", localKey: "tripId", many: false },
  },
};

// Schema defaults for fields the routes/seed omit (mirrors schema.prisma).
const DEFAULTS: Record<string, Record<string, any>> = {
  user: { currency: "EUR", language: "English", interests: "[]", notifications: "{}" },
  tripMember: { role: "Viewer", relation: "Friend", status: "active" },
  itineraryEntry: { category: "sightseeing", aiSuggested: false },
  budget: { total: 0, estimated: 0, spent: 0, perCategory: "{}", splits: "[]" },
  reminder: { leadDays: 7, category: "general", status: "pending" },
  bookingSearch: { adults: 2 },
  traveller: { matchPercent: 0, interests: "[]" },
  connection: { status: "pending" },
  buddyReport: { status: "pending-review" },
  mcpConnection: { scope: "read-only", connected: true },
  travelRequest: { travellers: 1, interests: "[]" },
  comment: { authorName: "Noor" },
  tripVote: {},
};

// Unique constraints (mirrors schema.prisma @unique / @@unique).
// Each entry is the list of fields that must be unique together.
const UNIQUES: Record<string, string[][]> = {
  user: [["email"]],
  tripMember: [["tripId", "email"]],
  tripVote: [["tripId", "name", "userId"]],
  budget: [["tripId"]],
  buddyBlock: [["blockerId", "travellerId"]],
  mcpConnection: [["provider"]],
};

function newId(): string {
  return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function clone<T>(v: T): T {
  if (v === undefined) return v;
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Strip internal bookkeeping fields from a row before returning it. */
function publicRow(row: Row): Row {
  const out: Row = { ...row };
  delete out._seq;
  return out;
}

function isPlainObject(v: any): v is Record<string, any> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

const OPERATOR_KEYS = new Set([
  "equals",
  "not",
  "in",
  "notIn",
  "lt",
  "lte",
  "gt",
  "gte",
  "contains",
  "startsWith",
  "endsWith",
  "mode",
]);

function compareValues(a: any, b: any): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1; // nulls last
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : 1;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

function valueEquals(a: any, b: any): boolean {
  if (a === b) return true;
  if ((a === null || a === undefined) && (b === null || b === undefined)) return true;
  return false;
}

function matchCondition(value: any, cond: any): boolean {
  if (isPlainObject(cond) && Object.keys(cond).some((k) => OPERATOR_KEYS.has(k))) {
    const insensitive =
      cond.mode === "insensitive" ||
      (typeof cond.contains === "string" && true); // contains is case-insensitive in this store
    for (const [op, operand] of Object.entries(cond)) {
      switch (op) {
        case "mode":
          break;
        case "equals":
          if (!valueEquals(value, operand)) return false;
          break;
        case "not":
          if (isPlainObject(operand)) {
            if (matchCondition(value, operand)) return false;
          } else if (valueEquals(value, operand)) return false;
          break;
        case "in":
          if (!Array.isArray(operand) || !operand.some((v) => valueEquals(value, v))) return false;
          break;
        case "notIn":
          if (Array.isArray(operand) && operand.some((v) => valueEquals(value, v))) return false;
          break;
        case "lt":
          if (value === null || value === undefined || compareValues(value, operand) >= 0) return false;
          break;
        case "lte":
          if (value === null || value === undefined || compareValues(value, operand) > 0) return false;
          break;
        case "gt":
          if (value === null || value === undefined || compareValues(value, operand) <= 0) return false;
          break;
        case "gte":
          if (value === null || value === undefined || compareValues(value, operand) < 0) return false;
          break;
        case "contains": {
          if (value === null || value === undefined) return false;
          const hay = String(value);
          const needle = String(operand);
          const ok = insensitive
            ? hay.toLowerCase().includes(needle.toLowerCase())
            : hay.includes(needle);
          if (!ok) return false;
          break;
        }
        case "startsWith":
          if (value === null || value === undefined || !String(value).startsWith(String(operand))) return false;
          break;
        case "endsWith":
          if (value === null || value === undefined || !String(value).endsWith(String(operand))) return false;
          break;
        default:
          break;
      }
    }
    return true;
  }
  return valueEquals(value, cond);
}

function sortRows(rows: Row[], orderBy: any): Row[] {
  const specs = (Array.isArray(orderBy) ? orderBy : [orderBy]).filter(Boolean);
  if (specs.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      for (const [field, dir] of Object.entries(spec)) {
        const cmp = compareValues(a[field], b[field]);
        if (cmp !== 0) return dir === "desc" ? -cmp : cmp;
      }
    }
    // Stable tie-break: insertion order, following the primary sort direction
    // (so same-millisecond createdAt rows still come out newest-first on desc).
    const firstDir = Object.values(specs[0])[0];
    return firstDir === "desc" ? (b._seq ?? 0) - (a._seq ?? 0) : (a._seq ?? 0) - (b._seq ?? 0);
  });
}

class LocalStore {
  private data: Record<string, Row[]> = {};
  private seq = 0;

  constructor() {
    for (const m of MODELS) this.data[m] = [];
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(DB_PATH)) return;
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
      if (isPlainObject(parsed)) {
        for (const m of MODELS) {
          if (Array.isArray(parsed[m])) this.data[m] = parsed[m];
        }
        for (const m of MODELS) {
          for (const row of this.data[m]) {
            if (typeof row._seq === "number" && row._seq > this.seq) this.seq = row._seq;
          }
        }
      }
    } catch {
      // Corrupt / unreadable file: start empty rather than crash the API.
      for (const m of MODELS) this.data[m] = [];
    }
  }

  private save(): void {
    try {
      const tmp = DB_PATH + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, DB_PATH);
    } catch {
      // Persistence failure must not crash a request; data stays in memory.
    }
  }

  // -- where matching -------------------------------------------------------

  /** Expand Prisma composite-unique where keys, e.g. {tripId_email: {tripId, email}}. */
  private expandWhere(where: any): Record<string, any> {
    if (!isPlainObject(where)) return where;
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(where)) {
      if (isPlainObject(v) && k.includes("_") && !OPERATOR_KEYS.has(k)) {
        // Composite unique key: merge its fields into the where.
        Object.assign(out, v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  private relatedRows(model: ModelName, row: Row, rel: Relation): Row[] {
    if (rel.many) {
      return this.data[rel.model].filter((r) => valueEquals(r[rel.foreignKey], row[rel.localKey]));
    }
    const found = this.data[rel.model].find((r) => valueEquals(r[rel.foreignKey], row[rel.localKey]));
    return found ? [found] : [];
  }

  private matchesWhere(model: ModelName, row: Row, where: any): boolean {
    if (!where) return true;
    const w = this.expandWhere(where);
    for (const [key, cond] of Object.entries(w)) {
      if (key === "AND") {
        const arr = Array.isArray(cond) ? cond : [cond];
        if (!arr.every((sub) => this.matchesWhere(model, row, sub))) return false;
        continue;
      }
      if (key === "OR") {
        const arr = Array.isArray(cond) ? cond : [cond];
        if (!arr.some((sub) => this.matchesWhere(model, row, sub))) return false;
        continue;
      }
      if (key === "NOT") {
        const arr = Array.isArray(cond) ? cond : [cond];
        if (arr.some((sub) => this.matchesWhere(model, row, sub))) return false;
        continue;
      }
      const rel = RELATIONS[model]?.[key];
      if (rel && isPlainObject(cond)) {
        const related = this.relatedRows(model, row, rel);
        if ("some" in cond || "every" in cond || "none" in cond) {
          if ("some" in cond && !related.some((r) => this.matchesWhere(rel.model, r, (cond as any).some))) return false;
          if ("every" in cond && !related.every((r) => this.matchesWhere(rel.model, r, (cond as any).every))) return false;
          if ("none" in cond && related.some((r) => this.matchesWhere(rel.model, r, (cond as any).none))) return false;
          continue;
        }
        // Singular-relation object filter, e.g. trip: { id: "..." }.
        if (!rel.many) {
          if (related.length === 0 || !this.matchesWhere(rel.model, related[0], cond)) return false;
          continue;
        }
        // To-many relation given a plain where: match if any related row matches.
        if (!related.some((r) => this.matchesWhere(rel.model, r, cond))) return false;
        continue;
      }
      if (!matchCondition(row[key], cond)) return false;
    }
    return true;
  }

  // -- include ---------------------------------------------------------------

  private applyInclude(model: ModelName, row: Row, include: any): Row {
    const out = publicRow(row);
    if (!include || typeof include !== "object") return out;
    for (const [key, spec] of Object.entries(include)) {
      if (!spec) continue;
      const rel = RELATIONS[model]?.[key];
      if (!rel) continue;
      const related = this.relatedRows(model, row, rel);
      let rows = related;
      if (isPlainObject(spec)) {
        if ((spec as any).where) rows = rows.filter((r) => this.matchesWhere(rel.model, r, (spec as any).where));
        if ((spec as any).orderBy) rows = sortRows(rows, (spec as any).orderBy);
        if (typeof (spec as any).take === "number") rows = rows.slice(0, (spec as any).take);
      }
      out[key] = rel.many ? rows.map((r) => publicRow(clone(r))) : rows.length ? publicRow(clone(rows[0])) : null;
    }
    return out;
  }

  // -- per-model delegate ----------------------------------------------------

  delegate(model: ModelName) {
    const store = this;
    return {
      async findMany(args: any = {}): Promise<Row[]> {
        let rows = store.data[model].filter((r) => store.matchesWhere(model, r, args?.where));
        if (args?.orderBy) rows = sortRows(rows, args.orderBy);
        if (typeof args?.take === "number") rows = rows.slice(0, args.take);
        if (typeof args?.skip === "number") rows = rows.slice(args.skip);
        return rows.map((r) => (args?.include ? store.applyInclude(model, r, args.include) : publicRow(clone(r))));
      },

      async findUnique(args: any): Promise<Row | null> {
        const row = store.data[model].find((r) => store.matchesWhere(model, r, args?.where));
        if (!row) return null;
        return args?.include ? store.applyInclude(model, row, args.include) : publicRow(clone(row));
      },

      async findFirst(args: any = {}): Promise<Row | null> {
        let rows = store.data[model].filter((r) => store.matchesWhere(model, r, args?.where));
        if (args?.orderBy) rows = sortRows(rows, args.orderBy);
        const row = rows[0];
        if (!row) return null;
        return args?.include ? store.applyInclude(model, row, args.include) : publicRow(clone(row));
      },

      async count(args: any = {}): Promise<number> {
        return store.data[model].filter((r) => store.matchesWhere(model, r, args?.where)).length;
      },

      async create(args: any): Promise<Row> {
        const input = { ...(args?.data ?? {}) };
        // Pull nested creates out (e.g. trip members/budget) and run them after.
        const nested: Array<{ rel: Relation; items: any[] }> = [];
        for (const [key, value] of Object.entries(input)) {
          const rel = RELATIONS[model]?.[key];
          if (rel && isPlainObject(value) && "create" in value) {
            const items = Array.isArray((value as any).create) ? (value as any).create : [(value as any).create];
            nested.push({ rel, items });
            delete input[key];
          }
        }
        const now = new Date().toISOString();
        const row: Row = {
          ...(DEFAULTS[model] ?? {}),
          ...input,
          id: input.id ?? newId(),
          createdAt: input.createdAt ?? now,
          updatedAt: input.updatedAt ?? now,
          _seq: ++store.seq,
        };
        store.assertUnique(model, row, null);
        store.data[model].push(row);
        for (const { rel, items } of nested) {
          for (const item of items) {
            const relData: Row = { ...item, [rel.foreignKey]: row[rel.localKey] };
            await (store.delegate(rel.model) as any).create({ data: relData });
          }
        }
        store.save();
        return args?.include ? store.applyInclude(model, row, args.include) : publicRow(clone(row));
      },

      async update(args: any): Promise<Row> {
        const row = store.data[model].find((r) => store.matchesWhere(model, r, args?.where));
        if (!row) throw new Error(`Record not found for ${model} update (P2025)`);
        const data = { ...(args?.data ?? {}) };
        // Nested creates on update are not used by the routes; ignore relation keys.
        for (const key of Object.keys(data)) {
          if (RELATIONS[model]?.[key] && isPlainObject(data[key])) delete data[key];
        }
        store.assertUnique(model, { ...row, ...data }, row.id);
        Object.assign(row, data, { updatedAt: new Date().toISOString() });
        store.save();
        return args?.include ? store.applyInclude(model, row, args.include) : publicRow(clone(row));
      },

      async updateMany(args: any): Promise<{ count: number }> {
        const rows = store.data[model].filter((r) => store.matchesWhere(model, r, args?.where));
        for (const row of rows) Object.assign(row, args?.data ?? {}, { updatedAt: new Date().toISOString() });
        if (rows.length) store.save();
        return { count: rows.length };
      },

      async delete(args: any): Promise<Row> {
        const idx = store.data[model].findIndex((r) => store.matchesWhere(model, r, args?.where));
        if (idx === -1) throw new Error(`Record not found for ${model} delete (P2025)`);
        const [row] = store.data[model].splice(idx, 1);
        store.cascadeDelete(model, row);
        store.save();
        return publicRow(clone(row));
      },

      async deleteMany(args: any = {}): Promise<{ count: number }> {
        const doomed = store.data[model].filter((r) => store.matchesWhere(model, r, args?.where));
        if (doomed.length === 0) return { count: 0 };
        const ids = new Set(doomed.map((r) => r.id));
        store.data[model] = store.data[model].filter((r) => !ids.has(r.id));
        for (const row of doomed) store.cascadeDelete(model, row);
        store.save();
        return { count: doomed.length };
      },

      async upsert(args: any): Promise<Row> {
        const existing = store.data[model].find((r) => store.matchesWhere(model, r, args?.where));
        if (existing) {
          return (store.delegate(model) as any).update({
            where: { id: existing.id },
            data: args?.update ?? {},
          });
        }
        const whereFields = store.expandWhere(args?.where ?? {});
        return (store.delegate(model) as any).create({
          data: { ...whereFields, ...(args?.create ?? {}) },
        });
      },
    };
  }

  private assertUnique(model: ModelName, row: Row, selfId: string | null): void {
    for (const fields of UNIQUES[model] ?? []) {
      if (fields.some((f) => row[f] === null || row[f] === undefined)) continue;
      const clash = this.data[model].find(
        (r) => r.id !== selfId && fields.every((f) => valueEquals(r[f], row[f])),
      );
      if (clash) {
        throw new Error(
          `Unique constraint failed on the fields: (${fields.join(", ")}) (P2002)`,
        );
      }
    }
  }

  /** Mirror the schema's onDelete behaviour for trip deletes. */
  private cascadeDelete(model: ModelName, row: Row): void {
    if (model !== "trip") return;
    const tripId = row.id;
    for (const m of ["itineraryEntry", "tripMember", "comment", "tripVote", "reminder", "budget", "budgetExpense"] as ModelName[]) {
      this.data[m] = this.data[m].filter((r) => r.tripId !== tripId);
    }
    // Saved places are detached (tripId -> null), not deleted.
    for (const place of this.data.savedPlace) {
      if (place.tripId === tripId) place.tripId = null;
    }
  }

  // -- client surface ---------------------------------------------------------

  async $disconnect(): Promise<void> {
    // No connection to close for the JSON store.
  }

  async $connect(): Promise<void> {
    // No-op.
  }

  async $transaction(arg: any): Promise<any> {
    if (Array.isArray(arg)) return Promise.all(arg);
    if (typeof arg === "function") return arg(this);
    return arg;
  }
}

const store = new LocalStore() as LocalStore & Record<ModelName, any>;
// Attach the per-model delegates (findMany, create, upsert, …) onto the store.
for (const m of MODELS) {
  (store as any)[m] = store.delegate(m);
}

export { store as prisma };
export const localStore = store;
export default store;
