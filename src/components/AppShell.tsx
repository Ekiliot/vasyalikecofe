"use client";

import { useEffect, useState } from "react";
import BrandHeader from "./BrandHeader";
import CalculatorTab from "./CalculatorTab";
import MenuTab from "./MenuTab";
import ShiftsTab from "./ShiftsTab";
import { buzz } from "@/lib/utils";

type TabId = "calc" | "menu" | "shifts";

const TABS: { id: TabId; label: string }[] = [
  { id: "calc", label: "Калькулятор" },
  { id: "menu", label: "Новые рецепты" },
  { id: "shifts", label: "Смены" },
];

export default function AppShell() {
  const [activeTab, setActiveTab] = useState<TabId>("calc");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("halva_tab");
      if (saved === "calc" || saved === "menu" || saved === "shifts") {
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

  return (
    <main>
      <BrandHeader />

      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            className="tab"
            role="tab"
            type="button"
            aria-selected={activeTab === t.id}
            onClick={() => selectTab(t.id)}
          >
            {t.label}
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
    </main>
  );
}
