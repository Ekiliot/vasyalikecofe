import { NextRequest, NextResponse } from "next/server";
import { getAdminUser } from "@/lib/supabase/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import { encodeAdminWriteOffTarget } from "@/lib/primarySpot";

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const location = String(body?.location || "").trim();
    const date = String(body?.date || "").trim();
    const reason = String(body?.reason || "").trim().slice(0, 60);
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    const items = rawItems
      .filter(
        (x: unknown): x is { name: string; qty?: string } =>
          Boolean(x) &&
          typeof x === "object" &&
          typeof (x as { name?: unknown }).name === "string" &&
          (x as { name: string }).name.trim().length > 0
      )
      .map((x: { name: string; qty?: string }) => ({
        name: x.name.trim().slice(0, 80),
        qty: String(x.qty || "").trim().slice(0, 40),
      }));

    if (!location || !/^\d{4}-\d{2}-\d{2}$/.test(date) || items.length === 0) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }

    const db = getSupabaseAdmin();

    // Pick a valid barista_id to satisfy NOT NULL FK on transfers.barista_id:
    // 1) Barista who worked on that spot on that date (preferring senior)
    // 2) Any senior barista whose last_loc is that spot
    // 3) Any active barista (or any barista at all)
    let anchorBaristaId: string | null = null;

    const { data: dayShifts } = await db
      .from("shifts")
      .select("barista_id, role_type")
      .eq("shift_date", date)
      .eq("location", location);

    if (dayShifts && dayShifts.length > 0) {
      const senior = dayShifts.find((s) => s.role_type === "s");
      anchorBaristaId = (senior || dayShifts[0]).barista_id;
    }

    if (!anchorBaristaId) {
      const { data: spotBaristas } = await db
        .from("baristas")
        .select("id, last_role")
        .eq("is_active", true)
        .eq("last_loc", location)
        .limit(10);

      if (spotBaristas && spotBaristas.length > 0) {
        const senior = spotBaristas.find((b) => b.last_role === "s");
        anchorBaristaId = (senior || spotBaristas[0]).id;
      }
    }

    if (!anchorBaristaId) {
      const { data: anyBarista } = await db
        .from("baristas")
        .select("id")
        .order("is_active", { ascending: false })
        .limit(1);
      anchorBaristaId = anyBarista?.[0]?.id || null;
    }

    if (!anchorBaristaId) {
      return NextResponse.json({ error: "no_barista_anchor" }, { status: 400 });
    }

    const { data: inserted, error } = await db
      .from("transfers")
      .insert({
        barista_id: anchorBaristaId,
        transfer_date: date,
        from_location: location,
        to_location: encodeAdminWriteOffTarget(reason),
        items,
      })
      .select("id, transfer_date, from_location, to_location, items, created_at")
      .single();

    if (error || !inserted) {
      console.error("POST /api/admin/writeoffs insert error:", error);
      return NextResponse.json({ error: "insert_failed" }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      writeOff: {
        id: inserted.id,
        baristaName: "",
        byAdmin: true,
        date: inserted.transfer_date,
        location: inserted.from_location,
        reason,
        items: inserted.items,
        createdAt: inserted.created_at,
      },
    });
  } catch (err) {
    console.error("POST /api/admin/writeoffs error:", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "missing_id" }, { status: 400 });
  }

  try {
    const db = getSupabaseAdmin();
    await db.from("transfers").delete().eq("id", id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/writeoffs error:", err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
