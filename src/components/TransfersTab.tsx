"use client";

import { useEffect, useRef, useState } from "react";
import DatePicker from "./DatePicker";
import LocationPicker from "./LocationPicker";
import { useI18n } from "@/lib/i18n";
import { buzz, ymd } from "@/lib/utils";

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

      const pickBest = (entries: [string, { w?: boolean; loc?: string }][]) => {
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

export default function TransfersTab() {
  const { t } = useI18n();
  const [fromLoc, setFromLoc] = useState<string | undefined>(undefined);
  const [autoFrom, setAutoFrom] = useState(false);
  const [toLoc, setToLoc] = useState<string | undefined>(undefined);
  const [transferDate, setTransferDate] = useState<string>("");
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("");
  const [items, setItems] = useState<TransferItem[]>([]);
  const [history, setHistory] = useState<TransferRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    return `${datePart}, ${hh}:${mm}`;
  };

  const handleAddItem = () => {
    const name = itemName.trim();
    if (!name) return;
    buzz();
    setItems((prev) => [...prev, { name, qty: itemQty.trim() }]);
    setItemName("");
    setItemQty("");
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

  return (
    <>
      <section className="card" style={{ marginTop: 0 }}>
        <h2>{t.transfers.title}</h2>

        <div className="tr-route">
          <div className="tr-loc">
            <span className="lbl-inline">{t.transfers.from}</span>
            <LocationPicker
              value={fromLoc}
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
            className="chip tr-swap"
            aria-label={t.transfers.swapAria}
            onClick={handleSwap}
          >
            ⇅
          </button>

          <div className="tr-loc">
            <span className="lbl-inline">{t.transfers.to}</span>
            <LocationPicker
              value={toLoc}
              onChange={setToLoc}
              title={t.transfers.to}
            />
          </div>

          <div className="tr-loc">
            <span className="lbl-inline">{t.transfers.date}</span>
            <DatePicker value={transferDate} onChange={setTransferDate} />
          </div>
        </div>

        <div className="tr-add">
          <input
            type="text"
            className="tr-name"
            placeholder={t.transfers.itemPlaceholder}
            aria-label={t.transfers.itemPlaceholder}
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddItem();
              }
            }}
          />
          <input
            type="text"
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

        {items.length > 0 && (
          <ul className="kl">
            {items.map((it, idx) => (
              <li key={idx}>
                <span>
                  {it.name}
                  {it.qty ? <b className="tr-item-qty"> — {it.qty}</b> : null}
                </span>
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
            {copiedId === "current" ? t.transfers.copied : t.transfers.copy}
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
        <details>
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
              <ul className="hist-list">
                {history.map((rec) => (
                  <li key={rec.id} className="hist-item tr-hist-item">
                    <div className="hist-info">
                      <span className="hist-main">
                        <b>{rec.from}</b> → <b>{rec.to}</b>
                      </span>
                      <span className="hist-meta">{formatRecordMeta(rec)}</span>
                      <span className="tr-hist-items">
                        {rec.items
                          .map((it) =>
                            it.qty ? `${it.name} (${it.qty})` : it.name
                          )
                          .join(" · ")}
                      </span>
                    </div>
                    <div className="tr-hist-btns">
                      <button
                        type="button"
                        className="chip del"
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
                        {copiedId === rec.id ? "✓" : "⎘"}
                      </button>
                      <button
                        type="button"
                        className="chip del"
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
                  </li>
                ))}
              </ul>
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
