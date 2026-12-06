import { NextRequest, NextResponse } from "next/server";
import {
  BARISTA_COOKIE,
  buildSessionCookieOptions,
  checkPinRateLimit,
  clearFailedPin,
  getSessionBaristaId,
  hashPin,
  recordFailedPin,
  signBaristaSession,
  validatePinFormat,
} from "@/lib/baristaSession";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import { sanitizeCashEntries } from "@/lib/cashEntries";
import {
  WRITEOFF_ADMIN_SENTINEL,
  computePrimarySpot,
  decodeWriteOffReason,
  isAdminWriteOffTarget,
  isGeneralWriteOffTarget,
} from "@/lib/primarySpot";

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

async function loadBaristaBundle(baristaId: string) {
  const db = getSupabaseAdmin();

  const { data: barista, error: bErr } = await db
    .from("baristas")
    .select(
      "id, name, is_active, rate_regular, rate_senior, pct, tax, tax_on, last_loc, last_role, lang, favorite_recipes"
    )
    .eq("id", baristaId)
    .single();

  if (bErr || !barista || !barista.is_active) {
    return null;
  }

  const [shiftsRes, advRes, woRes, trRes, adminWoRes] = await Promise.all([
    db
      .from("shifts")
      .select("shift_date, location, role_type, people_count, tips, cash_entries")
      .eq("barista_id", baristaId),
    db
      .from("monthly_advances")
      .select("month_key, amount")
      .eq("barista_id", baristaId),
    db
      .from("write_offs")
      .select("id, location, shift_date, gross_g, net_g, preps, halva_g, syrup_g, created_at")
      .eq("barista_id", baristaId)
      .order("created_at", { ascending: false })
      .limit(100),
    db
      .from("transfers")
      .select("id, transfer_date, from_location, to_location, items, created_at")
      .eq("barista_id", baristaId)
      .order("created_at", { ascending: false })
      .limit(100),
    db
      .from("transfers")
      .select("id, transfer_date, from_location, to_location, items, created_at")
      .like("to_location", `${WRITEOFF_ADMIN_SENTINEL}%`)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const shifts = shiftsRes.data || [];

  // Load shared daily_cash for all dates where this barista has a shift with a location
  const locDates = shifts
    .filter((s) => s.location)
    .map((s) => s.shift_date);

  const cashMap = new Map<
    string,
    { entries: number[]; updatedBy: string | null }
  >();
  const updaterIds = new Set<string>();
  if (locDates.length > 0) {
    const { data: cashRows } = await db
      .from("daily_cash")
      .select("shift_date, location, entries, updated_by")
      .in("shift_date", Array.from(new Set(locDates)));

    for (const row of cashRows || []) {
      const nums = sanitizeCashEntries(row.entries);
      cashMap.set(`${row.location}::${row.shift_date}`, {
        entries: nums,
        updatedBy: row.updated_by || null,
      });
      if (row.updated_by && row.updated_by !== baristaId) {
        updaterIds.add(row.updated_by);
      }
    }
  }

  const updaterNameMap = new Map<string, string>();
  if (updaterIds.size > 0) {
    const { data: updaterRows } = await db
      .from("baristas")
      .select("id, name")
      .in("id", Array.from(updaterIds));
    for (const u of updaterRows || []) {
      updaterNameMap.set(u.id, u.name);
    }
  }

  const days: Record<
    string,
    {
      w: boolean;
      p: number;
      t: "n" | "s";
      loc?: string;
      tips?: number;
      k: number[];
      cashLocked?: boolean;
      cashBy?: string;
    }
  > = {};

  for (const s of shifts) {
    const shared = s.location
      ? cashMap.get(`${s.location}::${s.shift_date}`)
      : undefined;
    const sharedCash = shared?.entries;
    const ownCash = sanitizeCashEntries(s.cash_entries);
    const hasShared = Boolean(sharedCash && sharedCash.length > 0);
    const isLocked = Boolean(
      hasShared && shared?.updatedBy && shared.updatedBy !== baristaId
    );
    days[s.shift_date] = {
      w: true,
      p: Number(s.people_count) || 2,
      t: s.role_type === "s" ? "s" : "n",
      loc: s.location || undefined,
      tips: Number(s.tips) > 0 ? Number(s.tips) : undefined,
      k: hasShared ? sharedCash! : ownCash,
      cashLocked: isLocked || undefined,
      cashBy:
        isLocked && shared?.updatedBy
          ? updaterNameMap.get(shared.updatedBy)
          : undefined,
    };
  }

  const advances: Record<string, number> = {};
  for (const a of advRes.data || []) {
    advances[a.month_key] = Number(a.amount) || 0;
  }

  const writeOffs = (woRes.data || []).map((w) => ({
    id: w.id,
    ts: new Date(w.created_at).getTime(),
    gross: Number(w.gross_g),
    net: Number(w.net_g),
    preps: Number(w.preps),
    halva: Number(w.halva_g),
    syrup: Number(w.syrup_g),
    location: w.location || undefined,
  }));

  const allTransferRows = trRes.data || [];

  const transfers = allTransferRows
    .filter((t) => !isGeneralWriteOffTarget(t.to_location))
    .map((t) => ({
      id: t.id,
      ts: new Date(t.created_at).getTime(),
      date: t.transfer_date,
      from: t.from_location,
      to: t.to_location,
      items: Array.isArray(t.items) ? t.items : [],
    }));

  const primarySpot = computePrimarySpot(shifts, barista.last_loc);

  // Build sets of (spot::date) this barista worked, and spots where this barista is senior
  const workedSpotDates = new Set<string>();
  const seniorSpots = new Set<string>();
  for (const s of shifts) {
    if (s.location) {
      workedSpotDates.add(`${s.location}::${s.shift_date}`);
      if (s.role_type === "s") {
        seniorSpots.add(s.location);
      }
    }
  }
  if (barista.last_role === "s") {
    if (primarySpot.location) seniorSpots.add(primarySpot.location);
    if (barista.last_loc) seniorSpots.add(barista.last_loc);
  }

  const ownGeneralWriteOffs = allTransferRows
    .filter((t) => isGeneralWriteOffTarget(t.to_location))
    .map((t) => ({
      id: t.id,
      ts: new Date(t.created_at).getTime(),
      date: t.transfer_date,
      location: t.from_location,
      reason: decodeWriteOffReason(t.to_location),
      byAdmin: isAdminWriteOffTarget(t.to_location),
      items: Array.isArray(t.items) ? t.items : [],
    }));

  const seenWoIds = new Set(ownGeneralWriteOffs.map((w) => w.id));
  const sharedAdminWriteOffs = (adminWoRes.data || [])
    .filter((t) => {
      if (seenWoIds.has(t.id)) return false;
      const loc = t.from_location;
      if (!loc) return false;
      return (
        workedSpotDates.has(`${loc}::${t.transfer_date}`) ||
        seniorSpots.has(loc)
      );
    })
    .map((t) => ({
      id: t.id,
      ts: new Date(t.created_at).getTime(),
      date: t.transfer_date,
      location: t.from_location,
      reason: decodeWriteOffReason(t.to_location),
      byAdmin: true,
      items: Array.isArray(t.items) ? t.items : [],
    }));

  const generalWriteOffs = [...ownGeneralWriteOffs, ...sharedAdminWriteOffs]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 100);

  return {
    barista: {
      id: barista.id,
      name: barista.name,
      lang: barista.lang === "ro" ? "ro" : "ru",
      primaryLoc: primarySpot.location || undefined,
      favoriteRecipes: Array.isArray(barista.favorite_recipes)
        ? barista.favorite_recipes
        : [],
    },
    shiftsState: {
      pct: Number(barista.pct ?? 5),
      rn: Number(barista.rate_regular ?? 500),
      rs: Number(barista.rate_senior ?? 700),
      tax: Number(barista.tax ?? 1600),
      taxOn: Boolean(barista.tax_on),
      lastLoc: barista.last_loc || undefined,
      lastRole:
        barista.last_role === "s" || barista.last_role === "n"
          ? barista.last_role
          : undefined,
      advances,
      days,
    },
    writeOffs,
    generalWriteOffs,
    transfers,
  };
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      configured: false,
      authenticated: false,
    });
  }

  try {
    const baristaId = await getSessionBaristaId();
    if (!baristaId) {
      return NextResponse.json({
        configured: true,
        authenticated: false,
      });
    }

    const bundle = await loadBaristaBundle(baristaId);
    if (!bundle) {
      const res = NextResponse.json({
        configured: true,
        authenticated: false,
      });
      res.cookies.delete(BARISTA_COOKIE);
      return res;
    }

    return NextResponse.json({
      configured: true,
      authenticated: true,
      ...bundle,
    });
  } catch (err) {
    console.error("GET /api/barista/auth error:", err);
    return NextResponse.json(
      { error: "Failed to load session" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 }
    );
  }

  const ip = getClientIp(req);
  const rl = checkPinRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: rl.retryAfterSec },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const mode = body?.mode === "register" ? "register" : "login";
    const pin = String(body?.pin || "").trim();

    if (!validatePinFormat(pin)) {
      return NextResponse.json({ error: "invalid_pin_format" }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const pinHash = hashPin(pin);

    if (mode === "register") {
      const name = String(body?.name || "").trim();
      if (name.length < 2 || name.length > 40) {
        return NextResponse.json({ error: "invalid_name" }, { status: 400 });
      }

      const { data: existing } = await db
        .from("baristas")
        .select("id")
        .eq("pin_hash", pinHash)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({ error: "pin_taken" }, { status: 409 });
      }

      const { data: created, error: cErr } = await db
        .from("baristas")
        .insert({ name, pin_hash: pinHash, is_active: false })
        .select("id, name")
        .single();

      if (cErr || !created) {
        return NextResponse.json({ error: "create_failed" }, { status: 500 });
      }

      clearFailedPin(ip);
      return NextResponse.json({
        configured: true,
        authenticated: false,
        pendingApproval: true,
        baristaName: created.name,
      });
    }

    // PIN-only login
    const { data: barista } = await db
      .from("baristas")
      .select("id, name, is_active")
      .eq("pin_hash", pinHash)
      .maybeSingle();

    if (!barista) {
      recordFailedPin(ip);
      return NextResponse.json({ error: "wrong_pin" }, { status: 401 });
    }

    if (!barista.is_active) {
      return NextResponse.json(
        { error: "pending_approval", baristaName: barista.name },
        { status: 403 }
      );
    }

    clearFailedPin(ip);
    const bundle = await loadBaristaBundle(barista.id);
    const res = NextResponse.json({
      configured: true,
      authenticated: true,
      ...bundle,
    });
    res.cookies.set(
      BARISTA_COOKIE,
      signBaristaSession(barista.id),
      buildSessionCookieOptions()
    );
    return res;
  } catch (err) {
    console.error("POST /api/barista/auth error:", err);
    return NextResponse.json({ error: "auth_error" }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(BARISTA_COOKIE);
  return res;
}
