export const colors = { primary: 0x5865f2, success: 0x2ecc71, warning: 0xf1c40f, error: 0xe74c3c };

export function brandedEmbed({ color = colors.primary, title, description, fields, footer = "Staff • Ticket Control Center", author, thumbnail, image, url, timestamp = new Date().toISOString() } = {}) {
  const cleanFields = fields?.slice(0, 25).map(field => ({ name: String(field.name).slice(0, 256), value: String(field.value).slice(0, 1024), inline: Boolean(field.inline) }));
  const embed = { color, title: String(title ?? "").slice(0, 256), description: description ? String(description).slice(0, 4096) : undefined, fields: cleanFields, timestamp, footer: { text: String(footer).slice(0, 2048) } };
  if (author) embed.author = { name: String(author.name).slice(0, 256), ...(author.iconURL ? { icon_url: author.iconURL } : {}), ...(author.url ? { url: author.url } : {}) };
  if (thumbnail) embed.thumbnail = { url: thumbnail };
  if (image) embed.image = { url: image };
  if (url) embed.url = url;
  return embed;
}

export function coins(amount) {
  return `${Number(amount).toLocaleString("ru-RU")} 🪙`;
}

export function weeklyReceipt(result, start, end) {
  return brandedEmbed({
    color: colors.success,
    title: "💰 Недельный итог",
    description: `## Период закрыт\n**${start} — ${end} МСК**\n\nСпасибо за работу. Итог рассчитан автоматически.`,
    fields: [
      { name: "🎫 Тикеты", value: `**${result.tickets}**`, inline: true },
      { name: "⚠️ Предупреждения", value: `**${result.warnings}**`, inline: true },
      { name: "💼 Оклад", value: coins(result.base), inline: true },
      { name: "✨ Премия", value: coins(result.bonus), inline: true },
      { name: "📉 Штраф", value: `−${coins(result.penalty)}`, inline: true },
      { name: "💰 Итого", value: `**${coins(result.total)}**`, inline: false }
    ],
    timestamp: new Date(result.period_end).toISOString(),
    footer: "Staff • Итоги недели"
  });
}

export function reportResult(report, count, failed) {
  return brandedEmbed({
    color: failed ? colors.warning : colors.success,
    title: failed ? "⚠️ Отчёт сохранён" : "✅ Тикет закрыт",
    description: failed ? "Отчёт засчитан. Не удалось закрыть или заблокировать ветку. Бот уведомит Staff." : "Отчёт сохранён, ветка закрыта и заблокирована.",
    fields: [
      { name: "📝 Отчёт", value: `#${report.id}`, inline: true },
      { name: "🎫 За неделю", value: `**${count}**`, inline: true },
      { name: "🔗 Ветка", value: `[Открыть тикет](${report.thread_url})` }
    ],
    footer: "Staff • Учёт тикетов",
    url: report.thread_url
  });
}
export function formatMessage(payload, { clearContent = false } = {}) {
  const options = typeof payload === "string" ? { content: payload } : { ...payload };
  if (typeof options.content !== "string" || !options.content.trim()) {
    if (options.files?.length && !options.embeds?.length) {
      options.embeds = [{ color: colors.primary, title: "📎 Файл готов", description: "Файл доступен во вложении.", footer: { text: "Staff • Ticket Control Center" } }];
    }
    return options;
  }

  const text = options.content;
  let title = "📋 Информация";
  let color = colors.primary;
  if (/ошиб|не удалось|недостаточно|не найден|не указ|нет настроенной роли|недоступ|не подтвержден|не подтверждён/i.test(text)) {
    title = "⚠️ Требуется внимание";
    color = colors.warning;
  } else if (/подтвердите|подтвердить|\?$/.test(text)) {
    title = "🔐 Подтверждение действия";
    color = colors.warning;
  } else if (/сохранен|сохранён|подтвержден|подтверждён|отправлен|выполнили|выдан|отменён|отменен/i.test(text)) {
    title = "✅ Готово";
    color = colors.success;
  }

  const embeds = [...(options.embeds ?? [])];
  const chunks = text.match(/[\s\S]{1,4096}/g) ?? [];
  for (const chunk of chunks) embeds.push({ color, title, description: chunk, footer: { text: "Staff • Ticket Control Center" } });
  if (embeds.length > 10) throw new RangeError("Сообщение превышает допустимое число Embed.");
  options.embeds = embeds;
  if (clearContent) options.content = null;
  else delete options.content;
  return options;
}
