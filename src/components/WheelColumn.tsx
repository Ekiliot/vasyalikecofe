"use client";

import { useEffect, useRef, useState } from "react";
import { buzz } from "@/lib/utils";

export interface WheelOption {
  value: string;
  label: string;
}

interface WheelColumnProps {
  options: WheelOption[];
  value: string;
  onChange: (value: string) => void;
  flex?: number;
}

const ITEM_H = 44;
const VISIBLE_RADIUS = 3;

export default function WheelColumn({
  options,
  value,
  onChange,
  flex = 1,
}: WheelColumnProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const selectedIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  // Fractional index position (0 .. options.length - 1)
  const posRef = useRef(selectedIdx);
  const velRef = useRef(0);
  const targetRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const startYRef = useRef(0);
  const startPosRef = useRef(0);
  const lastYRef = useRef(0);
  const lastTRef = useRef(0);
  const movedRef = useRef(false);
  const lastTickIdxRef = useRef(selectedIdx);
  const rafRef = useRef<number | null>(null);

  const [renderPos, setRenderPos] = useState(selectedIdx);

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const stopAnim = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const emitTick = (pos: number) => {
    const len = optionsRef.current.length;
    if (len === 0) return;
    const idx = Math.max(0, Math.min(len - 1, Math.round(pos)));
    if (idx !== lastTickIdxRef.current) {
      lastTickIdxRef.current = idx;
      buzz();
      onChangeRef.current(optionsRef.current[idx].value);
    }
  };

  const startPhysics = () => {
    stopAnim();
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000) || 0.016;
      lastTime = now;
      const maxIdx = Math.max(0, optionsRef.current.length - 1);

      if (draggingRef.current) {
        rafRef.current = null;
        return;
      }

      if (targetRef.current !== null) {
        // Spring toward explicit target
        const diff = targetRef.current - posRef.current;
        const springAcc = diff * 180;
        velRef.current = (velRef.current + springAcc * dt) * Math.pow(0.0008, dt);
        posRef.current += velRef.current * dt;
        emitTick(posRef.current);

        if (Math.abs(diff) < 0.004 && Math.abs(velRef.current) < 0.05) {
          posRef.current = targetRef.current;
          velRef.current = 0;
          targetRef.current = null;
          setRenderPos(posRef.current);
          rafRef.current = null;
          return;
        }
      } else {
        // Free inertia + rubber-band bounds
        posRef.current += velRef.current * dt;
        const friction = Math.pow(0.045, dt);
        velRef.current *= friction;

        if (posRef.current < 0) {
          const pull = -posRef.current * 240;
          velRef.current = (velRef.current + pull * dt) * Math.pow(0.005, dt);
          if (Math.abs(posRef.current) < 0.01 && Math.abs(velRef.current) < 0.1) {
            posRef.current = 0;
            velRef.current = 0;
          }
        } else if (posRef.current > maxIdx) {
          const pull = (maxIdx - posRef.current) * 240;
          velRef.current = (velRef.current + pull * dt) * Math.pow(0.005, dt);
          if (
            Math.abs(posRef.current - maxIdx) < 0.01 &&
            Math.abs(velRef.current) < 0.1
          ) {
            posRef.current = maxIdx;
            velRef.current = 0;
          }
        }

        emitTick(posRef.current);

        // Once slow enough inside bounds, snap cleanly to nearest integer
        if (
          Math.abs(velRef.current) < 0.85 &&
          posRef.current >= 0 &&
          posRef.current <= maxIdx
        ) {
          targetRef.current = Math.max(
            0,
            Math.min(maxIdx, Math.round(posRef.current))
          );
        }
      }

      setRenderPos(posRef.current);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  // Sync external value changes (e.g. search filter, Today button, month clamp)
  useEffect(() => {
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value)
    );
    if (!draggingRef.current && Math.abs(posRef.current - idx) > 0.01) {
      lastTickIdxRef.current = idx;
      targetRef.current = idx;
      startPhysics();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, options.length]);

  useEffect(() => () => stopAnim(), []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopAnim();
    draggingRef.current = true;
    movedRef.current = false;
    targetRef.current = null;
    velRef.current = 0;
    startYRef.current = e.clientY;
    startPosRef.current = posRef.current;
    lastYRef.current = e.clientY;
    lastTRef.current = performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dy = e.clientY - startYRef.current;
    if (Math.abs(dy) > 4) movedRef.current = true;

    const maxIdx = Math.max(0, options.length - 1);
    let rawPos = startPosRef.current - dy / ITEM_H;

    // Rubber-band resistance past ends
    if (rawPos < 0) {
      rawPos = rawPos * 0.32;
    } else if (rawPos > maxIdx) {
      rawPos = maxIdx + (rawPos - maxIdx) * 0.32;
    }

    const now = performance.now();
    const dt = Math.max(0.008, (now - lastTRef.current) / 1000);
    const instVel = -(e.clientY - lastYRef.current) / ITEM_H / dt;
    velRef.current = velRef.current * 0.45 + instVel * 0.55;
    lastYRef.current = e.clientY;
    lastTRef.current = now;

    posRef.current = rawPos;
    emitTick(rawPos);
    setRenderPos(rawPos);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const maxIdx = Math.max(0, options.length - 1);

    if (!movedRef.current) {
      // Tap on an item: compute which offset from center was tapped
      const rect = wrapRef.current?.getBoundingClientRect();
      if (rect) {
        const relY = e.clientY - rect.top - rect.height / 2;
        const delta = Math.round(relY / ITEM_H);
        const nextIdx = Math.max(
          0,
          Math.min(maxIdx, Math.round(posRef.current) + delta)
        );
        targetRef.current = nextIdx;
        velRef.current = 0;
        startPhysics();
        return;
      }
    }

    // Clamp excessive flick speed
    velRef.current = Math.max(-28, Math.min(28, velRef.current));
    if (Math.abs(velRef.current) < 1.2) {
      targetRef.current = Math.max(
        0,
        Math.min(maxIdx, Math.round(posRef.current))
      );
    }
    startPhysics();
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const maxIdx = Math.max(0, options.length - 1);
    const dir = e.deltaY > 0 ? 1 : -1;
    const base = targetRef.current ?? Math.round(posRef.current);
    targetRef.current = Math.max(0, Math.min(maxIdx, base + dir));
    startPhysics();
  };

  const centerIdx = Math.round(renderPos);
  const startIdx = Math.max(0, centerIdx - VISIBLE_RADIUS);
  const endIdx = Math.min(options.length - 1, centerIdx + VISIBLE_RADIUS);

  return (
    <div
      ref={wrapRef}
      className="wheel-col"
      style={{ flex }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      {options.slice(startIdx, endIdx + 1).map((opt, offset) => {
        const idx = startIdx + offset;
        const dist = idx - renderPos;
        const absDist = Math.abs(dist);
        const angle = Math.max(-68, Math.min(68, dist * 22));
        const translateY = dist * ITEM_H * (1 - absDist * 0.045);
        const scale = Math.max(0.82, 1 - absDist * 0.06);
        const opacity = Math.max(0.14, 1 - absDist * 0.34);
        const isActive = absDist < 0.45;

        return (
          <div
            key={opt.value || "__empty__"}
            className={`wheel-3d-item${isActive ? " active" : ""}`}
            style={{
              transform: `translateY(${translateY}px) perspective(280px) rotateX(${-angle}deg) scale(${scale})`,
              opacity,
            }}
          >
            {opt.label}
          </div>
        );
      })}
    </div>
  );
}
