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
import { useCloud } from "@/lib/cloud";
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

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sh-trash-ico">
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </svg>
  );
}

export default function TransfersTab() {
  const { lang, t } = useI18n();
  const { bundle, configured, authenticated, syncCloud } = useCloud();
  const [fromLoc, setFromLoc] = useState<string | undefined>(undefined);
  const [autoFrom, setAutoFrom] = useState(false);
  const [toLoc, setToLoc] = useState<string | undefined>(undefined);
  const [transferDate, setTransferDate] = useState<string>("");
  const [tagCat, setTagCat] = useState<TagCategory>("milk");
  const [selectedTag, setSelectedTag] = useState<QuickTag | null>(null);
  const [unit, setUnit] = useState<UnitKey>("pcs");
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [items, setItems] = useState<TransferItem[]>([]);
  const [history, setHistory] = useState<TransferRecord[]>([]);
  const [histOpen, setHistOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [swapSpin, setSwapSpin] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const todayStr = ymd(new Date());
    setTransferDate(todayStr);

    try {
      const raw = JSON.parse(localStorage.getItem("transfers_v1") || "null");
      if (Array.isArray(raw)) {
        setHistory(raw);
        if (raw.length > 0 && raw.length <= 4) setHistOpen(true);
      }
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
    if (!authenticated || !bundle) return;
    setHistory(bundle.transfers);
    if (bundle.transfers.length > 0 && bundle.transfers.length <= 4) {
      setHistOpen(true);
    }
    if (bundle.barista.primaryLoc && (!fromLoc || autoFrom)) {
      setFromLoc(bundle.barista.primaryLoc);
      setAutoFrom(true);
    }
  }, [authenticated, bundle, fromLoc, autoFrom]);

  useEffect(() => {
    if (!hydrated || configured) return;
    try {
      localStorage.setItem("transfers_v1", JSON.stringify(history));
    } catch {
      // Ignore storage errors
    }
  }, [history, hydrated, configured]);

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
    if (selectedTag?.id === tag.id && itemName === label) {
      // Tapping the same tag again bumps quantity +1 without opening keyboard!
      const curNum = parseFloat(itemQty.replace(",", "."));
      const nextNum = Number.isFinite(curNum) ? curNum + 1 : 1;
      setItemQty(String(nextNum));
      return;
    }
    setItemName(label);
    setUnit(tag.defaultUnit);
    setSelectedTag(tag);
    if (!itemQty.trim()) setItemQty("1");
  };

  const stepQty = (delta: number) => {
    buzz();
    const curNum = parseFloat(itemQty.replace(",", "."));
    const base = Number.isFinite(curNum) ? curNum : 0;
    const next = Math.max(0.5, Math.round((base + delta) * 10) / 10);
    setItemQty(String(next));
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
    setItemQty("1");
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
    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const record: TransferRecord = {
      id: tempId,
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

    void syncCloud({ action: "addTransfer", record }).then((res) => {
      if (res && typeof res.id === "string") {
        setHistory((prev) =>
          prev.map((h) =>
            h.id === tempId ? { ...h, id: res.id as string } : h
          )
        );
      }
    });
  };

  const categories: { id: TagCategory; label: string }[] = [
    { id: "milk", label: t.transfers.catMilk },
    { id: "bar", label: t.transfers.catBar },
    { id: "flavor", label: t.transfers.catFlavor },
    { id: "cups", label: t.transfers.catCups },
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

        {/* Sleek Horizontal Boarding-Pass Route Bar */}
        <div className="tr-ticket">
          <div className="tr-slot">
            <span className="tr-slot-head">
              <i className="tr-dot from" aria-hidden="true" />
              {t.transfers.from}
            </span>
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

          <button
            type="button"
            className={`tr-swap-orb${swapSpin ? " spin" : ""}`}
            aria-label={t.transfers.swapAria}
            onClick={handleSwap}
          >
            ⇄
          </button>

          <div className="tr-slot">
            <span className="tr-slot-head">
              <i className="tr-dot to" aria-hidden="true" />
              {t.transfers.to}
            </span>
            <LocationPicker
              value={toLoc}
              locations={TRANSFER_LOCATIONS}
              onChange={setToLoc}
              title={t.transfers.to}
            />
          </div>
        </div>

        {/* Category Filter & Quick Tags */}
        <div className="tr-quick">
          <div className="tr-seg-cats" role="tablist">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                className="tr-seg-cat"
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
                  <span>{label}</span>
                  {tag.packMl && <small>950</small>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Unified Item Composer Box */}
        <div className="tr-compose-box">
          <div className="tr-name-wrap">
            <input
              type="text"
              className="tr-name-inp"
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
            {itemName && (
              <button
                type="button"
                className="tr-inp-clr"
                aria-label={t.picker.clearSearch}
                onClick={() => {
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
                  {t.transfers.units[u]}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="tr-add-fab"
              disabled={!itemName.trim()}
              aria-label={t.transfers.addAria}
              onClick={handleAddItem}
            >
              +
            </button>
          </div>

          {selectedTag?.packMl && (
            <div className="tr-pack-bar">{t.transfers.packNote950}</div>
          )}
        </div>

        {/* Current Basket */}
        {items.length > 0 && (
          <div className="tr-basket">
            <div className="tr-basket-head">
              <span>{t.transfers.basketTitle(items.length)}</span>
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
                <li key={idx} className="tr-item-row">
                  <span className="tr-item-idx">{idx + 1}</span>
                  <span className="tr-item-name">{it.name}</span>
                  {it.qty && <span className="tr-qty-pill">{it.qty}</span>}
                  <button
                    type="button"
                    className="tr-row-del"
                    aria-label={t.shifts.deleteAria}
                    onClick={() => handleRemoveItem(idx)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </div>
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

      {/* Clean History Card */}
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
            <span>{t.transfers.historyTitle}</span>
            <span className="sh-drawer-right">
              {history.length > 0 && (
                <b className="rec-count">{history.length}</b>
              )}
              <span className="sh-chev" aria-hidden="true">
                ›
              </span>
            </span>
          </button>

          {histOpen && history.length > 0 && (
            <button
              type="button"
              className="sh-trash-btn"
              aria-label={t.transfers.historyClear}
              onClick={() => {
                buzz();
                setHistory([]);
                void syncCloud({ action: "clearTransfers" });
              }}
            >
              <TrashIcon />
            </button>
          )}
        </div>

        {histOpen && (
          <div className="tr-hist-body">
            {history.length > 0 ? (
              <div className="tr-hist-cards">
                {history.map((rec) => (
                  <article key={rec.id} className="tr-hist-card">
                    <div className="tr-hist-top">
                      <div className="tr-hist-route">
                        <span className="tr-spot-chip from">{rec.from}</span>
                        <span className="tr-arrow" aria-hidden="true">
                          →
                        </span>
                        <span className="tr-spot-chip to">{rec.to}</span>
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
                            void syncCloud({
                              action: "deleteTransfer",
                              id: rec.id,
                            });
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
            ) : (
              <p className="how" style={{ marginTop: 10 }}>
                {t.transfers.historyEmptyHint}
              </p>
            )}
          </div>
        )}
      </section>
    </>
  );
}
