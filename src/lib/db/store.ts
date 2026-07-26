import { promises as fs } from "fs";
import path from "path";
import type {
  DocumentRecord,
  ErrandTask,
  ErrandUpdate,
  FormSession,
  Payment,
  SmsLogEntry,
} from "@/types/app";

/**
 * Dev storage backend: a single JSON file under .data/ plus a folder for
 * uploads. Same shape as the Supabase tables in supabase/migrations, so
 * swapping backends is a matter of reimplementing this module's exports
 * (see src/lib/db/supabase.ts for the seam).
 */

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

export interface Db {
  documents: DocumentRecord[];
  formSessions: FormSession[];
  payments: Payment[];
  errandTasks: ErrandTask[];
  errandUpdates: ErrandUpdate[];
  smsLog: SmsLogEntry[];
}

const EMPTY_DB: Db = {
  documents: [],
  formSessions: [],
  payments: [],
  errandTasks: [],
  errandUpdates: [],
  smsLog: [],
};

async function ensureDirs(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

async function readDb(): Promise<Db> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    return { ...EMPTY_DB, ...(JSON.parse(raw) as Partial<Db>) };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

async function writeDb(db: Db): Promise<void> {
  await ensureDirs();
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

// Serializes read-modify-write cycles so concurrent requests cannot clobber
// each other's writes to the single JSON file.
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

/** Mutate the database under a lock. Return value is passed through. */
export function withDb<T>(mutator: (db: Db) => T | Promise<T>): Promise<T> {
  return enqueue(async () => {
    const db = await readDb();
    const result = await mutator(db);
    await writeDb(db);
    return result;
  });
}

export function queryDb<T>(reader: (db: Db) => T | Promise<T>): Promise<T> {
  return enqueue(async () => reader(await readDb()));
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
}

/** Persists an upload and returns the storage path stored on the record. */
export async function saveUpload(
  fileName: string,
  bytes: Uint8Array
): Promise<string> {
  await ensureDirs();
  const stored = `${Date.now().toString(36)}-${safeFileName(fileName)}`;
  await fs.writeFile(path.join(UPLOAD_DIR, stored), bytes);
  return `uploads/${stored}`;
}

export async function readUpload(storagePath: string): Promise<Buffer> {
  // path.basename also strips any traversal attempt in a stored path.
  const stored = path.basename(storagePath.replace(/^uploads\//, ""));
  return fs.readFile(path.join(UPLOAD_DIR, stored));
}
