"use client";

import { useEffect, useState } from "react";
import LocationPicker from "./LocationPicker";
import { buzz, money, ymd } from "@/lib/utils";

interface DayData {
  w: boolean;
  p: number;
  t?: "n" | "s";
  loc?: string;
  k: number[];
}

interface ShiftsState {
  pct: number;
  rn: number;
  rs: number;
  tax: number;
  taxOn: boolean;
  days: Record<string, DayData>;
}

const DEFAULT_STATE: ShiftsState = {
  pct: 5,
  rn: 500,
  rs: 700,
  tax: 1600,
  taxOn: false,
  days: {},
};

const MN = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

const MG = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

const WD_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const WD_MINI = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

const EMPTY_DAY: DayData = { w: false, p: 2, k: [] };

function sumD(d: DayData): number {
  return d.k.reduce((a, b) => a + b, 0);
}

function pluralShifts(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} смена`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${n} смены`;
  }
  return `${n} смен`;
}

export default function ShiftsTab() {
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

  const getD = (k: string): DayData => state.days[k] || EMPTY_DAY;
  const shareD = (d: DayData): number =>
    d.w ? (sumD(d) * state.pct) / 100 / d.p : 0;
  const rateD = (d: DayData): number =>
    d.w ? (d.t === "s" ? state.rs : state.rn) : 0;

  const updateDay = (key: string, updater: (d: DayData) => DayData | null) => {
    setState((prev) => {
      const existing = prev.days[key]
        ? { ...prev.days[key], k: [...prev.days[key].k] }
        : { w: false, p: 2, k: [] };
      const next = updater(existing);
      const nextDays = { ...prev.days };
      if (next === null) {
        delete nextDays[key];
      } else {
        nextDays[key] = next;
      }
      return { ...prev, days: nextDays };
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

  const handleAddKassa = () => {
    buzz();
    const v = parseFloat(kassaInput.replace(",", "."));
    if (!(v > 0) || !sel) return;
    updateDay(sel, (d) => ({ ...d, w: true, k: [...d.k, v] }));
    setKassaInput("");
  };

  const prevMonth = () => {
    const d = new Date(curYear, curMonth - 1, 1);
    setCurYear(d.getFullYear());
    setCurMonth(d.getMonth());
  };

  const nextMonth = () => {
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
    }
    calendarDays.push({ dayNum: i, key: k, d });
  }

  const locSummary = Object.entries(locCounts).sort((a, b) => b[1] - a[1]);

  const inc = tr + tp;
  const tax = state.taxOn && cnt ? state.tax : 0;

  const selectedDay = sel ? getD(sel) : EMPTY_DAY;
  let selHeading = "";
  if (sel) {
    const [y, m, dd] = sel.split("-").map(Number);
    const wd = WD_MINI[new Date(y, m - 1, dd).getDay()];
    selHeading = `${dd} ${MG[m - 1]}, ${wd}`;
  }

  const dayRate = rateD(selectedDay);
  const dayShare = shareD(selectedDay);

  return (
    <>
      <section className="card" style={{ marginTop: 0 }}>
        <div className="mhead">
          <button
            className="nav"
            type="button"
            aria-label="Предыдущий месяц"
            onClick={prevMonth}
          >
            ‹
          </button>
          <strong>
            {MN[curMonth]} {curYear}
          </strong>
          <button
            className="nav"
            type="button"
            aria-label="Следующий месяц"
            onClick={nextMonth}
          >
            ›
          </button>
        </div>

        <div className="tot big">
          <div>
            <span>{tax ? "На руки" : "Доход за месяц"}</span>
            <b>{money(Math.max(0, inc - tax))}</b>
          </div>
          <p className="tot-meta">
            {pluralShifts(cnt)}
            {sen ? ` (ст. ${sen})` : ""} · Касса {money(tk)}
          </p>
        </div>

        <details style={{ marginTop: 12 }}>
          <summary>
            <span className="t">Детали и ставки</span>
            <span className="sum">
              Ставки {money(tr)} · {state.pct}% — {money(tp)}
              {tax ? ` · Налог −${money(tax)}` : ""}
            </span>
          </summary>

          <div className="msum">
            <div>
              <span className="k">Ставки за смены</span>
              <span className="v">{money(tr)}</span>
            </div>
            <div>
              <span className="k">Процент от кассы</span>
              <span className="v">{money(tp)}</span>
            </div>
            <div hidden={!tax}>
              <span className="k">Налоги</span>
              <span className="v">−{money(tax)}</span>
            </div>
            {locSummary.length > 0 && (
              <div className="msum-locs">
                <span className="k">Точки</span>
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
            Вычитать налоги
          </button>

          <div className="set">
            <label htmlFor="rn">Обычная смена</label>
            <div className="f">
              <input
                id="rn"
                type="text"
                inputMode="decimal"
                value={inputs.rn}
                onChange={(e) => handleSettingChange("rn", e.target.value)}
              />
              <span style={{ width: 30 }}>лей</span>
            </div>

            <label htmlFor="rs">Старший</label>
            <div className="f">
              <input
                id="rs"
                type="text"
                inputMode="decimal"
                value={inputs.rs}
                onChange={(e) => handleSettingChange("rs", e.target.value)}
              />
              <span style={{ width: 30 }}>лей</span>
            </div>

            <label htmlFor="pct">Процент от кассы</label>
            <div className="f">
              <input
                id="pct"
                type="text"
                inputMode="decimal"
                value={inputs.pct}
                onChange={(e) => handleSettingChange("pct", e.target.value)}
              />
              <span style={{ width: 30 }}>%</span>
            </div>

            <label htmlFor="tax">Налоги за месяц</label>
            <div className="f">
              <input
                id="tax"
                type="text"
                inputMode="decimal"
                value={inputs.tax}
                onChange={(e) => handleSettingChange("tax", e.target.value)}
              />
              <span style={{ width: 30 }}>лей</span>
            </div>
          </div>
        </details>
      </section>

      <section className="card">
        <div className="cal">
          {WD_SHORT.map((w) => (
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
                updateDay(sel, (d) => ({ ...d, w: !d.w }));
              }}
            >
              {selectedDay.w ? "На смене" : "Выходной"}
            </button>
          </div>

          <div className="add">
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              placeholder="Касса, лей"
              aria-label="Сумма кассы"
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
              aria-label="Добавить кассу"
              onClick={handleAddKassa}
            >
              +
            </button>
          </div>

          {selectedDay.k.length > 0 && (
            <ul className="kl">
              {selectedDay.k.map((v, i) => (
                <li key={i}>
                  <span>{money(v)}</span>
                  <button
                    className="chip del"
                    type="button"
                    aria-label="Удалить"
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
                  <span className="lbl-inline">Точка</span>
                  <LocationPicker
                    value={selectedDay.loc}
                    onChange={(loc) =>
                      updateDay(sel, (d) => ({
                        ...d,
                        loc,
                      }))
                    }
                  />
                </div>

                <div className="seg">
                  <button
                    className="chip"
                    type="button"
                    aria-pressed={selectedDay.t !== "s"}
                    onClick={() => {
                      buzz();
                      updateDay(sel, (d) => ({ ...d, t: "n" }));
                    }}
                  >
                    Обычная
                  </button>
                  <button
                    className="chip"
                    type="button"
                    aria-pressed={selectedDay.t === "s"}
                    onClick={() => {
                      buzz();
                      updateDay(sel, (d) => ({ ...d, t: "s" }));
                    }}
                  >
                    Старший
                  </button>
                </div>

                <div className="seg-inline">
                  <span className="lbl-inline">Людей</span>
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
              </div>

              <div className="tot">
                <div>
                  <span>За смену</span>
                  <b>{money(dayRate + dayShare)}</b>
                </div>
                <p className="tot-meta">
                  Ставка {money(dayRate)} + {state.pct}% на {selectedDay.p} —{" "}
                  {money(dayShare)}
                </p>
              </div>
            </>
          )}

          {(selectedDay.w || selectedDay.k.length > 0) && (
            <button
              className="chip wide ghost"
              type="button"
              onClick={() => {
                buzz();
                updateDay(sel, () => null);
              }}
            >
              Очистить день
            </button>
          )}
        </section>
      )}
    </>
  );
}
