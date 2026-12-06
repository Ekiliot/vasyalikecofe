"use client";

import { useEffect, useRef, useState } from "react";
import GeneralWriteOffPanel from "./GeneralWriteOffPanel";
import { Collapse, SegmentedControl } from "./ui/IosPrimitives";
import { useCloud } from "@/lib/cloud";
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

type CalcMode = "writeoff" | "general" | "mix";
type MixBasis = "halva" | "total";
type DockTab = "history" | "norms" | "why" | null;

const DEFAULTS: Norms = {
  tare: "50",
  unit: "100",
  halva: "45",
  syrup: "10",
};

const NORM_KEYS: (keyof Norms)[] = ["tare", "unit", "halva", "syrup"];

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sh-trash-ico">
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </svg>
  );
}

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
  const { lang, t } = useI18n();
  const isRo = lang === "ro";
  const { bundle, configured, authenticated, syncCloud } = useCloud();
  const [mode, setMode] = useState<CalcMode>("writeoff");
  const [mixBasis, setMixBasis] = useState<MixBasis>("halva");
  const [mixInput, setMixInput] = useState("180");
  const [dockTab, setDockTab] = useState<DockTab>(null);
  const [lastDockTab, setLastDockTab] = useState<Exclude<DockTab, null>>("history");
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
      if (
        savedMode === "writeoff" ||
        savedMode === "general" ||
        savedMode === "mix"
      ) {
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
    if (!authenticated || !bundle) return;
    setHistory(bundle.writeOffs);
  }, [authenticated, bundle]);

  useEffect(() => {
    if (!hydrated || configured) return;
    try {
      localStorage.setItem("halva_history_v1", JSON.stringify(history));
    } catch {
      // Ignore storage access errors
    }
  }, [history, hydrated, configured]);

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

  // Mix calculation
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

  const halvaRef = usePopOnChange(halvaOutStr);
  const syrupRef = usePopOnChange(syrupOutStr);

  const mixTotalStr = mixTotalVal !== null ? fmt(mixTotalVal) : null;
  const mixPrepsStr = mixPrepsVal !== null ? fmt(mixPrepsVal) : null;
  const mixHalvaStr = mixHalvaVal !== null ? fmt(mixHalvaVal) : null;
  const mixWaterStr = mixWaterVal !== null ? fmt(mixWaterVal) : null;
  const mixSyrupStr = mixSyrupVal !== null ? fmt(mixSyrupVal) : null;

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
    setMixBasis(next);
    setMixInput(next === "halva" ? "180" : "400");
  };

  const toggleDock = (tab: Exclude<DockTab, null>) => {
    buzz();
    if (dockTab === tab) {
      setDockTab(null);
    } else {
      setLastDockTab(tab);
      setDockTab(tab);
    }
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
    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: WriteOffEntry = {
      id: tempId,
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

    void syncCloud({
      action: "addWriteOff",
      entry: { ...entry, shiftDate: ymd(new Date()) },
    }).then((res) => {
      if (res && typeof res.id === "string") {
        setHistory((prev) =>
          prev.map((it) =>
            it.id === tempId ? { ...it, id: res.id as string } : it
          )
        );
      }
    });
  };

  const handleDeleteEntry = (id: string) => {
    buzz();
    setHistory((prev) => prev.filter((item) => item.id !== id));
    void syncCloud({ action: "deleteWriteOff", id });
  };

  const handleClearHistory = () => {
    buzz();
    setHistory([]);
    void syncCloud({ action: "clearWriteOffs" });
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

  const activeDockView = dockTab ?? lastDockTab;

  return (
    <>
      <SegmentedControl
        items={[
          { id: "writeoff", label: isRo ? "Halva" : "Халва" },
          { id: "general", label: isRo ? "General" : "Обычное" },
          { id: "mix", label: t.calc.modeMix },
        ]}
        value={mode}
        onChange={setMode}
        className="calc-top-seg"
      />

      {mode === "general" ? (
        <GeneralWriteOffPanel />
      ) : mode === "writeoff" ? (
        <div className="subpanel-fade">
          <section className="card ios-num-card">
            <div className="ios-num-head">
              <label htmlFor="gross">{t.calc.grossLabel}</label>
              {gross && (
                <button
                  type="button"
                  className="ios-clear-orb"
                  aria-label="Clear"
                  onClick={() => {
                    buzz();
                    setGross("");
                  }}
                >
                  ×
                </button>
              )}
            </div>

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

            <div className="ios-num-substrip">
              <span>
                {t.calc.net}:{" "}
                <b>{netStr !== null ? `${netStr} ${g}` : "—"}</b>
              </span>
              <span className="dot-sep">·</span>
              <span>
                {t.calc.preps}: <b>{prepsStr ?? "—"}</b>
              </span>
            </div>
          </section>

          <section className="ios-metrics-grid">
            <div className="ios-metric-card halva" ref={halvaRef}>
              <div className="ios-metric-top">
                <span className="ios-metric-dot halva" aria-hidden="true" />
                <span className="k">{t.calc.halvaOut}</span>
              </div>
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

            <div className="ios-metric-card syrup" ref={syrupRef}>
              <div className="ios-metric-top">
                <span className="ios-metric-dot syrup" aria-hidden="true" />
                <span className="k">{t.calc.syrupOut}</span>
              </div>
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
        </div>
      ) : (
        <div className="subpanel-fade">
          <SegmentedControl
            size="sm"
            items={[
              { id: "halva", label: t.calc.mixByHalva },
              { id: "total", label: t.calc.mixByTotal },
            ]}
            value={mixBasis}
            onChange={handleSwitchBasis}
            className="mix-basis-seg"
          />

          <section className="card ios-num-card">
            <div className="ios-num-head">
              <label htmlFor="mix-inp">
                {mixBasis === "halva"
                  ? t.calc.mixHalvaInputLabel
                  : t.calc.mixTotalInputLabel}
              </label>
              {mixInput && (
                <button
                  type="button"
                  className="ios-clear-orb"
                  aria-label="Clear"
                  onClick={() => {
                    buzz();
                    setMixInput("");
                  }}
                >
                  ×
                </button>
              )}
            </div>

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

            <div className="ios-num-substrip">
              <span>
                {t.calc.mixOutTotal}:{" "}
                <b>
                  {mixTotalStr !== null ? `${mixTotalStr} ${g}` : "—"}
                </b>
                {mixTotalVal !== null && tareNum > 0 && (
                  <small> ({t.calc.mixWithBottle(fmt(mixTotalVal + tareNum))})</small>
                )}
              </span>
              <span className="dot-sep">·</span>
              <span>
                {t.calc.preps}: <b>{mixPrepsStr ?? "—"}</b>
              </span>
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

          {mixBasis === "total" && (
            <div className="mix-halva-wide">
              <div className="ios-metric-card halva row" ref={mixHalvaRef}>
                <div className="ios-metric-top">
                  <span className="ios-metric-dot halva" aria-hidden="true" />
                  <span className="k">{t.calc.mixTakeHalva}</span>
                </div>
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

          <section className="ios-metrics-grid">
            <div className="ios-metric-card water" ref={mixWaterRef}>
              <div className="ios-metric-top">
                <span className="ios-metric-dot water" aria-hidden="true" />
                <span className="k">{t.calc.mixPourWater}</span>
              </div>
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

            <div className="ios-metric-card syrup" ref={mixSyrupRef}>
              <div className="ios-metric-top">
                <span className="ios-metric-dot syrup" aria-hidden="true" />
                <span className="k">{t.calc.mixAddSyrup}</span>
              </div>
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

      {mode === "writeoff" && todayStats.count > 0 && (
        <button
          type="button"
          className="calc-today-bar"
          onClick={() => toggleDock("history")}
        >
          <span className="calc-today-lbl">{t.calc.todayLabel}</span>
          <span className="calc-today-badges">
            <b className="ct-pill halva">
              {fmt(todayStats.halva)} {g}
            </b>
            <b className="ct-pill syrup">
              {fmt(todayStats.syrup)} {g}
            </b>
          </span>
        </button>
      )}

      {mode !== "general" && (
        <section className="card calc-dock-card">
          <div className="calc-dock-nav" role="tablist">
            <button
              type="button"
              role="tab"
              className={`calc-dock-tab${dockTab === "history" ? " active" : ""}`}
              aria-selected={dockTab === "history"}
              onClick={() => toggleDock("history")}
            >
              <span>{t.calc.tabHistory}</span>
              {history.length > 0 && (
                <b className="calc-dock-cnt">{history.length}</b>
              )}
            </button>
            <button
              type="button"
              role="tab"
              className={`calc-dock-tab${dockTab === "norms" ? " active" : ""}`}
              aria-selected={dockTab === "norms"}
              onClick={() => toggleDock("norms")}
            >
              <span>{t.calc.tabNorms}</span>
            </button>
            <button
              type="button"
              role="tab"
              className={`calc-dock-tab${dockTab === "why" ? " active" : ""}`}
              aria-selected={dockTab === "why"}
              onClick={() => toggleDock("why")}
            >
              <span>{t.calc.tabWhy}</span>
            </button>
          </div>

          <Collapse open={dockTab !== null}>
            {activeDockView === "history" && (
              <div className="calc-dock-body">
                <div className="calc-pane-head">
                  <strong>{t.calc.historyTitle}</strong>
                  {history.length > 0 && (
                    <button
                      type="button"
                      className="sh-trash-btn"
                      aria-label={t.calc.historyClear}
                      onClick={handleClearHistory}
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>

                {history.length > 0 ? (
                  <div className="calc-hist-cards">
                    {history.map((item) => (
                      <div key={item.id} className="calc-hcard">
                        <div className="calc-hcard-left">
                          <div className="calc-hpills">
                            <span className="ct-pill halva">
                              {fmt(item.halva)} {g} {t.calc.halvaOf}
                            </span>
                            <span className="ct-pill syrup">
                              {fmt(item.syrup)} {g} {t.calc.syrupOf}
                            </span>
                          </div>
                          <span className="calc-hmeta">
                            {formatTs(item.ts)} · {fmt(item.net)} {g} (
                            {fmt(item.preps)} {t.calc.prepsShort})
                          </span>
                        </div>
                        <button
                          type="button"
                          className="tr-row-del"
                          aria-label={t.shifts.deleteAria}
                          onClick={() => handleDeleteEntry(item.id)}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="how" style={{ marginTop: 8 }}>
                    {t.calc.historyEmptyHint}
                  </p>
                )}
              </div>
            )}

            {activeDockView === "norms" && (
              <div className="calc-dock-body">
                <div className="calc-pane-head">
                  <strong>{t.calc.normsTitle}</strong>
                  <button
                    type="button"
                    className="calc-reset-pill"
                    onClick={handleReset}
                  >
                    ↺ {t.calc.resetNorms}
                  </button>
                </div>

                <div className="sh-group" style={{ marginTop: 8 }}>
                  <div className="sh-grow">
                    <label className="sh-gk" htmlFor="tare">
                      {t.calc.tareLabel}
                    </label>
                    <div className="sh-inline-inp">
                      <input
                        id="tare"
                        type="text"
                        inputMode="decimal"
                        value={norms.tare}
                        onChange={(e) => updateNorm("tare", e.target.value)}
                      />
                      <span>{g}</span>
                    </div>
                  </div>

                  <div className="sh-grow">
                    <label className="sh-gk" htmlFor="unit">
                      {t.calc.unitLabel}
                    </label>
                    <div className="sh-inline-inp">
                      <input
                        id="unit"
                        type="text"
                        inputMode="decimal"
                        value={norms.unit}
                        onChange={(e) => updateNorm("unit", e.target.value)}
                      />
                      <span>{g}</span>
                    </div>
                  </div>

                  <div className="sh-grow">
                    <label className="sh-gk" htmlFor="halva">
                      {t.calc.halvaLabel}
                    </label>
                    <div className="sh-inline-inp">
                      <input
                        id="halva"
                        type="text"
                        inputMode="decimal"
                        value={norms.halva}
                        onChange={(e) => updateNorm("halva", e.target.value)}
                      />
                      <span>{g}</span>
                    </div>
                  </div>

                  <div className="sh-grow">
                    <label className="sh-gk" htmlFor="syrup">
                      {t.calc.syrupLabel}
                    </label>
                    <div className="sh-inline-inp">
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
                </div>
              </div>
            )}

            {activeDockView === "why" && (
              <div className="calc-dock-body">
                <div className="calc-pane-head">
                  <strong>{t.calc.partBatchLabel}</strong>
                </div>

                <div className="prop-bar" aria-hidden="true">
                  <span className="prop-seg halva" style={{ flex: 45 }}>
                    45%
                  </span>
                  <span className="prop-seg water" style={{ flex: 45 }}>
                    45%
                  </span>
                  <span className="prop-seg syrup" style={{ flex: 14 }}>
                    10%
                  </span>
                </div>

                <div className="prop-legend">
                  <div className="prop-leg-item">
                    <i className="prop-dot halva" />
                    <span>{t.calc.partHalva}</span>
                    <b>180 {g}</b>
                  </div>
                  <div className="prop-leg-item">
                    <i className="prop-dot water" />
                    <span>{t.calc.partWater}</span>
                    <b>180 {g}</b>
                    <small>{t.calc.noWriteOffNote}</small>
                  </div>
                  <div className="prop-leg-item">
                    <i className="prop-dot syrup" />
                    <span>{t.calc.whySyrupRow}</span>
                    <b>40 {g}</b>
                  </div>
                </div>

                <div className="why-formula-box">
                  {netVal !== null &&
                  prepsVal !== null &&
                  halvaOutVal !== null &&
                  syrupOutVal !== null &&
                  unitNum &&
                  halvaNum !== null &&
                  syrupNum !== null ? (
                    <>
                      <span className="why-fhead">
                        {t.calc.whyYourCalc(fmt(grossNum!))}
                      </span>
                      <div className="why-steps">
                        <div className="why-step">
                          <span className="why-num">1</span>
                          <span>
                            {t.calc.whyStepTare(fmt(grossNum!), fmt(tareNum))}
                            <b>
                              {fmt(netVal)} {g}
                            </b>
                            {t.calc.whyStepNetSuffix}
                          </span>
                        </div>
                        <div className="why-step">
                          <span className="why-num">2</span>
                          <span>
                            {t.calc.whyStepPreps(fmt(netVal), fmt(unitNum))}
                            <b>{fmt(prepsVal)}</b>
                          </span>
                        </div>
                        <div className="why-step">
                          <span className="why-num">3</span>
                          <span>
                            {t.calc.partHalva}: <b>{fmt(halvaOutVal)} {g}</b> ·{" "}
                            {t.calc.partSyrup}: <b>{fmt(syrupOutVal)} {g}</b>
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="why-fhead">{t.calc.whyExampleTitle}</span>
                      <div className="why-steps">
                        <div className="why-step">
                          <span className="why-num">1</span>
                          <span>{t.calc.whyExample1}</span>
                        </div>
                        <div className="why-step">
                          <span className="why-num">2</span>
                          <span>{t.calc.whyExample2}</span>
                        </div>
                        <div className="why-step">
                          <span className="why-num">3</span>
                          <span>{t.calc.whyExample3}</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </Collapse>
        </section>
      )}
    </>
  );
}
