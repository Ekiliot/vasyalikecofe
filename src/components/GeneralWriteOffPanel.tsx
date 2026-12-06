"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DatePicker from "./DatePicker";
import LocationPicker from "./LocationPicker";
import { LOCATIONS } from "@/data/locations";
import { QUICK_TAGS, QuickTag, TagCategory } from "@/data/transferTags";
import { CloudGeneralWriteOff, useCloud } from "@/lib/cloud";
import { useI18n } from "@/lib/i18n";
import { buzz, fmt, ymd } from "@/lib/utils";

type WriteOffUnit = "pcs" | "g" | "ml" | "l";

const UNIT_KEYS: WriteOffUnit[] = ["pcs", "g", "ml", "l"];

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
  const [tagCat, setTagCat] = useState<TagCategory>("milk");
  const [selectedTag, setSelectedTag] = useState<QuickTag | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [unit, setUnit] = useState<WriteOffUnit>("pcs");
  const [items, setItems] = useState<{ name: string; qty: string }[]>([]);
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
        if (raw.length > 0 && raw.length <= 4) setHistOpen(true);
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
    if (
      (bundle.generalWriteOffs || []).length > 0 &&
      (bundle.generalWriteOffs || []).length <= 4
    ) {
      setHistOpen(true);
    }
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

  const visibleTags = useMemo(
    () => QUICK_TAGS.filter((tag) => tag.cat === tagCat),
    [tagCat]
  );

  const unitLabel = (u: WriteOffUnit) => {
    if (u === "pcs") return isRo ? "buc" : "шт";
    if (u === "g") return isRo ? "g" : "г";
    if (u === "ml") return isRo ? "ml" : "мл";
    return isRo ? "l" : "л";
  };

  const handlePickTag = (tag: QuickTag) => {
    buzz();
    const label = isRo ? tag.ro : tag.ru;
    if (selectedTag?.id === tag.id && itemName === label) {
      const curNum = parseFloat(itemQty.replace(",", "."));
      const nextNum = Number.isFinite(curNum) ? curNum + 1 : 1;
      setItemQty(String(nextNum));
      return;
    }
    setItemName(label);
    const mappedUnit: WriteOffUnit =
      tag.defaultUnit === "l"
        ? "l"
        : tag.defaultUnit === "kg"
          ? "g"
          : "pcs";
    setUnit(mappedUnit);
    setSelectedTag(tag);
    if (!itemQty.trim()) setItemQty("1");
  };

  const stepQty = (delta: number) => {
    buzz();
    const curNum = parseFloat(itemQty.replace(",", "."));
    const base = Number.isFinite(curNum) ? curNum : 0;
    const step = unit === "g" || unit === "ml" ? delta * 50 : delta;
    const minVal = unit === "g" || unit === "ml" ? 10 : 0.5;
    const next = Math.max(minVal, Math.round((base + step) * 10) / 10);
    setItemQty(String(next));
  };

  const buildQtyString = (rawQty: string): string => {
    const trimmed = rawQty.trim();
    if (!trimmed) return "";
    const uLbl = unitLabel(unit);
    const num = parseFloat(trimmed.replace(",", "."));
    if (
      selectedTag?.packMl &&
      unit === "pcs" &&
      Number.isFinite(num) &&
      num > 0
    ) {
      const totalMl = Math.round(num * selectedTag.packMl);
      const volStr =
        totalMl >= 1000
          ? `${fmt(totalMl / 1000)} ${unitLabel("l")}`
          : `${totalMl} ${unitLabel("ml")}`;
      return `${trimmed} ${uLbl} (${volStr})`;
    }
    if (/[a-zA-Zа-яА-Я]/.test(trimmed)) return trimmed;
    return `${trimmed} ${uLbl}`;
  };

  const handleAddItem = () => {
    const name = itemName.trim();
    if (!name) return;
    buzz();
    setItems((prev) => [...prev, { name, qty: buildQtyString(itemQty) }]);
    setItemName("");
    setItemQty("1");
    setSelectedTag(null);
  };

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
    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const rec: CloudGeneralWriteOff = {
      id: tempId,
      ts: Date.now(),
      date: woDate || ymd(new Date()),
      location: loc,
      reason: reason || undefined,
      items: [...items],
    };
    setHistory((prev) => [rec, ...prev].slice(0, 100));
    setItems([]);
    setReason("");
    setHistOpen(true);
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

  const categories: { id: TagCategory; label: string }[] = [
    { id: "milk", label: t.transfers.catMilk },
    { id: "bar", label: t.transfers.catBar },
    { id: "flavor", label: t.transfers.catFlavor },
    { id: "cups", label: t.transfers.catCups },
  ];

  return (
    <div className="gwo-panel">
      <section className="card" style={{ marginTop: 0 }}>
        {/* Spot + Date Header */}
        <div className="gwo-top-row">
          <div className="gwo-spot-wrap">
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
          <div className="tr-date-inline">
            <DatePicker value={woDate} onChange={setWoDate} />
          </div>
        </div>

        {/* Optional Quick Reasons */}
        <div className="gwo-reasons">
          {REASONS.map((r) => {
            const label = isRo ? r.ro : r.ru;
            const active = reason === label;
            return (
              <button
                key={r.id}
                type="button"
                className={`gwo-reason-chip${active ? " active" : ""}`}
                aria-pressed={active}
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

        {/* Category Quick Tags */}
        <div className="tr-quick">
          <div className="tr-seg-cats" role="tablist">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                className="tr-seg-cat"
                aria-selected={tagCat === cat.id}
                onClick={() => {
                  buzz();
                  setTagCat(cat.id);
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="tr-quick-tags">
            {visibleTags.map((tag) => {
              const label = isRo ? tag.ro : tag.ru;
              const isSelected = selectedTag?.id === tag.id;
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`tr-qtag${isSelected ? " active" : ""}`}
                  onClick={() => handlePickTag(tag)}
                >
                  {label}
                  {tag.packMl && <small>{tag.packMl}</small>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Composer */}
        <div className="tr-compose-box">
          <div className="tr-name-wrap">
            <input
              type="text"
              className="tr-name-inp"
              placeholder={
                isRo
                  ? "Produs de casat (ex. Lapte, Gogoși)…"
                  : "Что списать (напр. Молоко, Пончики)…"
              }
              value={itemName}
              onChange={(e) => {
                setItemName(e.target.value);
                if (selectedTag) {
                  const tagLabel = isRo ? selectedTag.ro : selectedTag.ru;
                  if (e.target.value !== tagLabel) setSelectedTag(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddItem();
                }
              }}
            />
            {itemName && (
              <button
                type="button"
                className="tr-inp-clr"
                aria-label={t.picker.clearSearch}
                onClick={() => {
                  buzz();
                  setItemName("");
                  setSelectedTag(null);
                }}
              >
                ×
              </button>
            )}
          </div>

          <div className="tr-ctrl-bar">
            <div className="tr-stepper">
              <button
                type="button"
                className="tr-step-btn"
                aria-label="−"
                onClick={() => stepQty(-1)}
              >
                −
              </button>
              <input
                type="text"
                inputMode="decimal"
                className="tr-step-inp"
                placeholder="1"
                value={itemQty}
                onChange={(e) =>
                  setItemQty(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddItem();
                  }
                }}
              />
              <button
                type="button"
                className="tr-step-btn"
                aria-label="+"
                onClick={() => stepQty(1)}
              >
                +
              </button>
            </div>

            <div className="tr-units">
              {UNIT_KEYS.map((u) => (
                <button
                  key={u}
                  type="button"
                  className="tr-unit"
                  aria-pressed={unit === u}
                  onClick={() => {
                    buzz();
                    setUnit(u);
                  }}
                >
                  {unitLabel(u)}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="tr-add-fab"
              aria-label={t.transfers.addAria}
              disabled={!itemName.trim()}
              onClick={handleAddItem}
            >
              +
            </button>
          </div>
        </div>

        {/* Basket */}
        {items.length > 0 && (
          <div className="tr-basket">
            <div className="tr-basket-head">
              <span>
                {isRo
                  ? `De casat (${items.length})`
                  : `К списанию (${items.length})`}
              </span>
              <button
                type="button"
                className="tr-basket-clr"
                onClick={() => {
                  buzz();
                  setItems([]);
                }}
              >
                {t.transfers.clearBasket}
              </button>
            </div>
            <ul className="tr-items">
              {items.map((it, idx) => (
                <li key={`${it.name}-${idx}`} className="tr-item-row">
                  <span className="tr-item-idx">{idx + 1}</span>
                  <span className="tr-item-name">{it.name}</span>
                  {it.qty && <span className="tr-qty-pill">{it.qty}</span>}
                  <button
                    type="button"
                    className="tr-row-del"
                    aria-label={t.shifts.deleteAria}
                    onClick={() => {
                      buzz();
                      setItems((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Save & Copy Actions */}
        <div className="tr-actions">
          <button
            type="button"
            className={`writeoff-btn tr-save${savedToast ? " saved" : ""}`}
            disabled={!canSave && !savedToast}
            onClick={handleSave}
          >
            {savedToast
              ? t.calc.writtenOff
              : isRo
                ? "Casează"
                : "Списать"}
          </button>
          <button
            type="button"
            className={`chip tr-copy${copiedId === "draft" ? " copied" : ""}`}
            disabled={!canSave}
            onClick={() =>
              copyText(
                formatRecordText(location || "—", items, reason, woDate),
                "draft"
              )
            }
          >
            <CopyIcon />
            <span>
              {copiedId === "draft" ? t.transfers.copied : t.transfers.copy}
            </span>
          </button>
        </div>
      </section>

      {/* History */}
      <section className="card tr-hist-section">
        <div className="tr-hist-bar">
          <button
            type="button"
            className={`sh-drawer-btn tr-hist-toggle${histOpen ? " open" : ""}`}
            aria-expanded={histOpen}
            onClick={() => {
              buzz();
              setHistOpen((v) => !v);
            }}
          >
            <span>
              {isRo ? "Istoric casări generale" : "История обычных списаний"}
            </span>
            <span className="sh-drawer-right">
              {history.length > 0 && (
                <span className="rec-count">{history.length}</span>
              )}
              <span className="sh-chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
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

        {histOpen && (
          <div className="tr-hist-body">
            {history.length > 0 ? (
              <div className="tr-hist-cards">
                {history.map((rec) => {
                  const d = new Date(rec.ts);
                  const tm = `${String(d.getHours()).padStart(2, "0")}:${String(
                    d.getMinutes()
                  ).padStart(2, "0")}`;
                  return (
                    <article key={rec.id} className="tr-hist-card">
                      <div className="tr-hist-top">
                        <div className="tr-hist-route">
                          <span className="tr-spot-chip from">
                            {rec.location}
                          </span>
                          {rec.reason && (
                            <span className="gwo-reason-badge">
                              {rec.reason}
                            </span>
                          )}
                        </div>
                        <div className="tr-hist-btns">
                          <button
                            type="button"
                            className={`tr-mini-btn${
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
                          <button
                            type="button"
                            className="tr-mini-btn"
                            aria-label={t.shifts.deleteAria}
                            onClick={() => handleDelete(rec.id)}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                      <div className="tr-hist-date">
                        {formatDateShort(rec.date, rec.ts)} · {tm}
                      </div>
                      <div className="tr-tags">
                        {rec.items.map((it, i) => (
                          <span key={i} className="tr-tag">
                            {it.name}
                            {it.qty && <b>{it.qty}</b>}
                          </span>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="how" style={{ marginTop: 10 }}>
                {isRo
                  ? "Adaugă poziții și apasă «Casează» — lista se salvează aici."
                  : "Добавь позиции и нажми «Списать» — запись появится здесь и у менеджера."}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
