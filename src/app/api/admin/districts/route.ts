import { NextRequest, NextResponse } from "next/server";
import { getAdminUser } from "@/lib/supabase/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";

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
    const name = String(body?.name || "").trim();
    const locations = Array.isArray(body?.locations)
      ? body.locations.filter((x: unknown): x is string => typeof x === "string")
      : [];
    const id = typeof body?.id === "string" && body.id ? body.id : null;
    const isShared = Boolean(body?.isShared);

    if (name.length < 1 || name.length > 40 || locations.length === 0) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }

    const db = getSupabaseAdmin();

    if (id) {
      const { data, error } = await db
        .from("admin_districts")
        .update({ name, locations })
        .eq("id", id)
        .select("id, owner_id, name, locations, is_shared")
        .single();
      if (error) {
        return NextResponse.json({ error: "update_failed" }, { status: 500 });
      }
      return NextResponse.json({ district: data });
    }

    const { data, error } = await db
      .from("admin_districts")
      .insert({
        owner_id: isShared ? null : admin.id,
        name,
        locations,
        is_shared: isShared,
      })
      .select("id, owner_id, name, locations, is_shared")
      .single();

    if (error) {
      return NextResponse.json({ error: "create_failed" }, { status: 500 });
    }

    return NextResponse.json({ district: data });
  } catch (err) {
    console.error("POST /api/admin/districts error:", err);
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

  const db = getSupabaseAdmin();
  await db.from("admin_districts").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
