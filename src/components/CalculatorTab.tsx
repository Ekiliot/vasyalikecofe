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
type SheetPanel = "history" | "norms" | "why" | null;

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

export default function CalculatorTab() {
  const { lang, t } = useI18n();
  const isRo = lang === "ro";
  const { bundle, configured, authenticated, syncCloud } = useCloud();

  const [mode, setMode] = useState<CalcMode>("writeoff");
  const [mixBasis, setMixBasis] = useState<MixBasis>("halva");
  const [mixInput, setMixInput] = useState("180");
  const [openPanel, setOpenPanel] = useState<SheetPanel>(null);
  const [lastPanel, setLastPanel] =
    useState<Exclude<SheetPanel, null>>("history");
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

  const updateNorm = (key: keyof Norms, value: string) => {
    setNorms((prev) => ({ ...prev, [key]: value }));
  };

  const handleReset = () => {
    buzz();
    setNorms(DEFAULTS);
  };

  const toggleMixBasis = () => {
    buzz();
    const next: MixBasis = mixBasis === "halva" ? "total" : "halva";
    setMixBasis(next);
    setMixInput(next === "halva" ? "180" : "400");
  };

  const togglePanel = (p: Exclude<SheetPanel, null>) => {
    buzz();
    if (openPanel === p) {
      setOpenPanel(null);
    } else {
      setLastPanel(p);
      setOpenPanel(p);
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
      ? ["90", "180", "270", "360"]
      : ["200", "400", "600", "800"];

  const activePanelView = openPanel ?? lastPanel;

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
          {/* Ultra-Clean Centered Apple Cash-style Single Card */}
          <section className="card wo-hero-card">
            <label htmlFor="gross" className="wo-hero-lbl">
              {t.calc.grossLabel}
            </label>

            <div className="wo-big-input">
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
              <span className="wo-big-unit">{g}</span>
              {gross && (
                <button
                  type="button"
                  className="wo-big-clr"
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

            <div className="wo-result-strip">
              <div className="wo-res-col">
                <span className="wo-res-lbl">
                  <i className="ios-metric-dot halva" />
                  {t.calc.partHalva}
                </span>
                <b className="wo-res-val">
                  {halvaOutVal !== null ? `${fmt(halvaOutVal)} ${g}` : "—"}
                </b>
              </div>

              <span className="wo-res-div" aria-hidden="true" />

              <div className="wo-res-col">
                <span className="wo-res-lbl">
                  <i className="ios-metric-dot syrup" />
                  {t.calc.partSyrup}
                </span>
                <b className="wo-res-val">
                  {syrupOutVal !== null ? `${fmt(syrupOutVal)} ${g}` : "—"}
                </b>
              </div>
            </div>

            <p className={`wo-meta-line${noteWarn ? " warn" : ""}`}>
              {noteWarn
                ? noteText
                : netVal !== null && prepsVal !== null
                  ? `${t.calc.net}: ${fmt(netVal)} ${g} · ${fmt(prepsVal)} ${t.calc.prepsShort}`
                  : isRo
                    ? `Tară ${norms.tare} ${g} · 1 prep. = ${norms.unit} ${g}`
                    : `Тара ${norms.tare} ${g} · 1 заготовка = ${norms.unit} ${g}`}
            </p>

            <button
              type="button"
              className={`wo-pill-cta${savedToast ? " saved" : ""}`}
              disabled={!canWriteOff && !savedToast}
              onClick={handleWriteOff}
            >
              {savedToast ? t.calc.writtenOff : t.calc.writeOff}
            </button>
          </section>

          {todayStats.count > 0 && (
            <button
              type="button"
              className="wo-today-strip"
              onClick={() => togglePanel("history")}
            >
              <span>{t.calc.todayLabel}</span>
              <b>
                {fmt(todayStats.halva)} {g} · {fmt(todayStats.syrup)} {g}
              </b>
            </button>
          )}
        </div>
      ) : (
        <div className="subpanel-fade">
          {/* Ultra-Clean Centered Mix Card */}
          <section className="card wo-hero-card">
            <div className="wo-mix-head">
              <label htmlFor="mix-inp" className="wo-hero-lbl">
                {mixBasis === "halva"
                  ? t.calc.mixHalvaInputLabel
                  : t.calc.mixTotalInputLabel}
              </label>
              <button
                type="button"
                className="wo-swap-pill"
                onClick={toggleMixBasis}
              >
                ⇄ {mixBasis === "halva" ? t.calc.mixByTotal : t.calc.mixByHalva}
              </button>
            </div>

            <div className="wo-big-input">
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
              <span className="wo-big-unit">{g}</span>
            </div>

            <div className="wo-preset-row">
              {mixPresets.map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`wo-preset-pill${mixInput === val ? " active" : ""}`}
                  onClick={() => {
                    buzz();
                    setMixInput(val);
                  }}
                >
                  {val} {g}
                </button>
              ))}
            </div>

            <div className="wo-result-strip three">
              <div className="wo-res-col">
                <span className="wo-res-lbl">
                  <i className="ios-metric-dot halva" />
                  {t.calc.partHalva}
                </span>
                <b className="wo-res-val sm">
                  {mixHalvaVal !== null ? `${fmt(mixHalvaVal)}` : "—"}
                </b>
              </div>

              <span className="wo-res-div" aria-hidden="true" />

              <div className="wo-res-col">
                <span className="wo-res-lbl">
                  <i className="ios-metric-dot water" />
                  {t.calc.partWater}
                </span>
                <b className="wo-res-val sm">
                  {mixWaterVal !== null ? `${fmt(mixWaterVal)}` : "—"}
                </b>
              </div>

              <span className="wo-res-div" aria-hidden="true" />

              <div className="wo-res-col">
                <span className="wo-res-lbl">
                  <i className="ios-metric-dot syrup" />
                  {t.calc.partSyrup}
                </span>
                <b className="wo-res-val sm">
                  {mixSyrupVal !== null ? `${fmt(mixSyrupVal)}` : "—"}
                </b>
              </div>
            </div>

            {mixHalvaVal !== null &&
              mixWaterVal !== null &&
              mixTotalVal !== null &&
              mixPrepsVal !== null && (
                <p className="wo-meta-line">
                  {isRo ? "Pe cântar" : "На весах"}:{" "}
                  <b>
                    {fmt(mixHalvaVal)} → {fmt(mixHalvaVal + mixWaterVal)} →{" "}
                    {fmt(mixTotalVal)} {g}
                  </b>{" "}
                  ({fmt(mixPrepsVal)} {t.calc.prepsShort})
                </p>
              )}
          </section>
        </div>
      )}

      {/* Minimal Pill Row for History / Norms / Formula */}
      {mode !== "general" && (
        <>
          <div className="wo-util-pills">
            <button
              type="button"
              className={`wo-util-pill${openPanel === "history" ? " active" : ""}`}
              onClick={() => togglePanel("history")}
            >
              {t.calc.tabHistory}
              {history.length > 0 && <span>{history.length}</span>}
            </button>
            <button
              type="button"
              className={`wo-util-pill${openPanel === "norms" ? " active" : ""}`}
              onClick={() => togglePanel("norms")}
            >
              {t.calc.tabNorms}
            </button>
            <button
              type="button"
              className={`wo-util-pill${openPanel === "why" ? " active" : ""}`}
              onClick={() => togglePanel("why")}
            >
              {t.calc.tabWhy}
            </button>
          </div>

          <Collapse open={openPanel !== null}>
            <section className="card wo-util-card">
              {activePanelView === "history" && (
                <>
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
                    <div className="wo-hist-list">
                      {history.map((item) => (
                        <div key={item.id} className="wo-hist-row">
                          <div className="wo-hist-info">
                            <b>
                              {fmt(item.halva)} {g} {t.calc.halvaOf} ·{" "}
                              {fmt(item.syrup)} {g} {t.calc.syrupOf}
                            </b>
                            <small>
                              {formatTs(item.ts)} · {fmt(item.net)} {g}
                            </small>
                          </div>
                          <div className="wo-hist-panel">
                            <button
                              type="button"
                              className="wo-hist-act danger"
                              aria-label={t.shifts.deleteAria}
                              onClick={() => handleDeleteEntry(item.id)}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="how">{t.calc.historyEmptyHint}</p>
                  )}
                </>
              )}

              {activePanelView === "norms" && (
                <>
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

                  <div className="sh-group" style={{ marginTop: 9 }}>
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
                </>
              )}

              {activePanelView === "why" && (
                <>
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
                </>
              )}
            </section>
          </Collapse>
        </>
      )}
    </>
  );
}
