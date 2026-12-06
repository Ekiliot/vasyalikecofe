"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CenterModal, Collapse, SegmentedControl } from "./ui/IosPrimitives";
import {
  clearLocalLegacyData,
  getLocalDataSummary,
  LocalDataSummary,
  useCloud,
} from "@/lib/cloud";
import { DayPeriod, getDayPeriod, getGreetingText } from "@/lib/greeting";
import { useI18n } from "@/lib/i18n";
import { localizeName } from "@/lib/nameI18n";
import { buzz } from "@/lib/utils";

const KEYS: { d: string; sub: string }[] = [
  { d: "1", sub: "" },
  { d: "2", sub: "ABC" },
  { d: "3", sub: "DEF" },
  { d: "4", sub: "GHI" },
  { d: "5", sub: "JKL" },
  { d: "6", sub: "MNO" },
  { d: "7", sub: "PQRS" },
  { d: "8", sub: "TUV" },
  { d: "9", sub: "WXYZ" },
];
const LETTERS = ["l", "i", "k", "e"];

interface PendingInfo {
  name: string;
  pin: string;
  justCreated: boolean;
}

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
  const [pending, setPending] = useState<PendingInfo | null>(null);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [pendingNote, setPendingNote] = useState("");
  const [period, setPeriod] = useState<DayPeriod | null>(null);
  const [localInfo, setLocalInfo] = useState<LocalDataSummary>({
    hasData: false,
    shiftsCount: 0,
    writeOffsCount: 0,
    transfersCount: 0,
  });
  const nameInpRef = useRef<HTMLInputElement>(null);

  const isRo = lang === "ro";

  useEffect(() => {
    setPeriod(getDayPeriod());
    setLocalInfo(getLocalDataSummary());
    const tick = setInterval(() => setPeriod(getDayPeriod()), 60000);
    return () => clearInterval(tick);
  }, []);

  const formatLocalParts = () => {
    const parts: string[] = [];
    if (localInfo.shiftsCount > 0) {
      parts.push(
        isRo
          ? `${localInfo.shiftsCount} ture`
          : `${localInfo.shiftsCount} смен`
      );
    }
    if (localInfo.writeOffsCount > 0) {
      parts.push(
        isRo
          ? `${localInfo.writeOffsCount} casări`
          : `${localInfo.writeOffsCount} спис.`
      );
    }
    if (localInfo.transfersCount > 0) {
      parts.push(
        isRo
          ? `${localInfo.transfersCount} transf.`
          : `${localInfo.transfersCount} перем.`
      );
    }
    return parts.join(" · ");
  };

  const handleStartMigrationSignup = () => {
    buzz();
    try {
      localStorage.setItem("like_pending_auto_import", "1");
    } catch {
      // Ignore
    }
    setMode("register");
    setPin("");
    setError("");
    setTimeout(() => nameInpRef.current?.focus(), 140);
  };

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
      if (busy || success || pendingOpen || pin.length >= 6) return;
      buzz();
      flashKey(d);
      setError("");
      setPin((prev) => prev + d);
    },
    [busy, success, pendingOpen, pin.length]
  );

  const handleBackspace = useCallback(() => {
    if (busy || success || pendingOpen || pin.length === 0) return;
    buzz();
    flashKey("back");
    setError("");
    setPin((prev) => prev.slice(0, -1));
  }, [busy, success, pendingOpen, pin.length]);

  const handleSubmit = useCallback(async () => {
    if (busy || success || pendingOpen) return;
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

      if (data.pendingApproval) {
        if (localInfo.hasData) {
          try {
            localStorage.setItem("like_pending_auto_import", "1");
          } catch {
            // Ignore
          }
        }
        setPending({
          name: data.baristaName || name.trim(),
          pin,
          justCreated: true,
        });
        setPendingNote("");
        setPendingOpen(true);
        setBusy(false);
        return;
      }

      if (!res.ok) {
        if (data.error === "pending_approval") {
          setPending({
            name: data.baristaName || "",
            pin,
            justCreated: false,
          });
          setPendingNote("");
          setPendingOpen(true);
          setBusy(false);
          return;
        }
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
            generalWriteOffs: data.generalWriteOffs || [],
            transfers: data.transfers || [],
          });
        }, 340);
      }
    } catch {
      triggerShake(isRo ? "Fără conexiune" : "Нет связи с сервером");
      setBusy(false);
    }
  }, [
    busy,
    success,
    pendingOpen,
    pin,
    mode,
    name,
    isRo,
    localInfo.hasData,
    triggerShake,
    setBundleFromAuth,
  ]);

  const handleCheckApproval = async () => {
    if (!pending || busy) return;
    setBusy(true);
    setPendingNote("");
    buzz();
    try {
      const res = await fetch("/api/barista/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "login", pin: pending.pin }),
      });
      const data = await res.json();
      if (res.ok && data.authenticated && data.barista) {
        setPendingOpen(false);
        setSuccess(true);
        buzz();
        setTimeout(() => {
          setBundleFromAuth({
            barista: data.barista,
            shiftsState: data.shiftsState,
            writeOffs: data.writeOffs || [],
            generalWriteOffs: data.generalWriteOffs || [],
            transfers: data.transfers || [],
          });
        }, 340);
        return;
      }
      if (data.error === "pending_approval") {
        setPendingNote(
          isRo
            ? "Încă așteaptă confirmarea managerului…"
            : "Пока ещё ждём подтверждения менеджера…"
        );
      } else if (data.error === "wrong_pin") {
        setPendingOpen(false);
        setPin("");
        setMode("login");
        triggerShake(
          isRo
            ? "Cererea a fost respinsă. Încearcă din nou."
            : "Заявка отклонена менеджером"
        );
      } else {
        setPendingNote(isRo ? "Eroare de verificare" : "Не удалось проверить");
      }
    } catch {
      setPendingNote(isRo ? "Fără conexiune" : "Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (pendingOpen) return;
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
  }, [pendingOpen, handleDigit, handleBackspace, handleSubmit, pin.length]);

  const canSubmit = pin.length >= 4 && !busy && !success;

  const closePendingModal = () => {
    buzz();
    setPendingOpen(false);
    setPendingNote("");
    setPin("");
    setMode("login");
    setError("");
  };

  return (
    <main className={`pin-screen pin-v2${success ? " pin-out" : ""}`}>
      {/* Minimal Topbar with Language Switcher */}
      <div className="pin-v2-top">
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
              }
            }}
          >
            RO
          </button>
        </div>
      </div>

      {/* Centered Expressive Brand Hero */}
      <div className="pin-v2-hero">
        <div className="mark intro pin-v2-mark" aria-label="like">
          {LETTERS.map((ch, idx) => (
            <span key={idx} style={{ "--i": idx } as React.CSSProperties}>
              {ch}
            </span>
          ))}
        </div>
        <p className="pin-v2-greet">
          {period
            ? getGreetingText(period, lang)
            : isRo
              ? "Acces rapid barista"
              : "Быстрый вход баристы"}
        </p>
      </div>

      <Collapse open={!pendingOpen && localInfo.hasData && mode === "login"}>
        <div className="pin-local-card">
          <div className="pin-local-top">
            <span className="pin-local-ico" aria-hidden="true">
              ☁
            </span>
            <div className="pin-local-txt">
              <b>
                {isRo
                  ? "Ai date salvate pe telefon"
                  : "Найдены старые данные на телефоне"}
              </b>
              <small>{formatLocalParts()}</small>
            </div>
            <button
              type="button"
              className="pin-local-close"
              aria-label={
                isRo ? "Șterge datele vechi" : "Удалить старые данные"
              }
              onClick={() => {
                buzz();
                clearLocalLegacyData();
                setLocalInfo({
                  hasData: false,
                  shiftsCount: 0,
                  writeOffsCount: 0,
                  transfersCount: 0,
                });
              }}
            >
              ×
            </button>
          </div>
          <p className="pin-local-desc">
            {isRo
              ? "Creează un cont ca să le salvezi în cloud și să nu le pierzi."
              : "Создай аккаунт, чтобы перенести их в облако и не потерять."}
          </p>
          <button
            type="button"
            className="pin-local-btn"
            onClick={handleStartMigrationSignup}
          >
            {isRo
              ? "Creează cont și salvează →"
              : "Создать аккаунт и сохранить →"}
          </button>
        </div>
      </Collapse>

      {/* Frameless iOS Lock Screen Passcode Flow */}
      <section className={`pin-v2-stage${success ? " success" : ""}`}>
        <SegmentedControl
          items={[
            { id: "login", label: isRo ? "Intrare PIN" : "Вход по PIN" },
            { id: "register", label: isRo ? "Barista nou" : "Новый бариста" },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setPin("");
            setError("");
          }}
          className="pin-v2-seg"
        />

        <p className="pin-v2-hint">
          {success
            ? isRo
              ? "Bine ai venit!"
              : "Добро пожаловать!"
            : mode === "login"
              ? isRo
                ? "Introdu PIN-ul tău (4–6 cifre)"
                : "Введи PIN-код (4–6 цифр)"
              : isRo
                ? "Nume + PIN · acces după confirmare"
                : "Имя + PIN · доступ после подтверждения"}
        </p>

        <Collapse open={mode === "register"}>
          <div className="pin-name-wrap">
            {localInfo.hasData && (
              <div className="pin-local-pill">
                ✓{" "}
                {isRo
                  ? `Datele locale (${formatLocalParts()}) se vor salva după confirmare`
                  : `Данные (${formatLocalParts()}) перенесутся в облако после входа`}
              </div>
            )}
            <input
              ref={nameInpRef}
              type="text"
              className="pin-v2-name"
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
        </Collapse>

        <div
          className={`pin-dots pin-v2-dots${shake ? " shake" : ""}${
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

        <p className={`pin-err${error ? " show" : ""}`}>{error || "\u00A0"}</p>

        <div className="pin-v2-pad">
          {KEYS.map(({ d, sub }, idx) => (
            <button
              key={d}
              type="button"
              className={`pin-v2-key${pressedKey === d ? " tap" : ""}`}
              style={{ "--k": idx } as React.CSSProperties}
              disabled={busy || success}
              onClick={() => handleDigit(d)}
            >
              <b>{d}</b>
              {sub && <small>{sub}</small>}
            </button>
          ))}
          <button
            type="button"
            className={`pin-v2-key fn${pressedKey === "back" ? " tap" : ""}`}
            style={{ "--k": 9 } as React.CSSProperties}
            disabled={busy || success || pin.length === 0}
            aria-label="Backspace"
            onClick={handleBackspace}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-6-6 6-6Z" />
              <path d="m12 10 4 4m0-4-4 4" />
            </svg>
          </button>
          <button
            type="button"
            className={`pin-v2-key${pressedKey === "0" ? " tap" : ""}`}
            style={{ "--k": 10 } as React.CSSProperties}
            disabled={busy || success}
            onClick={() => handleDigit("0")}
          >
            <b>0</b>
          </button>
          <button
            type="button"
            className={`pin-v2-key ok${canSubmit ? " ready" : ""}${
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

      <Link href="/admin/login" className="pin-v2-footer-pill">
        <span>{isRo ? "Intrare manager" : "Вход для менеджера"}</span>
        <span aria-hidden="true">›</span>
      </Link>

      <CenterModal
        open={pendingOpen}
        onClose={closePendingModal}
        ariaLabelledBy="pending-modal-title"
      >
        <div className="pin-pending-orb" aria-hidden="true">
          <span className="pin-pending-ring" />
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </div>

        {pending?.name && (
          <span className="pin-modal-user">
            {localizeName(pending.name, lang)}
          </span>
        )}

        <h2 id="pending-modal-title" className="pin-pending-title">
          {isRo
            ? "Așteaptă confirmarea managerului"
            : "Ожидайте подтверждения менеджера"}
        </h2>

        <p className="pin-pending-desc">
          {pending?.justCreated
            ? isRo
              ? "Contul tău a fost creat și trimis spre aprobare. După confirmare apasă butonul de mai jos sau intră cu PIN-ul tău."
              : "Аккаунт создан и отправлен на проверку. Как только менеджер подтвердит — нажми кнопку ниже или войди по своему PIN."
            : isRo
              ? "Contul tău încă nu a fost confirmat de manager. Încearcă din nou puțin mai târziu."
              : "Твой аккаунт пока не подтверждён менеджером. Нажми «Проверить статус» чуть позже."}
        </p>

        {pendingNote && <p className="pin-pending-note">{pendingNote}</p>}

        <button
          type="button"
          className="wo-pill-cta pin-pending-check"
          disabled={busy}
          onClick={handleCheckApproval}
        >
          {busy ? (
            <span className="pin-spin" aria-hidden="true" />
          ) : isRo ? (
            "Verifică statusul"
          ) : (
            "Проверить статус"
          )}
        </button>

        <button
          type="button"
          className="ios-pill-ghost pin-pending-back"
          onClick={closePendingModal}
        >
          {isRo ? "Închide" : "Закрыть"}
        </button>
      </CenterModal>
    </main>
  );
}
