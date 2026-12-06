"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { buzz } from "@/lib/utils";

const LETTERS = ["l", "i", "k", "e"];

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  const triggerError = (msg: string) => {
    setError(msg);
    setShake(false);
    requestAnimationFrame(() => setShake(true));
    setTimeout(() => setShake(false), 450);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    buzz();

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authErr) {
        triggerError("Неверный email или пароль");
        setBusy(false);
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      triggerError("Ошибка подключения к серверу");
      setBusy(false);
    }
  };

  return (
    <main className="pin-screen pin-v2 adm-login-v2">
      <div className="pin-v2-hero">
        <div className="mark intro pin-v2-mark" aria-label="like">
          {LETTERS.map((ch, idx) => (
            <span key={idx} style={{ "--i": idx } as React.CSSProperties}>
              {ch}
            </span>
          ))}
        </div>
        <span className="adm-login-pill">Панель менеджера</span>
      </div>

      <section className={`card adm-login-card-v2${shake ? " shake" : ""}`}>
        <h2 className="adm-login-title">Вход для менеджера</h2>
        <form onSubmit={handleSubmit} className="adm-form-v2">
          <div className="adm-inp-group">
            <label className="adm-inp-row">
              <span>Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="manager@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
              />
            </label>
            <span className="adm-inp-div" aria-hidden="true" />
            <label className="adm-inp-row">
              <span>Пароль</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
              />
            </label>
          </div>

          {error && <p className="pin-err show">{error}</p>}

          <button
            type="submit"
            className="wo-pill-cta adm-login-cta"
            disabled={busy || !email.trim() || !password}
          >
            {busy ? <span className="pin-spin" aria-hidden="true" /> : "Войти"}
          </button>
        </form>
      </section>

      <Link href="/" className="pin-v2-footer-pill">
        <span aria-hidden="true">‹</span>
        <span>Вход для баристы</span>
      </Link>
    </main>
  );
}
