import { NextRequest, NextResponse } from "next/server";
import { getAdminUser } from "@/lib/supabase/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import { sanitizeCashEntries, summarizeCashEntries } from "@/lib/cashEntries";
import {
  computePrimarySpot,
  decodeWriteOffReason,
  isAdminWriteOffTarget,
  isGeneralWriteOffTarget,
} from "@/lib/primarySpot";

function yesterdayYmd(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const dateParam = req.nextUrl.searchParams.get("date");
  const date =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : yesterdayYmd();

  try {
    const db = getSupabaseAdmin();

    const [
      baristasRes,
      allShiftsLocRes,
      cashRes,
      shiftsRes,
      writeOffsRes,
      transfersRes,
      districtsRes,
    ] = await Promise.all([
      db
        .from("baristas")
        .select("id, name, is_active, last_loc, created_at")
        .order("name", { ascending: true }),
      db
        .from("shifts")
        .select("barista_id, location, shift_date")
        .not("location", "is", null),
      db
        .from("daily_cash")
        .select("location, entries, updated_by, updated_at")
        .eq("shift_date", date),
      db
        .from("shifts")
        .select("barista_id, location, role_type, people_count, tips, cash_entries")
        .eq("shift_date", date),
      db
        .from("write_offs")
        .select(
          "id, barista_id, location, shift_date, gross_g, net_g, preps, halva_g, syrup_g, created_at"
        )
        .eq("shift_date", date)
        .order("created_at", { ascending: false }),
      db
        .from("transfers")
        .select(
          "id, barista_id, transfer_date, from_location, to_location, items, created_at"
        )
        .eq("transfer_date", date)
        .order("created_at", { ascending: false }),
      db
        .from("admin_districts")
        .select("id, owner_id, name, locations, is_shared")
        .or(`is_shared.eq.true,owner_id.eq.${admin.id}`)
        .order("is_shared", { ascending: false })
        .order("name", { ascending: true }),
    ]);

    const rawBaristas = baristasRes.data || [];
    const shiftsByBarista = new Map<
      string,
      { location: string | null; shift_date: string }[]
    >();
    for (const s of allShiftsLocRes.data || []) {
      const list = shiftsByBarista.get(s.barista_id);
      if (list) list.push(s);
      else shiftsByBarista.set(s.barista_id, [s]);
    }

    const inactiveIds = rawBaristas
      .filter((b) => !b.is_active)
      .map((b) => b.id);

    const activeHistorySet = new Set<string>();
    if (inactiveIds.length > 0) {
      const [shHist, woHist, trHist] = await Promise.all([
        db.from("shifts").select("barista_id").in("barista_id", inactiveIds),
        db.from("write_offs").select("barista_id").in("barista_id", inactiveIds),
        db.from("transfers").select("barista_id").in("barista_id", inactiveIds),
      ]);
      for (const r of shHist.data || []) activeHistorySet.add(r.barista_id);
      for (const r of woHist.data || []) activeHistorySet.add(r.barista_id);
      for (const r of trHist.data || []) activeHistorySet.add(r.barista_id);
    }

    const baristas = rawBaristas.map((b) => {
      const bShifts = shiftsByBarista.get(b.id) || [];
      const primary = computePrimarySpot(bShifts, b.last_loc);
      return {
        ...b,
        primary_loc: primary.location,
        primary_loc_shifts: primary.shiftsAtSpot,
        total_shifts: primary.totalShifts,
        status: b.is_active
          ? ("active" as const)
          : b.last_loc || activeHistorySet.has(b.id)
            ? ("disabled" as const)
            : ("pending" as const),
      };
    });

    const baristaNameById = new Map<string, string>();
    for (const b of baristas) {
      baristaNameById.set(b.id, b.name);
    }

    // Build per-location cash map (using daily_cash first, falling back to shifts if needed, never double-counting)
    const cashByLocation: Record<
      string,
      {
        total: number;
        cash: number;
        card: number;
        entries: number[];
        baristas: string[];
      }
    > = {};

    for (const row of cashRes.data || []) {
      const entries = sanitizeCashEntries(row.entries);
      const { cash, card, total } = summarizeCashEntries(entries);
      cashByLocation[row.location] = {
        total,
        cash,
        card,
        entries,
        baristas: [],
      };
    }

    for (const s of shiftsRes.data || []) {
      if (!s.location) continue;
      const bName = baristaNameById.get(s.barista_id) || "—";
      if (!cashByLocation[s.location]) {
        const entries = sanitizeCashEntries(s.cash_entries);
        const { cash, card, total } = summarizeCashEntries(entries);
        cashByLocation[s.location] = {
          total,
          cash,
          card,
          entries,
          baristas: [bName],
        };
      } else if (!cashByLocation[s.location].baristas.includes(bName)) {
        cashByLocation[s.location].baristas.push(bName);
      }
    }

    const writeOffs = (writeOffsRes.data || []).map((w) => ({
      id: w.id,
      baristaName: baristaNameById.get(w.barista_id) || "—",
      location: w.location || "—",
      gross: Number(w.gross_g),
      net: Number(w.net_g),
      preps: Number(w.preps),
      halva: Number(w.halva_g),
      syrup: Number(w.syrup_g),
      createdAt: w.created_at,
    }));

    const rawTransfers = transfersRes.data || [];

    const transfers = rawTransfers
      .filter((t) => !isGeneralWriteOffTarget(t.to_location))
      .map((t) => ({
        id: t.id,
        baristaName: baristaNameById.get(t.barista_id) || "—",
        date: t.transfer_date,
        from: t.from_location,
        to: t.to_location,
        items: Array.isArray(t.items) ? t.items : [],
        createdAt: t.created_at,
      }));

    const generalWriteOffs = rawTransfers
      .filter((t) => isGeneralWriteOffTarget(t.to_location))
      .map((t) => {
        const byAdmin = isAdminWriteOffTarget(t.to_location);
        return {
          id: t.id,
          baristaName: byAdmin ? "" : baristaNameById.get(t.barista_id) || "—",
          byAdmin,
          date: t.transfer_date,
          location: t.from_location || "—",
          reason: decodeWriteOffReason(t.to_location),
          items: Array.isArray(t.items) ? t.items : [],
          createdAt: t.created_at,
        };
      });

    return NextResponse.json({
      date,
      adminEmail: admin.email || "",
      cashByLocation,
      writeOffs,
      generalWriteOffs,
      transfers,
      baristas,
      districts: districtsRes.data || [],
    });
  } catch (err) {
    console.error("GET /api/admin/overview error:", err);
    return NextResponse.json({ error: "load_failed" }, { status: 500 });
  }
}
