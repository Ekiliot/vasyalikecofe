import { NextRequest, NextResponse } from "next/server";
import { getSessionBaristaId } from "@/lib/baristaSession";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import { sanitizeCashEntries } from "@/lib/cashEntries";
import {
  computePrimarySpot,
  encodeWriteOffTarget,
  WRITEOFF_SENTINEL,
} from "@/lib/primarySpot";

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, skipped: true });
  }

  const baristaId = await getSessionBaristaId();
  if (!baristaId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body?.action || "");
    const db = getSupabaseAdmin();

    const { data: baristaRow } = await db
      .from("baristas")
      .select("is_active")
      .eq("id", baristaId)
      .maybeSingle();

    if (!baristaRow || !baristaRow.is_active) {
      return NextResponse.json({ error: "inactive" }, { status: 403 });
    }

    switch (action) {
      case "updateProfile": {
        const patch: Record<string, unknown> = {};
        if (typeof body.rn === "number") patch.rate_regular = body.rn;
        if (typeof body.rs === "number") patch.rate_senior = body.rs;
        if (typeof body.pct === "number") patch.pct = body.pct;
        if (typeof body.tax === "number") patch.tax = body.tax;
        if (typeof body.taxOn === "boolean") patch.tax_on = body.taxOn;
        if (body.lastLoc !== undefined) patch.last_loc = body.lastLoc || null;
        if (body.lastRole === "n" || body.lastRole === "s") {
          patch.last_role = body.lastRole;
        }
        if (body.lang === "ru" || body.lang === "ro") patch.lang = body.lang;
        if (Array.isArray(body.favoriteRecipes)) {
          patch.favorite_recipes = body.favoriteRecipes;
        }

        if (Object.keys(patch).length > 0) {
          await db.from("baristas").update(patch).eq("id", baristaId);
        }
        return NextResponse.json({ ok: true });
      }

      case "getSpotCash": {
        const date = String(body.date || "");
        const loc = typeof body.location === "string" ? body.location.trim() : "";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !loc) {
          return NextResponse.json({
            ok: true,
            sharedCash: [],
            cashLocked: false,
          });
        }
        const { data: existingCash } = await db
          .from("daily_cash")
          .select("entries, updated_by")
          .eq("location", loc)
          .eq("shift_date", date)
          .maybeSingle();

        const sharedCash = sanitizeCashEntries(existingCash?.entries);
        const cashLocked = Boolean(
          sharedCash.length > 0 &&
            existingCash?.updated_by &&
            existingCash.updated_by !== baristaId
        );
        let cashBy: string | undefined;
        if (cashLocked && existingCash?.updated_by) {
          const { data: owner } = await db
            .from("baristas")
            .select("name")
            .eq("id", existingCash.updated_by)
            .maybeSingle();
          if (owner?.name) cashBy = owner.name;
        }
        return NextResponse.json({
          ok: true,
          sharedCash,
          cashLocked,
          cashBy,
        });
      }

      case "upsertShift": {
        const date = String(body.date || "");
        const day = body.day;
        const cashEdited = Boolean(body.cashEdited);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !day) {
          return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
        }

        let cashEntries = sanitizeCashEntries(day.k);
        const loc = typeof day.loc === "string" && day.loc ? day.loc : null;

        if (!day.w && cashEntries.length === 0 && !(Number(day.tips) > 0)) {
          await db
            .from("shifts")
            .delete()
            .eq("barista_id", baristaId)
            .eq("shift_date", date);
          return NextResponse.json({ ok: true });
        }

        let pulledFromSpot = false;
        let cashLocked = false;
        let cashBy: string | undefined;

        // Sync shared daily_cash by (location, shift_date):
        // One barista enters the register; colleagues on the same spot/date inherit it read-only.
        if (loc) {
          const { data: existingCash } = await db
            .from("daily_cash")
            .select("entries, updated_by")
            .eq("location", loc)
            .eq("shift_date", date)
            .maybeSingle();

          const existingEntries = sanitizeCashEntries(existingCash?.entries);
          const lockedByOther = Boolean(
            existingEntries.length > 0 &&
              existingCash?.updated_by &&
              existingCash.updated_by !== baristaId
          );

          if (lockedByOther) {
            // Colleague already entered cash for this spot/date -> enforce read-only & auto-fill
            cashEntries = existingEntries;
            pulledFromSpot = true;
            cashLocked = true;
            if (existingCash?.updated_by) {
              const { data: owner } = await db
                .from("baristas")
                .select("name")
                .eq("id", existingCash.updated_by)
                .maybeSingle();
              if (owner?.name) cashBy = owner.name;
            }
          } else if (!cashEdited && existingEntries.length > 0) {
            // Same barista already saved cash earlier on this spot/date -> inherit without wiping
            cashEntries = existingEntries;
            pulledFromSpot = true;
          } else if (cashEdited || cashEntries.length > 0) {
            // Owner is entering or editing cash -> update daily_cash and sync colleagues on same spot/date
            await db.from("daily_cash").upsert(
              {
                shift_date: date,
                location: loc,
                entries: cashEntries,
                updated_by: cashEntries.length > 0 ? baristaId : null,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "location,shift_date" }
            );

            await db
              .from("shifts")
              .update({
                cash_entries: cashEntries,
                updated_at: new Date().toISOString(),
              })
              .eq("location", loc)
              .eq("shift_date", date)
              .neq("barista_id", baristaId);
          }
        }

        await db.from("shifts").upsert(
          {
            barista_id: baristaId,
            shift_date: date,
            location: loc,
            role_type: day.t === "s" ? "s" : "n",
            people_count: Math.max(1, Math.min(10, Number(day.p) || 2)),
            tips: Math.max(0, Number(day.tips) || 0),
            cash_entries: cashEntries,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "barista_id,shift_date" }
        );

        return NextResponse.json({
          ok: true,
          sharedCash: cashEntries,
          pulledFromSpot,
          cashLocked,
          cashBy,
        });
      }

      case "deleteShift": {
        const date = String(body.date || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          return NextResponse.json({ error: "invalid_date" }, { status: 400 });
        }
        await db
          .from("shifts")
          .delete()
          .eq("barista_id", baristaId)
          .eq("shift_date", date);
        return NextResponse.json({ ok: true });
      }

      case "setAdvance": {
        const monthKey = String(body.monthKey || "");
        const amount = Math.max(0, Number(body.amount) || 0);
        if (!/^\d{4}-\d{2}$/.test(monthKey)) {
          return NextResponse.json({ error: "invalid_month" }, { status: 400 });
        }
        await db.from("monthly_advances").upsert(
          {
            barista_id: baristaId,
            month_key: monthKey,
            amount,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "barista_id,month_key" }
        );
        return NextResponse.json({ ok: true });
      }

      case "addWriteOff": {
        const entry = body.entry;
        if (!entry) {
          return NextResponse.json({ error: "invalid_entry" }, { status: 400 });
        }
        const shiftDate =
          typeof entry.shiftDate === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(entry.shiftDate)
            ? entry.shiftDate
            : new Date().toISOString().slice(0, 10);

        // Determine location: explicit -> today's shift -> primary spot (most frequent) -> barista.last_loc
        let loc: string | null =
          typeof entry.location === "string" && entry.location
            ? entry.location
            : null;
        if (!loc) {
          const { data: todayShift } = await db
            .from("shifts")
            .select("location")
            .eq("barista_id", baristaId)
            .eq("shift_date", shiftDate)
            .maybeSingle();
          if (todayShift?.location) {
            loc = todayShift.location;
          } else {
            const [allShiftsRes, profRes] = await Promise.all([
              db
                .from("shifts")
                .select("location, shift_date")
                .eq("barista_id", baristaId),
              db
                .from("baristas")
                .select("last_loc")
                .eq("id", baristaId)
                .maybeSingle(),
            ]);
            loc = computePrimarySpot(
              allShiftsRes.data || [],
              profRes.data?.last_loc
            ).location;
          }
        }

        const { data: inserted, error } = await db
          .from("write_offs")
          .insert({
            barista_id: baristaId,
            location: loc,
            shift_date: shiftDate,
            gross_g: Number(entry.gross) || 0,
            net_g: Number(entry.net) || 0,
            preps: Number(entry.preps) || 0,
            halva_g: Number(entry.halva) || 0,
            syrup_g: Number(entry.syrup) || 0,
          })
          .select("id")
          .single();

        if (error) {
          return NextResponse.json({ error: "insert_failed" }, { status: 500 });
        }
        return NextResponse.json({ ok: true, id: inserted.id, location: loc });
      }

      case "deleteWriteOff": {
        const id = String(body.id || "");
        if (id) {
          await db
            .from("write_offs")
            .delete()
            .eq("id", id)
            .eq("barista_id", baristaId);
        }
        return NextResponse.json({ ok: true });
      }

      case "clearWriteOffs": {
        await db.from("write_offs").delete().eq("barista_id", baristaId);
        return NextResponse.json({ ok: true });
      }

      case "addTransfer": {
        const rec = body.record;
        if (!rec || !rec.from || !rec.to || !Array.isArray(rec.items)) {
          return NextResponse.json({ error: "invalid_transfer" }, { status: 400 });
        }
        const { data: inserted, error } = await db
          .from("transfers")
          .insert({
            barista_id: baristaId,
            transfer_date:
              typeof rec.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.date)
                ? rec.date
                : new Date().toISOString().slice(0, 10),
            from_location: String(rec.from),
            to_location: String(rec.to),
            items: rec.items,
          })
          .select("id")
          .single();

        if (error) {
          return NextResponse.json({ error: "insert_failed" }, { status: 500 });
        }
        return NextResponse.json({ ok: true, id: inserted.id });
      }

      case "deleteTransfer": {
        const id = String(body.id || "");
        if (id) {
          await db
            .from("transfers")
            .delete()
            .eq("id", id)
            .eq("barista_id", baristaId);
        }
        return NextResponse.json({ ok: true });
      }

      case "clearTransfers": {
        await db
          .from("transfers")
          .delete()
          .eq("barista_id", baristaId)
          .not("to_location", "like", `${WRITEOFF_SENTINEL}%`);
        return NextResponse.json({ ok: true });
      }

      case "addGeneralWriteOff": {
        const rec = body.record;
        if (!rec || !Array.isArray(rec.items) || rec.items.length === 0) {
          return NextResponse.json({ error: "invalid_writeoff" }, { status: 400 });
        }
        const woDate =
          typeof rec.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.date)
            ? rec.date
            : new Date().toISOString().slice(0, 10);

        let loc: string | null =
          typeof rec.location === "string" && rec.location.trim()
            ? rec.location.trim()
            : null;

        if (!loc) {
          const [allShiftsRes, profRes] = await Promise.all([
            db
              .from("shifts")
              .select("location, shift_date")
              .eq("barista_id", baristaId),
            db
              .from("baristas")
              .select("last_loc")
              .eq("id", baristaId)
              .maybeSingle(),
          ]);
          loc =
            computePrimarySpot(allShiftsRes.data || [], profRes.data?.last_loc)
              .location || "—";
        }

        const { data: inserted, error } = await db
          .from("transfers")
          .insert({
            barista_id: baristaId,
            transfer_date: woDate,
            from_location: loc,
            to_location: encodeWriteOffTarget(rec.reason),
            items: rec.items,
          })
          .select("id")
          .single();

        if (error) {
          return NextResponse.json({ error: "insert_failed" }, { status: 500 });
        }
        return NextResponse.json({ ok: true, id: inserted.id, location: loc });
      }

      case "deleteGeneralWriteOff": {
        const id = String(body.id || "");
        if (id) {
          await db
            .from("transfers")
            .delete()
            .eq("id", id)
            .eq("barista_id", baristaId)
            .like("to_location", `${WRITEOFF_SENTINEL}%`);
        }
        return NextResponse.json({ ok: true });
      }

      case "clearGeneralWriteOffs": {
        await db
          .from("transfers")
          .delete()
          .eq("barista_id", baristaId)
          .like("to_location", `${WRITEOFF_SENTINEL}%`);
        return NextResponse.json({ ok: true });
      }

      case "importLocal": {
        // One-time import of existing localStorage data into Supabase
        const shiftsState = body.shiftsState;
        if (shiftsState && typeof shiftsState === "object") {
          await db
            .from("baristas")
            .update({
              rate_regular: Number(shiftsState.rn ?? 500),
              rate_senior: Number(shiftsState.rs ?? 700),
              pct: Number(shiftsState.pct ?? 5),
              tax: Number(shiftsState.tax ?? 1600),
              tax_on: Boolean(shiftsState.taxOn),
              last_loc: shiftsState.lastLoc || null,
              last_role:
                shiftsState.lastRole === "s" || shiftsState.lastRole === "n"
                  ? shiftsState.lastRole
                  : null,
            })
            .eq("id", baristaId);

          if (shiftsState.days && typeof shiftsState.days === "object") {
            const shiftRows = [];
            const cashRows = [];
            for (const [date, d] of Object.entries(
              shiftsState.days as Record<
                string,
                {
                  w?: boolean;
                  p?: number;
                  t?: string;
                  loc?: string;
                  tips?: number;
                  k?: number[];
                }
              >
            )) {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !d?.w) continue;
              const entries = sanitizeCashEntries(d.k);
              shiftRows.push({
                barista_id: baristaId,
                shift_date: date,
                location: d.loc || null,
                role_type: d.t === "s" ? "s" : "n",
                people_count: Math.max(1, Math.min(10, Number(d.p) || 2)),
                tips: Math.max(0, Number(d.tips) || 0),
                cash_entries: entries,
              });
              if (d.loc && entries.length > 0) {
                cashRows.push({
                  shift_date: date,
                  location: d.loc,
                  entries,
                  updated_by: baristaId,
                });
              }
            }
            if (shiftRows.length > 0) {
              await db
                .from("shifts")
                .upsert(shiftRows, { onConflict: "barista_id,shift_date" });
            }
            if (cashRows.length > 0) {
              await db
                .from("daily_cash")
                .upsert(cashRows, { onConflict: "location,shift_date" });
            }
          }

          if (shiftsState.advances && typeof shiftsState.advances === "object") {
            const advRows = Object.entries(
              shiftsState.advances as Record<string, number>
            )
              .filter(([mk, amt]) => /^\d{4}-\d{2}$/.test(mk) && Number(amt) > 0)
              .map(([month_key, amount]) => ({
                barista_id: baristaId,
                month_key,
                amount: Number(amount),
              }));
            if (advRows.length > 0) {
              await db
                .from("monthly_advances")
                .upsert(advRows, { onConflict: "barista_id,month_key" });
            }
          }
        }

        if (Array.isArray(body.writeOffs) && body.writeOffs.length > 0) {
          const woRows = body.writeOffs.slice(0, 50).map(
            (w: {
              ts?: number;
              gross?: number;
              net?: number;
              preps?: number;
              halva?: number;
              syrup?: number;
            }) => ({
              barista_id: baristaId,
              shift_date: new Date(w.ts || Date.now())
                .toISOString()
                .slice(0, 10),
              gross_g: Number(w.gross) || 0,
              net_g: Number(w.net) || 0,
              preps: Number(w.preps) || 0,
              halva_g: Number(w.halva) || 0,
              syrup_g: Number(w.syrup) || 0,
              created_at: new Date(w.ts || Date.now()).toISOString(),
            })
          );
          await db.from("write_offs").insert(woRows);
        }

        if (Array.isArray(body.transfers) && body.transfers.length > 0) {
          const trRows = body.transfers
            .slice(0, 50)
            .filter(
              (t: { from?: string; to?: string }) => t?.from && t?.to
            )
            .map(
              (t: {
                ts?: number;
                date?: string;
                from: string;
                to: string;
                items?: unknown[];
              }) => ({
                barista_id: baristaId,
                transfer_date:
                  t.date && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
                    ? t.date
                    : new Date(t.ts || Date.now()).toISOString().slice(0, 10),
                from_location: t.from,
                to_location: t.to,
                items: Array.isArray(t.items) ? t.items : [],
                created_at: new Date(t.ts || Date.now()).toISOString(),
              })
            );
          if (trRows.length > 0) {
            await db.from("transfers").insert(trRows);
          }
        }

        if (
          Array.isArray(body.generalWriteOffs) &&
          body.generalWriteOffs.length > 0
        ) {
          const gwoRows = body.generalWriteOffs
            .slice(0, 50)
            .filter(
              (g: { items?: unknown[] }) =>
                Array.isArray(g?.items) && g.items.length > 0
            )
            .map(
              (g: {
                ts?: number;
                date?: string;
                location?: string;
                reason?: string;
                items: unknown[];
              }) => ({
                barista_id: baristaId,
                transfer_date:
                  g.date && /^\d{4}-\d{2}-\d{2}$/.test(g.date)
                    ? g.date
                    : new Date(g.ts || Date.now()).toISOString().slice(0, 10),
                from_location: g.location || "—",
                to_location: encodeWriteOffTarget(g.reason),
                items: g.items,
                created_at: new Date(g.ts || Date.now()).toISOString(),
              })
            );
          if (gwoRows.length > 0) {
            await db.from("transfers").insert(gwoRows);
          }
        }

        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json({ error: "unknown_action" }, { status: 400 });
    }
  } catch (err) {
    console.error("POST /api/barista/sync error:", err);
    return NextResponse.json({ error: "sync_failed" }, { status: 500 });
  }
}
