import { NextRequest, NextResponse } from "next/server";
import { hashPin, validatePinFormat } from "@/lib/baristaSession";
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
    const action = String(body?.action || "");
    const db = getSupabaseAdmin();

    if (action === "create") {
      const name = String(body?.name || "").trim();
      const pin = String(body?.pin || "").trim();
      if (name.length < 2 || name.length > 40) {
        return NextResponse.json({ error: "invalid_name" }, { status: 400 });
      }
      if (!validatePinFormat(pin)) {
        return NextResponse.json({ error: "invalid_pin" }, { status: 400 });
      }
      const pinHash = hashPin(pin);
      const { data: existing } = await db
        .from("baristas")
        .select("id")
        .eq("pin_hash", pinHash)
        .maybeSingle();
      if (existing) {
        return NextResponse.json({ error: "pin_taken" }, { status: 409 });
      }
      const { data, error } = await db
        .from("baristas")
        .insert({ name, pin_hash: pinHash, is_active: true })
        .select("id, name, is_active, last_loc, created_at")
        .single();
      if (error) {
        return NextResponse.json({ error: "create_failed" }, { status: 500 });
      }
      return NextResponse.json({ barista: data });
    }

    if (action === "approve") {
      const id = String(body?.id || "");
      if (!id) {
        return NextResponse.json({ error: "missing_id" }, { status: 400 });
      }
      const { error } = await db
        .from("baristas")
        .update({ is_active: true })
        .eq("id", id);
      if (error) {
        return NextResponse.json({ error: "update_failed" }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "reject") {
      const id = String(body?.id || "");
      if (!id) {
        return NextResponse.json({ error: "missing_id" }, { status: 400 });
      }
      const { error } = await db
        .from("baristas")
        .delete()
        .eq("id", id)
        .eq("is_active", false);
      if (error) {
        return NextResponse.json({ error: "delete_failed" }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "resetPin") {
      const id = String(body?.id || "");
      const pin = String(body?.pin || "").trim();
      if (!id || !validatePinFormat(pin)) {
        return NextResponse.json({ error: "invalid_pin" }, { status: 400 });
      }
      const pinHash = hashPin(pin);
      const { data: existing } = await db
        .from("baristas")
        .select("id")
        .eq("pin_hash", pinHash)
        .neq("id", id)
        .maybeSingle();
      if (existing) {
        return NextResponse.json({ error: "pin_taken" }, { status: 409 });
      }
      const { error } = await db
        .from("baristas")
        .update({ pin_hash: pinHash })
        .eq("id", id);
      if (error) {
        return NextResponse.json({ error: "update_failed" }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "delete") {
      const id = String(body?.id || "");
      if (!id) {
        return NextResponse.json({ error: "missing_id" }, { status: 400 });
      }
      const { error } = await db.from("baristas").delete().eq("id", id);
      if (error) {
        return NextResponse.json({ error: "delete_failed" }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "toggleActive") {
      const id = String(body?.id || "");
      const isActive = Boolean(body?.isActive);
      if (!id) {
        return NextResponse.json({ error: "missing_id" }, { status: 400 });
      }
      await db.from("baristas").update({ is_active: isActive }).eq("id", id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/admin/baristas error:", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
