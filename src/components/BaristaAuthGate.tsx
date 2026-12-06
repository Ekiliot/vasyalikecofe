"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useCloud } from "@/lib/cloud";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const LETTERS = ["l", "i", "k", "e"];

export default function BaristaAuthGate() {
  const { lang, setLang } = useI18n();
  const { setBundleFromAuth } = useCloud();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pressedKey, setPressedKey] = useState<string | null>(null);

  const isRo = lang === "ro";

  const triggerShake = useCallback((msg: string) => {
    setError(msg);
    setShake(false);
    requestAnimationFrame(() => setShake(true));
    setTimeout(() => setShake(false), 450);
  }, []);

  const flashKey = (k: string) => {
    setPressedKey(k);
    setTimeout(() => setPressedKey((cur) => (cur === k ? null : cur)), 140);
  };

  const handleDigit = useCallback(
    (d: string) => {
      if (busy || success || pin.length >= 6) return;
      buzz();
      flashKey(d);
      setError("");
      setPin((prev) => prev + d);
    },
    [busy, success, pin.length]
  );

  const handleBackspace = useCallback(() => {
    if (busy || success || pin.length === 0) return;
    buzz();
    flashKey("back");
    setError("");
    setPin((prev) => prev.slice(0, -1));
  }, [busy, success, pin.length]);

  const handleSubmit = useCallback(async () => {
    if (busy || success) return;
    if (pin.length < 4 || pin.length > 6) {
      triggerShake(
        isRo
          ? "PIN-ul trebuie să aibă 4–6 cifre"
          : "PIN должен быть от 4 до 6 цифр"
      );
      return;
    }
    if (mode === "register" && name.trim().length < 2) {
      triggerShake(isRo ? "Introdu numele tău" : "Введи своё имя");
      return;
    }

    setBusy(true);
    setError("");
    flashKey("ok");
    buzz();

    try {
      const res = await fetch("/api/barista/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "register"
            ? { mode: "register", name: name.trim(), pin }
            : { mode: "login", pin }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error === "wrong_pin") {
          setPin("");
          triggerShake(isRo ? "PIN incorect" : "Неверный PIN-код");
        } else if (data.error === "pin_taken") {
          setPin("");
          triggerShake(
            isRo
              ? "Acest PIN este deja ocupat, alege altul"
              : "Этот PIN уже занят, придумай другой"
          );
        } else if (data.error === "rate_limited") {
          triggerShake(
            isRo
              ? `Prea multe încercări. Așteaptă ${data.retryAfterSec || 30}s`
              : `Слишком много попыток. Подожди ${data.retryAfterSec || 30} сек`
          );
        } else {
          triggerShake(isRo ? "Eroare de conectare" : "Ошибка входа");
        }
        setBusy(false);
        return;
      }

      if (data.authenticated && data.barista) {
        setSuccess(true);
        buzz();
        setTimeout(() => {
          setBundleFromAuth({
            barista: data.barista,
            shiftsState: data.shiftsState,
            writeOffs: data.writeOffs || [],
            transfers: data.transfers || [],
          });
        }, 360);
      }
    } catch {
      triggerShake(isRo ? "Fără conexiune" : "Нет связи с сервером");
      setBusy(false);
    }
  }, [busy, success, pin, mode, name, isRo, triggerShake, setBundleFromAuth]);

  // Support physical keyboard input on desktop (when not typing in the Name field)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === "INPUT") {
        if (e.key === "Enter" && pin.length >= 4) {
          e.preventDefault();
          void handleSubmit();
        }
        return;
      }
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Enter" && pin.length >= 4) {
        e.preventDefault();
        void handleSubmit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleDigit, handleBackspace, handleSubmit, pin.length]);

  const canSubmit = pin.length >= 4 && !busy && !success;

  return (
    <main className={`pin-screen${success ? " pin-out" : ""}`}>
      <div className="pin-top">
        <div className="pin-top-glow" aria-hidden="true" />
        <div className="pin-brand-left">
          <div className="pin-logo mark intro" aria-label="like">
            {LETTERS.map((ch, idx) => (
              <span key={idx} style={{ "--i": idx } as React.CSSProperties}>
                {ch}
              </span>
            ))}
          </div>
          <p className="pin-sub">
            {isRo ? "Acces rapid barista" : "Быстрый вход баристы"}
          </p>
        </div>

        <div className="lang-sw pin-lang" role="group" aria-label="Language">
          <button
            type="button"
            aria-pressed={lang === "ru"}
            onClick={() => {
              buzz();
              setLang("ru");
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
            }}
          >
            RO
          </button>
        </div>
      </div>

      <section className={`card pin-card${success ? " success" : ""}`}>
        <div className="pin-mode-bar" role="tablist">
          <span
            className="pin-mode-pill"
            aria-hidden="true"
            style={{
              transform:
                mode === "register" ? "translateX(100%)" : "translateX(0%)",
            }}
          />
          <button
            type="button"
            role="tab"
            className="pin-mode-btn"
            aria-selected={mode === "login"}
            onClick={() => {
              buzz();
              setMode("login");
              setPin("");
              setError("");
            }}
          >
            {isRo ? "Intrare PIN" : "Вход по PIN"}
          </button>
          <button
            type="button"
            role="tab"
            className="pin-mode-btn"
            aria-selected={mode === "register"}
            onClick={() => {
              buzz();
              setMode("register");
              setPin("");
              setError("");
            }}
          >
            {isRo ? "Barista nou" : "Новый бариста"}
          </button>
        </div>

        <p className="pin-title">
          {success
            ? isRo
              ? "Bine ai venit!"
              : "Добро пожаловать!"
            : mode === "login"
              ? isRo
                ? "Introdu PIN-ul tău (4–6 cifre)"
                : "Введи свой PIN-код (4–6 цифр)"
              : isRo
                ? "Nume + PIN unic (4–6 cifre)"
                : "Имя + уникальный PIN (4–6 цифр)"}
        </p>

        {mode === "register" && (
          <div className="pin-name-wrap">
            <input
              type="text"
              className="pin-name-inp"
              maxLength={40}
              placeholder={
                isRo ? "Numele tău (ex. Vasia)" : "Твоё имя (напр. Вася)"
              }
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
            />
          </div>
        )}

        <div
          className={`pin-dots${shake ? " shake" : ""}${
            success ? " ok" : ""
          }`}
          aria-label="PIN"
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const isFilled = idx < pin.length;
            const isNext = idx === pin.length && !success;
            return (
              <span
                key={idx}
                className={`pin-dot${isFilled ? " filled" : ""}${
                  isNext ? " next" : ""
                }${idx >= 4 ? " opt" : ""}`}
              />
            );
          })}
        </div>

        <p className={`pin-err${error ? " show" : ""}`}>
          {error || "\u00A0"}
        </p>

        <div className="pin-pad">
          {KEYS.map((k, idx) => (
            <button
              key={k}
              type="button"
              className={`pin-key${pressedKey === k ? " tap" : ""}`}
              style={{ "--k": idx } as React.CSSProperties}
              disabled={busy || success}
              onClick={() => handleDigit(k)}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            className={`pin-key fn${pressedKey === "back" ? " tap" : ""}`}
            style={{ "--k": 9 } as React.CSSProperties}
            disabled={busy || success || pin.length === 0}
            aria-label="Backspace"
            onClick={handleBackspace}
          >
            ⌫
          </button>
          <button
            type="button"
            className={`pin-key${pressedKey === "0" ? " tap" : ""}`}
            style={{ "--k": 10 } as React.CSSProperties}
            disabled={busy || success}
            onClick={() => handleDigit("0")}
          >
            0
          </button>
          <button
            type="button"
            className={`pin-key ok${canSubmit ? " ready" : ""}${
              success ? " done" : ""
            }${pressedKey === "ok" ? " tap" : ""}`}
            style={{ "--k": 11 } as React.CSSProperties}
            disabled={!canSubmit}
            aria-label={isRo ? "Intră" : "Войти"}
            onClick={handleSubmit}
          >
            {busy && !success ? (
              <span className="pin-spin" aria-hidden="true" />
            ) : (
              "✓"
            )}
          </button>
        </div>
      </section>

      <Link href="/admin/login" className="pin-admin-link">
        <span>{isRo ? "Intrare manager" : "Вход для менеджера"}</span>
        <span aria-hidden="true">›</span>
      </Link>
    </main>
  );
}
