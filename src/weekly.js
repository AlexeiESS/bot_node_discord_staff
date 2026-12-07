import { backup } from "node:sqlite";
import { mkdir, readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { db, getSetting, setSetting, now } from "./db.js";
import { salary } from "./salary.js";
import { colors, weeklyReceipt, formatMessage, brandedEmbed } from "./messages.js";

const weekMs = 7 * 24 * 60 * 60 * 1000;

export function startOfWeek(date = new Date()) {
  const hour = Math.min(23, Math.max(0, Number(getSetting("close_hour", "15"))));
  const local = new Date(date.getTime() + 3 * 3600000);
  const elapsed = local.getUTCDay() === 0 && local.getUTCHours() < hour ? 7 : local.getUTCDay();
  local.setUTCDate(local.getUTCDate() - elapsed);
  local.setUTCHours(hour - 3, 0, 0, 0);
  return local.toISOString();
}

export function currentPeriod() {
  let value = getSetting("period_start");
  if (!value) {
    value = startOfWeek();
    setSetting("period_start", value);
  }
  return value;
}

export function salaryConfig() {
  return {
    base: Number(getSetting("salary_base", "75000")),
    norm: Number(getSetting("salary_norm", "60")),
    normBonus: Number(getSetting("salary_norm_bonus", "60000")),
    extraRate: Number(getSetting("salary_extra_rate", "1000")),
    warningPenalty: Number(getSetting("salary_warning_penalty", "10000")),
    minimum: Number(getSetting("salary_minimum", "30000")),
    zeroTickets: Number(getSetting("salary_zero_tickets", "25000"))
  };
}

export function periodDue() {
  const start = new Date(currentPeriod());
  const localHour = (start.getUTCHours() + 3) % 24;
  return Date.now() >= start.getTime() + weekMs + (Number(getSetting("close_hour", "15")) - localHour) * 3600000;
}

export function ticketCount(userId, period) {
  const reports = db.prepare("SELECT COUNT(*) AS n FROM reports WHERE discord_id=? AND period_start=? AND status='sent'").get(userId, period).n;
  const adjustment = db.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM adjustments WHERE discord_id=? AND period_start=?").get(userId, period).n;
  return Math.max(0, reports + adjustment);
}

export function closeWeek(period, end) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const people = db.prepare("SELECT discord_id, steam64, display_name FROM users WHERE status IN ('approved','inactive') AND created_at < ? AND (status='approved' OR updated_at >= ?)").all(end,period);
    const warning = db.prepare("SELECT count FROM warnings WHERE discord_id=? AND period_start=?");
    const insert = db.prepare("INSERT OR IGNORE INTO weekly_results(period_start,period_end,discord_id,tickets,warnings,base,bonus,penalty,total,steam64,display_name) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
    for (const person of people) {
      const tickets = ticketCount(person.discord_id, period);
      const warnings = warning.get(person.discord_id, period)?.count ?? 0;
      const result = salary(tickets, warnings, salaryConfig());
      insert.run(period, end, person.discord_id, tickets, warnings, result.base, result.bonus, result.penalty, result.total, person.steam64, person.display_name);
    }
    db.prepare("UPDATE reports SET status='expired' WHERE period_start=? AND status='draft'").run(period);
    setSetting("period_start", end);
    const nextHour = getSetting("next_close_hour");
    if (nextHour !== null) {
      setSetting("close_hour", nextHour);
      db.prepare("DELETE FROM settings WHERE key=?").run("next_close_hour");
    }
    for (const key of ["salary_base", "salary_norm", "salary_norm_bonus", "salary_extra_rate", "salary_warning_penalty", "salary_minimum", "salary_zero_tickets"]) {
      const pending = getSetting(`next_${key}`);
      if (pending !== null) {
        setSetting(key,pending);
        db.prepare("DELETE FROM settings WHERE key=?").run(`next_${key}`);
      }
    }
    setSetting("backup_pending", end);
    db.prepare("DELETE FROM audit_log WHERE created_at < ?").run(new Date(Date.now() - 90 * 86400000).toISOString());
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

async function backupDatabase(periodEnd) {
  await mkdir("backups", { recursive: true });
  const filename = `staff-${periodEnd.replace(/[:.]/g, "-")}.sqlite`;
  await backup(db, join("backups", filename));
  const files = (await readdir("backups")).filter(name => /^staff-.*\.sqlite$/.test(name)).sort();
  for (const old of files.slice(0, -4)) await unlink(join("backups", old));
}

async function notifyOwner(client, text) {
  const ownerId = process.env.OWNER_USER_ID || "921387977261850625";
  const owner = await client.users.fetch(ownerId);
  await owner.send(formatMessage(text));
}

export async function processWeeks(client) {
  let period = currentPeriod();
  while (true) {
    const start = new Date(period);
    const localStartHour = (start.getUTCHours() + 3) % 24;
    const configuredHour = Number(getSetting("close_hour", "15"));
    const end = new Date(start.getTime() + weekMs + (configuredHour - localStartHour) * 3600000).toISOString();
    if (Date.now() < new Date(end).getTime()) break;
    try {
      await backupDatabase(end);
      closeWeek(period, end);
    }
    catch (error) {
      await notifyOwner(client, `Ошибка формирования недельного итога за период ${period}: ${error.message}`).catch(console.error);
      throw error;
    }
    period = end;
  }
  const backupPending = getSetting("backup_pending");
  if (backupPending) {
    try {
      await backupDatabase(backupPending);
      db.prepare("DELETE FROM settings WHERE key='backup_pending'").run();
    } catch (error) {
      const notifiedKey = `backup_error_${backupPending}`;
      if (!getSetting(notifiedKey)) {
        await notifyOwner(client, `Ошибка резервного копирования за период ${backupPending}: ${error.message}`).then(() => setSetting(notifiedKey,"1")).catch(console.error);
      }
      console.error("Backup failed",error);
    }
  }
  const results = db.prepare("SELECT * FROM weekly_results WHERE notified=0").all();
  for (const result of results) {
    try {
      const user = await client.users.fetch(result.discord_id);
      const start = new Date(result.period_start).toLocaleString("ru-RU", {timeZone:"Europe/Moscow"});
      const end = new Date(result.period_end).toLocaleString("ru-RU", {timeZone:"Europe/Moscow"});
      await user.send({embeds:[weeklyReceipt(result,start,end)]});
      db.prepare("UPDATE weekly_results SET notified=1 WHERE period_start=? AND discord_id=?").run(result.period_start, result.discord_id);
    } catch (error) { console.error(`Не удалось отправить итог ${result.discord_id}:`, error.message); }
  }
  const currentStart = new Date(currentPeriod());
  const startHour = (currentStart.getUTCHours() + 3) % 24;
  const nextEnd = currentStart.getTime() + weekMs + (Number(getSetting("close_hour", "15")) - startHour) * 3600000;
  const timeLeft = nextEnd - Date.now();
  if (timeLeft > 0 && timeLeft <= 3600000) {
    const recipients = db.prepare("SELECT discord_id FROM users WHERE status='approved'").all();
    for (const {discord_id} of recipients) {
      const marker = `reminder:${period}:${discord_id}`;
      if (getSetting(marker)) continue;
      try {
        const user = await client.users.fetch(discord_id);
        await user.send({embeds:[brandedEmbed({color:colors.warning,title:"⏰ Скоро недельный итог",description:"Через час бот сформирует отчёт. Счётчики тикетов начнутся с нуля.",footer:"Staff • Напоминание"})]});
        setSetting(marker,"1");
      } catch (error) { console.error(`Не удалось отправить напоминание ${discord_id}:`,error.message); }
    }
  }
}
