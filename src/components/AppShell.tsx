"use client";

import { useEffect, useRef, useState } from "react";
import BaristaAuthGate from "./BaristaAuthGate";
import BrandHeader from "./BrandHeader";
import CalculatorTab from "./CalculatorTab";
import MenuTab from "./MenuTab";
import ShiftsTab from "./ShiftsTab";
import TransfersTab from "./TransfersTab";
import { CloudProvider, useCloud } from "@/lib/cloud";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

type TabId = "calc" | "menu" | "shifts" | "transfers";

const TAB_ORDER: TabId[] = ["calc", "menu", "shifts", "transfers"];

function TabIcon({ id }: { id: TabId }) {
  switch (id) {
    case "calc":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="3" />
          <line x1="8" y1="8" x2="16" y2="8" />
          <circle cx="9" cy="13" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="13" r="1" fill="currentColor" stroke="none" />
          <circle cx="9" cy="17" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="17" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "menu":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8Z" />
          <path d="M16 9h2a2.5 2.5 0 0 1 0 5h-2" />
          <line x1="4" y1="21" x2="18" y2="21" />
        </svg>
      );
    case "shifts":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <line x1="3" y1="10" x2="21" y2="10" />
          <line x1="8" y1="3" x2="8" y2="7" />
          <line x1="16" y1="3" x2="16" y2="7" />
        </svg>
      );
    case "transfers":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7h12l-3-3" />
          <path d="M17 17H5l3 3" />
          <path d="M16 10l3-3" />
          <path d="M8 14l-3 3" />
        </svg>
      );
  }
}

function AppShellInner() {
  const { lang, t, langTick } = useI18n();
  const {
    loading,
    configured,
    authenticated,
    hasLocalToImport,
    localSummary,
    justAutoImported,
    importLocalToCloud,
    dismissImport,
  } = useCloud();
  const [activeTab, setActiveTab] = useState<TabId>("calc");
  const [importing, setImporting] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (langTick === 0) return;
    const el = mainRef.current;
    if (!el) return;
    el.classList.remove("lang-swap");
    void el.offsetWidth;
    el.classList.add("lang-swap");
    const tmr = setTimeout(() => el.classList.remove("lang-swap"), 340);
    return () => clearTimeout(tmr);
  }, [langTick]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("halva_tab");
      if (
        saved === "calc" ||
        saved === "menu" ||
        saved === "shifts" ||
        saved === "transfers"
      ) {
        setActiveTab(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  if (loading) {
    return (
      <main className="pin-screen">
        <div className="pin-loading">like</div>
      </main>
    );
  }

  if (configured && !authenticated) {
    return <BaristaAuthGate />;
  }

  const selectTab = (id: TabId) => {
    buzz();
    setActiveTab(id);
    try {
      localStorage.setItem("halva_tab", id);
    } catch {
      // Ignore storage errors
    }
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: "calc", label: t.tabs.calc },
    { id: "menu", label: t.tabs.menu },
    { id: "shifts", label: t.tabs.shifts },
    { id: "transfers", label: t.tabs.transfers },
  ];

  const activeIdx = TAB_ORDER.indexOf(activeTab);

  return (
    <main ref={mainRef}>
      <BrandHeader />

      {justAutoImported && (
        <div className="import-banner ok">
          <span>
            ✓{" "}
            {lang === "ro"
              ? "Datele locale au fost salvate în cloud!"
              : "Старые локальные данные сохранены в облаке!"}
          </span>
        </div>
      )}

      {hasLocalToImport && (
        <div className="import-banner">
          <div className="import-info">
            <b>
              {lang === "ro"
                ? "Ai date locale nesalvate"
                : "Найдены локальные данные"}
            </b>
            <small>
              {[
                localSummary.shiftsCount > 0
                  ? lang === "ro"
                    ? `${localSummary.shiftsCount} ture`
                    : `${localSummary.shiftsCount} смен`
                  : "",
                localSummary.writeOffsCount > 0
                  ? lang === "ro"
                    ? `${localSummary.writeOffsCount} casări`
                    : `${localSummary.writeOffsCount} спис.`
                  : "",
                localSummary.transfersCount > 0
                  ? lang === "ro"
                    ? `${localSummary.transfersCount} transf.`
                    : `${localSummary.transfersCount} перем.`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
          <div className="import-acts">
            <button
              type="button"
              className="import-btn primary"
              disabled={importing}
              onClick={async () => {
                buzz();
                setImporting(true);
                await importLocalToCloud();
                setImporting(false);
              }}
            >
              {importing
                ? "…"
                : lang === "ro"
                  ? "Salvează"
                  : "Сохранить"}
            </button>
            <button
              type="button"
              className="import-btn"
              disabled={importing}
              onClick={() => {
                buzz();
                dismissImport();
              }}
            >
              ×
            </button>
          </div>
        </div>
      )}

      <nav className="tabs" role="tablist">
        <span
          className="tab-pill"
          aria-hidden="true"
          style={{ transform: `translateX(${activeIdx * 100}%)` }}
        />
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className="tab"
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => selectTab(tab.id)}
          >
            <TabIcon id={tab.id} />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      <div
        id="tab-calc"
        className="panel"
        role="tabpanel"
        hidden={activeTab !== "calc"}
      >
        <CalculatorTab />
      </div>

      <div
        id="tab-menu"
        className="panel"
        role="tabpanel"
        hidden={activeTab !== "menu"}
      >
        <MenuTab />
      </div>

      <div
        id="tab-shifts"
        className="panel"
        role="tabpanel"
        hidden={activeTab !== "shifts"}
      >
        <ShiftsTab />
      </div>

      <div
        id="tab-transfers"
        className="panel"
        role="tabpanel"
        hidden={activeTab !== "transfers"}
      >
        <TransfersTab />
      </div>

      <footer key={activeTab} className="foot">
        {t.footers[activeTab]}
      </footer>
    </main>
  );
}

export default function AppShell() {
  return (
    <I18nProvider>
      <CloudProvider>
        <AppShellInner />
      </CloudProvider>
    </I18nProvider>
  );
}
