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

type CalcMode = "writeoff" | "mix";
type MixBasis = "halva" | "total";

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
  const [mode, setMode] = useState<CalcMode>("writeoff");
  const [mixBasis, setMixBasis] = useState<MixBasis>("halva");
  const [mixInput, setMixInput] = useState("180");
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
      const savedMode = localStorage.getItem("halva_calc_mode");
      if (savedMode === "writeoff" || savedMode === "mix") {
        setMode(savedMode);
      }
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
      localStorage.setItem("halva_calc_mode", mode);
    } catch {
      // Ignore storage access errors
    }
  }, [norms, gross, mode, hydrated]);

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

  // --- Write-off calculation ---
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

  // --- Mix (Замес) calculation ---
  const mixInputNum = parseNum(mixInput);
  const waterPerUnit =
    unitNum && halvaNum !== null && syrupNum !== null
      ? Math.max(0, unitNum - halvaNum - syrupNum)
      : null;

  let mixHalvaVal: number | null = null;
  let mixWaterVal: number | null = null;
  let mixSyrupVal: number | null = null;
  let mixTotalVal: number | null = null;
  let mixPrepsVal: number | null = null;

  if (
    mixInputNum !== null &&
    mixInputNum > 0 &&
    unitNum &&
    halvaNum &&
    halvaNum > 0 &&
    syrupNum !== null &&
    waterPerUnit !== null
  ) {
    if (mixBasis === "halva") {
      const preps = mixInputNum / halvaNum;
      mixPrepsVal = preps;
      mixHalvaVal = mixInputNum;
      mixWaterVal = preps * waterPerUnit;
      mixSyrupVal = preps * syrupNum;
      mixTotalVal = mixHalvaVal + mixWaterVal + mixSyrupVal;
    } else {
      const preps = mixInputNum / unitNum;
      mixPrepsVal = preps;
      mixTotalVal = mixInputNum;
      mixHalvaVal = preps * halvaNum;
      mixWaterVal = preps * waterPerUnit;
      mixSyrupVal = preps * syrupNum;
    }
  }

  const netRef = usePopOnChange(netStr);
  const prepsRef = usePopOnChange(prepsStr);
  const halvaRef = usePopOnChange(halvaOutStr);
  const syrupRef = usePopOnChange(syrupOutStr);

  const mixTotalStr = mixTotalVal !== null ? fmt(mixTotalVal) : null;
  const mixPrepsStr = mixPrepsVal !== null ? fmt(mixPrepsVal) : null;
  const mixHalvaStr = mixHalvaVal !== null ? fmt(mixHalvaVal) : null;
  const mixWaterStr = mixWaterVal !== null ? fmt(mixWaterVal) : null;
  const mixSyrupStr = mixSyrupVal !== null ? fmt(mixSyrupVal) : null;

  const mixTotRef = usePopOnChange(mixTotalStr);
  const mixPrepRef = usePopOnChange(mixPrepsStr);
  const mixHalvaRef = usePopOnChange(mixHalvaStr);
  const mixWaterRef = usePopOnChange(mixWaterStr);
  const mixSyrupRef = usePopOnChange(mixSyrupStr);

  const updateNorm = (key: keyof Norms, value: string) => {
    setNorms((prev) => ({ ...prev, [key]: value }));
  };

  const handleReset = () => {
    buzz();
    setNorms(DEFAULTS);
  };

  const handleSwitchBasis = (next: MixBasis) => {
    if (next === mixBasis) return;
    buzz();
    setMixBasis(next);
    setMixInput(next === "halva" ? "180" : "400");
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

  const mixPresets =
    mixBasis === "halva"
      ? [
          { val: "90", sub: "½" },
          { val: "180", sub: t.calc.presetStd },
          { val: "270", sub: "×1.5" },
          { val: "360", sub: "×2" },
        ]
      : [
          { val: "200", sub: "½" },
          { val: "400", sub: t.calc.presetBottle1 },
          { val: "600", sub: "1.5" },
          { val: "800", sub: t.calc.presetBottle2 },
        ];

  return (
    <>
      <div className="calc-mode-bar" role="tablist">
        <span
          className="calc-mode-pill"
          aria-hidden="true"
          style={{
            transform: mode === "mix" ? "translateX(100%)" : "translateX(0%)",
          }}
        />
        <button
          type="button"
          role="tab"
          className="calc-mode-btn"
          aria-selected={mode === "writeoff"}
          onClick={() => {
            buzz();
            setMode("writeoff");
          }}
        >
          {t.calc.modeWriteOff}
        </button>
        <button
          type="button"
          role="tab"
          className="calc-mode-btn"
          aria-selected={mode === "mix"}
          onClick={() => {
            buzz();
            setMode("mix");
          }}
        >
          {t.calc.modeMix}
        </button>
      </div>

      {mode === "writeoff" ? (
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
        </>
      ) : (
        <div className="mix-panel">
          <div className="mix-basis" role="tablist">
            <button
              type="button"
              role="tab"
              className="mix-basis-btn"
              aria-selected={mixBasis === "halva"}
              onClick={() => handleSwitchBasis("halva")}
            >
              {t.calc.mixByHalva}
            </button>
            <button
              type="button"
              role="tab"
              className="mix-basis-btn"
              aria-selected={mixBasis === "total"}
              onClick={() => handleSwitchBasis("total")}
            >
              {t.calc.mixByTotal}
            </button>
          </div>

          <section className="lcd">
            <label htmlFor="mix-inp">
              {mixBasis === "halva"
                ? t.calc.mixHalvaInputLabel
                : t.calc.mixTotalInputLabel}
            </label>
            <div className="read">
              <input
                id="mix-inp"
                type="text"
                inputMode="numeric"
                maxLength={4}
                placeholder="0"
                autoComplete="off"
                value={mixInput}
                onChange={(e) =>
                  setMixInput(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
              />
              <span>{g}</span>
            </div>
          </section>

          <div className="mix-presets">
            {mixPresets.map((p) => (
              <button
                key={p.val}
                type="button"
                className={`mix-pchip${mixInput === p.val ? " active" : ""}`}
                onClick={() => {
                  buzz();
                  setMixInput(p.val);
                }}
              >
                <b>
                  {p.val} {g}
                </b>
                <small>{p.sub}</small>
              </button>
            ))}
          </div>

          <section className="stats">
            <div className="stat" ref={mixTotRef}>
              <span className="k">{t.calc.mixOutTotal}</span>
              <span className="v">
                {mixTotalStr !== null ? (
                  <>
                    {mixTotalStr} <small>{g}</small>
                  </>
                ) : (
                  "—"
                )}
              </span>
              {mixTotalVal !== null && tareNum > 0 && (
                <small className="stat-sub">
                  {t.calc.mixWithBottle(fmt(mixTotalVal + tareNum))}
                </small>
              )}
            </div>
            <div className="stat" ref={mixPrepRef}>
              <span className="k">{t.calc.preps}</span>
              <span className="v">{mixPrepsStr ?? "—"}</span>
            </div>
          </section>

          {mixBasis === "total" && (
            <div className="mix-halva-wide">
              <div className="tile halva compact" ref={mixHalvaRef}>
                <span className="k">{t.calc.mixTakeHalva}</span>
                <span className="v">
                  {mixHalvaStr !== null ? (
                    <>
                      {mixHalvaStr} <small>{g}</small>
                    </>
                  ) : (
                    "—"
                  )}
                </span>
              </div>
            </div>
          )}

          <section className="out">
            <div className="tile water" ref={mixWaterRef}>
              <span className="k">{t.calc.mixPourWater}</span>
              <span className="v">
                {mixWaterStr !== null ? (
                  <>
                    {mixWaterStr} <small>{g}</small>
                  </>
                ) : (
                  "—"
                )}
              </span>
            </div>
            <div className="tile syrup" ref={mixSyrupRef}>
              <span className="k">{t.calc.mixAddSyrup}</span>
              <span className="v">
                {mixSyrupStr !== null ? (
                  <>
                    {mixSyrupStr} <small>{g}</small>
                  </>
                ) : (
                  "—"
                )}
              </span>
            </div>
          </section>

          {mixHalvaVal !== null &&
            mixWaterVal !== null &&
            mixSyrupVal !== null &&
            mixTotalVal !== null && (
              <div className="mix-cumul">
                <span className="mix-cumul-lbl">{t.calc.mixCumulTitle}</span>
                <div className="mix-cumul-steps">
                  <div className="mix-cstep">
                    <span>{t.calc.mixCumulHalva}</span>
                    <b>
                      {fmt(mixHalvaVal)} {g}
                    </b>
                  </div>
                  <span className="mix-carr" aria-hidden="true">
                    →
                  </span>
                  <div className="mix-cstep">
                    <span>{t.calc.mixCumulWater}</span>
                    <b>{t.calc.mixCumulTo(fmt(mixHalvaVal + mixWaterVal))}</b>
                  </div>
                  <span className="mix-carr" aria-hidden="true">
                    →
                  </span>
                  <div className="mix-cstep">
                    <span>{t.calc.mixCumulSyrup}</span>
                    <b>{t.calc.mixCumulTo(fmt(mixTotalVal))}</b>
                  </div>
                </div>
              </div>
            )}
        </div>
      )}

      {mode === "writeoff" && (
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
      )}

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
