export function salary(ticketCount, warnings, config = {}) {
  if (!Number.isInteger(ticketCount) || ticketCount < 0 || !Number.isInteger(warnings) || warnings < 0 || warnings > 4) {
    throw new RangeError("Invalid ticket count or warning count");
  }
  if (ticketCount === 0) { const fixed = config.zeroTickets ?? 25000; return { base: fixed, bonus: 0, penalty: 0, total: fixed }; }
  const base = config.base ?? 75000;
  const norm = config.norm ?? 60;
  const normBonus = config.normBonus ?? 60000;
  const extraRate = config.extraRate ?? 1000;
  const bonus = ticketCount >= norm ? normBonus + (ticketCount - norm) * extraRate : 0;
  const penalty = warnings * (config.warningPenalty ?? 10000);
  return { base, bonus, penalty, total: Math.max(config.minimum ?? 30000, base + bonus - penalty) };
}
