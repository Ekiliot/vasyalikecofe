"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import WheelColumn, { WheelOption } from "./WheelColumn";
import { LOCATIONS } from "@/data/locations";
import { fuzzyScore } from "@/lib/fuzzy";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

interface LocationPickerProps {
  value?: string;
  onChange: (value: string | undefined) => void;
  title?: string;
  placeholder?: string;
  autoFilled?: boolean;
  locations?: string[];
}

export function GeminiSparkle() {
  return (
    <svg className="sparkle" viewBox="0 0 24 24" aria-hidden="true">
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
  locations = LOCATIONS,
}: LocationPickerProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string>(value || "");

  useEffect(() => {
    setMounted(true);
  }, []);

  const options = useMemo<WheelOption[]>(() => {
    const q = query.trim();
    if (!q) {
      return [
        { value: "", label: t.picker.none },
        ...locations.map((loc) => ({ value: loc, label: loc })),
      ];
    }
    return locations
      .map((loc) => ({ loc, score: fuzzyScore(q, [loc]) }))
      .filter((x): x is { loc: string; score: number } => x.score !== null)
      .sort((a, b) => a.score - b.score)
      .map(({ loc }) => ({ value: loc, label: loc }));
  }, [query, locations, t.picker.none]);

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
    if (options.length === 0) return;
    if (!options.some((o) => o.value === active)) {
      setActive(options[0].value);
    }
  }, [open, options, active]);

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

              {options.length > 0 ? (
                <div className="wheel-wrap">
                  <div className="wheel-highlight" aria-hidden="true" />
                  <div className="wheel-fade top" aria-hidden="true" />
                  <div className="wheel-fade bottom" aria-hidden="true" />
                  <div className="wheel-cols">
                    <WheelColumn
                      options={options}
                      value={active}
                      onChange={setActive}
                    />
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
