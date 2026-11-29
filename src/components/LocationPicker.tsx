"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LOCATIONS } from "@/data/locations";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

interface LocationPickerProps {
  value?: string;
  onChange: (value: string | undefined) => void;
  title?: string;
  placeholder?: string;
  autoFilled?: boolean;
}

const ITEM_HEIGHT = 44;

export function GeminiSparkle() {
  return (
    <svg
      className="sparkle"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M12 2C12.8 7.5 16.5 11.2 22 12C16.5 12.8 12.8 16.5 12 22C11.2 16.5 7.5 12.8 2 12C7.5 11.2 11.2 7.5 12 2Z" />
    </svg>
  );
}

export default function LocationPicker({
  value,
  onChange,
  title,
  placeholder,
  autoFilled = false,
}: LocationPickerProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string>(value || "");
  const wheelRef = useRef<HTMLDivElement>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastIdxRef = useRef<number>(-1);

  useEffect(() => {
    setMounted(true);
  }, []);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ["", ...LOCATIONS];
    return LOCATIONS.filter((loc) => loc.toLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const targetVal = value || "";
    const idx = items.indexOf(targetVal);
    const nextIdx = idx >= 0 ? idx : 0;
    setActive(items[nextIdx] ?? "");
    lastIdxRef.current = nextIdx;
    requestAnimationFrame(() => {
      if (wheelRef.current) {
        wheelRef.current.scrollTop = nextIdx * ITEM_HEIGHT;
      }
    });
  }, [open, value, items]);

  const handleScroll = () => {
    const el = wheelRef.current;
    if (!el || items.length === 0) return;
    const idx = Math.max(
      0,
      Math.min(items.length - 1, Math.round(el.scrollTop / ITEM_HEIGHT))
    );
    if (idx !== lastIdxRef.current) {
      lastIdxRef.current = idx;
      setActive(items[idx]);
      buzz();
    }
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      if (!wheelRef.current) return;
      const snapIdx = Math.max(
        0,
        Math.min(
          items.length - 1,
          Math.round(wheelRef.current.scrollTop / ITEM_HEIGHT)
        )
      );
      wheelRef.current.scrollTo({
        top: snapIdx * ITEM_HEIGHT,
        behavior: "smooth",
      });
    }, 90);
  };

  const scrollToIndex = (idx: number) => {
    if (!wheelRef.current) return;
    lastIdxRef.current = idx;
    setActive(items[idx]);
    buzz();
    wheelRef.current.scrollTo({
      top: idx * ITEM_HEIGHT,
      behavior: "smooth",
    });
  };

  const handleOpen = () => {
    buzz();
    setQuery("");
    setActive(value || "");
    setOpen(true);
  };

  const handleConfirm = () => {
    buzz();
    onChange(active || undefined);
    setOpen(false);
  };

  const handleClear = () => {
    buzz();
    onChange(undefined);
    setOpen(false);
  };

  const modal =
    open && mounted
      ? createPortal(
          <div
            className="sheet-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={title || t.picker.title}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="sheet">
              <div className="sheet-bar">
                <button
                  type="button"
                  className="sheet-act ghost"
                  onClick={value ? handleClear : () => setOpen(false)}
                >
                  {value ? t.picker.reset : t.picker.cancel}
                </button>
                <strong>{title || t.picker.title}</strong>
                <button
                  type="button"
                  className="sheet-act done"
                  onClick={handleConfirm}
                >
                  {t.picker.done}
                </button>
              </div>

              <div className="search-box">
                <input
                  type="text"
                  placeholder={t.picker.searchPlaceholder}
                  aria-label={t.picker.searchPlaceholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="search-clr"
                    aria-label={t.picker.clearSearch}
                    onClick={() => setQuery("")}
                  >
                    ×
                  </button>
                )}
              </div>

              {items.length > 0 ? (
                <div className="wheel-wrap">
                  <div className="wheel-highlight" aria-hidden="true" />
                  <div className="wheel-fade top" aria-hidden="true" />
                  <div className="wheel-fade bottom" aria-hidden="true" />
                  <div
                    ref={wheelRef}
                    className="wheel"
                    onScroll={handleScroll}
                  >
                    <div className="wheel-pad" />
                    {items.map((loc, idx) => {
                      const isSelected = loc === active;
                      return (
                        <button
                          key={loc || "__none__"}
                          type="button"
                          className={`wheel-item${isSelected ? " active" : ""}`}
                          onClick={() => scrollToIndex(idx)}
                        >
                          {loc || t.picker.none}
                        </button>
                      );
                    })}
                    <div className="wheel-pad" />
                  </div>
                </div>
              ) : (
                <p className="wheel-empty">{t.picker.empty}</p>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        className={`picker-trigger${autoFilled && value ? " auto-glow" : ""}`}
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className="picker-left">
          {autoFilled && value && <GeminiSparkle />}
          <span className={value ? "picker-val" : "picker-ph"}>
            {value || placeholder || t.picker.choose}
          </span>
        </span>
        <span className="picker-chev" aria-hidden="true">
          ›
        </span>
      </button>

      {modal}
    </>
  );
}
