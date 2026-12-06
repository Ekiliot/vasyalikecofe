"use client";

import { useEffect, useState } from "react";
import LocationPicker, { GeminiSparkle } from "./LocationPicker";
import { Collapse, SegmentedControl } from "./ui/IosPrimitives";
import {
  decodeCashEntry,
  encodeCashEntry,
  PaymentMethod,
  summarizeCashEntries,
} from "@/lib/cashEntries";
import { useCloud } from "@/lib/cloud";
import { useI18n } from "@/lib/i18n";
import { localizeName } from "@/lib/nameI18n";
import { buzz, fmt, money, ymd } from "@/lib/utils";

interface DayData {
  w: boolean;
  p: number;
  t?: "n" | "s";
  loc?: string;
  autoLoc?: boolean;
  autoRole?: boolean;
  tips?: number;
  k: number[];
  cashLocked?: boolean;
  cashBy?: string;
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
  return summarizeCashEntries(d.k).total;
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

export default function ShiftsTab() {
  const { lang, t } = useI18n();
  const isRo = lang === "ro";
  const { bundle, configured, authenticated, syncCloud } = useCloud();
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
  const [payMethod, setPayMethod] = useState<PaymentMethod>("cash");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsPane, setDetailsPane] = useState<"summary" | "rates">(
    "summary"
  );
  const [showTipsInput, setShowTipsInput] = useState(false);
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
    if (!authenticated || !bundle) return;
    const cs = bundle.shiftsState;
    setState(cs);
    setInputs({
      rn: String(cs.rn),
      rs: String(cs.rs),
      pct: String(cs.pct),
      tax: String(cs.tax),
    });
  }, [authenticated, bundle]);

  useEffect(() => {
    if (!hydrated || configured) return;
    try {
      localStorage.setItem("shifts_v1", JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state, hydrated, configured]);

  useEffect(() => {
    setShowTipsInput(false);
  }, [sel]);

  const selectedDayLoc = sel ? state.days[sel]?.loc : undefined;
  const selectedDayWorking = sel ? Boolean(state.days[sel]?.w) : false;

  // Live-pull shared spot cash whenever selecting a working day with a location
  useEffect(() => {
    if (!authenticated || !sel || !selectedDayWorking || !selectedDayLoc) return;
    let cancelled = false;
    void syncCloud({
      action: "getSpotCash",
      date: sel,
      location: selectedDayLoc,
    }).then((res) => {
      if (cancelled || !res || !Array.isArray(res.sharedCash)) return;
      const pulled = (res.sharedCash as unknown[]).filter(
        (x): x is number => typeof x === "number" && Number.isFinite(x)
      );
      const locked = Boolean(res.cashLocked);
      const byName = typeof res.cashBy === "string" ? res.cashBy : undefined;
      setState((cur) => {
        const curDay = cur.days[sel];
        if (!curDay || curDay.loc !== selectedDayLoc) return cur;
        const sameK =
          curDay.k.length === pulled.length &&
          curDay.k.every((v, idx) => v === pulled[idx]);
        if (
          sameK &&
          Boolean(curDay.cashLocked) === locked &&
          curDay.cashBy === byName
        ) {
          return cur;
        }
        return {
          ...cur,
          days: {
            ...cur.days,
            [sel]: {
              ...curDay,
              k: pulled.length > 0 ? pulled : locked ? [] : curDay.k,
              cashLocked: locked || undefined,
              cashBy: locked ? byName : undefined,
            },
          },
        };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [authenticated, sel, selectedDayWorking, selectedDayLoc, syncCloud]);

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
    meta?: Partial<Pick<ShiftsState, "lastLoc" | "lastRole">>,
    opts?: { cashEdited?: boolean }
  ) => {
    setState((prev) => {
      const existing = prev.days[key]
        ? { ...prev.days[key], k: [...prev.days[key].k] }
        : { w: false, p: 2, k: [] };
      const next = updater(existing, prev);
      const nextDays = { ...prev.days };
      if (next === null) {
        delete nextDays[key];
        void syncCloud({ action: "deleteShift", date: key });
      } else {
        nextDays[key] = next;
        void syncCloud({
          action: "upsertShift",
          date: key,
          day: next,
          cashEdited: Boolean(opts?.cashEdited),
        }).then((res) => {
          if (res && Array.isArray(res.sharedCash)) {
            const pulled = (res.sharedCash as unknown[]).filter(
              (x): x is number => typeof x === "number" && Number.isFinite(x)
            );
            const locked = Boolean(res.cashLocked);
            const byName =
              typeof res.cashBy === "string" ? res.cashBy : undefined;
            if (res.pulledFromSpot || locked) {
              setState((cur) => {
                const curDay = cur.days[key];
                if (!curDay || curDay.loc !== next.loc) return cur;
                return {
                  ...cur,
                  days: {
                    ...cur.days,
                    [key]: {
                      ...curDay,
                      k: pulled,
                      cashLocked: locked || undefined,
                      cashBy: locked ? byName : undefined,
                    },
                  },
                };
              });
            }
          }
        });
      }
      if (meta && (meta.lastLoc !== undefined || meta.lastRole !== undefined)) {
        void syncCloud({ action: "updateProfile", ...meta });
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
      void syncCloud({ action: "updateProfile", [key]: v });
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
    void syncCloud({ action: "setAdvance", monthKey, amount: v });
  };

  const handleAddKassa = () => {
    if (selectedDay.cashLocked) return;
    buzz();
    const v = parseFloat(kassaInput.replace(",", "."));
    if (!(v > 0) || !sel) return;
    const encoded = encodeCashEntry(v, payMethod);
    updateDay(
      sel,
      (d, prev) => {
        const base = d.w ? d : applyShiftDefaults(d, prev);
        return { ...base, w: true, k: [...base.k, encoded] };
      },
      undefined,
      { cashEdited: true }
    );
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

  const inc = tr + tp;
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
  const dayCashSplit = summarizeCashEntries(selectedDay.k);
  const hasDayData =
    selectedDay.w || selectedDay.k.length > 0 || dayTips > 0;
  const tipsVisible = showTipsInput || dayTips > 0;

  return (
    <div className="sh-root">
      <section className="card sh-top-card sh-hero-card">
        <div className="mhead">
          <button
            className="nav sh-nav-orb"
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
            className="nav sh-nav-orb"
            type="button"
            aria-label={t.shifts.nextMonth}
            onClick={nextMonth}
          >
            ›
          </button>
        </div>

        <div className="sh-income-hero">
          <span className="sh-income-lbl">
            {tax || advanceVal > 0
              ? t.shifts.netIncome
              : t.shifts.monthIncome}
          </span>
          <b className="sh-income-val">{fmtMoney(finalTotal)}</b>

          <div className="sh-hero-pills">
            <span className="sh-hpill">
              {t.shifts.pluralShifts(cnt)}
              {sen ? ` ${t.shifts.seniorShort(sen)}` : ""}
            </span>
            <span className="sh-hpill">
              {t.shifts.cashShort} {fmtMoney(tk)}
            </span>
            {tTips > 0 && (
              <span className="sh-hpill accent">
                {t.shifts.tipsRow} {fmtMoney(tTips)}
              </span>
            )}
          </div>
        </div>

        <div className="sh-details-bar">
          <button
            type="button"
            className={`sh-details-pill${detailsOpen ? " open" : ""}`}
            aria-expanded={detailsOpen}
            onClick={() => {
              buzz();
              setDetailsOpen((v) => !v);
            }}
          >
            <span>{t.shifts.detailsTitle}</span>
            {(tax > 0 || advanceVal > 0) && (
              <span className="sh-deduct-dot" aria-hidden="true" />
            )}
            <span className="sh-chev" aria-hidden="true">
              ›
            </span>
          </button>
        </div>

        <Collapse open={detailsOpen}>
          <div className="sh-drawer">
            <SegmentedControl
              size="sm"
              items={[
                { id: "summary", label: t.shifts.tabSummary },
                { id: "rates", label: t.shifts.tabRates },
              ]}
              value={detailsPane}
              onChange={setDetailsPane}
              className="sh-drawer-seg"
            />

            {detailsPane === "summary" ? (
              <div className="subpanel-fade">
                <div className="sh-group">
                  <div className="sh-grow">
                    <span className="sh-gk">{t.shifts.ratesRow}</span>
                    <b className="sh-gv">{fmtMoney(tr)}</b>
                  </div>
                  <div className="sh-grow">
                    <span className="sh-gk">
                      {t.shifts.pctRow} ({state.pct}%)
                    </span>
                    <b className="sh-gv">{fmtMoney(tp)}</b>
                  </div>
                  {tTips > 0 && (
                    <div className="sh-grow">
                      <span className="sh-gk">{t.shifts.tipsRow}</span>
                      <b className="sh-gv">{fmtMoney(tTips)}</b>
                    </div>
                  )}
                  <div className="sh-grow">
                    <span className="sh-gk">{t.shifts.taxRow}</span>
                    <div className="sh-tax-inline">
                      {state.taxOn && (
                        <span className="sh-gv neg">
                          −{fmtMoney(cnt ? state.tax : 0)}
                        </span>
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={state.taxOn}
                        aria-label={t.shifts.deductTax}
                        className={`ios-switch${state.taxOn ? " on" : ""}`}
                        onClick={() => {
                          buzz();
                          setState((prev) => {
                            const nextTaxOn = !prev.taxOn;
                            void syncCloud({
                              action: "updateProfile",
                              taxOn: nextTaxOn,
                            });
                            return { ...prev, taxOn: nextTaxOn };
                          });
                        }}
                      >
                        <span className="ios-knob" />
                      </button>
                    </div>
                  </div>
                  <div className="sh-grow">
                    <label className="sh-gk" htmlFor="adv">
                      {t.shifts.advanceRow}
                    </label>
                    <div className="sh-inline-inp">
                      {advanceVal > 0 && <span className="sh-minus">−</span>}
                      <input
                        id="adv"
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        placeholder="0"
                        value={advanceVal ? String(advanceVal) : ""}
                        onChange={(e) => handleAdvanceChange(e.target.value)}
                      />
                      <span>{cur}</span>
                    </div>
                  </div>
                </div>

                {locSummary.length > 0 && (
                  <div className="sh-spots-wrap">
                    {locSummary.map(([name, c]) => (
                      <span key={name} className="sh-spot-pill">
                        {name} <b>×{c}</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="sh-group subpanel-fade">
                <div className="sh-grow">
                  <label className="sh-gk" htmlFor="rn">
                    {t.shifts.regularShift}
                  </label>
                  <div className="sh-inline-inp">
                    <input
                      id="rn"
                      type="text"
                      inputMode="decimal"
                      value={inputs.rn}
                      onChange={(e) =>
                        handleSettingChange("rn", e.target.value)
                      }
                    />
                    <span>{cur}</span>
                  </div>
                </div>

                <div className="sh-grow">
                  <label className="sh-gk" htmlFor="rs">
                    {t.shifts.seniorShift}
                  </label>
                  <div className="sh-inline-inp">
                    <input
                      id="rs"
                      type="text"
                      inputMode="decimal"
                      value={inputs.rs}
                      onChange={(e) =>
                        handleSettingChange("rs", e.target.value)
                      }
                    />
                    <span>{cur}</span>
                  </div>
                </div>

                <div className="sh-grow">
                  <label className="sh-gk" htmlFor="pct">
                    {t.shifts.pctLabel}
                  </label>
                  <div className="sh-inline-inp">
                    <input
                      id="pct"
                      type="text"
                      inputMode="decimal"
                      value={inputs.pct}
                      onChange={(e) =>
                        handleSettingChange("pct", e.target.value)
                      }
                    />
                    <span>%</span>
                  </div>
                </div>

                <div className="sh-grow">
                  <label className="sh-gk" htmlFor="tax">
                    {t.shifts.taxLabel}
                  </label>
                  <div className="sh-inline-inp">
                    <input
                      id="tax"
                      type="text"
                      inputMode="decimal"
                      value={inputs.tax}
                      onChange={(e) =>
                        handleSettingChange("tax", e.target.value)
                      }
                    />
                    <span>{cur}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Collapse>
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
              onClick={() => {
                buzz();
                setSel(key);
              }}
            >
              {dayNum}
            </button>
          ))}
        </div>
      </section>

      {sel && (
        <section key={sel} className="card ed day-card-anim">
          {!hasDayData ? (
            <div className="ed-off">
              <div className="ed-off-text">
                <h2>{selHeading}</h2>
                <span>{t.shifts.dayOff}</span>
              </div>
              <button
                type="button"
                className="sh-open-btn"
                onClick={() => {
                  buzz();
                  updateDay(sel, (d, prev) => applyShiftDefaults(d, prev));
                }}
              >
                {t.shifts.startShift}
              </button>
            </div>
          ) : (
            <>
              <div className="ed-head">
                <h2>{selHeading}</h2>
                <div className="ed-head-acts">
                  <button
                    className="sh-status-pill"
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
                  <button
                    type="button"
                    className="sh-trash-btn"
                    aria-label={t.shifts.clearDay}
                    onClick={() => {
                      buzz();
                      updateDay(sel, () => null);
                    }}
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>

              <Collapse open={selectedDay.w}>
                <div className="sh-group" style={{ marginTop: 10 }}>
                  <div className="sh-grow sh-spot-row">
                    <span className="sh-gk">{t.shifts.spotLabel}</span>
                    <div className="sh-spot-pick">
                      <LocationPicker
                        value={selectedDay.loc}
                        autoFilled={Boolean(
                          selectedDay.autoLoc && selectedDay.loc
                        )}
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
                  </div>

                  <div className="sh-grow">
                    <span className="sh-gk">{t.shifts.roleLabel}</span>
                    <div className="sh-mini-seg">
                      <button
                        type="button"
                        className={`sh-mseg${
                          selectedDay.autoRole && selectedDay.t !== "s"
                            ? " auto-glow"
                            : ""
                        }`}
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
                        type="button"
                        className={`sh-mseg${
                          selectedDay.autoRole && selectedDay.t === "s"
                            ? " auto-glow"
                            : ""
                        }`}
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
                  </div>

                  <div className="sh-grow">
                    <span className="sh-gk">{t.shifts.peopleLabel}</span>
                    <div className="sh-mini-seg">
                      {[1, 2, 3, 4].map((x) => (
                        <button
                          key={x}
                          type="button"
                          className="sh-mseg num"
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
                </div>
              </Collapse>

              <div className="sh-cash-box">
                {selectedDay.cashLocked ? (
                  <div className="sh-cash-locked-bar">
                    <span className="sh-cash-locked-pill">
                      <span aria-hidden="true">🔒</span>
                      <span>
                        {selectedDay.cashBy
                          ? isRo
                            ? `Casa introdusă de ${localizeName(selectedDay.cashBy, lang)}`
                            : `Кассу внёс(ла) ${localizeName(selectedDay.cashBy, lang)}`
                          : isRo
                            ? "Casa punctului (sincronizată)"
                            : "Касса точки (заполнена напарником)"}
                      </span>
                    </span>
                    {!tipsVisible && (
                      <button
                        type="button"
                        className="sh-tips-pill"
                        onClick={() => {
                          buzz();
                          setShowTipsInput(true);
                        }}
                      >
                        {t.shifts.addTipsBtn}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <SegmentedControl
                      size="sm"
                      items={[
                        {
                          id: "cash",
                          label: isRo ? "Numerar" : "Наличные",
                          icon: (
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <rect x="2" y="6" width="20" height="12" rx="2.5" />
                              <circle cx="12" cy="12" r="2.5" />
                            </svg>
                          ),
                        },
                        {
                          id: "card",
                          label: isRo ? "Card" : "Карта",
                          icon: (
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <rect x="2" y="5" width="20" height="14" rx="2.5" />
                              <line x1="2" y1="10" x2="22" y2="10" />
                            </svg>
                          ),
                        },
                      ]}
                      value={payMethod}
                      onChange={setPayMethod}
                      className="sh-pay-seg-ctrl"
                    />

                    <div className="wo-input-bar sh-cash-pill-bar">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        className="wo-name-field sh-cash-inp"
                        placeholder={
                          payMethod === "card"
                            ? isRo
                              ? "Sumă card"
                              : "Сумма по карте"
                            : isRo
                              ? "Sumă numerar"
                              : "Сумма наличными"
                        }
                        aria-label={t.shifts.cashPlaceholder}
                        value={kassaInput}
                        onChange={(e) =>
                          setKassaInput(
                            e.target.value.replace(/\D/g, "").slice(0, 5)
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddKassa();
                          }
                        }}
                      />
                      {!tipsVisible && (
                        <button
                          type="button"
                          className="sh-tips-pill"
                          onClick={() => {
                            buzz();
                            setShowTipsInput(true);
                          }}
                        >
                          {t.shifts.addTipsBtn}
                        </button>
                      )}
                      <button
                        className="wo-plus-orb"
                        type="button"
                        disabled={!kassaInput.trim()}
                        aria-label={t.shifts.addCashAria}
                        onClick={handleAddKassa}
                      >
                        +
                      </button>
                    </div>
                  </>
                )}

                {selectedDay.k.length > 0 && (
                  <>
                    <div className="sh-kchips">
                      {selectedDay.k.map((raw, i) => {
                        const { method, amount } = decodeCashEntry(raw);
                        return (
                          <span
                            key={i}
                            className={`sh-kchip ${
                              method === "card" ? "is-card" : "is-cash"
                            }${selectedDay.cashLocked ? " locked" : ""}`}
                          >
                            <em className="sh-ktag">
                              {method === "card"
                                ? isRo
                                  ? "Card"
                                  : "Карта"
                                : isRo
                                  ? "Num."
                                  : "Нал"}
                            </em>
                            {fmtMoney(amount)}
                            {!selectedDay.cashLocked && (
                              <button
                                type="button"
                                aria-label={t.shifts.deleteAria}
                                onClick={() => {
                                  buzz();
                                  updateDay(
                                    sel,
                                    (d) => {
                                      const nextK = [...d.k];
                                      nextK.splice(i, 1);
                                      return { ...d, k: nextK };
                                    },
                                    undefined,
                                    { cashEdited: true }
                                  );
                                }}
                              >
                                ×
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>

                    {(dayCashSplit.card > 0 ||
                      selectedDay.k.length > 1 ||
                      selectedDay.cashLocked) && (
                      <div className="sh-kbreakdown">
                        <span>
                          {isRo ? "Numerar" : "Нал"}:{" "}
                          <b>{fmt(dayCashSplit.cash)}</b>
                        </span>
                        <span>·</span>
                        <span>
                          {isRo ? "Card" : "Карта"}:{" "}
                          <b>{fmt(dayCashSplit.card)}</b>
                        </span>
                        <span>·</span>
                        <span>
                          {isRo ? "Total" : "Всего"}:{" "}
                          <b>{fmtMoney(dayCashSplit.total)}</b>
                        </span>
                      </div>
                    )}
                  </>
                )}

                <Collapse open={tipsVisible}>
                  <div className="sh-tips-row">
                    <label htmlFor="day-tips">{t.shifts.tipsLabel}</label>
                    <div className="sh-inline-inp">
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
                </Collapse>
              </div>

              <Collapse open={selectedDay.w}>
                <div className="sh-day-tot sh-day-tot-v2">
                  <div className="sh-day-tot-top">
                    <span>{t.shifts.forShift}</span>
                    <b>{fmtMoney(dayRate + dayShare)}</b>
                  </div>
                  <p className="sh-day-tot-sub">
                    {t.shifts.shiftMeta(
                      fmtMoney(dayRate),
                      state.pct,
                      selectedDay.p,
                      fmtMoney(dayShare),
                      dayTips > 0 ? fmtMoney(dayTips) : null
                    )}
                  </p>
                </div>
              </Collapse>
            </>
          )}
        </section>
      )}
    </div>
  );
}
