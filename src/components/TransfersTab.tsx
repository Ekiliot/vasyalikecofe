"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DatePicker from "./DatePicker";
import LocationPicker from "./LocationPicker";
import { Collapse, SegmentedControl } from "./ui/IosPrimitives";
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

interface DraftTransferItem {
  name: string;
  qtyNum: number;
  unit: UnitKey;
  packMl?: number;
  rawQty?: string;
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
  const isRo = lang === "ro";

  const [fromLoc, setFromLoc] = useState<string | undefined>(undefined);
  const [autoFrom, setAutoFrom] = useState(false);
  const [toLoc, setToLoc] = useState<string | undefined>(undefined);
  const [transferDate, setTransferDate] = useState<string>("");
  const [tagCat, setTagCat] = useState<TagCategory>("milk");
  const [unit, setUnit] = useState<UnitKey>("pcs");
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftPackMl, setDraftPackMl] = useState<number | undefined>(undefined);
  const [items, setItems] = useState<DraftTransferItem[]>([]);
  const [history, setHistory] = useState<TransferRecord[]>([]);
  const [histOpen, setHistOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [swapSpin, setSwapSpin] = useState(false);
  const [unitTick, setUnitTick] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const todayStr = ymd(new Date());
    setTransferDate(todayStr);

    try {
      const raw = JSON.parse(localStorage.getItem("transfers_v1") || "null");
      if (Array.isArray(raw)) {
        setHistory(raw);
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
        if (Array.isArray(draft.items)) {
          const parsed: DraftTransferItem[] = draft.items
            .filter(
              (x: unknown): x is Record<string, unknown> =>
                Boolean(x) && typeof x === "object"
            )
            .map((x: Record<string, unknown>) => {
              if (typeof x.qtyNum === "number" && typeof x.unit === "string") {
                return {
                  name: String(x.name || ""),
                  qtyNum: x.qtyNum,
                  unit: (UNIT_KEYS.includes(x.unit as UnitKey)
                    ? x.unit
                    : "pcs") as UnitKey,
                  packMl: typeof x.packMl === "number" ? x.packMl : undefined,
                };
              }
              return {
                name: String(x.name || ""),
                qtyNum: 1,
                unit: "pcs" as UnitKey,
                rawQty: typeof x.qty === "string" ? x.qty : undefined,
              };
            })
            .filter((x: DraftTransferItem) => x.name.trim().length > 0);
          setItems(parsed);
        }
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

  const cycleUnit = () => {
    buzz();
    setUnitTick((n) => n + 1);
    setUnit((prev) => {
      const idx = UNIT_KEYS.indexOf(prev);
      return UNIT_KEYS[(idx + 1) % UNIT_KEYS.length];
    });
  };

  const formatPackVol = (qtyNum: number, packMl: number) => {
    const totalMl = Math.round(qtyNum * packMl);
    return totalMl >= 1000
      ? `${fmt(totalMl / 1000)} ${t.transfers.units.l}`
      : `${totalMl} ${isRo ? "ml" : "мл"}`;
  };

  const serializeItemQty = (it: DraftTransferItem): string => {
    if (it.rawQty) return it.rawQty;
    const unitLabel = t.transfers.units[it.unit];
    if (it.packMl && it.unit === "pcs" && it.qtyNum > 0) {
      return `${it.qtyNum} ${unitLabel} (${formatPackVol(it.qtyNum, it.packMl)})`;
    }
    return `${it.qtyNum} ${unitLabel}`;
  };

  const serializeItems = (list: DraftTransferItem[]): TransferItem[] =>
    list.map((it) => ({
      name: it.name,
      qty: serializeItemQty(it),
    }));

  const handleQuickPick = (tag: QuickTag) => {
    buzz();
    const label = isRo ? tag.ro : tag.ru;

    // Second tap on the same preset already in the input bar adds it immediately
    if (editingIdx === null && itemName.trim() === label) {
      handleAddCustom();
      return;
    }

    setEditingIdx(null);
    setItemName(label);
    setItemQty("1");
    setUnit(tag.defaultUnit);
    setDraftPackMl(tag.packMl);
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
    setDraftPackMl(target.packMl);
    inputRef.current?.focus();
  };

  const handleAddCustom = () => {
    const name = itemName.trim();
    if (!name) return;
    buzz();
    const parsed = parseFloat(itemQty.replace(",", "."));
    const qtyNum = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    const matchedTag = QUICK_TAGS.find(
      (q) =>
        q.ru.toLowerCase() === name.toLowerCase() ||
        q.ro.toLowerCase() === name.toLowerCase()
    );
    const packMl = draftPackMl ?? matchedTag?.packMl;

    if (editingIdx !== null && items[editingIdx]) {
      setItems((prev) =>
        prev.map((it, i) =>
          i === editingIdx
            ? { name, qtyNum, unit, packMl, rawQty: undefined }
            : it
        )
      );
      setEditingIdx(null);
    } else {
      setItems((prev) => {
        const idx = prev.findIndex(
          (it) =>
            it.name.toLowerCase() === name.toLowerCase() &&
            it.unit === unit &&
            !it.rawQty
        );
        if (idx >= 0) {
          return prev.map((it, i) =>
            i === idx
              ? { ...it, qtyNum: Math.round((it.qtyNum + qtyNum) * 10) / 10 }
              : it
          );
        }
        return [
          ...prev,
          {
            name,
            qtyNum,
            unit,
            packMl,
          },
        ];
      });
    }
    setItemName("");
    setItemQty("1");
    setDraftPackMl(undefined);
  };

  const bumpDraftItem = (idx: number, delta: number) => {
    buzz();
    setItems((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const step =
        target.unit === "l" || target.unit === "kg" ? 0.5 : 1;
      const next = Math.round((target.qtyNum + delta * step) * 10) / 10;
      if (next <= 0) return prev.filter((_, i) => i !== idx);
      return prev.map((it, i) =>
        i === idx ? { ...it, qtyNum: next, rawQty: undefined } : it
      );
    });
    if (editingIdx === idx) setEditingIdx(null);
  };

  const handleSwap = () => {
    buzz();
    const prevFrom = fromLoc;
    setFromLoc(toLoc);
    setToLoc(prevFrom);
    setAutoFrom(false);
    setSwapSpin(true);
    if (swapTimer.current) clearTimeout(swapTimer.current);
    swapTimer.current = setTimeout(() => setSwapSpin(false), 380);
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
  const routeReady = Boolean(fromLoc && toLoc);

  const handleCopyCurrent = () => {
    if (!canSubmit) return;
    copyText(
      formatTransferText(fromLoc!, toLoc!, serializeItems(items), transferDate),
      "current"
    );
  };

  const handleSave = () => {
    if (!canSubmit) return;
    buzz();
    const serialized = serializeItems(items);
    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const record: TransferRecord = {
      id: tempId,
      ts: Date.now(),
      date: transferDate || ymd(new Date()),
      from: fromLoc!,
      to: toLoc!,
      items: serialized,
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

  const categories = [
    { id: "milk" as const, label: t.transfers.catMilk },
    { id: "bar" as const, label: t.transfers.catBar },
    { id: "flavor" as const, label: t.transfers.catFlavor },
    { id: "cups" as const, label: t.transfers.catCups },
  ];

  return (
    <div className="tr-root">
      <section className="card tr-simple-card">
        {/* Top Quiet Header: Route Status + Date Pill */}
        <div className="tr-top-row">
          <div className={`tr-status-pill${routeReady ? " ready" : ""}`}>
            <span className="tr-status-dot" aria-hidden="true" />
            <span>{t.transfers.title}</span>
          </div>
          <div className="wo-ctx-date">
            <DatePicker value={transferDate} onChange={setTransferDate} />
          </div>
        </div>

        {/* Minimalist Animated Route Boarding Strip */}
        <div className={`tr-route-box${swapSpin ? " swapping" : ""}`}>
          <div className="tr-route-slot from">
            <span className="tr-route-lbl">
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
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 7h11l-3-3M17 17H6l3 3" />
            </svg>
          </button>

          <div className="tr-route-slot to">
            <span className="tr-route-lbl">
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

        {/* Clean 1-Row Pill Input Bar */}
        <div
          className={`wo-input-bar tr-input-bar${
            editingIdx !== null ? " editing" : ""
          }`}
        >
          <input
            ref={inputRef}
            type="text"
            className="wo-name-field"
            placeholder={t.transfers.itemPlaceholder}
            aria-label={t.transfers.itemPlaceholder}
            value={itemName}
            onChange={(e) => {
              setItemName(e.target.value);
              setDraftPackMl(undefined);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCustom();
              } else if (e.key === "Escape" && editingIdx !== null) {
                setEditingIdx(null);
                setItemName("");
                setDraftPackMl(undefined);
              }
            }}
          />
          <input
            type="text"
            inputMode="decimal"
            className="wo-qty-field"
            value={itemQty}
            aria-label={t.transfers.qtyPlaceholder}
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
            className="wo-unit-pill tr-unit-pill"
            onClick={cycleUnit}
            aria-label={isRo ? "Schimbă unitatea" : "Сменить единицу"}
            title={isRo ? "Schimbă unitatea" : "Сменить единицу"}
          >
            <span key={unitTick} className="wo-unit-label tr-unit-pop">
              {t.transfers.units[unit]}
            </span>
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

        {/* Category Switcher + Staggered Quick-Pick Pills */}
        <div className="tr-quick-wrap">
          <SegmentedControl
            size="sm"
            items={categories}
            value={tagCat}
            onChange={setTagCat}
          />

          <div key={tagCat} className="tr-qstrip">
            {visibleTags.map((tag, idx) => {
              const label = isRo ? tag.ro : tag.ru;
              const existing = items.find((it) => it.name === label);
              const isSelected = editingIdx === null && itemName.trim() === label;
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`tr-qpill${isSelected || existing ? " active" : ""}`}
                  style={{ "--i": idx } as React.CSSProperties}
                  onClick={() => handleQuickPick(tag)}
                >
                  <span>{label}</span>
                  {tag.packMl && !existing && <small>950</small>}
                  {existing && (
                    <b key={existing.qtyNum}>{existing.qtyNum}</b>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Animated Basket List */}
        <Collapse open={items.length > 0}>
          <div className="tr-basket-wrap">
            <div className="tr-basket-head">
              <span className="tr-basket-title">
                {t.transfers.basketTitle(items.length)}
              </span>
              <button
                type="button"
                className="tr-clear-pill"
                onClick={() => {
                  buzz();
                  setItems([]);
                  setEditingIdx(null);
                }}
              >
                {t.transfers.clearBasket}
              </button>
            </div>

            <div className="wo-basket-list">
              {items.map((it, idx) => (
                <div
                  key={`${it.name}-${it.unit}-${idx}`}
                  className={`wo-basket-row tr-brow${
                    editingIdx === idx ? " editing" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="wo-bname-btn tr-binfo-btn"
                    title={isRo ? "Editează" : "Изменить"}
                    onClick={() => handleEditDraftItem(idx)}
                  >
                    <div className="tr-binfo">
                      <span className="wo-bname">{it.name}</span>
                      {it.packMl && it.unit === "pcs" && !it.rawQty && (
                        <small className="tr-bpack">
                          {formatPackVol(it.qtyNum, it.packMl)}
                        </small>
                      )}
                    </div>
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
                    <span key={it.qtyNum} className="tr-step-val">
                      {it.rawQty ||
                        `${it.qtyNum} ${t.transfers.units[it.unit]}`}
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
          </div>
        </Collapse>

        {/* Bottom Primary Pill CTA + Circular Copy Orb */}
        <div className="wo-cta-row">
          <button
            type="button"
            className={`wo-pill-cta${savedToast ? " saved" : ""}`}
            disabled={!canSubmit && !savedToast}
            onClick={handleSave}
          >
            {savedToast ? t.transfers.saved : t.transfers.save}
          </button>
          <button
            type="button"
            className={`wo-copy-orb${copiedId === "current" ? " copied" : ""}`}
            disabled={!canSubmit && copiedId !== "current"}
            aria-label={t.transfers.copy}
            onClick={handleCopyCurrent}
          >
            {copiedId === "current" ? "✓" : <CopyIcon />}
          </button>
        </div>
      </section>

      {/* Minimalist Collapsible History Pill */}
      <div className="wo-util-row">
        <button
          type="button"
          className={`wo-util-pill${histOpen ? " active" : ""}`}
          onClick={() => {
            buzz();
            setHistOpen((v) => !v);
          }}
        >
          <span>{t.transfers.historyTitle}</span>
          {history.length > 0 && (
            <b key={history.length} className="tr-hist-badge">
              {history.length}
            </b>
          )}
        </button>
      </div>

      <Collapse open={histOpen}>
        <section className="card wo-util-card tr-hist-card-wrap">
          <div className="wo-hist-head">
            <span className="wo-hist-title">{t.transfers.historyTitle}</span>
            {history.length > 0 && (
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

          {history.length > 0 ? (
            <div className="tr-hist-cards">
              {history.map((rec, i) => (
                <article
                  key={rec.id}
                  className="tr-hist-item"
                  style={{ "--i": Math.min(i, 10) } as React.CSSProperties}
                >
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
                    {rec.items.map((it, idx) => (
                      <span key={idx} className="tr-tag">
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
        </section>
      </Collapse>
    </div>
  );
}
