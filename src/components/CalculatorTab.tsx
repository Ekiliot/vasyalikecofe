"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { buzz, fmt, parseNum, ymd } from "@/lib/utils";

interface Norms {
  tare: string;
  unit: string;
  halva: string;
  syrup: string;
}

interface WriteOffEntry {
  id: string;
  ts: number;
  gross: number;
  net: number;
  preps: number;
  halva: number;
  syrup: number;
}

const DEFAULTS: Norms = {
  tare: "50",
  unit: "100",
  halva: "45",
  syrup: "10",
};

const NORM_KEYS: (keyof Norms)[] = ["tare", "unit", "halva", "syrup"];

function usePopOnChange(value: string | null) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<string | null>(value);

  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    if (value === null) return;
    const el = ref.current;
    if (!el) return;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
  }, [value]);

  return ref;
}

export default function CalculatorTab() {
  const { t } = useI18n();
  const [gross, setGross] = useState("");
  const [norms, setNorms] = useState<Norms>(DEFAULTS);
  const [history, setHistory] = useState<WriteOffEntry[]>([]);
  const [savedToast, setSavedToast] = useState(false);
  const [todayKey, setTodayKey] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setTodayKey(ymd(new Date()));
    try {
      const loaded: Norms = { ...DEFAULTS };
      for (const k of NORM_KEYS) {
        const v = localStorage.getItem("halva_" + k);
        if (v) loaded[k] = v;
      }
      setNorms(loaded);
      const savedGross = localStorage.getItem("halva_gross");
      if (savedGross) setGross(savedGross.replace(/\D/g, "").slice(0, 3));
      const rawHistory = JSON.parse(
        localStorage.getItem("halva_history_v1") || "null"
      );
      if (Array.isArray(rawHistory)) {
        setHistory(rawHistory);
      }
    } catch {
      // Ignore storage access errors
    }
    setHydrated(true);
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      for (const k of NORM_KEYS) {
        localStorage.setItem("halva_" + k, norms[k]);
      }
      localStorage.setItem("halva_gross", gross);
    } catch {
      // Ignore storage access errors
    }
  }, [norms, gross, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("halva_history_v1", JSON.stringify(history));
    } catch {
      // Ignore storage access errors
    }
  }, [history, hydrated]);

  const formatTs = (ts: number) => {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${d.getDate()} ${t.shifts.monthsShort[d.getMonth()]}, ${hh}:${mm}`;
  };

  const grossNum = parseNum(gross);
  const tareNum = parseNum(norms.tare) ?? 0;
  const unitNum = parseNum(norms.unit);
  const halvaNum = parseNum(norms.halva);
  const syrupNum = parseNum(norms.syrup);

  let netVal: number | null = null;
  let prepsVal: number | null = null;
  let halvaOutVal: number | null = null;
  let syrupOutVal: number | null = null;
  let netStr: string | null = null;
  let prepsStr: string | null = null;
  let halvaOutStr: string | null = null;
  let syrupOutStr: string | null = null;
  let noteText = "";
  let noteWarn = false;

  if (grossNum !== null && unitNum && halvaNum !== null && syrupNum !== null) {
    const net = grossNum - tareNum;
    if (net < 0) {
      noteWarn = true;
      noteText = t.calc.lessThanTare;
    } else {
      const preps = net / unitNum;
      netVal = net;
      prepsVal = preps;
      halvaOutVal = preps * halvaNum;
      syrupOutVal = preps * syrupNum;
      netStr = fmt(net);
      prepsStr = fmt(preps);
      halvaOutStr = fmt(halvaOutVal);
      syrupOutStr = fmt(syrupOutVal);
      if (Math.abs(preps - Math.round(preps)) > 0.001) {
        noteText = t.calc.notMultiple(fmt(unitNum), Math.floor(preps));
      }
    }
  }

  const netRef = usePopOnChange(netStr);
  const prepsRef = usePopOnChange(prepsStr);
  const halvaRef = usePopOnChange(halvaOutStr);
  const syrupRef = usePopOnChange(syrupOutStr);

  const updateNorm = (key: keyof Norms, value: string) => {
    setNorms((prev) => ({ ...prev, [key]: value }));
  };

  const handleReset = () => {
    buzz();
    setNorms(DEFAULTS);
  };

  const canWriteOff =
    grossNum !== null &&
    netVal !== null &&
    netVal > 0 &&
    prepsVal !== null &&
    halvaOutVal !== null &&
    syrupOutVal !== null;

  const handleWriteOff = () => {
    if (!canWriteOff) return;
    buzz();
    const entry: WriteOffEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      gross: grossNum!,
      net: netVal!,
      preps: prepsVal!,
      halva: halvaOutVal!,
      syrup: syrupOutVal!,
    };
    setHistory((prev) => [entry, ...prev].slice(0, 100));
    setGross("");
    setSavedToast(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setSavedToast(false), 1800);
  };

  const handleDeleteEntry = (id: string) => {
    buzz();
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = () => {
    buzz();
    setHistory([]);
  };

  const todayStats = history.reduce(
    (acc, item) => {
      if (todayKey && ymd(new Date(item.ts)) === todayKey) {
        acc.halva += item.halva;
        acc.syrup += item.syrup;
        acc.count += 1;
      }
      return acc;
    },
    { halva: 0, syrup: 0, count: 0 }
  );

  const g = t.calc.unitG;

  return (
    <>
      <section className="lcd">
        <label htmlFor="gross">{t.calc.grossLabel}</label>
        <div className="read">
          <input
            id="gross"
            type="text"
            inputMode="numeric"
            maxLength={3}
            placeholder="0"
            autoComplete="off"
            value={gross}
            onChange={(e) =>
              setGross(e.target.value.replace(/\D/g, "").slice(0, 3))
            }
          />
          <span>{g}</span>
        </div>
      </section>

      <section className="stats">
        <div className="stat" ref={netRef}>
          <span className="k">{t.calc.net}</span>
          <span className="v">
            {netStr !== null ? (
              <>
                {netStr} <small>{g}</small>
              </>
            ) : (
              "—"
            )}
          </span>
        </div>
        <div className="stat" ref={prepsRef}>
          <span className="k">{t.calc.preps}</span>
          <span className="v">{prepsStr ?? "—"}</span>
        </div>
      </section>

      <section className="out">
        <div className="tile halva" ref={halvaRef}>
          <span className="k">{t.calc.halvaOut}</span>
          <span className="v">
            {halvaOutStr !== null ? (
              <>
                {halvaOutStr} <small>{g}</small>
              </>
            ) : (
              "—"
            )}
          </span>
        </div>
        <div className="tile syrup" ref={syrupRef}>
          <span className="k">{t.calc.syrupOut}</span>
          <span className="v">
            {syrupOutStr !== null ? (
              <>
                {syrupOutStr} <small>{g}</small>
              </>
            ) : (
              "—"
            )}
          </span>
        </div>
      </section>

      <button
        type="button"
        className={`writeoff-btn${savedToast ? " saved" : ""}`}
        disabled={!canWriteOff && !savedToast}
        onClick={handleWriteOff}
      >
        {savedToast ? t.calc.writtenOff : t.calc.writeOff}
      </button>

      {noteText && (
        <p className={`note${noteWarn ? " warn" : ""}`}>{noteText}</p>
      )}

      <section className="card">
        <details>
          <summary>
            <span className="t">{t.calc.historyTitle}</span>
            <span className="sum">
              {todayStats.count > 0
                ? t.calc.historyToday(
                    fmt(todayStats.halva),
                    fmt(todayStats.syrup)
                  )
                : history.length > 0
                  ? t.calc.historyCount(history.length)
                  : t.calc.historyEmptyShort}
            </span>
          </summary>

          {history.length > 0 ? (
            <>
              <ul className="hist-list">
                {history.map((item) => (
                  <li key={item.id} className="hist-item">
                    <div className="hist-info">
                      <span className="hist-main">
                        <b>
                          {fmt(item.halva)} {g}
                        </b>{" "}
                        {t.calc.halvaOf} ·{" "}
                        <b>
                          {fmt(item.syrup)} {g}
                        </b>{" "}
                        {t.calc.syrupOf}
                      </span>
                      <span className="hist-meta">
                        {formatTs(item.ts)} · {fmt(item.net)} {g} (
                        {fmt(item.preps)} {t.calc.prepsShort})
                      </span>
                    </div>
                    <button
                      type="button"
                      className="chip del"
                      aria-label={t.shifts.deleteAria}
                      onClick={() => handleDeleteEntry(item.id)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="btn"
                onClick={handleClearHistory}
              >
                {t.calc.historyClear}
              </button>
            </>
          ) : (
            <p className="how">{t.calc.historyEmptyHint}</p>
          )}
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <span className="t">{t.calc.normsTitle}</span>
            <span className="sum">
              {t.calc.normsSummary(norms.tare, norms.halva, norms.syrup)}
            </span>
          </summary>
          <div className="set">
            <label htmlFor="tare">{t.calc.tareLabel}</label>
            <div className="f">
              <input
                id="tare"
                type="text"
                inputMode="decimal"
                value={norms.tare}
                onChange={(e) => updateNorm("tare", e.target.value)}
              />
              <span>{g}</span>
            </div>

            <label htmlFor="unit">{t.calc.unitLabel}</label>
            <div className="f">
              <input
                id="unit"
                type="text"
                inputMode="decimal"
                value={norms.unit}
                onChange={(e) => updateNorm("unit", e.target.value)}
              />
              <span>{g}</span>
            </div>

            <label htmlFor="halva">{t.calc.halvaLabel}</label>
            <div className="f">
              <input
                id="halva"
                type="text"
                inputMode="decimal"
                value={norms.halva}
                onChange={(e) => updateNorm("halva", e.target.value)}
              />
              <span>{g}</span>
            </div>

            <label htmlFor="syrup">{t.calc.syrupLabel}</label>
            <div className="f">
              <input
                id="syrup"
                type="text"
                inputMode="decimal"
                value={norms.syrup}
                onChange={(e) => updateNorm("syrup", e.target.value)}
              />
              <span>{g}</span>
            </div>
          </div>
          <button className="btn" type="button" onClick={handleReset}>
            {t.calc.resetNorms}
          </button>
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <span className="t">{t.calc.whyTitle}</span>
            <span className="sum">
              {netVal !== null && prepsVal !== null
                ? t.calc.whySummaryLive(fmt(grossNum!), fmt(netVal))
                : t.calc.whySummaryExample}
            </span>
          </summary>

          <p className="how" style={{ marginTop: 12 }}>
            <b>{t.calc.whyBatchTitle}</b>
          </p>
          <ul className="ing">
            <li>
              <span>{t.calc.whyHalvaRow}</span>
              <b>180 {g}</b>
            </li>
            <li>
              <span>{t.calc.whyWaterRow}</span>
              <b>180 {g}</b>
            </li>
            <li>
              <span>{t.calc.whySyrupRow}</span>
              <b>40 {g}</b>
            </li>
          </ul>
          <p className="how">
            {t.calc.whyDividePrefix}
            <b>{t.calc.whyDivideHalva}</b>
            {t.calc.whyDivideAnd}
            <b>{t.calc.whyDivideSyrup}</b>
            {t.calc.whyDivideWater}
          </p>

          {netVal !== null &&
          prepsVal !== null &&
          halvaOutVal !== null &&
          syrupOutVal !== null &&
          unitNum &&
          halvaNum !== null &&
          syrupNum !== null ? (
            <div className="explain">
              <p className="explain-title">
                {t.calc.whyYourCalc(fmt(grossNum!))}
              </p>
              <ol className="steps">
                <li>
                  {t.calc.whyStepTare(fmt(grossNum!), fmt(tareNum))}
                  <b>
                    {fmt(netVal)} {g}
                  </b>
                  {t.calc.whyStepNetSuffix}
                </li>
                <li>
                  {t.calc.whyStepPreps(fmt(netVal), fmt(unitNum))}
                  <b>{fmt(prepsVal)}</b>.
                </li>
                <li>
                  {t.calc.whyStepHalva(fmt(prepsVal), fmt(halvaNum))}
                  <b>
                    {fmt(halvaOutVal)} {g}
                  </b>
                  .
                </li>
                <li>
                  {t.calc.whyStepSyrup(fmt(prepsVal), fmt(syrupNum))}
                  <b>
                    {fmt(syrupOutVal)} {g}
                  </b>
                  .
                </li>
                {netVal - halvaOutVal - syrupOutVal > 0.05 && (
                  <li>
                    {t.calc.whyStepWaterPrefix}
                    <b>
                      {fmt(netVal - halvaOutVal - syrupOutVal)} {g}
                    </b>
                    {t.calc.whyStepWaterSuffix}
                  </li>
                )}
              </ol>
            </div>
          ) : (
            <div className="explain">
              <p className="explain-title">{t.calc.whyExampleTitle}</p>
              <ol className="steps">
                <li>{t.calc.whyExample1}</li>
                <li>{t.calc.whyExample2}</li>
                <li>{t.calc.whyExample3}</li>
              </ol>
            </div>
          )}
        </details>
      </section>
    </>
  );
}
