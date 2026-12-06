"use client";

import { useEffect, useRef, useState } from "react";
import FlappyCup from "./FlappyCup";
import { useCloud } from "@/lib/cloud";
import { DayPeriod, getDayPeriod, getGreetingText } from "@/lib/greeting";
import { useI18n } from "@/lib/i18n";
import { localizeName } from "@/lib/nameI18n";
import { buzz } from "@/lib/utils";

const LETTERS = ["l", "i", "k", "e"];

function PeriodIcon({ period }: { period: DayPeriod }) {
  switch (period) {
    case "morning":
      return (
        <svg className="sub-period-ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v3M5.6 7.6l2.1 2.1M18.4 7.6l-2.1 2.1M4 16h16M7 16a5 5 0 0 1 10 0" />
        </svg>
      );
    case "day":
      return (
        <svg className="sub-period-ico" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </svg>
      );
    case "evening":
      return (
        <svg className="sub-period-ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 16h16M7 16a5 5 0 0 1 10 0M6 20h12M12 5v4" />
        </svg>
      );
    case "night":
      return (
        <svg className="sub-period-ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
        </svg>
      );
  }
}

export default function BrandHeader() {
  const { lang, setLang, t } = useI18n();
  const { authenticated, bundle, logout, syncCloud } = useCloud();
  const [intro, setIntro] = useState(true);
  const [gameOpen, setGameOpen] = useState(false);
  const [period, setPeriod] = useState<DayPeriod | null>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const hopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  useEffect(() => {
    setPeriod(getDayPeriod());
    const tick = setInterval(() => setPeriod(getDayPeriod()), 60000);
    const tmr = setTimeout(() => setIntro(false), 1100);
    return () => {
      clearInterval(tick);
      clearTimeout(tmr);
      if (hopTimer.current) clearTimeout(hopTimer.current);
      if (holdTimer.current) clearTimeout(holdTimer.current);
    };
  }, []);

  const triggerHop = () => {
    setIntro(false);
    const el = markRef.current;
    if (!el) return;
    el.classList.remove("intro", "hop");
    void el.offsetWidth;
    el.classList.add("hop");
    if (hopTimer.current) clearTimeout(hopTimer.current);
    hopTimer.current = setTimeout(() => {
      el.classList.remove("hop");
    }, 800);
  };

  const startHold = () => {
    longPressed.current = false;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      longPressed.current = true;
      buzz();
      setGameOpen(true);
    }, 550);
  };

  const cancelHold = () => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };

  const handleMarkClick = () => {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    triggerHop();
  };

  return (
    <>
      <header className="ios-topbar">
        <div className="ios-topbar-left">
          <div
            ref={markRef}
            className={`mark${intro ? " intro" : ""}`}
            role="img"
            aria-label="like"
            onClick={handleMarkClick}
            onPointerDown={startHold}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onPointerCancel={cancelHold}
            onContextMenu={(e) => e.preventDefault()}
          >
            {LETTERS.map((ch, idx) => (
              <span key={idx} style={{ "--i": idx } as React.CSSProperties}>
                {ch}
              </span>
            ))}
          </div>

          <div className="ios-greeting-row">
            {authenticated && bundle ? (
              <>
                <span className="sub-greet">
                  {period && <PeriodIcon period={period} />}
                  <span>
                    {period
                      ? getGreetingText(
                          period,
                          lang,
                          localizeName(bundle.barista.name, lang)
                        )
                      : localizeName(bundle.barista.name, lang)}
                  </span>
                </span>
                <button
                  type="button"
                  className="ios-pill-ghost"
                  onClick={() => {
                    buzz();
                    logout();
                  }}
                >
                  {lang === "ro" ? "Ieșire" : "Выйти"}
                </button>
              </>
            ) : period ? (
              <span className="sub-greet">
                <PeriodIcon period={period} />
                <span>{getGreetingText(period, lang)}</span>
              </span>
            ) : (
              <span className="sub-greet">{t.sub}</span>
            )}
          </div>
        </div>

        <div className="ios-topbar-right">
          <div className="ios-lang-seg" role="group" aria-label="Language">
            <span
              className="ios-lang-pill"
              aria-hidden="true"
              style={{
                transform:
                  lang === "ro" ? "translate3d(100%,0,0)" : "translate3d(0,0,0)",
              }}
            />
            <button
              type="button"
              aria-pressed={lang === "ru"}
              onClick={() => {
                if (lang !== "ru") {
                  buzz();
                  setLang("ru");
                  syncCloud({ action: "updateProfile", lang: "ru" });
                }
              }}
            >
              RU
            </button>
            <button
              type="button"
              aria-pressed={lang === "ro"}
              onClick={() => {
                if (lang !== "ro") {
                  buzz();
                  setLang("ro");
                  syncCloud({ action: "updateProfile", lang: "ro" });
                }
              }}
            >
              RO
            </button>
          </div>
        </div>
      </header>

      <FlappyCup open={gameOpen} onClose={() => setGameOpen(false)} />
    </>
  );
}
