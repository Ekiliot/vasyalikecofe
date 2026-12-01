"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DatePicker from "./DatePicker";
import LocationPicker from "./LocationPicker";
import { TRANSFER_LOCATIONS } from "@/data/locations";
import {
  QUICK_TAGS,
  QuickTag,
  TagCategory,
  UnitKey,
} from "@/data/transferTags";
import { useI18n } from "@/lib/i18n";
import { buzz, fmt, ymd } from "@/lib/utils";

interface TransferItem {
  name: string;
  qty: string;
}

interface TransferRecord {
  id: string;
  ts: number;
  date?: string;
  from: string;
  to: string;
  items: TransferItem[];
}

const UNIT_KEYS: UnitKey[] = ["pcs", "l", "kg", "sleeve"];

function getFrequentRecentLocation(): string | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem("shifts_v1") || "null");
    if (!raw) return undefined;

    const days = raw.days as
      | Record<string, { w?: boolean; loc?: string }>
      | undefined;

    if (days && typeof days === "object") {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);
      const cutoffKey = ymd(cutoff);

      const pickBest = (
        entries: [string, { w?: boolean; loc?: string }][]
      ) => {
        const stats: Record<string, { count: number; latest: string }> = {};
        for (const [key, d] of entries) {
          if (!d || !d.w || !d.loc) continue;
          const prev = stats[d.loc];
          if (!prev) {
            stats[d.loc] = { count: 1, latest: key };
          } else {
            prev.count += 1;
            if (key > prev.latest) prev.latest = key;
          }
        }
        const sorted = Object.entries(stats).sort((a, b) => {
          if (b[1].count !== a[1].count) return b[1].count - a[1].count;
          return b[1].latest.localeCompare(a[1].latest);
        });
        return sorted[0]?.[0];
      };

      const allEntries = Object.entries(days);
      const recentEntries = allEntries.filter(([k]) => k >= cutoffKey);
      const bestRecent = pickBest(recentEntries);
      if (bestRecent) return bestRecent;
      const bestAll = pickBest(allEntries);
      if (bestAll) return bestAll;
    }

    if (typeof raw.lastLoc === "string" && raw.lastLoc) {
      return raw.lastLoc;
    }
  } catch {
    // Ignore storage errors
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

export default function TransfersTab() {
  const { lang, t } = useI18n();
  const [fromLoc, setFromLoc] = useState<string | undefined>(undefined);
  const [autoFrom, setAutoFrom] = useState(false);
  const [toLoc, setToLoc] = useState<string | undefined>(undefined);
  const [transferDate, setTransferDate] = useState<string>("");
  const [tagCat, setTagCat] = useState<TagCategory>("milk");
  const [selectedTag, setSelectedTag] = useState<QuickTag | null>(null);
  const [unit, setUnit] = useState<UnitKey>("pcs");
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("");
  const [items, setItems] = useState<TransferItem[]>([]);
  const [history, setHistory] = useState<TransferRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [swapSpin, setSwapSpin] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const todayStr = ymd(new Date());
    setTransferDate(todayStr);

    try {
      const raw = JSON.parse(localStorage.getItem("transfers_v1") || "null");
      if (Array.isArray(raw)) setHistory(raw);
      const draft = JSON.parse(
        localStorage.getItem("transfers_draft_v1") || "null"
      );
      if (draft && draft.from) {
        setFromLoc(draft.from);
        setAutoFrom(Boolean(draft.autoFrom));
      } else {
        const frequent = getFrequentRecentLocation();
        if (frequent) {
          setFromLoc(frequent);
          setAutoFrom(true);
        }
      }
      if (draft) {
        if (draft.to) setToLoc(draft.to);
        if (Array.isArray(draft.items)) setItems(draft.items);
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      if (swapTimer.current) clearTimeout(swapTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("transfers_v1", JSON.stringify(history));
    } catch {
      // Ignore storage errors
    }
  }, [history, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        "transfers_draft_v1",
        JSON.stringify({ from: fromLoc, autoFrom, to: toLoc, items })
      );
    } catch {
      // Ignore storage errors
    }
  }, [fromLoc, autoFrom, toLoc, items, hydrated]);

  const visibleTags = useMemo(
    () => QUICK_TAGS.filter((tag) => tag.cat === tagCat),
    [tagCat]
  );

  const handlePickTag = (tag: QuickTag) => {
    buzz();
    const label = lang === "ro" ? tag.ro : tag.ru;
    setItemName(label);
    setUnit(tag.defaultUnit);
    setSelectedTag(tag);
    qtyInputRef.current?.focus();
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

  const formatRecordMeta = (rec: TransferRecord) => {
    const datePart = formatDateShort(rec.date, rec.ts);
    const d = new Date(rec.ts);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${datePart} · ${hh}:${mm}`;
  };

  const buildQtyString = (rawQty: string): string => {
    const trimmed = rawQty.trim();
    if (!trimmed) return "";
    const unitLabel = t.transfers.units[unit];
    const num = parseFloat(trimmed.replace(",", "."));

    // If lactose-free milk (950 ml per pack) is measured in pieces, append volume!
    if (
      selectedTag?.packMl &&
      unit === "pcs" &&
      Number.isFinite(num) &&
      num > 0
    ) {
      const totalMl = Math.round(num * selectedTag.packMl);
      const volStr =
        totalMl >= 1000
          ? `${fmt(totalMl / 1000)} ${t.transfers.units.l}`
          : `${totalMl} ${lang === "ro" ? "ml" : "мл"}`;
      return `${trimmed} ${unitLabel} (${volStr})`;
    }

    // Avoid duplicating unit if user typed it manually
    if (/[a-zA-Zа-яА-Я]/.test(trimmed)) {
      return trimmed;
    }
    return `${trimmed} ${unitLabel}`;
  };

  const handleAddItem = () => {
    const name = itemName.trim();
    if (!name) return;
    buzz();
    setItems((prev) => [...prev, { name, qty: buildQtyString(itemQty) }]);
    setItemName("");
    setItemQty("");
    setSelectedTag(null);
  };

  const handleRemoveItem = (idx: number) => {
    buzz();
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSwap = () => {
    buzz();
    const prevFrom = fromLoc;
    setFromLoc(toLoc);
    setToLoc(prevFrom);
    setAutoFrom(false);
    setSwapSpin(true);
    if (swapTimer.current) clearTimeout(swapTimer.current);
    swapTimer.current = setTimeout(() => setSwapSpin(false), 320);
  };

  const formatTransferText = (
    from: string,
    to: string,
    list: TransferItem[],
    dateStr?: string
  ) => {
    const lines = list.map((it) =>
      it.qty ? `• ${it.name} — ${it.qty}` : `• ${it.name}`
    );
    const dShort = formatDateShort(dateStr);
    const header = dShort
      ? `${t.transfers.copyPrefix} (${dShort}): ${from} → ${to}`
      : `${t.transfers.copyPrefix}: ${from} → ${to}`;
    return `${header}\n${lines.join("\n")}`;
  };

  const copyText = (text: string, id: string) => {
    buzz();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(id);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedId(null), 1600);
  };

  const canSubmit = Boolean(fromLoc && toLoc && items.length > 0);

  const handleCopyCurrent = () => {
    if (!canSubmit) return;
    copyText(
      formatTransferText(fromLoc!, toLoc!, items, transferDate),
      "current"
    );
  };

  const handleSave = () => {
    if (!canSubmit) return;
    buzz();
    const record: TransferRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      date: transferDate || ymd(new Date()),
      from: fromLoc!,
      to: toLoc!,
      items,
    };
    setHistory((prev) => [record, ...prev].slice(0, 100));
    setItems([]);
    setSavedToast(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setSavedToast(false), 1600);
  };

  const categories: { id: TagCategory; label: string }[] = [
    { id: "milk", label: t.transfers.catMilk },
    { id: "cups", label: t.transfers.catCups },
    { id: "flavor", label: t.transfers.catFlavor },
  ];

  return (
    <>
      <section className="card tr-composer" style={{ marginTop: 0 }}>
        <div className="tr-head">
          <h2>{t.transfers.title}</h2>
          <div className="tr-date-inline">
            <DatePicker value={transferDate} onChange={setTransferDate} />
          </div>
        </div>

        <div className="tr-route-box">
          <div className="tr-rail" aria-hidden="true">
            <span className="tr-dot from" />
            <span className="tr-dash" />
            <span className="tr-dot to" />
          </div>

          <div className="tr-fields">
            <div className="tr-field">
              <span className="tr-field-lbl">{t.transfers.from}</span>
              <LocationPicker
                value={fromLoc}
                locations={TRANSFER_LOCATIONS}
                autoFilled={Boolean(autoFrom && fromLoc)}
                onChange={(loc) => {
                  setFromLoc(loc);
                  setAutoFrom(false);
                }}
                title={t.transfers.from}
              />
            </div>

            <div className="tr-field">
              <span className="tr-field-lbl">{t.transfers.to}</span>
              <LocationPicker
                value={toLoc}
                locations={TRANSFER_LOCATIONS}
                onChange={setToLoc}
                title={t.transfers.to}
              />
            </div>
          </div>

          <button
            type="button"
            className={`tr-swap-btn${swapSpin ? " spin" : ""}`}
            aria-label={t.transfers.swapAria}
            onClick={handleSwap}
          >
            ⇅
          </button>
        </div>

        <div className="tr-quick">
          <div className="tr-cats" role="tablist">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                className="tr-cat"
                aria-selected={tagCat === c.id}
                onClick={() => {
                  buzz();
                  setTagCat(c.id);
                }}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="tr-quick-tags">
            {visibleTags.map((tag) => {
              const label = lang === "ro" ? tag.ro : tag.ru;
              const isSelected = selectedTag?.id === tag.id;
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`tr-qtag${isSelected ? " active" : ""}`}
                  onClick={() => handlePickTag(tag)}
                >
                  {label}
                  {tag.packMl && <small>950</small>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="tr-add">
          <input
            type="text"
            className="tr-name"
            placeholder={t.transfers.itemPlaceholder}
            aria-label={t.transfers.itemPlaceholder}
            value={itemName}
            onChange={(e) => {
              setItemName(e.target.value);
              if (
                selectedTag &&
                e.target.value !==
                  (lang === "ro" ? selectedTag.ro : selectedTag.ru)
              ) {
                setSelectedTag(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddItem();
              }
            }}
          />
          <input
            ref={qtyInputRef}
            type="text"
            inputMode="decimal"
            className="tr-qty"
            placeholder={t.transfers.qtyPlaceholder}
            aria-label={t.transfers.qtyPlaceholder}
            value={itemQty}
            onChange={(e) => setItemQty(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddItem();
              }
            }}
          />
          <button
            type="button"
            className="chip plus"
            aria-label={t.transfers.addAria}
            onClick={handleAddItem}
          >
            +
          </button>
        </div>

        <div className="tr-units-row">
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
                {t.transfers.units[u]}
              </button>
            ))}
          </div>
          {selectedTag?.packMl && (
            <span className="tr-pack-note">{t.transfers.packNote950}</span>
          )}
        </div>

        {items.length > 0 && (
          <ul className="tr-items">
            {items.map((it, idx) => (
              <li key={idx} className="tr-item-row">
                <span className="tr-item-name">{it.name}</span>
                {it.qty && <span className="tr-qty-pill">{it.qty}</span>}
                <button
                  type="button"
                  className="chip del"
                  aria-label={t.shifts.deleteAria}
                  onClick={() => handleRemoveItem(idx)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="tr-actions">
          <button
            type="button"
            className={`chip tr-copy${copiedId === "current" ? " copied" : ""}`}
            disabled={!canSubmit && copiedId !== "current"}
            onClick={handleCopyCurrent}
          >
            {copiedId === "current" ? (
              t.transfers.copied
            ) : (
              <>
                <CopyIcon />
                <span>{t.transfers.copy}</span>
              </>
            )}
          </button>
          <button
            type="button"
            className={`writeoff-btn tr-save${savedToast ? " saved" : ""}`}
            disabled={!canSubmit && !savedToast}
            onClick={handleSave}
          >
            {savedToast ? t.transfers.saved : t.transfers.save}
          </button>
        </div>
      </section>

      <section className="card">
        <details open={history.length > 0 && history.length <= 5}>
          <summary>
            <span className="t">{t.transfers.historyTitle}</span>
            <span className="sum">
              {history.length > 0
                ? t.transfers.historyCount(history.length)
                : t.transfers.historyEmptyShort}
            </span>
          </summary>

          {history.length > 0 ? (
            <>
              <div className="tr-hist-cards">
                {history.map((rec) => (
                  <article key={rec.id} className="tr-hist-card">
                    <div className="tr-hist-top">
                      <div className="tr-hist-route">
                        <span className="tr-spot">{rec.from}</span>
                        <span className="tr-arrow" aria-hidden="true">
                          →
                        </span>
                        <span className="tr-spot">{rec.to}</span>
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
                              formatTransferText(
                                rec.from,
                                rec.to,
                                rec.items,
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
                          onClick={() => {
                            buzz();
                            setHistory((prev) =>
                              prev.filter((h) => h.id !== rec.id)
                            );
                          }}
                        >
                          ×
                        </button>
                      </div>
                    </div>

                    <div className="tr-hist-date">{formatRecordMeta(rec)}</div>

                    <div className="tr-tags">
                      {rec.items.map((it, i) => (
                        <span key={i} className="tr-tag">
                          {it.name}
                          {it.qty && <b>{it.qty}</b>}
                        </span>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  buzz();
                  setHistory([]);
                }}
              >
                {t.transfers.historyClear}
              </button>
            </>
          ) : (
            <p className="how">{t.transfers.historyEmptyHint}</p>
          )}
        </details>
      </section>
    </>
  );
}
