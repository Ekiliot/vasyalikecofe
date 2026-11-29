"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

interface FlappyCupProps {
  open: boolean;
  onClose: () => void;
}

interface Pipe {
  x: number;
  gapY: number;
  passed: boolean;
}

interface Puff {
  x: number;
  y: number;
  r: number;
  a: number;
}

const W = 340;
const H = 500;
const CUP_X = 96;
const CUP_R = 16;
const GRAVITY = 1080;
const FLAP_V = -365;
const PIPE_W = 54;
const PIPE_GAP = 138;
const PIPE_SPEED = 152;
const PIPE_INTERVAL = 1.55;

export default function FlappyCup({ open, onClose }: FlappyCupProps) {
  const { lang } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [mounted, setMounted] = useState(false);

  const stateRef = useRef({
    phase: "ready" as "ready" | "playing" | "over",
    y: H * 0.46,
    vy: 0,
    score: 0,
    best: 0,
    pipes: [] as Pipe[],
    puffs: [] as Puff[],
    spawnT: 0,
    deadAt: 0,
    t: 0,
  });

  useEffect(() => {
    setMounted(true);
    try {
      const saved = parseInt(
        localStorage.getItem("flappy_cup_best") || "0",
        10
      );
      if (saved > 0) {
        setBest(saved);
        stateRef.current.best = saved;
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const resetGame = () => {
    const s = stateRef.current;
    s.phase = "ready";
    s.y = H * 0.46;
    s.vy = 0;
    s.score = 0;
    s.pipes = [];
    s.puffs = [];
    s.spawnT = 0.6;
    s.deadAt = 0;
    setPhase("ready");
    setScore(0);
  };

  const flap = () => {
    const s = stateRef.current;
    if (s.phase === "over") {
      if (performance.now() - s.deadAt > 420) {
        resetGame();
        s.phase = "playing";
        s.vy = FLAP_V;
        setPhase("playing");
        buzz();
      }
      return;
    }
    if (s.phase === "ready") {
      s.phase = "playing";
      setPhase("playing");
    }
    s.vy = FLAP_V;
    for (let i = 0; i < 3; i++) {
      s.puffs.push({
        x: CUP_X - 10 + Math.random() * 6,
        y: s.y + 8 + Math.random() * 6,
        r: 4 + Math.random() * 4,
        a: 0.75,
      });
    }
    buzz();
  };

  useEffect(() => {
    if (!open) return;
    resetGame();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        flap();
      } else if (e.code === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener("keydown", onKey);
      };
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener("keydown", onKey);
      };
    }

    let raf = 0;
    let last = performance.now();

    const die = () => {
      const s = stateRef.current;
      s.phase = "over";
      s.deadAt = performance.now();
      setPhase("over");
      if (s.score > s.best) {
        s.best = s.score;
        setBest(s.score);
        try {
          localStorage.setItem("flappy_cup_best", String(s.score));
        } catch {
          // Ignore storage errors
        }
      }
      buzz();
    };

    const drawCup = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      rot: number
    ) => {
      c.save();
      c.translate(x, y);
      c.rotate(rot);

      // Cup body (white)
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.moveTo(-13, -10);
      c.lineTo(13, -10);
      c.lineTo(10, 16);
      c.lineTo(-10, 16);
      c.closePath();
      c.fill();
      c.strokeStyle = "#3a1505";
      c.lineWidth = 2;
      c.stroke();

      // Orange Like sleeve
      c.fillStyle = "#ee6b2c";
      c.beginPath();
      c.moveTo(-12, -2);
      c.lineTo(12, -2);
      c.lineTo(11, 9);
      c.lineTo(-11, 9);
      c.closePath();
      c.fill();

      // Tiny white heart/dot on sleeve
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(0, 3.5, 2.6, 0, Math.PI * 2);
      c.fill();

      // Lid
      c.fillStyle = "#fbf1e3";
      c.beginPath();
      c.roundRect(-15, -14, 30, 5, 2);
      c.fill();
      c.stroke();

      c.fillStyle = "#3a1505";
      c.beginPath();
      c.roundRect(-11, -18, 22, 4, 2);
      c.fill();

      c.restore();
    };

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      s.t += dt;

      if (s.phase === "ready") {
        s.y = H * 0.46 + Math.sin(s.t * 4) * 8;
      } else if (s.phase === "playing") {
        s.vy += GRAVITY * dt;
        s.y += s.vy * dt;

        s.spawnT -= dt;
        if (s.spawnT <= 0) {
          s.spawnT = PIPE_INTERVAL;
          const minGapY = 90 + PIPE_GAP / 2;
          const maxGapY = H - 70 - PIPE_GAP / 2;
          const gapY = minGapY + Math.random() * (maxGapY - minGapY);
          s.pipes.push({ x: W + 20, gapY, passed: false });
        }

        for (const p of s.pipes) {
          p.x -= PIPE_SPEED * dt;
          if (!p.passed && p.x + PIPE_W < CUP_X) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
          }

          // Collision check
          if (CUP_X + CUP_R - 4 > p.x && CUP_X - CUP_R + 4 < p.x + PIPE_W) {
            if (
              s.y - CUP_R + 3 < p.gapY - PIPE_GAP / 2 ||
              s.y + CUP_R - 3 > p.gapY + PIPE_GAP / 2
            ) {
              die();
            }
          }
        }
        s.pipes = s.pipes.filter((p) => p.x + PIPE_W > -20);

        if (s.y + CUP_R > H - 28 || s.y - CUP_R < 0) {
          die();
        }
      }

      // Update steam puffs
      for (const puff of s.puffs) {
        puff.x -= 45 * dt;
        puff.y += 12 * dt;
        puff.r += 10 * dt;
        puff.a -= 1.8 * dt;
      }
      s.puffs = s.puffs.filter((p) => p.a > 0);

      // Draw
      ctx.save();
      ctx.scale(dpr, dpr);

      // Sky gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#e3eadb");
      bg.addColorStop(1, "#f6f8f0");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Soft decorative clouds
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      const cOff = (s.t * 18) % (W + 120);
      ctx.beginPath();
      ctx.arc(W + 40 - cOff, 90, 26, 0, Math.PI * 2);
      ctx.arc(W + 64 - cOff, 86, 20, 0, Math.PI * 2);
      ctx.arc(W + 20 - cOff, 94, 18, 0, Math.PI * 2);
      ctx.fill();

      // Pipes
      for (const p of s.pipes) {
        const topH = p.gapY - PIPE_GAP / 2;
        const botY = p.gapY + PIPE_GAP / 2;

        ctx.fillStyle = "#5b3a26";
        ctx.fillRect(p.x, 0, PIPE_W, topH);
        ctx.fillRect(p.x, botY, PIPE_W, H - 28 - botY);

        // Caramel caps
        ctx.fillStyle = "#e5a63f";
        ctx.beginPath();
        ctx.roundRect(p.x - 4, topH - 18, PIPE_W + 8, 18, 5);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(p.x - 4, botY, PIPE_W + 8, 18, 5);
        ctx.fill();
      }

      // Ground
      ctx.fillStyle = "#c3d3ac";
      ctx.fillRect(0, H - 28, W, 28);
      ctx.fillStyle = "#ee6b2c";
      ctx.fillRect(0, H - 28, W, 4);

      // Puffs
      for (const puff of s.puffs) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, puff.a)})`;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cup
      const rot =
        s.phase === "ready"
          ? 0
          : Math.max(-0.45, Math.min(1.1, s.vy / 480));
      drawCup(ctx, CUP_X, s.y, rot);

      ctx.restore();
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const isRo = lang === "ro";

  return createPortal(
    <div
      className="game-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Flappy Cup"
    >
      <div className="game-box">
        <div className="game-bar">
          <strong>Flappy Cup</strong>
          <span className="game-best">
            {isRo ? "Record" : "Рекорд"}: {best}
          </span>
          <button
            type="button"
            className="game-close"
            aria-label={isRo ? "Închide" : "Закрыть"}
            onClick={() => {
              buzz();
              onClose();
            }}
          >
            ×
          </button>
        </div>

        <div
          className="game-stage"
          onPointerDown={(e) => {
            e.preventDefault();
            flap();
          }}
        >
          <canvas ref={canvasRef} className="game-canvas" />
          <div className="game-score">{score}</div>

          {phase === "ready" && (
            <div className="game-hint">
              {isRo ? "Apasă să zbori" : "Тапни, чтобы лететь"}
            </div>
          )}

          {phase === "over" && (
            <div className="game-over">
              <div className="game-over-card">
                <p className="game-over-title">
                  {isRo ? "Cafeaua s-a vărsat!" : "Кофе пролился!"}
                </p>
                <p className="game-over-stat">
                  {isRo ? "Scor" : "Счёт"}: <b>{score}</b> ·{" "}
                  {isRo ? "Record" : "Рекорд"}: <b>{best}</b>
                </p>
                <button
                  type="button"
                  className="writeoff-btn"
                  style={{ marginTop: 10 }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    resetGame();
                    flap();
                  }}
                >
                  {isRo ? "Din nou" : "Ещё раз"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
