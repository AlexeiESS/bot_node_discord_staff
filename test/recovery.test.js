import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const originalDirectory = process.cwd();
const root = mkdtempSync(join(tmpdir(), "staff-bot-recovery-"));
process.chdir(root);
const { db, setSetting } = await import("../src/db.js");
const { processWeeks } = await import("../src/weekly.js");

test("recovery closes the period once and retries DM delivery", async () => {
  const start = new Date(Date.now() - 8 * 86400000);
  start.setUTCHours(12,0,0,0);
  setSetting("period_start",start.toISOString());
  db.prepare("INSERT INTO users(discord_id,steam64,status,created_at,updated_at) VALUES(?,?,?,?,?)").run("member","76561198000000000","approved",new Date(start.getTime()-1000).toISOString(),start.toISOString());
  let attempts = 0;
  const client = {users:{fetch:async () => ({send:async () => { attempts++; if (attempts === 1) throw new Error("DM unavailable"); }})}};
  await processWeeks(client);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM weekly_results").get().n,1);
  assert.equal(db.prepare("SELECT notified FROM weekly_results").get().notified,0);
  assert.equal(readdirSync("backups").filter(name=>name.endsWith(".sqlite")).length,1);
  await processWeeks(client);
  assert.equal(db.prepare("SELECT notified FROM weekly_results").get().notified,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM weekly_results").get().n,1);
});

process.on("exit", () => { db.close(); process.chdir(originalDirectory); rmSync(root,{recursive:true,force:true}); });
