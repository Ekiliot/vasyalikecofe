"use client";

import { useEffect, useRef, useState } from "react";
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

const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "мая",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

function formatTs(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}, ${hh}:${mm}`;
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
      noteText = "Вес меньше тары — проверьте число.";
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
        noteText = `Чистый вес не кратен ${fmt(unitNum)} г — расчёт пропорциональный. Целых заготовок: ${Math.floor(preps)}.`;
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

  return (
    <>
      <section className="lcd">
        <label htmlFor="gross">Вес бутылки с заготовкой</label>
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
          <span>г</span>
        </div>
      </section>

      <section className="stats">
        <div className="stat" ref={netRef}>
          <span className="k">Чистый вес</span>
          <span className="v">
            {netStr !== null ? (
              <>
                {netStr} <small>г</small>
              </>
            ) : (
              "—"
            )}
          </span>
        </div>
        <div className="stat" ref={prepsRef}>
          <span className="k">Заготовок</span>
          <span className="v">{prepsStr ?? "—"}</span>
        </div>
      </section>

      <section className="out">
        <div className="tile halva" ref={halvaRef}>
          <span className="k">Списать халву</span>
          <span className="v">
            {halvaOutStr !== null ? (
              <>
                {halvaOutStr} <small>г</small>
              </>
            ) : (
              "—"
            )}
          </span>
        </div>
        <div className="tile syrup" ref={syrupRef}>
          <span className="k">Списать сироп</span>
          <span className="v">
            {syrupOutStr !== null ? (
              <>
                {syrupOutStr} <small>г</small>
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
        {savedToast ? "✓ Списано" : "Списано"}
      </button>

      {noteText && (
        <p className={`note${noteWarn ? " warn" : ""}`}>{noteText}</p>
      )}

      <section className="card">
        <details>
          <summary>
            <span className="t">История списаний</span>
            <span className="sum">
              {todayStats.count > 0
                ? `Сегодня: ${fmt(todayStats.halva)} г халвы · ${fmt(todayStats.syrup)} г сиропа`
                : history.length > 0
                  ? `Всего записей: ${history.length}`
                  : "Пока нет записей"}
            </span>
          </summary>

          {history.length > 0 ? (
            <>
              <ul className="hist-list">
                {history.map((item) => (
                  <li key={item.id} className="hist-item">
                    <div className="hist-info">
                      <span className="hist-main">
                        <b>{fmt(item.halva)} г</b> халвы ·{" "}
                        <b>{fmt(item.syrup)} г</b> сиропа
                      </span>
                      <span className="hist-meta">
                        {formatTs(item.ts)} · {fmt(item.net)} г ({fmt(item.preps)}{" "}
                        заг.)
                      </span>
                    </div>
                    <button
                      type="button"
                      className="chip del"
                      aria-label="Удалить запись"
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
                Очистить историю
              </button>
            </>
          ) : (
            <p className="how">
              После взвешивания нажми «Списано» — запись сохранится здесь.
            </p>
          )}
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <span className="t">Нормы и тара</span>
            <span className="sum">
              Тара {norms.tare} г. На заготовку: {norms.halva} г халвы и{" "}
              {norms.syrup} г сиропа.
            </span>
          </summary>
          <div className="set">
            <label htmlFor="tare">Тара бутылки</label>
            <div className="f">
              <input
                id="tare"
                type="text"
                inputMode="decimal"
                value={norms.tare}
                onChange={(e) => updateNorm("tare", e.target.value)}
              />
              <span>г</span>
            </div>

            <label htmlFor="unit">Вес одной заготовки</label>
            <div className="f">
              <input
                id="unit"
                type="text"
                inputMode="decimal"
                value={norms.unit}
                onChange={(e) => updateNorm("unit", e.target.value)}
              />
              <span>г</span>
            </div>

            <label htmlFor="halva">Халвы на 1 заготовку</label>
            <div className="f">
              <input
                id="halva"
                type="text"
                inputMode="decimal"
                value={norms.halva}
                onChange={(e) => updateNorm("halva", e.target.value)}
              />
              <span>г</span>
            </div>

            <label htmlFor="syrup">Сиропа на 1 заготовку</label>
            <div className="f">
              <input
                id="syrup"
                type="text"
                inputMode="decimal"
                value={norms.syrup}
                onChange={(e) => updateNorm("syrup", e.target.value)}
              />
              <span>г</span>
            </div>
          </div>
          <button className="btn" type="button" onClick={handleReset}>
            Вернуть стандартные нормы
          </button>
        </details>
      </section>

      <section className="card">
        <details>
          <summary>
            <span className="t">Почему такой вес?</span>
            <span className="sum">
              {netVal !== null && prepsVal !== null
                ? `Разбор для ${fmt(grossNum!)} г (${fmt(netVal)} г чистого веса)`
                : "Пример на стандартной партии 400 г"}
            </span>
          </summary>

          <p className="how" style={{ marginTop: 12 }}>
            <b>Стандартная партия (400 г = 4 заготовки по 100 г):</b>
          </p>
          <ul className="ing">
            <li>
              <span>Халва (45%)</span>
              <b>180 г</b>
            </li>
            <li>
              <span>Вода (45%, не списывается)</span>
              <b>180 г</b>
            </li>
            <li>
              <span>Сироп «Солёная карамель» (10%)</span>
              <b>40 г</b>
            </li>
          </ul>
          <p className="how">
            Делим 400 г на 4 заготовки по 100 г → в каждой заготовке{" "}
            <b>45 г халвы</b> и <b>10 г сиропа</b> (остальные 45 г — вода).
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
                Ваш расчёт для {fmt(grossNum!)} г:
              </p>
              <ol className="steps">
                <li>
                  Убираем тару бутылки: {fmt(grossNum!)} − {fmt(tareNum)} ={" "}
                  <b>{fmt(netVal)} г</b> чистой заготовки.
                </li>
                <li>
                  Считаем заготовки: {fmt(netVal)} ÷ {fmt(unitNum)} ={" "}
                  <b>{fmt(prepsVal)}</b>.
                </li>
                <li>
                  Халва: {fmt(prepsVal)} × {fmt(halvaNum)} г ={" "}
                  <b>{fmt(halvaOutVal)} г</b>.
                </li>
                <li>
                  Сироп: {fmt(prepsVal)} × {fmt(syrupNum)} г ={" "}
                  <b>{fmt(syrupOutVal)} г</b>.
                </li>
                {netVal - halvaOutVal - syrupOutVal > 0.05 && (
                  <li>
                    Остальные{" "}
                    <b>{fmt(netVal - halvaOutVal - syrupOutVal)} г</b> — вода,
                    она не списывается.
                  </li>
                )}
              </ol>
            </div>
          ) : (
            <div className="explain">
              <p className="explain-title">
                Например, для полной партии 400 г (450 г с бутылкой):
              </p>
              <ol className="steps">
                <li>
                  Убираем тару: 450 − 50 = <b>400 г</b> чистой заготовки.
                </li>
                <li>
                  Считаем заготовки: 400 ÷ 100 = <b>4</b> заготовки.
                </li>
                <li>
                  Халва: 4 × 45 г = <b>180 г</b>, сироп: 4 × 10 г ={" "}
                  <b>40 г</b>, а 180 г воды не списываются.
                </li>
              </ol>
            </div>
          )}
        </details>
      </section>
    </>
  );
}
