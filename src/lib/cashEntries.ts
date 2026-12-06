export type PaymentMethod = "cash" | "card";

export function encodeCashEntry(amount: number, method: PaymentMethod): number {
  const clean = Math.abs(amount);
  return method === "card" ? -clean : clean;
}

export function decodeCashEntry(raw: number): {
  method: PaymentMethod;
  amount: number;
} {
  return {
    method: raw < 0 ? "card" : "cash",
    amount: Math.abs(raw),
  };
}

export function sanitizeCashEntries(entries: unknown): number[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .map(Number)
    .filter((n) => Number.isFinite(n) && n !== 0);
}

export function summarizeCashEntries(entries: number[]): {
  cash: number;
  card: number;
  total: number;
} {
  let cash = 0;
  let card = 0;
  for (const raw of entries) {
    if (!Number.isFinite(raw) || raw === 0) continue;
    if (raw < 0) card += Math.abs(raw);
    else cash += raw;
  }
  return { cash, card, total: cash + card };
}
