"use client";

import { useState } from "react";
import Link from "next/link";
import { useCloud } from "@/lib/cloud";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export default function BaristaAuthGate() {
  const { lang, setLang } = useI18n();
  const { setBundleFromAuth } = useCloud();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  const isRo = lang === "ro";

  const triggerShake = (msg: string) => {
    setError(msg);
    setShake(false);
    requestAnimationFrame(() => setShake(true));
    setTimeout(() => setShake(false), 450);
  };

  const handleDigit = (d: string) => {
    if (busy || pin.length >= 6) return;
    buzz();
    setError("");
    setPin((prev) => prev + d);
  };

  const handleBackspace = () => {
    if (busy || pin.length === 0) return;
    buzz();
    setError("");
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async () => {
    if (busy) return;
    if (pin.length < 4 || pin.length > 6) {
      triggerShake(
        isRo ? "PIN-ul trebuie să aibă 4–6 cifre" : "PIN должен быть от 4 до 6 цифр"
      );
      return;
    }
    if (mode === "register" && name.trim().length < 2) {
      triggerShake(isRo ? "Introdu numele tău" : "Введи своё имя");
      return;
    }

    setBusy(true);
    setError("");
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
        return;
      }

      if (data.authenticated && data.barista) {
        setBundleFromAuth({
          barista: data.barista,
          shiftsState: data.shiftsState,
          writeOffs: data.writeOffs || [],
          transfers: data.transfers || [],
        });
      }
    } catch {
      triggerShake(isRo ? "Fără conexiune" : "Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="pin-screen">
      <div className="pin-top">
        <div className="pin-logo">like</div>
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

      <section className="card pin-card">
        <div className="pin-mode-sw" role="tablist">
          <button
            type="button"
            role="tab"
            className="sh-subtab"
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
            className="sh-subtab"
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
          {mode === "login"
            ? isRo
              ? "Introdu PIN-ul tău (4–6 cifre)"
              : "Введи свой PIN-код (4–6 цифр)"
            : isRo
              ? "Creează cont cu PIN unic"
              : "Создай аккаунт с уникальным PIN"}
        </p>

        {mode === "register" && (
          <input
            type="text"
            className="pin-name-inp"
            maxLength={40}
            placeholder={isRo ? "Numele tău (ex. Vasia)" : "Твоё имя (напр. Вася)"}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
        )}

        <div className={`pin-dots${shake ? " shake" : ""}`} aria-label="PIN">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <span
              key={idx}
              className={`pin-dot${idx < pin.length ? " filled" : ""}${
                idx >= 4 ? " opt" : ""
              }`}
            />
          ))}
        </div>

        <p className="pin-err">{error || "\u00A0"}</p>

        <div className="pin-pad">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              className="pin-key"
              disabled={busy}
              onClick={() => handleDigit(k)}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            className="pin-key fn"
            disabled={busy || pin.length === 0}
            aria-label="Backspace"
            onClick={handleBackspace}
          >
            ⌫
          </button>
          <button
            type="button"
            className="pin-key"
            disabled={busy}
            onClick={() => handleDigit("0")}
          >
            0
          </button>
          <button
            type="button"
            className="pin-key ok"
            disabled={busy || pin.length < 4}
            aria-label={isRo ? "Intră" : "Войти"}
            onClick={handleSubmit}
          >
            {busy ? "…" : "✓"}
          </button>
        </div>
      </section>

      <Link href="/admin/login" className="pin-admin-link">
        {isRo ? "Intrare manager" : "Вход для менеджера"}
      </Link>
    </main>
  );
}
