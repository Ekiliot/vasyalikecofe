"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buzz } from "@/lib/utils";

/* ------------------------------------------------------------------
   1. iOS Sliding Segmented Control
   ------------------------------------------------------------------ */
export interface SegmentItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number;
}

interface SegmentedControlProps<T extends string> {
  items: SegmentItem<T>[];
  value: T;
  onChange: (next: T) => void;
  size?: "sm" | "md" | "nav";
  variant?: "surface" | "accent";
  ariaLabel?: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  size = "md",
  variant = "surface",
  ariaLabel,
  className = "",
}: SegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    items.findIndex((it) => it.id === value)
  );
  const count = Math.max(1, items.length);

  return (
    <div
      className={`ios-seg ios-seg-${size} ios-seg-${variant} ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
      style={{ "--seg-count": count } as React.CSSProperties}
    >
      <span
        className="ios-seg-pill"
        aria-hidden="true"
        style={{ transform: `translate3d(${activeIndex * 100}%, 0, 0)` }}
      />
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`ios-seg-btn${selected ? " active" : ""}`}
            onClick={() => {
              if (item.id !== value) {
                buzz();
                onChange(item.id);
              }
            }}
          >
            {typeof item.badge === "number" && item.badge > 0 && (
              <span className="ios-seg-badge">{item.badge}</span>
            )}
            {item.icon && <span className="ios-seg-ico">{item.icon}</span>}
            <span className="ios-seg-lbl">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------
   2. iOS Smooth Height Collapse (0fr <-> 1fr spring accordion)
   ------------------------------------------------------------------ */
interface CollapseProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

export function Collapse({ open, children, className = "" }: CollapseProps) {
  const [renderContent, setRenderContent] = useState(open);

  useEffect(() => {
    if (open) {
      setRenderContent(true);
      return;
    }
    const timer = setTimeout(() => setRenderContent(false), 320);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <div
      className={`ios-collapse${open ? " is-open" : ""} ${className}`.trim()}
      aria-hidden={!open}
    >
      <div className="ios-collapse-inner">{renderContent ? children : null}</div>
    </div>
  );
}

/* ------------------------------------------------------------------
   3. iOS Bottom Sheet (Animated enter + exit + swipe-to-dismiss)
   ------------------------------------------------------------------ */
interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  className?: string;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  ariaLabel,
  className = "",
  children,
}: BottomSheetProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);
  const [dragY, setDragY] = useState(0);
  const dragStartY = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setVisible(true);
      setDragY(0);
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setEntered(true));
      });
      return () => cancelAnimationFrame(raf1);
    } else if (visible) {
      setEntered(false);
      const timer = setTimeout(() => {
        setVisible(false);
        setDragY(0);
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [open, visible]);

  useEffect(() => {
    if (!visible) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [visible]);

  if (!mounted || !visible) return null;

  const handleGrabDown = (e: React.PointerEvent) => {
    dragStartY.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleGrabMove = (e: React.PointerEvent) => {
    if (dragStartY.current === null) return;
    const dy = Math.max(0, e.clientY - dragStartY.current);
    setDragY(dy);
  };

  const handleGrabUp = () => {
    if (dragStartY.current === null) return;
    dragStartY.current = null;
    if (dragY > 85) {
      buzz();
      onClose();
    } else {
      setDragY(0);
    }
  };

  return createPortal(
    <div
      className={`ios-sheet-backdrop${entered ? " open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`ios-sheet${entered ? " open" : ""}${
          dragY > 0 ? " dragging" : ""
        } ${className}`.trim()}
        style={
          dragY > 0
            ? { transform: `translate3d(0, ${dragY}px, 0)` }
            : undefined
        }
      >
        <div
          className="ios-sheet-grab"
          onPointerDown={handleGrabDown}
          onPointerMove={handleGrabMove}
          onPointerUp={handleGrabUp}
          onPointerCancel={handleGrabUp}
        >
          <span />
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------
   4. iOS Center Alert / Modal (Animated enter + exit)
   ------------------------------------------------------------------ */
interface CenterModalProps {
  open: boolean;
  onClose?: () => void;
  ariaLabelledBy?: string;
  className?: string;
  children: React.ReactNode;
}

export function CenterModal({
  open,
  onClose,
  ariaLabelledBy,
  className = "",
  children,
}: CenterModalProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setVisible(true);
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setEntered(true));
      });
      return () => cancelAnimationFrame(raf1);
    } else if (visible) {
      setEntered(false);
      const timer = setTimeout(() => setVisible(false), 240);
      return () => clearTimeout(timer);
    }
  }, [open, visible]);

  if (!mounted || !visible) return null;

  return createPortal(
    <div
      className={`ios-modal-backdrop${entered ? " open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      onClick={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`ios-modal-box${entered ? " open" : ""} ${className}`.trim()}>
        {children}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------
   5. Native iOS Search Bar
   ------------------------------------------------------------------ */
interface IosSearchBarProps {
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  clearLabel?: string;
  className?: string;
}

export function IosSearchBar({
  value,
  onChange,
  placeholder,
  clearLabel = "Clear",
  className = "",
}: IosSearchBarProps) {
  return (
    <div className={`ios-search ${className}`.trim()}>
      <svg className="ios-search-ico" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.6-3.6" />
      </svg>
      <input
        type="text"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          className="ios-search-clr"
          aria-label={clearLabel}
          onClick={() => {
            buzz();
            onChange("");
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}
