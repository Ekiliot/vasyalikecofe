"use client";

import { useEffect, useRef, useState } from "react";
import FlappyCup from "./FlappyCup";
import { useCloud } from "@/lib/cloud";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

const LETTERS = ["l", "i", "k", "e"];

export default function BrandHeader() {
  const { lang, setLang, t } = useI18n();
  const { authenticated, bundle, logout, syncCloud } = useCloud();
  const [intro, setIntro] = useState(true);
  const [liked, setLiked] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const markRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLButtonElement>(null);
  const hopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  useEffect(() => {
    const tmr = setTimeout(() => setIntro(false), 1100);
    return () => {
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

  const handleThumbClick = () => {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    setLiked((prev) => !prev);
    const el = thumbRef.current;
    if (el) {
      el.classList.remove("thump");
      void el.offsetWidth;
      el.classList.add("thump");
    }
    buzz();
    triggerHop();
  };

  return (
    <>
      <header className="brand">
        <div>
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
          <p className="sub">
            {authenticated && bundle ? (
              <span className="sub-user">
                <span>{bundle.barista.name}</span>
                <button
                  type="button"
                  className="sub-logout"
                  onClick={() => {
                    buzz();
                    logout();
                  }}
                >
                  {lang === "ro" ? "Ieșire" : "Выйти"}
                </button>
              </span>
            ) : (
              t.sub
            )}
          </p>
        </div>
        <div className="brand-right">
          <div className="lang-sw" role="group" aria-label="Language">
            <button
              type="button"
              aria-pressed={lang === "ru"}
              onClick={() => {
                buzz();
                setLang("ru");
                syncCloud({ action: "updateProfile", lang: "ru" });
              }}
            >
              RU
            </button>
            <button
              type="button"
              aria-pressed={lang === "ro"}
              onClick={() => {
                buzz();
                setLang("ro");
                syncCloud({ action: "updateProfile", lang: "ro" });
              }}
            >
              RO
            </button>
          </div>
          <button
            ref={thumbRef}
            className="thumb"
            type="button"
            aria-pressed={liked}
            aria-label={t.likeAria}
            onClick={handleThumbClick}
            onPointerDown={startHold}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onPointerCancel={cancelHold}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z" />
            </svg>
          </button>
        </div>
      </header>

      <FlappyCup open={gameOpen} onClose={() => setGameOpen(false)} />
    </>
  );
}
