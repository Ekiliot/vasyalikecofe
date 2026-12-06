"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import WheelColumn, { WheelOption } from "./WheelColumn";
import { useI18n } from "@/lib/i18n";
import { buzz, ymd } from "@/lib/utils";

interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  quickDate?: "today" | "yesterday";
}

export default function DatePicker({
  value,
  onChange,
  quickDate = "today",
}: DatePickerProps) {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [selY, setSelY] = useState(2026);
  const [selM, setSelM] = useState(0);
  const [selD, setSelD] = useState(1);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const parseValue = (str: string) => {
    const parts = str.split("-").map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return { y: parts[0], m: parts[1] - 1, d: parts[2] };
    }
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
  };

  const handleOpen = () => {
    buzz();
    const { y, m, d } = parseValue(value);
    setSelY(y);
    setSelM(m);
    setSelD(d);
    setOpen(true);
  };

  const daysInMonth = new Date(selY, selM + 1, 0).getDate();

  useEffect(() => {
    if (selD > daysInMonth) {
      setSelD(daysInMonth);
    }
  }, [daysInMonth, selD]);

  const dayOptions = useMemo<WheelOption[]>(() => {
    return Array.from({ length: daysInMonth }, (_, i) => ({
      value: String(i + 1),
      label: String(i + 1),
    }));
  }, [daysInMonth]);

  const monthOptions = useMemo<WheelOption[]>(() => {
    return t.shifts.months.map((name, idx) => ({
      value: String(idx),
      label: name,
    }));
  }, [t.shifts.months]);

  const yearOptions = useMemo<WheelOption[]>(() => {
    const base = new Date().getFullYear();
    return [base - 1, base, base + 1].map((y) => ({
      value: String(y),
      label: String(y),
    }));
  }, []);

  const handleQuickDate = () => {
    buzz();
    const d = new Date();
    if (quickDate === "yesterday") {
      d.setDate(d.getDate() - 1);
    }
    setSelY(d.getFullYear());
    setSelM(d.getMonth());
    setSelD(d.getDate());
  };

  const handleConfirm = () => {
    buzz();
    const clampedD = Math.min(selD, daysInMonth);
    onChange(ymd(new Date(selY, selM, clampedD)));
    setOpen(false);
  };

  const displayLabel = useMemo(() => {
    if (!value) return "";
    const { y, m, d } = parseValue(value);
    const todayStr = mounted ? ymd(new Date()) : "";
    const yest = mounted ? new Date() : null;
    if (yest) yest.setDate(yest.getDate() - 1);
    const yestStr = yest ? ymd(yest) : "";
    const formatted = `${d} ${t.shifts.monthsGen[m]} ${y}`;
    if (quickDate === "yesterday" && yestStr && value === yestStr) {
      return `${lang === "ro" ? "Ieri" : "Вчера"}, ${d} ${t.shifts.monthsShort[m]}`;
    }
    if (todayStr && value === todayStr) {
      return `${lang === "ro" ? "Azi" : "Сегодня"}, ${d} ${t.shifts.monthsShort[m]}`;
    }
    return formatted;
  }, [value, mounted, lang, quickDate, t.shifts.monthsGen, t.shifts.monthsShort]);

  const modal =
    open && mounted
      ? createPortal(
          <div
            className="sheet-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={lang === "ro" ? "Data" : "Дата"}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="sheet">
              <div className="sheet-bar">
                <button
                  type="button"
                  className="sheet-act ghost"
                  onClick={handleQuickDate}
                >
                  {quickDate === "yesterday"
                    ? lang === "ro"
                      ? "Ieri"
                      : "Вчера"
                    : lang === "ro"
                      ? "Azi"
                      : "Сегодня"}
                </button>
                <strong>{lang === "ro" ? "Data" : "Дата"}</strong>
                <button
                  type="button"
                  className="sheet-act done"
                  onClick={handleConfirm}
                >
                  {t.picker.done}
                </button>
              </div>

              <div className="wheel-wrap">
                <div className="wheel-highlight" aria-hidden="true" />
                <div className="wheel-fade top" aria-hidden="true" />
                <div className="wheel-fade bottom" aria-hidden="true" />
                <div className="wheel-cols">
                  <WheelColumn
                    options={dayOptions}
                    value={String(Math.min(selD, daysInMonth))}
                    onChange={(v) => setSelD(Number(v))}
                    flex={0.7}
                  />
                  <WheelColumn
                    options={monthOptions}
                    value={String(selM)}
                    onChange={(v) => setSelM(Number(v))}
                    flex={1.5}
                  />
                  <WheelColumn
                    options={yearOptions}
                    value={String(selY)}
                    onChange={(v) => setSelY(Number(v))}
                    flex={0.95}
                  />
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        className="picker-trigger"
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className="picker-left">
          <span className="picker-val">{displayLabel || "—"}</span>
        </span>
        <span className="picker-chev" aria-hidden="true">
          ›
        </span>
      </button>

      {modal}
    </>
  );
}
