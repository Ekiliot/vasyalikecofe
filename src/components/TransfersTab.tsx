"use client";

import { useEffect, useRef, useState } from "react";
import LocationPicker from "./LocationPicker";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

interface TransferItem {
  name: string;
  qty: string;
}

interface TransferRecord {
  id: string;
  ts: number;
  from: string;
  to: string;
  items: TransferItem[];
}

export default function TransfersTab() {
  const { t } = useI18n();
  const [fromLoc, setFromLoc] = useState<string | undefined>(undefined);
  const [toLoc, setToLoc] = useState<string | undefined>(undefined);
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
    try {
      const raw = JSON.parse(localStorage.getItem("transfers_v1") || "null");
      if (Array.isArray(raw)) setHistory(raw);
      const draft = JSON.parse(
        localStorage.getItem("transfers_draft_v1") || "null"
      );
      if (draft) {
        if (draft.from) setFromLoc(draft.from);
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
        JSON.stringify({ from: fromLoc, to: toLoc, items })
      );
    } catch {
      // Ignore storage errors
    }
  }, [fromLoc, toLoc, items, hydrated]);

  const formatTs = (ts: number) => {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${d.getDate()} ${t.shifts.monthsShort[d.getMonth()]}, ${hh}:${mm}`;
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
  };

  const formatTransferText = (
    from: string,
    to: string,
    list: TransferItem[]
  ) => {
    const lines = list.map((it) =>
      it.qty ? `• ${it.name} — ${it.qty}` : `• ${it.name}`
    );
    return `${t.transfers.copyPrefix}: ${from} → ${to}\n${lines.join("\n")}`;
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
    copyText(formatTransferText(fromLoc!, toLoc!, items), "current");
  };

  const handleSave = () => {
    if (!canSubmit) return;
    buzz();
    const record: TransferRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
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
              onChange={setFromLoc}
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
                      <span className="hist-meta">{formatTs(rec.ts)}</span>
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
                            formatTransferText(rec.from, rec.to, rec.items),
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
