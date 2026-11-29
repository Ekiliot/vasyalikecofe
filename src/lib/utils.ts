export function fmt(n: number): string {
  return n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
}

export function money(n: number, currency = "лей"): string {
  return n.toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " " + currency;
}

export function parseNum(value: string): number | null {
  const v = parseFloat(String(value).replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

export function ymd(d: Date): string {
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

export function buzz(): void {
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(12);
    }
  } catch {
    // Ignore vibration errors on unsupported devices
  }
}
