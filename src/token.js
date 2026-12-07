import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const tokenPath = "data/bot-token.dpapi";

function protectToken(token) {
  const command = 'Add-Type -AssemblyName System.Security; $raw = [Console]::In.ReadToEnd(); $bytes = [Text.Encoding]::UTF8.GetBytes($raw); $protected = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($protected))';
  return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], { input: token, encoding: "utf8", windowsHide: true }).trim();
}

function unprotectToken(encoded) {
  const command = 'Add-Type -AssemblyName System.Security; $raw = [Console]::In.ReadToEnd(); $bytes = [Convert]::FromBase64String($raw); $plain = [Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Text.Encoding]::UTF8.GetString($plain))';
  return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], { input: encoded, encoding: "utf8", windowsHide: true }).trim();
}

async function askToken() {
  if (!process.stdin.isTTY) throw new Error("Для первого запуска откройте интерактивное окно терминала и введите токен бота.");
  process.stdout.write("Вставьте токен Discord-бота и нажмите Enter (символы скрыты): ");
  const silent = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const reader = createInterface({ input: process.stdin, output: silent, terminal: true });
  const token = await new Promise(resolve => reader.question("", resolve));
  reader.close();
  process.stdout.write("\n");
  if (!token.trim()) throw new Error("Токен не указан.");
  return token.trim();
}

export async function loadToken() {
  if (process.env.DISCORD_TOKEN) return process.env.DISCORD_TOKEN.trim();
  if (existsSync(tokenPath)) {
    if (process.platform !== "win32") throw new Error("Сохранённый токен Windows доступен только на Windows.");
    try { return unprotectToken(readFileSync(tokenPath, "utf8")); }
    catch { throw new Error("Не удалось расшифровать токен. Используйте ту же учётную запись Windows, под которой он сохранялся."); }
  }
  return await askToken();
}

export function rememberToken(token) {
  if (process.env.DISCORD_TOKEN || existsSync(tokenPath) || process.platform !== "win32") return;
  try {
    writeFileSync(tokenPath, protectToken(token), { encoding: "utf8", flag: "wx" });
    console.log("Токен сохранён в зашифрованном виде для этой учётной записи Windows.");
  } catch (error) {
    console.error(`Не удалось сохранить токен: ${error.message}. Его потребуется ввести при следующем запуске.`);
  }
}
