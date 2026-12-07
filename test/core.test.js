import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const originalDirectory = process.cwd();
const root = mkdtempSync(join(tmpdir(), "staff-bot-test-"));
process.chdir(root);
const { db, setSetting } = await import("../src/db.js");
const { startOfWeek, closeWeek, ticketCount, salaryConfig } = await import("../src/weekly.js");
const { salary } = await import("../src/salary.js");

test("Sunday boundaries use Moscow time", () => {
  assert.equal(startOfWeek(new Date("2026-11-29T11:59:00Z")), "2026-11-22T12:00:00.000Z");
  assert.equal(startOfWeek(new Date("2026-11-29T12:00:00Z")), "2026-11-29T12:00:00.000Z");
});

test("weekly close freezes results and applies pending settings to next period", () => {
  const period = "2026-11-22T12:00:00.000Z";
  const end = "2026-11-29T12:00:00.000Z";
  setSetting("period_start",period);
  setSetting("next_salary_norm","50");
  db.prepare("INSERT INTO users(discord_id,steam64,status,created_at,updated_at) VALUES(?,?,?,?,?)").run("person","76561198000000000","approved","2026-11-22T12:00:00.000Z","2026-11-22T12:00:00.000Z");
  db.prepare("INSERT INTO adjustments(discord_id,period_start,amount,reason,actor_id,created_at) VALUES(?,?,?,?,?,?)").run("person",period,60,"test","staff",period);
  db.prepare("INSERT INTO warnings(discord_id,period_start,count) VALUES(?,?,?)").run("person",period,2);
  assert.equal(ticketCount("person",period),60);
  closeWeek(period,end);
  const result = db.prepare("SELECT * FROM weekly_results WHERE discord_id=?").get("person");
  assert.equal(result.total,115000);
  assert.equal(result.tickets,60);
  assert.equal(salaryConfig().norm,50);
  assert.equal(ticketCount("person",end),0);
  assert.equal(salary(50,0,salaryConfig()).total,135000);
});

test("salary minimum and zero-ticket rule", () => {
  assert.equal(salary(0,4).total,25000);
  assert.equal(salary(59,4).total,35000);
  assert.equal(salary(80,2).total,135000);
  assert.throws(() => salary(0,5));
});

process.on("exit", () => { db.close(); process.chdir(originalDirectory); rmSync(root,{recursive:true,force:true}); });
