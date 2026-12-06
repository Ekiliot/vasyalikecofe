export const WRITEOFF_SENTINEL = "__WRITEOFF__";
export const WRITEOFF_ADMIN_SENTINEL = "__WRITEOFF_ADMIN__";

export function isAdminWriteOffTarget(
  toLocation: string | null | undefined
): boolean {
  return Boolean(toLocation && toLocation.startsWith(WRITEOFF_ADMIN_SENTINEL));
}

export function isGeneralWriteOffTarget(
  toLocation: string | null | undefined
): boolean {
  return Boolean(
    toLocation &&
      (toLocation.startsWith(WRITEOFF_SENTINEL) ||
        toLocation.startsWith(WRITEOFF_ADMIN_SENTINEL))
  );
}

export function encodeWriteOffTarget(reason?: string): string {
  const clean = (reason || "").trim().slice(0, 60);
  return clean ? `${WRITEOFF_SENTINEL}:${clean}` : WRITEOFF_SENTINEL;
}

export function encodeAdminWriteOffTarget(reason?: string): string {
  const clean = (reason || "").trim().slice(0, 60);
  return clean
    ? `${WRITEOFF_ADMIN_SENTINEL}:${clean}`
    : WRITEOFF_ADMIN_SENTINEL;
}

export function decodeWriteOffReason(
  toLocation: string | null | undefined
): string {
  if (!toLocation) return "";
  if (toLocation.startsWith(`${WRITEOFF_ADMIN_SENTINEL}:`)) {
    return toLocation.slice(WRITEOFF_ADMIN_SENTINEL.length + 1);
  }
  if (toLocation.startsWith(`${WRITEOFF_SENTINEL}:`)) {
    return toLocation.slice(WRITEOFF_SENTINEL.length + 1);
  }
  return "";
}

export interface PrimarySpotResult {
  location: string | null;
  shiftsAtSpot: number;
  totalShifts: number;
}

/**
 * Computes a barista's primary spot based on where they work the most.
 * Tie-breaker: most recent shift_date. Falls back to fallbackLoc if no shifts with location.
 */
export function computePrimarySpot(
  shifts: { location?: string | null; shift_date?: string | null }[],
  fallbackLoc?: string | null
): PrimarySpotResult {
  const stats = new Map<string, { count: number; latest: string }>();
  let total = 0;

  for (const s of shifts) {
    total += 1;
    const loc = s.location?.trim();
    if (!loc) continue;
    const d = s.shift_date || "";
    const prev = stats.get(loc);
    if (!prev) {
      stats.set(loc, { count: 1, latest: d });
    } else {
      prev.count += 1;
      if (d > prev.latest) prev.latest = d;
    }
  }

  if (stats.size === 0) {
    return {
      location: fallbackLoc || null,
      shiftsAtSpot: 0,
      totalShifts: total,
    };
  }

  let bestLoc = "";
  let bestCount = -1;
  let bestLatest = "";

  for (const [loc, info] of stats.entries()) {
    if (
      info.count > bestCount ||
      (info.count === bestCount && info.latest > bestLatest)
    ) {
      bestLoc = loc;
      bestCount = info.count;
      bestLatest = info.latest;
    }
  }

  return {
    location: bestLoc || fallbackLoc || null,
    shiftsAtSpot: bestCount > 0 ? bestCount : 0,
    totalShifts: total,
  };
}
