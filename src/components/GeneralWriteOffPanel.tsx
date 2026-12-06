"use client";

import { useEffect, useRef, useState } from "react";
import DatePicker from "./DatePicker";
import LocationPicker from "./LocationPicker";
import { Collapse } from "./ui/IosPrimitives";
import { LOCATIONS } from "@/data/locations";
import { CloudGeneralWriteOff, useCloud } from "@/lib/cloud";
import { useI18n } from "@/lib/i18n";
import { buzz, ymd } from "@/lib/utils";

type WriteOffUnit = "pcs" | "g" | "ml" | "l";

const UNIT_CYCLE: WriteOffUnit[] = ["pcs", "g", "ml", "l"];

interface DraftItem {
  name: string;
  qtyNum: number;
  unit: WriteOffUnit;
}

const QUICK_ITEMS: { id: string; ru: string; ro: string; unit: WriteOffUnit }[] =
  [
    { id: "milk", ru: "Молоко", ro: "Lapte", unit: "l" },
    { id: "lf-milk", ru: "Безлактозное", ro: "Fără lactoză", unit: "pcs" },
    { id: "coffee", ru: "Кофе", ro: "Cafea", unit: "g" },
    { id: "donuts", ru: "Пончики", ro: "Gogoși", unit: "pcs" },
    { id: "syrup", ru: "Сироп", ro: "Sirop", unit: "ml" },
    { id: "puree", ru: "Пюре", ro: "Piure", unit: "ml" },
    { id: "juice", ru: "Сок", ro: "Suc", unit: "ml" },
    { id: "cups", ru: "Стаканы", ro: "Pahare", unit: "pcs" },
    { id: "tea", ru: "Чай", ro: "Ceai", unit: "pcs" },
    { id: "ice-cream", ru: "Мороженое", ro: "Înghețată", unit: "g" },
  ];

const REASONS = [
  { id: "expired", ru: "Просрочка", ro: "Expirat" },
  { id: "defect", ru: "Брак", ro: "Defect" },
  { id: "spoiled", ru: "Порча", ro: "Alterat" },
  { id: "test", ru: "Тест", ro: "Test" },
];

function getLocalPrimarySpot(): string | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem("shifts_v1") || "null");
    if (!raw) return undefined;
    const days = raw.days as
      | Record<string, { w?: boolean; loc?: string }>
      | undefined;
    if (days && typeof days === "object") {
      const stats: Record<string, { count: number; latest: string }> = {};
      for (const [k, d] of Object.entries(days)) {
        if (!d || !d.w || !d.loc) continue;
        const prev = stats[d.loc];
        if (!prev) stats[d.loc] = { count: 1, latest: k };
        else {
          prev.count += 1;
          if (k > prev.latest) prev.latest = k;
        }
      }
      const best = Object.entries(stats).sort((a, b) =>
        b[1].count !== a[1].count
          ? b[1].count - a[1].count
          : b[1].latest.localeCompare(a[1].latest)
      )[0]?.[0];
      if (best) return best;
    }
    if (typeof raw.lastLoc === "string" && raw.lastLoc) return raw.lastLoc;
  } catch {
    // Ignore
  }
  return undefined;
}

function CopyIcon() {
  return (
    <svg className="tr-ico" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sh-trash-ico">
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </svg>
  );
}

export default function GeneralWriteOffPanel() {
  const { lang, t } = useI18n();
  const { bundle, configured, authenticated, syncCloud } = useCloud();
  const isRo = lang === "ro";

  const [location, setLocation] = useState<string | undefined>(undefined);
  const [autoLoc, setAutoLoc] = useState(false);
  const [woDate, setWoDate] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [unit, setUnit] = useState<WriteOffUnit>("pcs");
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [history, setHistory] = useState<CloudGeneralWriteOff[]>([]);
  const [histOpen, setHistOpen] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setWoDate(ymd(new Date()));
    try {
      const raw = JSON.parse(
        localStorage.getItem("general_writeoffs_v1") || "null"
      );
      if (Array.isArray(raw)) {
        setHistory(raw);
      }
      const best = getLocalPrimarySpot();
      if (best) {
        setLocation(best);
        setAutoLoc(true);
      }
    } catch {
      // Ignore
    }
    setHydrated(true);
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!authenticated || !bundle) return;
    setHistory(bundle.generalWriteOffs || []);
    if (bundle.barista.primaryLoc && (!location || autoLoc)) {
      setLocation(bundle.barista.primaryLoc);
      setAutoLoc(true);
    }
  }, [authenticated, bundle, location, autoLoc]);

  useEffect(() => {
    if (!hydrated || configured) return;
    try {
      localStorage.setItem("general_writeoffs_v1", JSON.stringify(history));
    } catch {
      // Ignore
    }
  }, [history, hydrated, configured]);

  const unitLabel = (u: WriteOffUnit) => {
    if (u === "pcs") return isRo ? "buc" : "шт";
    if (u === "g") return isRo ? "g" : "г";
    if (u === "ml") return isRo ? "ml" : "мл";
    return isRo ? "l" : "л";
  };

  const stepForUnit = (u: WriteOffUnit) => (u === "g" || u === "ml" ? 50 : 1);

  const cycleUnit = () => {
    buzz();
    setUnit((prev) => {
      const next = UNIT_CYCLE[(UNIT_CYCLE.indexOf(prev) + 1) % UNIT_CYCLE.length];
      if ((next === "g" || next === "ml") && itemQty === "1") {
        setItemQty("100");
      } else if ((next === "pcs" || next === "l") && itemQty === "100") {
        setItemQty("1");
      }
      return next;
    });
  };

  const handleQuickPick = (q: (typeof QUICK_ITEMS)[number]) => {
    buzz();
    const label = isRo ? q.ro : q.ru;
    const defaultQty = q.unit === "g" || q.unit === "ml" ? "100" : "1";

    // If this preset is already loaded in the input bar, second tap adds it right away
    if (editingIdx === null && itemName.trim() === label) {
      handleAddCustom();
      return;
    }

    setEditingIdx(null);
    setItemName(label);
    setItemQty(defaultQty);
    setUnit(q.unit);
    inputRef.current?.focus();
  };

  const handleEditDraftItem = (idx: number) => {
    const target = items[idx];
    if (!target) return;
    buzz();
    setEditingIdx(idx);
    setItemName(target.name);
    setItemQty(String(target.qtyNum));
    setUnit(target.unit);
    inputRef.current?.focus();
  };

  const handleAddCustom = () => {
    const clean = itemName.trim();
    if (!clean) return;
    buzz();
    const parsed = parseFloat(itemQty.replace(",", "."));
    const qtyNum =
      Number.isFinite(parsed) && parsed > 0
        ? parsed
        : unit === "g" || unit === "ml"
          ? 100
          : 1;

    if (editingIdx !== null && items[editingIdx]) {
      setItems((prev) =>
        prev.map((it, i) =>
          i === editingIdx ? { name: clean, qtyNum, unit } : it
        )
      );
      setEditingIdx(null);
    } else {
      setItems((prev) => [...prev, { name: clean, qtyNum, unit }]);
    }
    setItemName("");
    setItemQty(unit === "g" || unit === "ml" ? "100" : "1");
  };

  const bumpDraftItem = (idx: number, delta: number) => {
    buzz();
    setItems((prev) =>
      prev
        .map((it, i) => {
          if (i !== idx) return it;
          const step = stepForUnit(it.unit);
          const next = Math.round((it.qtyNum + delta * step) * 10) / 10;
          return next <= 0 ? null : { ...it, qtyNum: next };
        })
        .filter((x): x is DraftItem => x !== null)
    );
    if (editingIdx === idx) setEditingIdx(null);
  };

  const serializeItems = (list: DraftItem[]) =>
    list.map((it) => ({
      name: it.name,
      qty: `${it.qtyNum} ${unitLabel(it.unit)}`,
    }));

  const formatDateShort = (dateStr?: string, fallbackTs?: number) => {
    if (dateStr) {
      const parts = dateStr.split("-").map(Number);
      if (parts.length === 3 && parts[1] && parts[2]) {
        return `${parts[2]} ${t.shifts.monthsShort[parts[1] - 1]}`;
      }
    }
    if (fallbackTs) {
      const d = new Date(fallbackTs);
      return `${d.getDate()} ${t.shifts.monthsShort[d.getMonth()]}`;
    }
    return "";
  };

  const formatRecordText = (
    loc: string,
    list: { name: string; qty: string }[],
    rsn?: string,
    dateStr?: string
  ) => {
    const prefix = isRo ? "Casare" : "Списание";
    const dStr = dateStr ? ` (${formatDateShort(dateStr)})` : "";
    const rStr = rsn ? ` · ${rsn}` : "";
    const lines = list.map((it) =>
      it.qty ? `• ${it.name} — ${it.qty}` : `• ${it.name}`
    );
    return `${prefix} · ${loc}${dStr}${rStr}:\n${lines.join("\n")}`;
  };

  const copyText = (text: string, id: string) => {
    buzz();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(id);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedId(null), 1500);
  };

  const canSave = items.length > 0;

  const handleSave = () => {
    if (!canSave) return;
    buzz();
    const loc = location || "—";
    const serialized = serializeItems(items);
    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const rec: CloudGeneralWriteOff = {
      id: tempId,
      ts: Date.now(),
      date: woDate || ymd(new Date()),
      location: loc,
      reason: reason || undefined,
      items: serialized,
    };
    setHistory((prev) => [rec, ...prev].slice(0, 100));
    setItems([]);
    setReason("");
    setSavedToast(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setSavedToast(false), 1600);

    void syncCloud({
      action: "addGeneralWriteOff",
      record: {
        date: rec.date,
        location: rec.location,
        reason: rec.reason || "",
        items: rec.items,
      },
    }).then((res) => {
      if (res && typeof res.id === "string") {
        setHistory((prev) =>
          prev.map((h) =>
            h.id === tempId
              ? {
                  ...h,
                  id: res.id as string,
                  location:
                    typeof res.location === "string"
                      ? res.location
                      : h.location,
                }
              : h
          )
        );
      }
    });
  };

  const handleDelete = (id: string) => {
    buzz();
    setHistory((prev) => prev.filter((r) => r.id !== id));
    void syncCloud({ action: "deleteGeneralWriteOff", id });
  };

  const handleClear = () => {
    buzz();
    setHistory([]);
    void syncCloud({ action: "clearGeneralWriteOffs" });
  };

  return (
    <div className="subpanel-fade">
      <section className="card wo-simple-card">
        {/* Quiet 1-line Spot & Date Context */}
        <div className="wo-ctx-row">
          <div className="wo-ctx-spot">
            <LocationPicker
              value={location}
              locations={LOCATIONS}
              autoFilled={autoLoc}
              onChange={(val) => {
                setLocation(val);
                setAutoLoc(false);
              }}
            />
          </div>
          <div className="wo-ctx-date">
            <DatePicker value={woDate} onChange={setWoDate} />
          </div>
        </div>

        {/* Clean 1-row Quick Input */}
        <div
          className={`wo-input-bar${editingIdx !== null ? " editing" : ""}`}
        >
          <input
            ref={inputRef}
            type="text"
            className="wo-name-field"
            placeholder={isRo ? "Ce casezi?…" : "Что списать?…"}
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCustom();
              } else if (e.key === "Escape" && editingIdx !== null) {
                setEditingIdx(null);
                setItemName("");
              }
            }}
          />
          <input
            type="text"
            inputMode="decimal"
            className="wo-qty-field"
            value={itemQty}
            aria-label="Quantity"
            onChange={(e) =>
              setItemQty(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCustom();
              }
            }}
          />
          <button
            type="button"
            className="wo-unit-pill"
            onClick={cycleUnit}
            aria-label={isRo ? "Schimbă unitatea" : "Сменить единицу"}
            title={isRo ? "Schimbă unitatea" : "Сменить единицу"}
          >
            <span className="wo-unit-label">{unitLabel(unit)}</span>
            <svg
              className="wo-unit-chev"
              viewBox="0 0 12 12"
              aria-hidden="true"
            >
              <path d="M3.5 4.5 6 2l2.5 2.5" />
              <path d="M3.5 7.5 6 10l2.5-2.5" />
            </svg>
          </button>
          <button
            type="button"
            className={`wo-plus-orb${editingIdx !== null ? " is-save" : ""}`}
            disabled={!itemName.trim()}
            aria-label={
              editingIdx !== null
                ? isRo
                  ? "Salvează"
                  : "Сохранить"
                : t.transfers.addAria
            }
            onClick={handleAddCustom}
          >
            {editingIdx !== null ? "✓" : "+"}
          </button>
        </div>

        {/* Single Horizontal Scrollable Quick-Pick Strip */}
        <div className="wo-quick-strip">
          {QUICK_ITEMS.map((q) => {
            const label = isRo ? q.ro : q.ru;
            const existing = items.find((it) => it.name === label);
            const isSelected = editingIdx === null && itemName.trim() === label;
            return (
              <button
                key={q.id}
                type="button"
                className={`wo-qpill${isSelected || existing ? " active" : ""}`}
                onClick={() => handleQuickPick(q)}
              >
                <span>{label}</span>
                {existing && <b>{existing.qtyNum}</b>}
              </button>
            );
          })}
        </div>

        {/* Clean Basket List */}
        <Collapse open={items.length > 0}>
          <div className="wo-basket">
            <div className="wo-basket-list">
              {items.map((it, idx) => (
                <div
                  key={`${it.name}-${idx}`}
                  className={`wo-basket-row${editingIdx === idx ? " editing" : ""}`}
                >
                  <button
                    type="button"
                    className="wo-bname-btn"
                    title={isRo ? "Editează" : "Изменить"}
                    onClick={() => handleEditDraftItem(idx)}
                  >
                    <span className="wo-bname">{it.name}</span>
                    <span className="wo-bedit-hint" aria-hidden="true">
                      ✎
                    </span>
                  </button>
                  <div className="wo-bstepper">
                    <button
                      type="button"
                      aria-label="−"
                      onClick={() => bumpDraftItem(idx, -1)}
                    >
                      −
                    </button>
                    <span>
                      {it.qtyNum} {unitLabel(it.unit)}
                    </span>
                    <button
                      type="button"
                      aria-label="+"
                      onClick={() => bumpDraftItem(idx, 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="wo-reason-row">
              {REASONS.map((r) => {
                const label = isRo ? r.ro : r.ru;
                const active = reason === label;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`wo-rchip${active ? " active" : ""}`}
                    onClick={() => {
                      buzz();
                      setReason((prev) => (prev === label ? "" : label));
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </Collapse>

        {/* Simple Pill CTA + Copy Icon */}
        <div className="wo-cta-row">
          <button
            type="button"
            className={`wo-pill-cta${savedToast ? " saved" : ""}`}
            disabled={!canSave && !savedToast}
            onClick={handleSave}
          >
            {savedToast
              ? t.calc.writtenOff
              : items.length > 0
                ? `${isRo ? "Casează" : "Списать"} · ${items.length}`
                : isRo
                  ? "Casează"
                  : "Списать"}
          </button>
          <button
            type="button"
            className={`wo-copy-orb${copiedId === "draft" ? " copied" : ""}`}
            disabled={!canSave}
            aria-label={t.transfers.copy}
            onClick={() =>
              copyText(
                formatRecordText(
                  location || "—",
                  serializeItems(items),
                  reason,
                  woDate
                ),
                "draft"
              )
            }
          >
            {copiedId === "draft" ? "✓" : <CopyIcon />}
          </button>
        </div>
      </section>

      {/* Minimal History Pill + Collapsible List */}
      <div className="wo-util-pills">
        <button
          type="button"
          className={`wo-util-pill${histOpen ? " active" : ""}`}
          onClick={() => {
            buzz();
            setHistOpen((v) => !v);
          }}
        >
          {isRo ? "Istoric" : "История"}
          {history.length > 0 && <span>{history.length}</span>}
        </button>
      </div>

      <Collapse open={histOpen}>
        <section className="card wo-util-card">
          <div className="calc-pane-head">
            <strong>{isRo ? "Istoric casări" : "История списаний"}</strong>
            {history.length > 0 && (
              <button
                type="button"
                className="sh-trash-btn"
                aria-label={t.calc.historyClear}
                onClick={handleClear}
              >
                <TrashIcon />
              </button>
            )}
          </div>

          {history.length > 0 ? (
            <div className="wo-hist-list">
              {history.map((rec) => {
                const d = new Date(rec.ts);
                const tm = `${String(d.getHours()).padStart(2, "0")}:${String(
                  d.getMinutes()
                ).padStart(2, "0")}`;
                return (
                  <div key={rec.id} className="wo-hist-row">
                    <div className="wo-hist-info">
                      <b>
                        {rec.items
                          .map((it) =>
                            it.qty ? `${it.name} (${it.qty})` : it.name
                          )
                          .join(", ")}
                      </b>
                      <small>
                        {rec.byAdmin && (
                          <span className="wo-mgr-tag">
                            {isRo ? "Manager" : "Менеджер"}
                          </span>
                        )}
                        {rec.location}
                        {rec.reason ? ` · ${rec.reason}` : ""} ·{" "}
                        {formatDateShort(rec.date, rec.ts)} {tm}
                      </small>
                    </div>
                    <div className="wo-hist-panel">
                      <button
                        type="button"
                        className={`wo-hist-act${
                          copiedId === rec.id ? " copied" : ""
                        }`}
                        aria-label={t.transfers.copy}
                        onClick={() =>
                          copyText(
                            formatRecordText(
                              rec.location,
                              rec.items,
                              rec.reason,
                              rec.date
                            ),
                            rec.id
                          )
                        }
                      >
                        {copiedId === rec.id ? "✓" : <CopyIcon />}
                      </button>
                      {!rec.byAdmin && (
                        <>
                          <span className="wo-hist-sep" aria-hidden="true" />
                          <button
                            type="button"
                            className="wo-hist-act danger"
                            aria-label={t.shifts.deleteAria}
                            onClick={() => handleDelete(rec.id)}
                          >
                            ×
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="how">
              {isRo
                ? "Apasă pe un produs de mai sus și apoi «Casează»."
                : "Нажми на товар выше и потом «Списать» — запись появится здесь."}
            </p>
          )}
        </section>
      </Collapse>
    </div>
  );
}
