import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";

mkdirSync("data", { recursive: true });

export const db = new DatabaseSync("data/staff.sqlite");
db.exec("PRAGMA journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS staff (discord_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS pending_actions (id INTEGER PRIMARY KEY, actor_id TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  discord_id TEXT PRIMARY KEY,
  steam64 TEXT UNIQUE,
  steam_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  role TEXT NOT NULL DEFAULT 'moderator',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discord_id TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT,
  thread_id TEXT NOT NULL,
  thread_url TEXT NOT NULL,
  report_type TEXT NOT NULL,
  topic TEXT NOT NULL,
  problem TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL,
  steam64 TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  sent_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_sent_report_per_thread ON reports(thread_id) WHERE status = 'sent';
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS warnings (discord_id TEXT NOT NULL, period_start TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (discord_id, period_start));
CREATE TABLE IF NOT EXISTS adjustments (id INTEGER PRIMARY KEY, discord_id TEXT NOT NULL, period_start TEXT NOT NULL, amount INTEGER NOT NULL, reason TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS weekly_results (period_start TEXT NOT NULL, period_end TEXT NOT NULL, discord_id TEXT NOT NULL, tickets INTEGER NOT NULL, warnings INTEGER NOT NULL, base INTEGER NOT NULL, bonus INTEGER NOT NULL, penalty INTEGER NOT NULL, total INTEGER NOT NULL, steam64 TEXT NOT NULL, notified INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(period_start, discord_id));
`);

for (const table of ["users", "weekly_results"]) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(column => column.name === "display_name")) db.exec(`ALTER TABLE ${table} ADD COLUMN display_name TEXT NOT NULL DEFAULT ''`);
}
if (!db.prepare("PRAGMA table_info(reports)").all().some(column => column.name === "problem")) {
  db.exec("ALTER TABLE reports ADD COLUMN problem TEXT NOT NULL DEFAULT ''");
}

export const now = () => new Date().toISOString();
export function log(actorId, action, targetId, details) {
  db.prepare("INSERT INTO audit_log(actor_id,action,target_id,details,created_at) VALUES(?,?,?,?,?)").run(actorId, action, targetId ?? null, details ?? null, now());
}
export function getSetting(key, fallback = null) {
  return db.prepare("SELECT value FROM settings WHERE key=?").get(key)?.value ?? fallback;
}
export function setSetting(key, value) {
  db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, String(value));
}
