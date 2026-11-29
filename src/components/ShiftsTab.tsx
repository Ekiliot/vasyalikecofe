"use client";

import { useEffect, useState } from "react";
import LocationPicker, { GeminiSparkle } from "./LocationPicker";
import { useI18n } from "@/lib/i18n";
import { buzz, money, ymd } from "@/lib/utils";

interface DayData {
  w: boolean;
  p: number;
  t?: "n" | "s";
  loc?: string;
  autoLoc?: boolean;
  autoRole?: boolean;
  tips?: number;
  k: number[];
}

interface ShiftsState {
  pct: number;
  rn: number;
  rs: number;
  tax: number;
  taxOn: boolean;
  lastLoc?: string;
  lastRole?: "n" | "s";
  advances?: Record<string, number>;
  days: Record<string, DayData>;
}

const DEFAULT_STATE: ShiftsState = {
  pct: 5,
  rn: 500,
  rs: 700,
  tax: 1600,
  taxOn: false,
  advances: {},
  days: {},
};

const EMPTY_DAY: DayData = { w: false, p: 2, k: [] };

function sumD(d: DayData): number {
  return d.k.reduce((a, b) => a + b, 0);
}

export default function ShiftsTab() {
  const { t } = useI18n();
  const cur = t.shifts.currency;
  const fmtMoney = (n: number) => money(n, cur);

  const [state, setState] = useState<ShiftsState>(DEFAULT_STATE);
  const [inputs, setInputs] = useState({
    rn: String(DEFAULT_STATE.rn),
    rs: String(DEFAULT_STATE.rs),
    pct: String(DEFAULT_STATE.pct),
    tax: String(DEFAULT_STATE.tax),
  });
  const [todayKey, setTodayKey] = useState<string>("");
  const [curYear, setCurYear] = useState<number>(2026);
  const [curMonth, setCurMonth] = useState<number>(0);
  const [navDir, setNavDir] = useState<"prev" | "next" | null>(null);
  const [sel, setSel] = useState<string>("");
  const [kassaInput, setKassaInput] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const now = new Date();
    const tKey = ymd(now);
    setTodayKey(tKey);
    setCurYear(now.getFullYear());
    setCurMonth(now.getMonth());
    setSel(tKey);

    try {
      const raw = JSON.parse(localStorage.getItem("shifts_v1") || "null");
      if (raw && raw.days) {
        const loaded: ShiftsState = {
          pct: raw.pct ?? 5,
          rn: raw.rn ?? 500,
          rs: raw.rs ?? 700,
          tax: raw.tax ?? 1600,
          taxOn: !!raw.taxOn,
          lastLoc: typeof raw.lastLoc === "string" ? raw.lastLoc : undefined,
          lastRole:
            raw.lastRole === "s" || raw.lastRole === "n"
              ? raw.lastRole
              : undefined,
          advances:
            raw.advances && typeof raw.advances === "object"
              ? raw.advances
              : {},
          days: raw.days,
        };
        setState(loaded);
        setInputs({
          rn: String(loaded.rn),
          rs: String(loaded.rs),
          pct: String(loaded.pct),
          tax: String(loaded.tax),
        });
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("shifts_v1", JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state, hydrated]);

  const monthKey = `${curYear}-${String(curMonth + 1).padStart(2, "0")}`;
  const advanceVal = state.advances?.[monthKey] ?? 0;

  const getD = (k: string): DayData => state.days[k] || EMPTY_DAY;
  const shareD = (d: DayData): number =>
    d.w ? (sumD(d) * state.pct) / 100 / d.p : 0;
  const rateD = (d: DayData): number =>
    d.w ? (d.t === "s" ? state.rs : state.rn) : 0;

  const applyShiftDefaults = (d: DayData, prev: ShiftsState): DayData => {
    const next: DayData = { ...d, w: true };
    if (!next.loc && prev.lastLoc) {
      next.loc = prev.lastLoc;
      next.autoLoc = true;
    }
    if (!next.t && prev.lastRole) {
      next.t = prev.lastRole;
      next.autoRole = true;
    }
    return next;
  };

  const updateDay = (
    key: string,
    updater: (d: DayData, prev: ShiftsState) => DayData | null,
    meta?: Partial<Pick<ShiftsState, "lastLoc" | "lastRole">>
  ) => {
    setState((prev) => {
      const existing = prev.days[key]
        ? { ...prev.days[key], k: [...prev.days[key].k] }
        : { w: false, p: 2, k: [] };
      const next = updater(existing, prev);
      const nextDays = { ...prev.days };
      if (next === null) {
        delete nextDays[key];
      } else {
        nextDays[key] = next;
      }
      return { ...prev, ...meta, days: nextDays };
    });
  };

  const handleSettingChange = (
    key: "rn" | "rs" | "pct" | "tax",
    rawValue: string
  ) => {
    setInputs((prev) => ({ ...prev, [key]: rawValue }));
    const v = parseFloat(rawValue.replace(",", "."));
    if (v >= 0) {
      setState((prev) => ({ ...prev, [key]: v }));
    }
  };

  const handleAdvanceChange = (rawValue: string) => {
    const clean = rawValue.replace(/\D/g, "").slice(0, 5);
    const v = clean ? parseInt(clean, 10) : 0;
    setState((prev) => ({
      ...prev,
      advances: {
        ...(prev.advances || {}),
        [monthKey]: v,
      },
    }));
  };

  const handleAddKassa = () => {
    buzz();
    const v = parseFloat(kassaInput.replace(",", "."));
    if (!(v > 0) || !sel) return;
    updateDay(sel, (d, prev) => {
      const base = d.w ? d : applyShiftDefaults(d, prev);
      return { ...base, w: true, k: [...base.k, v] };
    });
    setKassaInput("");
  };

  const prevMonth = () => {
    buzz();
    setNavDir("prev");
    const d = new Date(curYear, curMonth - 1, 1);
    setCurYear(d.getFullYear());
    setCurMonth(d.getMonth());
  };

  const nextMonth = () => {
    buzz();
    setNavDir("next");
    const d = new Date(curYear, curMonth + 1, 1);
    setCurYear(d.getFullYear());
    setCurMonth(d.getMonth());
  };

  const firstDay = new Date(curYear, curMonth, 1);
  const off = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(curYear, curMonth + 1, 0).getDate();

  let cnt = 0;
  let sen = 0;
  let tk = 0;
  let tr = 0;
  let tp = 0;
  let tTips = 0;
  const locCounts: Record<string, number> = {};

  const calendarDays: {
    dayNum: number;
    key: string;
    d: DayData;
  }[] = [];

  for (let i = 1; i <= daysInMonth; i++) {
    const k = ymd(new Date(curYear, curMonth, i));
    const d = getD(k);
    tk += sumD(d);
    if (d.w) {
      cnt++;
      if (d.t === "s") sen++;
      if (d.loc) locCounts[d.loc] = (locCounts[d.loc] || 0) + 1;
      tr += rateD(d);
      tp += shareD(d);
      tTips += d.tips || 0;
    }
    calendarDays.push({ dayNum: i, key: k, d });
  }

  const locSummary = Object.entries(locCounts).sort((a, b) => b[1] - a[1]);

  const inc = tr + tp + tTips;
  const tax = state.taxOn && cnt ? state.tax : 0;
  const finalTotal = Math.max(0, inc - tax - advanceVal);

  const selectedDay = sel ? getD(sel) : EMPTY_DAY;
  let selHeading = "";
  if (sel) {
    const [y, m, dd] = sel.split("-").map(Number);
    const wd = t.shifts.wdMini[new Date(y, m - 1, dd).getDay()];
    selHeading = `${dd} ${t.shifts.monthsGen[m - 1]}, ${wd}`;
  }

  const dayRate = rateD(selectedDay);
  const dayShare = shareD(selectedDay);
  const dayTips = selectedDay.tips || 0;

  return (
    <>
      <section className="card" style={{ marginTop: 0 }}>
        <div className="mhead">
          <button
            className="nav"
            type="button"
            aria-label={t.shifts.prevMonth}
            onClick={prevMonth}
          >
            ‹
          </button>
          <strong
            key={`${curYear}-${curMonth}`}
            className={navDir ? `mtitle-${navDir}` : undefined}
          >
            {t.shifts.months[curMonth]} {curYear}
          </strong>
          <button
            className="nav"
            type="button"
            aria-label={t.shifts.nextMonth}
            onClick={nextMonth}
          >
            ›
          </button>
        </div>

        <div className="tot big">
          <div>
            <span>
              {tax || advanceVal > 0
                ? t.shifts.netIncome
                : t.shifts.monthIncome}
            </span>
            <b>{fmtMoney(finalTotal)}</b>
          </div>
          <p className="tot-meta">
            {t.shifts.pluralShifts(cnt)}
            {sen ? ` ${t.shifts.seniorShort(sen)}` : ""} · {t.shifts.cashShort}{" "}
            {fmtMoney(tk)}
            {tTips > 0 ? ` · ${t.shifts.tipsRow} ${fmtMoney(tTips)}` : ""}
          </p>
        </div>

        <details style={{ marginTop: 12 }}>
          <summary>
            <span className="t">{t.shifts.detailsTitle}</span>
            <span className="sum">
              {t.shifts.detailsSummary(
                fmtMoney(tr),
                state.pct,
                fmtMoney(tp),
                tax ? fmtMoney(tax) : null
              )}
              {advanceVal > 0
                ? ` · ${t.shifts.advanceRow} −${fmtMoney(advanceVal)}`
                : ""}
            </span>
          </summary>

          <div className="msum">
            <div>
              <span className="k">{t.shifts.ratesRow}</span>
              <span className="v">{fmtMoney(tr)}</span>
            </div>
            <div>
              <span className="k">{t.shifts.pctRow}</span>
              <span className="v">{fmtMoney(tp)}</span>
            </div>
            <div hidden={tTips <= 0}>
              <span className="k">{t.shifts.tipsRow}</span>
              <span className="v">+{fmtMoney(tTips)}</span>
            </div>
            <div hidden={!tax}>
              <span className="k">{t.shifts.taxRow}</span>
              <span className="v">−{fmtMoney(tax)}</span>
            </div>
            <div hidden={advanceVal <= 0}>
              <span className="k">{t.shifts.advanceRow}</span>
              <span className="v">−{fmtMoney(advanceVal)}</span>
            </div>
            {locSummary.length > 0 && (
              <div className="msum-locs">
                <span className="k">{t.shifts.spotsRow}</span>
                <span className="v-locs">
                  {locSummary.map(([name, c]) => `${name} ×${c}`).join(" · ")}
                </span>
              </div>
            )}
          </div>

          <button
            className="chip wide"
            type="button"
            aria-pressed={state.taxOn}
            onClick={() => {
              buzz();
              setState((prev) => ({ ...prev, taxOn: !prev.taxOn }));
            }}
          >
            {t.shifts.deductTax}
          </button>

          <div className="set set-sep">
            <label htmlFor="rn">{t.shifts.regularShift}</label>
            <div className="f">
              <input
                id="rn"
                type="text"
                inputMode="decimal"
                value={inputs.rn}
                onChange={(e) => handleSettingChange("rn", e.target.value)}
              />
              <span className="unit-cur">{cur}</span>
            </div>

            <label htmlFor="rs">{t.shifts.seniorShift}</label>
            <div className="f">
              <input
                id="rs"
                type="text"
                inputMode="decimal"
                value={inputs.rs}
                onChange={(e) => handleSettingChange("rs", e.target.value)}
              />
              <span className="unit-cur">{cur}</span>
            </div>

            <label htmlFor="pct">{t.shifts.pctLabel}</label>
            <div className="f">
              <input
                id="pct"
                type="text"
                inputMode="decimal"
                value={inputs.pct}
                onChange={(e) => handleSettingChange("pct", e.target.value)}
              />
              <span className="unit-cur">%</span>
            </div>

            <label htmlFor="tax">{t.shifts.taxLabel}</label>
            <div className="f">
              <input
                id="tax"
                type="text"
                inputMode="decimal"
                value={inputs.tax}
                onChange={(e) => handleSettingChange("tax", e.target.value)}
              />
              <span className="unit-cur">{cur}</span>
            </div>

            <label htmlFor="adv">{t.shifts.advanceLabel}</label>
            <div className="f">
              <input
                id="adv"
                type="text"
                inputMode="numeric"
                maxLength={5}
                placeholder="0"
                value={advanceVal ? String(advanceVal) : ""}
                onChange={(e) => handleAdvanceChange(e.target.value)}
              />
              <span className="unit-cur">{cur}</span>
            </div>
          </div>
        </details>
      </section>

      <section className="card cal-card">
        <div
          key={`${curYear}-${curMonth}`}
          className={`cal${navDir ? ` cal-${navDir}` : ""}`}
        >
          {t.shifts.wdShort.map((w) => (
            <div className="wd" key={w}>
              {w}
            </div>
          ))}
          {Array.from({ length: off }).map((_, idx) => (
            <div key={`empty-${idx}`} />
          ))}
          {calendarDays.map(({ dayNum, key, d }) => (
            <button
              key={key}
              type="button"
              className={
                "d" +
                (d.w ? " w" : "") +
                (d.k.length ? " has" : "") +
                (key === todayKey ? " t" : "") +
                (key === sel ? " s" : "")
              }
              onClick={() => setSel(key)}
            >
              {dayNum}
            </button>
          ))}
        </div>
      </section>

      {sel && (
        <section className="card ed">
          <div className="ed-head">
            <h2>{selHeading}</h2>
            <button
              className="chip"
              type="button"
              aria-pressed={selectedDay.w}
              onClick={() => {
                buzz();
                updateDay(sel, (d, prev) =>
                  d.w ? { ...d, w: false } : applyShiftDefaults(d, prev)
                );
              }}
            >
              {selectedDay.w ? t.shifts.onShift : t.shifts.dayOff}
            </button>
          </div>

          <div className="add">
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              placeholder={t.shifts.cashPlaceholder}
              aria-label={t.shifts.cashPlaceholder}
              value={kassaInput}
              onChange={(e) =>
                setKassaInput(e.target.value.replace(/\D/g, "").slice(0, 5))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddKassa();
                }
              }}
            />
            <button
              className="chip plus"
              type="button"
              aria-label={t.shifts.addCashAria}
              onClick={handleAddKassa}
            >
              +
            </button>
          </div>

          {selectedDay.k.length > 0 && (
            <ul className="kl">
              {selectedDay.k.map((v, i) => (
                <li key={i}>
                  <span>{fmtMoney(v)}</span>
                  <button
                    className="chip del"
                    type="button"
                    aria-label={t.shifts.deleteAria}
                    onClick={() => {
                      buzz();
                      updateDay(sel, (d) => {
                        const nextK = [...d.k];
                        nextK.splice(i, 1);
                        return { ...d, k: nextK };
                      });
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selectedDay.w && (
            <>
              <div className="ed-opts">
                <div className="seg-inline">
                  <span className="lbl-inline">{t.shifts.spotLabel}</span>
                  <LocationPicker
                    value={selectedDay.loc}
                    autoFilled={Boolean(selectedDay.autoLoc && selectedDay.loc)}
                    onChange={(loc) =>
                      updateDay(
                        sel,
                        (d) => ({
                          ...d,
                          loc,
                          autoLoc: false,
                        }),
                        loc ? { lastLoc: loc } : undefined
                      )
                    }
                  />
                </div>

                <div className="seg">
                  <button
                    className={`chip chip-role${
                      selectedDay.autoRole && selectedDay.t !== "s"
                        ? " auto-glow"
                        : ""
                    }`}
                    type="button"
                    aria-pressed={selectedDay.t !== "s"}
                    onClick={() => {
                      buzz();
                      updateDay(
                        sel,
                        (d) => ({ ...d, t: "n", autoRole: false }),
                        { lastRole: "n" }
                      );
                    }}
                  >
                    {selectedDay.autoRole && selectedDay.t !== "s" && (
                      <GeminiSparkle />
                    )}
                    {t.shifts.regularBtn}
                  </button>
                  <button
                    className={`chip chip-role${
                      selectedDay.autoRole && selectedDay.t === "s"
                        ? " auto-glow"
                        : ""
                    }`}
                    type="button"
                    aria-pressed={selectedDay.t === "s"}
                    onClick={() => {
                      buzz();
                      updateDay(
                        sel,
                        (d) => ({ ...d, t: "s", autoRole: false }),
                        { lastRole: "s" }
                      );
                    }}
                  >
                    {selectedDay.autoRole && selectedDay.t === "s" && (
                      <GeminiSparkle />
                    )}
                    {t.shifts.seniorBtn}
                  </button>
                </div>

                <div className="seg-inline">
                  <span className="lbl-inline">{t.shifts.peopleLabel}</span>
                  <div className="seg">
                    {[1, 2, 3, 4].map((x) => (
                      <button
                        key={x}
                        className="chip"
                        type="button"
                        aria-pressed={selectedDay.p === x}
                        onClick={() => {
                          buzz();
                          updateDay(sel, (d) => ({ ...d, p: x }));
                        }}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="seg-inline">
                  <label className="lbl-inline" htmlFor="day-tips">
                    {t.shifts.tipsLabel}
                  </label>
                  <div className="tips-field">
                    <input
                      id="day-tips"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      placeholder="0"
                      value={dayTips ? String(dayTips) : ""}
                      onChange={(e) => {
                        const clean = e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 5);
                        const v = clean ? parseInt(clean, 10) : 0;
                        updateDay(sel, (d) => ({
                          ...d,
                          tips: v || undefined,
                        }));
                      }}
                    />
                    <span>{cur}</span>
                  </div>
                </div>
              </div>

              <div className="tot">
                <div>
                  <span>{t.shifts.forShift}</span>
                  <b>{fmtMoney(dayRate + dayShare + dayTips)}</b>
                </div>
                <p className="tot-meta">
                  {t.shifts.shiftMeta(
                    fmtMoney(dayRate),
                    state.pct,
                    selectedDay.p,
                    fmtMoney(dayShare),
                    dayTips > 0 ? fmtMoney(dayTips) : null
                  )}
                </p>
              </div>
            </>
          )}

          {(selectedDay.w || selectedDay.k.length > 0 || dayTips > 0) && (
            <button
              className="chip wide ghost"
              type="button"
              onClick={() => {
                buzz();
                updateDay(sel, () => null);
              }}
            >
              {t.shifts.clearDay}
            </button>
          )}
        </section>
      )}
    </>
  );
}
