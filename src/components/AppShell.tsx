"use client";

import { useEffect, useState } from "react";
import BrandHeader from "./BrandHeader";
import CalculatorTab from "./CalculatorTab";
import MenuTab from "./MenuTab";
import ShiftsTab from "./ShiftsTab";
import TransfersTab from "./TransfersTab";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

type TabId = "calc" | "menu" | "shifts" | "transfers";

function AppShellInner() {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<TabId>("calc");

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

  return (
    <main>
      <BrandHeader />

      <nav className="tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className="tab"
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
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

      <footer className="foot">{t.footer}</footer>
    </main>
  );
}

export default function AppShell() {
  return (
    <I18nProvider>
      <AppShellInner />
    </I18nProvider>
  );
}
