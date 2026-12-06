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
  const [busy, setBusy] = useState(false);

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
        setError("Неверный email или пароль");
        setBusy(false);
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Ошибка подключения к Supabase");
      setBusy(false);
    }
  };

  return (
    <main className="pin-screen">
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
          <p className="pin-sub">Панель управления</p>
        </div>
        <span className="adm-badge">Admin</span>
      </div>

      <section className="card pin-card adm-login-card">
        <h2>Вход для менеджера</h2>
        <form onSubmit={handleSubmit} className="adm-form">
          <label className="adm-field">
            <span>Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="manager@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="adm-field">
            <span>Пароль</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {error && <p className="pin-err show">{error}</p>}

          <button type="submit" className="writeoff-btn" disabled={busy}>
            {busy ? "Входим…" : "Войти"}
          </button>
        </form>
      </section>

      <Link href="/" className="pin-admin-link">
        <span aria-hidden="true">‹</span>
        <span>Вход для баристы</span>
      </Link>
    </main>
  );
}
