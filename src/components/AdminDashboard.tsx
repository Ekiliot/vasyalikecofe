"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import DatePicker from "./DatePicker";
import LocationPicker from "./LocationPicker";
import {
  BottomSheet,
  Collapse,
  IosSearchBar,
  SegmentedControl,
} from "./ui/IosPrimitives";
import { LOCATIONS } from "@/data/locations";
import { fuzzyScore } from "@/lib/fuzzy";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { localizeName } from "@/lib/nameI18n";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { buzz, fmt, money, ymd } from "@/lib/utils";

type AdminTab = "cash" | "writeoffs" | "transfers" | "baristas";
type CashFilter = "all" | "submitted" | "missing";
type WriteOffKindFilter = "all" | "general" | "halva";

interface CopyReportConfig {
  showHeader: boolean;
  showSpots: boolean;
  showSpotSplit: boolean;
  showBarista: boolean;
  showTotalCash: boolean;
  showTotalCard: boolean;
  showTotalAll: boolean;
  showCurrency: boolean;
}

const DEFAULT_COPY_CFG: CopyReportConfig = {
  showHeader: true,
  showSpots: true,
  showSpotSplit: true,
  showBarista: false,
  showTotalCash: true,
  showTotalCard: true,
  showTotalAll: true,
  showCurrency: true,
};

interface District {
  id: string;
  owner_id: string | null;
  name: string;
  locations: string[];
  is_shared: boolean;
}

interface CashSpotInfo {
  total: number;
  cash?: number;
  card?: number;
  entries: number[];
  baristas: string[];
}

interface AdminWriteOff {
  id: string;
  baristaName: string;
  location: string;
  gross: number;
  net: number;
  preps: number;
  halva: number;
  syrup: number;
  createdAt: string;
}

interface AdminGeneralWriteOff {
  id: string;
  baristaName: string;
  byAdmin?: boolean;
  date: string;
  location: string;
  reason: string;
  items: { name: string; qty: string }[];
  createdAt: string;
}

type AdminWoUnit = "pcs" | "g" | "ml" | "l";

interface AdminWoDraftItem {
  name: string;
  qtyNum: number;
  unit: AdminWoUnit;
}

const ADMIN_WO_UNITS: AdminWoUnit[] = ["pcs", "g", "ml", "l"];

const ADMIN_WO_QUICK: {
  id: string;
  ru: string;
  ro: string;
  unit: AdminWoUnit;
}[] = [
  { id: "milk", ru: "Молоко", ro: "Lapte", unit: "ml" },
  { id: "cream", ru: "Сливки", ro: "Frișcă", unit: "ml" },
  { id: "pastry", ru: "Выпечка", ro: "Patiserie", unit: "pcs" },
  { id: "syrup", ru: "Сироп", ro: "Sirop", unit: "ml" },
  { id: "beans", ru: "Зерно", ro: "Boabe", unit: "g" },
  { id: "cups", ru: "Стаканы", ro: "Pahare", unit: "pcs" },
  { id: "water", ru: "Вода", ro: "Apă", unit: "l" },
  { id: "ice", ru: "Лёд", ro: "Gheață", unit: "g" },
  { id: "lids", ru: "Крышки", ro: "Capace", unit: "pcs" },
];

const ADMIN_WO_REASONS: { id: string; ru: string; ro: string }[] = [
  { id: "expired", ru: "Просрочка", ro: "Expirat" },
  { id: "spill", ru: "Брак / розлив", ro: "Defect / vărsat" },
  { id: "damaged", ru: "Порча", ro: "Deteriorat" },
  { id: "inventory", ru: "Инвентаризация", ro: "Inventar" },
];

interface AdminTransfer {
  id: string;
  baristaName: string;
  date: string;
  from: string;
  to: string;
  items: { name: string; qty: string }[];
  createdAt: string;
}

interface AdminBarista {
  id: string;
  name: string;
  is_active: boolean;
  status?: "active" | "pending" | "disabled";
  last_loc: string | null;
  primary_loc?: string | null;
  primary_loc_shifts?: number;
  total_shifts?: number;
  created_at: string;
}

interface OverviewPayload {
  date: string;
  adminEmail: string;
  cashByLocation: Record<string, CashSpotInfo>;
  writeOffs: AdminWriteOff[];
  generalWriteOffs: AdminGeneralWriteOff[];
  transfers: AdminTransfer[];
  baristas: AdminBarista[];
  districts: District[];
}

const TAB_ORDER: AdminTab[] = ["cash", "writeoffs", "transfers", "baristas"];

function getYesterdayYmd(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return ymd(d);
}

function shiftDateYmd(dateStr: string, deltaDays: number): string {
  const [y, m, dd] = dateStr.split("-").map(Number);
  const d = new Date(y, m - 1, dd + deltaDays);
  return ymd(d);
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")}`;
  } catch {
    return "";
  }
}

function formatCreatedShort(iso: string, monthsShort: string[]): string {
  try {
    const d = new Date(iso);
    return `${d.getDate()} ${monthsShort[d.getMonth()]} · ${String(
      d.getHours()
    ).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch {
    return "";
  }
}

function AdminDashboardInner() {
  const router = useRouter();
  const { lang, setLang, t } = useI18n();
  const isRo = lang === "ro";
  const cur = t.shifts.currency;
  const fmtMoney = (n: number) => money(n, cur);
  const fmtName = useCallback(
    (name: string) => localizeName(name, lang),
    [lang]
  );

  const [date, setDate] = useState<string>("");
  const [tab, setTab] = useState<AdminTab>("cash");
  const [tabDir, setTabDir] = useState<"left" | "right" | null>(null);
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [districtId, setDistrictId] = useState<string>("all");
  const [districtModalOpen, setDistrictModalOpen] = useState(false);
  const [editingDistrictId, setEditingDistrictId] = useState<string | null>(
    null
  );
  const [distName, setDistName] = useState("");
  const [distLocs, setDistLocs] = useState<string[]>([]);
  const [distSearch, setDistSearch] = useState("");
  const [distBusy, setDistBusy] = useState(false);

  const [cashFilter, setCashFilter] = useState<CashFilter>("all");
  const [selectedSpots, setSelectedSpots] = useState<Record<string, boolean>>(
    {}
  );
  const [copySheetOpen, setCopySheetOpen] = useState(false);
  const [copyCfg, setCopyCfg] = useState<CopyReportConfig>(DEFAULT_COPY_CFG);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [searchQ, setSearchQ] = useState("");
  const [woFilter, setWoFilter] = useState<WriteOffKindFilter>("all");
  const [baristaScopeOnlyDistrict, setBaristaScopeOnlyDistrict] =
    useState(false);

  // Admin Write-Off Creator Sheet state
  const [woSheetOpen, setWoSheetOpen] = useState(false);
  const [woLoc, setWoLoc] = useState<string>("");
  const [woDateVal, setWoDateVal] = useState<string>("");
  const [woItemName, setWoItemName] = useState("");
  const [woItemQty, setWoItemQty] = useState("1");
  const [woUnit, setWoUnit] = useState<AdminWoUnit>("pcs");
  const [woEditingIdx, setWoEditingIdx] = useState<number | null>(null);
  const [woItems, setWoItems] = useState<AdminWoDraftItem[]>([]);
  const [woReason, setWoReason] = useState("");
  const [woSaving, setWoSaving] = useState(false);
  const woInputRef = useRef<HTMLInputElement | null>(null);

  const [newBName, setNewBName] = useState("");
  const [newBPin, setNewBPin] = useState("");
  const [bMsg, setBMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(
    null
  );
  const [bBusy, setBBusy] = useState<{
    id: string;
    action: "toggle" | "approve" | "reject" | "pin" | "delete";
  } | null>(null);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [resetPinVal, setResetPinVal] = useState("");

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setDate(getYesterdayYmd());
    try {
      const savedDist = localStorage.getItem("admin_district_id");
      if (savedDist) setDistrictId(savedDist);
      const savedCfg = JSON.parse(
        localStorage.getItem("admin_copy_cfg_v1") || "null"
      );
      if (savedCfg && typeof savedCfg === "object") {
        setCopyCfg({ ...DEFAULT_COPY_CFG, ...savedCfg });
      }
    } catch {
      // Ignore
    }
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const loadOverview = useCallback(
    async (targetDate: string) => {
      if (!targetDate) return;
      setLoading(true);
      try {
        const res = await fetch(`/api/admin/overview?date=${targetDate}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.replace("/admin/login");
          return;
        }
        if (res.ok) {
          const json: OverviewPayload = await res.json();
          setData(json);
        }
      } catch {
        // Ignore
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    if (date) loadOverview(date);
  }, [date, loadOverview]);

  const districts = useMemo(() => data?.districts || [], [data]);

  const activeDistrict = useMemo(
    () => districts.find((d) => d.id === districtId) || null,
    [districts, districtId]
  );

  const scopedSpots = useMemo(() => {
    if (!activeDistrict) return LOCATIONS;
    const set = new Set(activeDistrict.locations);
    return LOCATIONS.filter((loc) => set.has(loc));
  }, [activeDistrict]);

  useEffect(() => {
    if (!data) return;
    const next: Record<string, boolean> = {};
    for (const loc of scopedSpots) {
      const info = data.cashByLocation[loc];
      next[loc] = Boolean(info && info.total > 0);
    }
    setSelectedSpots(next);
  }, [data, scopedSpots]);

  const selectDistrict = (id: string) => {
    buzz();
    setDistrictId(id);
    try {
      localStorage.setItem("admin_district_id", id);
    } catch {
      // Ignore
    }
  };

  const switchAdminTab = (next: AdminTab) => {
    const prevIdx = TAB_ORDER.indexOf(tab);
    const nextIdx = TAB_ORDER.indexOf(next);
    setTabDir(nextIdx > prevIdx ? "right" : "left");
    setTab(next);
    setSearchQ("");
  };

  const { pendingBaristas, activeBaristas, disabledBaristas } = useMemo(() => {
    const all = data?.baristas || [];
    const pending: AdminBarista[] = [];
    const active: AdminBarista[] = [];
    const disabled: AdminBarista[] = [];
    for (const b of all) {
      const st = b.status ?? (b.is_active ? "active" : "pending");
      if (st === "pending") pending.push(b);
      else if (st === "active") active.push(b);
      else disabled.push(b);
    }
    pending.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    return {
      pendingBaristas: pending,
      activeBaristas: active,
      disabledBaristas: disabled,
    };
  }, [data]);

  const cashRows = useMemo(() => {
    const map = data?.cashByLocation || {};
    return scopedSpots.map((loc) => {
      const info = map[loc];
      const total = info?.total || 0;
      const cash = info?.cash ?? total;
      const card = info?.card ?? 0;
      return {
        loc,
        total,
        cash,
        card,
        entries: info?.entries || [],
        baristas: info?.baristas || [],
      };
    });
  }, [data, scopedSpots]);

  const submittedCount = cashRows.filter((r) => r.total > 0).length;
  const submittedPct =
    scopedSpots.length > 0
      ? Math.round((submittedCount / scopedSpots.length) * 100)
      : 0;

  const visibleCashRows = useMemo(() => {
    if (cashFilter === "submitted") return cashRows.filter((r) => r.total > 0);
    if (cashFilter === "missing") return cashRows.filter((r) => r.total === 0);
    return cashRows;
  }, [cashRows, cashFilter]);

  const checkedRows = useMemo(
    () => cashRows.filter((r) => selectedSpots[r.loc]),
    [cashRows, selectedSpots]
  );

  const selectedTotal = useMemo(
    () => checkedRows.reduce((sum, r) => sum + r.total, 0),
    [checkedRows]
  );

  const selectedCashTotal = useMemo(
    () => checkedRows.reduce((sum, r) => sum + r.cash, 0),
    [checkedRows]
  );

  const selectedCardTotal = useMemo(
    () => checkedRows.reduce((sum, r) => sum + r.card, 0),
    [checkedRows]
  );

  const formatShortDate = useCallback(
    (dStr: string) => {
      const parts = dStr.split("-").map(Number);
      if (parts.length !== 3) return dStr;
      return `${parts[2]} ${t.shifts.monthsShort[parts[1] - 1]}`;
    },
    [t.shifts.monthsShort]
  );

  const toggleCopyCfg = (key: keyof CopyReportConfig) => {
    buzz();
    setCopyCfg((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem("admin_copy_cfg_v1", JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const fmtCopyAmt = useCallback(
    (n: number) => (copyCfg.showCurrency ? money(n, cur) : fmt(n)),
    [copyCfg.showCurrency, cur]
  );

  const previewReportText = useMemo(() => {
    if (checkedRows.length === 0) return "";
    const parts: string[] = [];

    if (copyCfg.showHeader) {
      const distLabel = activeDistrict ? ` (${activeDistrict.name})` : "";
      parts.push(
        isRo
          ? `Case pentru ${formatShortDate(date)}${distLabel}:`
          : `Кассы за ${formatShortDate(date)}${distLabel}:`
      );
    }

    if (copyCfg.showSpots) {
      const lines = checkedRows.map((r) => {
        const bStr =
          copyCfg.showBarista && r.baristas.length > 0
            ? ` [${r.baristas.map(fmtName).join(", ")}]`
            : "";
        if (copyCfg.showSpotSplit && (r.card > 0 || r.cash > 0)) {
          const split = isRo
            ? `num. ${fmt(r.cash)} / card ${fmt(r.card)}`
            : `нал ${fmt(r.cash)} / карта ${fmt(r.card)}`;
          return `• ${r.loc}${bStr} — ${fmtCopyAmt(r.total)} (${split})`;
        }
        return `• ${r.loc}${bStr} — ${fmtCopyAmt(r.total)}`;
      });
      parts.push(lines.join("\n"));
    }

    const summaryLines: string[] = [];
    if (copyCfg.showTotalCash) {
      summaryLines.push(
        `${isRo ? "Numerar" : "Наличные"}: ${fmtCopyAmt(selectedCashTotal)}`
      );
    }
    if (copyCfg.showTotalCard) {
      summaryLines.push(
        `${isRo ? "Card" : "Карта"}: ${fmtCopyAmt(selectedCardTotal)}`
      );
    }
    if (copyCfg.showTotalAll) {
      summaryLines.push(
        `${isRo ? "Total" : "Итого"} (${checkedRows.length}): ${fmtCopyAmt(selectedTotal)}`
      );
    }

    if (summaryLines.length > 0) {
      if (copyCfg.showSpots) {
        parts.push("——————————");
      }
      parts.push(summaryLines.join("\n"));
    }

    return parts.join("\n");
  }, [
    checkedRows,
    copyCfg,
    activeDistrict,
    isRo,
    date,
    formatShortDate,
    fmtName,
    fmtCopyAmt,
    selectedCashTotal,
    selectedCardTotal,
    selectedTotal,
  ]);

  const copyPlainText = (text: string, key: string) => {
    if (!text) return;
    buzz();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedKey(null), 1600);
  };

  const scopedSpotSet = useMemo(() => new Set(scopedSpots), [scopedSpots]);

  const filteredWriteOffs = useMemo(() => {
    return (data?.writeOffs || []).filter((w) => {
      if (
        activeDistrict &&
        w.location !== "—" &&
        !scopedSpotSet.has(w.location)
      ) {
        return false;
      }
      if (!searchQ.trim()) return true;
      return (
        fuzzyScore(searchQ, [
          w.location,
          w.baristaName,
          fmtName(w.baristaName),
        ]) !== null
      );
    });
  }, [data, activeDistrict, scopedSpotSet, searchQ, fmtName]);

  const filteredGeneralWriteOffs = useMemo(() => {
    return (data?.generalWriteOffs || []).filter((g) => {
      if (
        activeDistrict &&
        g.location !== "—" &&
        !scopedSpotSet.has(g.location)
      ) {
        return false;
      }
      if (!searchQ.trim()) return true;
      return (
        fuzzyScore(searchQ, [
          g.location,
          g.baristaName,
          fmtName(g.baristaName),
          g.reason,
          ...g.items.map((i) => i.name),
        ]) !== null
      );
    });
  }, [data, activeDistrict, scopedSpotSet, searchQ, fmtName]);

  const visibleActiveBaristas = useMemo(() => {
    if (!activeDistrict || !baristaScopeOnlyDistrict) return activeBaristas;
    return activeBaristas.filter((b) => {
      const spot = b.primary_loc || b.last_loc;
      return Boolean(spot && scopedSpotSet.has(spot));
    });
  }, [activeBaristas, activeDistrict, baristaScopeOnlyDistrict, scopedSpotSet]);

  const districtBaristaCount = useMemo(() => {
    if (!activeDistrict) return activeBaristas.length;
    return activeBaristas.filter((b) => {
      const spot = b.primary_loc || b.last_loc;
      return Boolean(spot && scopedSpotSet.has(spot));
    }).length;
  }, [activeBaristas, activeDistrict, scopedSpotSet]);

  const woUnitLabel = (u: AdminWoUnit) => {
    if (u === "pcs") return isRo ? "buc" : "шт";
    if (u === "g") return isRo ? "g" : "г";
    if (u === "ml") return isRo ? "ml" : "мл";
    return isRo ? "l" : "л";
  };

  const woStepForUnit = (u: AdminWoUnit) => (u === "g" || u === "ml" ? 50 : 1);

  const openAdminWoSheet = () => {
    buzz();
    setWoLoc((prev) => prev || scopedSpots[0] || LOCATIONS[0]);
    setWoDateVal(date || getYesterdayYmd());
    setWoItemName("");
    setWoItemQty("1");
    setWoUnit("pcs");
    setWoEditingIdx(null);
    setWoItems([]);
    setWoReason("");
    setWoSheetOpen(true);
  };

  const cycleAdminWoUnit = () => {
    buzz();
    setWoUnit((prev) => {
      const next =
        ADMIN_WO_UNITS[(ADMIN_WO_UNITS.indexOf(prev) + 1) % ADMIN_WO_UNITS.length];
      if ((next === "g" || next === "ml") && woItemQty === "1") {
        setWoItemQty("100");
      } else if ((next === "pcs" || next === "l") && woItemQty === "100") {
        setWoItemQty("1");
      }
      return next;
    });
  };

  const handleAdminWoAddCustom = () => {
    const clean = woItemName.trim();
    if (!clean) return;
    buzz();
    const parsed = parseFloat(woItemQty.replace(",", "."));
    const qtyNum =
      Number.isFinite(parsed) && parsed > 0
        ? parsed
        : woUnit === "g" || woUnit === "ml"
          ? 100
          : 1;

    if (woEditingIdx !== null && woItems[woEditingIdx]) {
      setWoItems((prev) =>
        prev.map((it, i) =>
          i === woEditingIdx ? { name: clean, qtyNum, unit: woUnit } : it
        )
      );
      setWoEditingIdx(null);
    } else {
      setWoItems((prev) => [...prev, { name: clean, qtyNum, unit: woUnit }]);
    }
    setWoItemName("");
    setWoItemQty(woUnit === "g" || woUnit === "ml" ? "100" : "1");
  };

  const handleAdminWoQuickPick = (q: (typeof ADMIN_WO_QUICK)[number]) => {
    buzz();
    const label = isRo ? q.ro : q.ru;
    const defaultQty = q.unit === "g" || q.unit === "ml" ? "100" : "1";
    if (woEditingIdx === null && woItemName.trim() === label) {
      handleAdminWoAddCustom();
      return;
    }
    setWoEditingIdx(null);
    setWoItemName(label);
    setWoItemQty(defaultQty);
    setWoUnit(q.unit);
    woInputRef.current?.focus();
  };

  const bumpAdminWoItem = (idx: number, delta: number) => {
    buzz();
    setWoItems((prev) =>
      prev
        .map((it, i) => {
          if (i !== idx) return it;
          const next =
            Math.round((it.qtyNum + delta * woStepForUnit(it.unit)) * 10) / 10;
          return next <= 0 ? null : { ...it, qtyNum: next };
        })
        .filter((x): x is AdminWoDraftItem => x !== null)
    );
    if (woEditingIdx === idx) setWoEditingIdx(null);
  };

  const handleAdminCreateWriteOff = async () => {
    if (!woLoc || !woDateVal || woItems.length === 0 || woSaving) return;
    setWoSaving(true);
    buzz();
    try {
      const res = await fetch("/api/admin/writeoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: woLoc,
          date: woDateVal,
          reason: woReason,
          items: woItems.map((it) => ({
            name: it.name,
            qty: `${it.qtyNum} ${woUnitLabel(it.unit)}`,
          })),
        }),
      });
      if (res.ok) {
        setWoSheetOpen(false);
        await loadOverview(date);
      }
    } finally {
      setWoSaving(false);
    }
  };

  const handleAdminDeleteWriteOff = async (id: string) => {
    buzz();
    setData((prev) =>
      prev
        ? {
            ...prev,
            generalWriteOffs: prev.generalWriteOffs.filter((g) => g.id !== id),
          }
        : prev
    );
    await fetch(`/api/admin/writeoffs?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  };

  const filteredTransfers = useMemo(() => {
    return (data?.transfers || []).filter((tr) => {
      if (
        activeDistrict &&
        !scopedSpotSet.has(tr.from) &&
        !scopedSpotSet.has(tr.to)
      ) {
        return false;
      }
      if (!searchQ.trim()) return true;
      return (
        fuzzyScore(searchQ, [
          tr.from,
          tr.to,
          tr.baristaName,
          fmtName(tr.baristaName),
          ...tr.items.map((i) => i.name),
        ]) !== null
      );
    });
  }, [data, activeDistrict, scopedSpotSet, searchQ, fmtName]);

  const openNewDistrict = () => {
    buzz();
    setEditingDistrictId(null);
    setDistName("");
    setDistLocs([]);
    setDistSearch("");
    setDistrictModalOpen(true);
  };

  const openEditDistrict = (d: District) => {
    buzz();
    setEditingDistrictId(d.id);
    setDistName(d.name);
    setDistLocs([...d.locations]);
    setDistSearch("");
    setDistrictModalOpen(true);
  };

  const saveDistrict = async () => {
    if (!distName.trim() || distLocs.length === 0 || distBusy) return;
    setDistBusy(true);
    buzz();
    try {
      const res = await fetch("/api/admin/districts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingDistrictId,
          name: distName.trim(),
          locations: distLocs,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setDistrictModalOpen(false);
        await loadOverview(date);
        if (json.district?.id) {
          selectDistrict(json.district.id);
        }
      }
    } finally {
      setDistBusy(false);
    }
  };

  const deleteDistrict = async (id: string) => {
    buzz();
    await fetch(`/api/admin/districts?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (districtId === id) selectDistrict("all");
    setDistrictModalOpen(false);
    await loadOverview(date);
  };

  const handleCreateBarista = async (e: React.FormEvent) => {
    e.preventDefault();
    setBMsg(null);
    buzz();
    const res = await fetch("/api/admin/baristas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        name: newBName.trim(),
        pin: newBPin.trim(),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBMsg({
        kind: "err",
        text:
          json.error === "pin_taken"
            ? isRo
              ? "PIN deja ocupat"
              : "Этот PIN уже занят"
            : isRo
              ? "Verifică numele și PIN-ul (4–6 cifre)"
              : "Проверь имя и PIN (4–6 цифр)",
      });
      return;
    }
    setNewBName("");
    setNewBPin("");
    setBMsg({
      kind: "ok",
      text: isRo ? "Barista adăugat" : "Бариста добавлен",
    });
    await loadOverview(date);
  };

  const handleApproveBarista = async (b: AdminBarista) => {
    if (bBusy) return;
    setBBusy({ id: b.id, action: "approve" });
    setBMsg(null);
    buzz();
    try {
      const res = await fetch("/api/admin/baristas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", id: b.id }),
      });
      if (res.ok) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                baristas: prev.baristas.map((x) =>
                  x.id === b.id
                    ? { ...x, is_active: true, status: "active" }
                    : x
                ),
              }
            : prev
        );
        setBMsg({
          kind: "ok",
          text: isRo
            ? `${fmtName(b.name)} confirmat`
            : `${fmtName(b.name)} — доступ открыт`,
        });
      }
    } finally {
      setBBusy(null);
    }
  };

  const handleRejectBarista = async (b: AdminBarista) => {
    if (bBusy) return;
    setBBusy({ id: b.id, action: "reject" });
    setBMsg(null);
    buzz();
    try {
      const res = await fetch("/api/admin/baristas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject", id: b.id }),
      });
      if (res.ok) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                baristas: prev.baristas.filter((x) => x.id !== b.id),
              }
            : prev
        );
        setBMsg({
          kind: "ok",
          text: isRo
            ? `Cererea lui ${fmtName(b.name)} respinsă`
            : `Заявка ${fmtName(b.name)} отклонена`,
        });
      }
    } finally {
      setBBusy(null);
    }
  };

  const handleResetPin = async (id: string) => {
    if (bBusy) return;
    if (!/^\d{4,6}$/.test(resetPinVal.trim())) {
      setBMsg({
        kind: "err",
        text: isRo ? "PIN: 4–6 cifre" : "PIN должен быть 4–6 цифр",
      });
      return;
    }
    setBBusy({ id, action: "pin" });
    buzz();
    try {
      const res = await fetch("/api/admin/baristas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resetPin",
          id,
          pin: resetPinVal.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBMsg({
          kind: "err",
          text:
            json.error === "pin_taken"
              ? isRo
                ? "PIN deja ocupat"
                : "Этот PIN уже занят"
              : isRo
                ? "Eroare"
                : "Ошибка",
        });
        return;
      }
      setResetTargetId(null);
      setResetPinVal("");
      setBMsg({
        kind: "ok",
        text: isRo ? "PIN actualizat" : "PIN обновлён",
      });
    } finally {
      setBBusy(null);
    }
  };

  const handleDeleteBarista = async (b: AdminBarista) => {
    if (bBusy) return;
    setBBusy({ id: b.id, action: "delete" });
    setBMsg(null);
    buzz();
    try {
      const res = await fetch("/api/admin/baristas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: b.id }),
      });
      if (res.ok) {
        setDeleteTargetId(null);
        setResetTargetId((cur) => (cur === b.id ? null : cur));
        setData((prev) =>
          prev
            ? {
                ...prev,
                baristas: prev.baristas.filter((x) => x.id !== b.id),
              }
            : prev
        );
        setBMsg({
          kind: "ok",
          text: isRo
            ? `${fmtName(b.name)} șters`
            : `${fmtName(b.name)} удалён`,
        });
      }
    } finally {
      setBBusy(null);
    }
  };

  const handleToggleActive = async (b: AdminBarista) => {
    if (bBusy) return;
    setBBusy({ id: b.id, action: "toggle" });
    setBMsg(null);
    buzz();
    const nextActive = !b.is_active;
    try {
      const res = await fetch("/api/admin/baristas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleActive",
          id: b.id,
          isActive: nextActive,
        }),
      });
      if (res.ok) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                baristas: prev.baristas.map((x) =>
                  x.id === b.id
                    ? {
                        ...x,
                        is_active: nextActive,
                        status: nextActive ? "active" : "disabled",
                      }
                    : x
                ),
              }
            : prev
        );
      }
    } finally {
      setBBusy(null);
    }
  };

  const handleAdminLogout = async () => {
    buzz();
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.replace("/admin/login");
  };

  const filteredModalLocs = useMemo(() => {
    if (!distSearch.trim()) return LOCATIONS;
    return LOCATIONS.filter((l) => fuzzyScore(distSearch, [l]) !== null);
  }, [distSearch]);

  const yesterdayStr = mounted ? getYesterdayYmd() : "";
  const dirClass = tabDir ? ` panel-slide-${tabDir}` : "";

  return (
    <main className="adm-main">
      <header className="ios-topbar">
        <div className="ios-topbar-left">
          <div className="mark">{["l", "i", "k", "e"]}</div>
          <p className="auth-sub">
            {isRo ? "Panou manager" : "Панель менеджера"}
          </p>
        </div>

        <div className="ios-topbar-right">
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
          <button
            type="button"
            className="ios-pill-ghost"
            onClick={handleAdminLogout}
          >
            {isRo ? "Ieșire" : "Выйти"}
          </button>
        </div>
      </header>

      <Collapse open={pendingBaristas.length > 0 && tab !== "baristas"}>
        <button
          type="button"
          className="adm-pending-banner"
          onClick={() => {
            buzz();
            switchAdminTab("baristas");
          }}
        >
          <span className="adm-pdot" aria-hidden="true" />
          <span className="adm-pbanner-txt">
            {isRo
              ? `Cereri noi de acces: ${pendingBaristas.length}`
              : `Новые заявки на доступ: ${pendingBaristas.length}`}
          </span>
          <span className="adm-pbanner-cta">
            {isRo ? "Confirmă ›" : "Проверить ›"}
          </span>
        </button>
      </Collapse>

      <div className="adm-districts-bar">
        <div className="adm-districts">
          <button
            type="button"
            className={`adm-dchip${districtId === "all" ? " active" : ""}`}
            onClick={() => selectDistrict("all")}
          >
            <span>{isRo ? "Toate" : "Все точки"}</span>
            <span className="adm-dcnt">{LOCATIONS.length}</span>
          </button>

          {districts.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`adm-dchip${districtId === d.id ? " active" : ""}`}
              onClick={() => selectDistrict(d.id)}
            >
              <span>{d.name}</span>
              <span className="adm-dcnt">{d.locations.length}</span>
            </button>
          ))}
        </div>

        <div className="adm-dist-acts">
          {activeDistrict && (
            <button
              type="button"
              className="adm-icon-pill"
              aria-label={isRo ? "Editează zona" : "Изменить район"}
              onClick={() => openEditDistrict(activeDistrict)}
            >
              <svg viewBox="0 0 24 24">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          )}
          <button
            type="button"
            className="adm-icon-pill add"
            aria-label={isRo ? "Zonă nouă" : "Новый район"}
            onClick={openNewDistrict}
          >
            +
          </button>
        </div>
      </div>

      <section className="card adm-date-card">
        <div className="adm-date-bar">
          <button
            type="button"
            className="adm-day-nav"
            aria-label="Previous day"
            onClick={() => {
              buzz();
              setDate((d) => shiftDateYmd(d, -1));
            }}
          >
            ‹
          </button>
          <div className="adm-date-mid">
            <DatePicker value={date} onChange={setDate} quickDate="yesterday" />
          </div>
          <button
            type="button"
            className="adm-day-nav"
            aria-label="Next day"
            onClick={() => {
              buzz();
              setDate((d) => shiftDateYmd(d, 1));
            }}
          >
            ›
          </button>
          {yesterdayStr && date !== yesterdayStr && (
            <button
              type="button"
              className="adm-yest-btn"
              onClick={() => {
                buzz();
                setDate(yesterdayStr);
              }}
            >
              {isRo ? "Ieri" : "Вчера"}
            </button>
          )}
        </div>
      </section>

      <SegmentedControl
        size="nav"
        items={[
          {
            id: "cash",
            label: isRo ? "Case" : "Кассы",
            icon: (
              <svg viewBox="0 0 24 24">
                <rect x="2" y="6" width="20" height="12" rx="3" />
                <circle cx="12" cy="12" r="2.5" />
              </svg>
            ),
          },
          {
            id: "writeoffs",
            label: isRo ? "Casări" : "Списания",
            icon: (
              <svg viewBox="0 0 24 24">
                <path d="M9 3h6v4l3 11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L9 7V3Z" />
                <path d="M8 13h8" />
              </svg>
            ),
          },
          {
            id: "transfers",
            label: isRo ? "Transfer" : "Перемещ.",
            icon: (
              <svg viewBox="0 0 24 24">
                <path d="M4 8h15m0 0-4-4m4 4-4 4" />
                <path d="M20 16H5m0 0 4-4m-4 4 4 4" />
              </svg>
            ),
          },
          {
            id: "baristas",
            label: isRo ? "Barista" : "Баристы",
            badge: pendingBaristas.length,
            icon: (
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 19.5c1.5-3 4-4.5 7-4.5s5.5 1.5 7 4.5" />
              </svg>
            ),
          },
        ]}
        value={tab}
        onChange={switchAdminTab}
        className="main-nav-seg"
      />

      {loading && !data ? (
        <div className="card adm-loading-card">
          <span className="adm-spinner" aria-hidden="true" />
          <span>{isRo ? "Se încarcă…" : "Загрузка данных…"}</span>
        </div>
      ) : (
        <div className={`adm-body${loading ? " syncing" : ""}`}>
          {tab === "cash" && (
            <section className={`card adm-panel adm-min-card${dirClass}`}>
              {/* Minimalist 3-Metric Summary (Наличные · Карта · Итого) */}
              <div className="adm-hero-v2">
                <div className="adm-hero-top">
                  <span className="adm-hero-cap">
                    {isRo ? "Predat" : "Сдали"}:{" "}
                    <b>
                      {submittedCount} / {scopedSpots.length}
                    </b>
                  </span>
                  <span className="adm-hero-pct">{submittedPct}%</span>
                </div>

                <div className="adm-hero-prog" aria-hidden="true">
                  <span style={{ width: `${submittedPct}%` }} />
                </div>

                <div className="adm-tri-grid">
                  <button
                    type="button"
                    className={`adm-tri-tile cash${
                      copiedKey === "tile-cash" ? " copied" : ""
                    }`}
                    disabled={checkedRows.length === 0}
                    onClick={() =>
                      copyPlainText(fmtCopyAmt(selectedCashTotal), "tile-cash")
                    }
                  >
                    <span className="adm-tri-lbl">
                      {isRo ? "Numerar" : "Наличные"}
                    </span>
                    <b key={selectedCashTotal} className="adm-tri-val">
                      {copiedKey === "tile-cash"
                        ? "✓"
                        : fmtMoney(selectedCashTotal)}
                    </b>
                  </button>

                  <button
                    type="button"
                    className={`adm-tri-tile pay-card${
                      copiedKey === "tile-card" ? " copied" : ""
                    }`}
                    disabled={checkedRows.length === 0}
                    onClick={() =>
                      copyPlainText(fmtCopyAmt(selectedCardTotal), "tile-card")
                    }
                  >
                    <span className="adm-tri-lbl">
                      {isRo ? "Card" : "Карта"}
                    </span>
                    <b key={selectedCardTotal} className="adm-tri-val">
                      {copiedKey === "tile-card"
                        ? "✓"
                        : fmtMoney(selectedCardTotal)}
                    </b>
                  </button>

                  <button
                    type="button"
                    className={`adm-tri-tile total${
                      copiedKey === "tile-total" ? " copied" : ""
                    }`}
                    disabled={checkedRows.length === 0}
                    onClick={() =>
                      copyPlainText(fmtCopyAmt(selectedTotal), "tile-total")
                    }
                  >
                    <span className="adm-tri-lbl">
                      {isRo ? "Total" : "Итого"}
                    </span>
                    <b key={selectedTotal} className="adm-tri-val">
                      {copiedKey === "tile-total"
                        ? "✓"
                        : fmtMoney(selectedTotal)}
                    </b>
                  </button>
                </div>

                <button
                  type="button"
                  className="wo-pill-cta adm-copy-trigger"
                  disabled={checkedRows.length === 0}
                  onClick={() => {
                    buzz();
                    setCopySheetOpen(true);
                  }}
                >
                  <svg className="tr-ico" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="9" y="9" width="11" height="11" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>
                    {isRo
                      ? `Copiază (${checkedRows.length})…`
                      : `Скопировать (${checkedRows.length})…`}
                  </span>
                </button>
              </div>

              <div className="adm-cash-tools">
                <SegmentedControl
                  size="sm"
                  items={[
                    { id: "all", label: isRo ? "Toate" : "Все" },
                    { id: "submitted", label: isRo ? "Cu casă" : "С кассой" },
                    { id: "missing", label: isRo ? "Lipsă" : "Не сдали" },
                  ]}
                  value={cashFilter}
                  onChange={setCashFilter}
                />

                <div className="adm-sel-links">
                  <button
                    type="button"
                    onClick={() => {
                      buzz();
                      const next: Record<string, boolean> = {};
                      scopedSpots.forEach((l) => (next[l] = true));
                      setSelectedSpots(next);
                    }}
                  >
                    {isRo ? "Toate" : "Все"}
                  </button>
                  <span className="adm-dot-sep" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      buzz();
                      const next: Record<string, boolean> = {};
                      cashRows.forEach((r) => (next[r.loc] = r.total > 0));
                      setSelectedSpots(next);
                    }}
                  >
                    {isRo ? "Cu casă" : "С кассой"}
                  </button>
                  <span className="adm-dot-sep" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      buzz();
                      setSelectedSpots({});
                    }}
                  >
                    {isRo ? "Nimic" : "Снять"}
                  </button>
                </div>
              </div>

              {visibleCashRows.length > 0 ? (
                <div
                  key={`${date}-${districtId}-${cashFilter}`}
                  className="adm-cash-list"
                >
                  {visibleCashRows.map((row, idx) => {
                    const checked = Boolean(selectedSpots[row.loc]);
                    return (
                      <button
                        key={row.loc}
                        type="button"
                        style={
                          { "--i": Math.min(idx, 12) } as React.CSSProperties
                        }
                        className={`adm-cash-row adm-stagger${
                          checked ? " checked" : ""
                        }${row.total === 0 ? " missing" : ""}`}
                        onClick={() => {
                          buzz();
                          setSelectedSpots((prev) => ({
                            ...prev,
                            [row.loc]: !prev[row.loc],
                          }));
                        }}
                      >
                        <span className="adm-chk">{checked ? "✓" : ""}</span>
                        <span className="adm-crow-info">
                          <b>{row.loc}</b>
                          {row.baristas.length > 0 && (
                            <small>{row.baristas.map(fmtName).join(", ")}</small>
                          )}
                        </span>
                        <span className="adm-crow-right">
                          <span className="adm-crow-val">
                            {row.total > 0 ? fmtMoney(row.total) : "—"}
                          </span>
                          {row.total > 0 && (row.card > 0 || row.cash > 0) && (
                            <span className="adm-crow-split">
                              {row.cash > 0 && (
                                <em className="split-cash">
                                  {isRo ? "Num." : "Нал"} {fmt(row.cash)}
                                </em>
                              )}
                              {row.card > 0 && (
                                <em className="split-card">
                                  {isRo ? "Card" : "Карта"} {fmt(row.card)}
                                </em>
                              )}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="empty-msg">
                  {cashFilter === "missing"
                    ? isRo
                      ? "Toate punctele au predat casa"
                      : "Все точки уже сдали кассу"
                    : isRo
                      ? "Nicio casă înregistrată"
                      : "Пока никто не сдал кассу"}
                </p>
              )}
            </section>
          )}

          {tab === "writeoffs" && (
            <section className={`card adm-panel adm-min-card${dirClass}`}>
              <button
                type="button"
                className="wo-pill-cta adm-wo-create-btn"
                onClick={openAdminWoSheet}
              >
                <span>+</span>
                <span>
                  {isRo ? "Creează casare" : "Создать списание"}
                </span>
              </button>

              <SegmentedControl
                size="sm"
                items={[
                  {
                    id: "all",
                    label: `${isRo ? "Toate" : "Все"} (${
                      filteredGeneralWriteOffs.length + filteredWriteOffs.length
                    })`,
                  },
                  {
                    id: "general",
                    label: `${isRo ? "Generale" : "Обычные"} (${
                      filteredGeneralWriteOffs.length
                    })`,
                  },
                  {
                    id: "halva",
                    label: `${isRo ? "Halva" : "Халва"} (${
                      filteredWriteOffs.length
                    })`,
                  },
                ]}
                value={woFilter}
                onChange={setWoFilter}
                className="adm-wo-seg"
              />

              <IosSearchBar
                value={searchQ}
                onChange={setSearchQ}
                placeholder={
                  isRo
                    ? "Caută punct, barista sau produs…"
                    : "Поиск точки, баристы или товара…"
                }
                className="adm-search"
              />

              {(woFilter === "all" || woFilter === "general") &&
                filteredGeneralWriteOffs.length > 0 && (
                  <div className="tr-hist-cards">
                    {filteredGeneralWriteOffs.map((g, idx) => (
                      <article
                        key={g.id}
                        className="tr-hist-item adm-gwo-card"
                        style={
                          { "--i": Math.min(idx, 10) } as React.CSSProperties
                        }
                      >
                        <div className="tr-hist-top">
                          <div className="tr-hist-route">
                            <span className="tr-spot-chip from">
                              {g.location}
                            </span>
                            {g.byAdmin && (
                              <span className="wo-mgr-tag">
                                {isRo ? "Manager" : "Менеджер"}
                              </span>
                            )}
                            {g.reason && (
                              <span className="gwo-reason-badge">
                                {g.reason}
                              </span>
                            )}
                          </div>
                          <div className="adm-gwo-right">
                            <span className="adm-tr-time">
                              {formatTime(g.createdAt)}
                            </span>
                            {g.byAdmin && (
                              <div className="wo-hist-panel">
                                <button
                                  type="button"
                                  className="wo-hist-act danger"
                                  aria-label={t.shifts.deleteAria}
                                  onClick={() =>
                                    handleAdminDeleteWriteOff(g.id)
                                  }
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        {!g.byAdmin && (
                          <div className="tr-hist-date">
                            {fmtName(g.baristaName)}
                          </div>
                        )}
                        <div className="tr-tags">
                          {g.items.map((it, i) => (
                            <span key={i} className="tr-tag">
                              {it.name}
                              {it.qty && <b>{it.qty}</b>}
                            </span>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                )}

              {(woFilter === "all" || woFilter === "halva") &&
                filteredWriteOffs.length > 0 && (
                  <div className="calc-hist-cards">
                    {filteredWriteOffs.map((w) => (
                      <div key={w.id} className="calc-hcard">
                        <div className="calc-hcard-left">
                          <div className="calc-hpills">
                            <span className="tr-spot-chip from">
                              {w.location}
                            </span>
                            <span className="ct-pill halva">
                              {fmt(w.halva)} {t.calc.unitG}
                            </span>
                            <span className="ct-pill syrup">
                              {fmt(w.syrup)} {t.calc.unitG}
                            </span>
                          </div>
                          <span className="calc-hmeta">
                            {fmtName(w.baristaName)} · {fmt(w.net)}{" "}
                            {t.calc.unitG} ({fmt(w.preps)} {t.calc.prepsShort}) ·{" "}
                            {formatTime(w.createdAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              {((woFilter === "all" &&
                filteredGeneralWriteOffs.length === 0 &&
                filteredWriteOffs.length === 0) ||
                (woFilter === "general" &&
                  filteredGeneralWriteOffs.length === 0) ||
                (woFilter === "halva" && filteredWriteOffs.length === 0)) && (
                <p className="empty-msg">
                  {isRo
                    ? "Fără casări în această zi"
                    : "Нет списаний за этот день"}
                </p>
              )}
            </section>
          )}

          {tab === "transfers" && (
            <section className={`card adm-panel${dirClass}`}>
              <IosSearchBar
                value={searchQ}
                onChange={setSearchQ}
                placeholder={
                  isRo
                    ? "Caută punct, barista sau poziție…"
                    : "Поиск точки, баристы или позиции…"
                }
              />

              {filteredTransfers.length > 0 ? (
                <div className="tr-hist-cards">
                  {filteredTransfers.map((rec, idx) => (
                    <article
                      key={rec.id}
                      className="tr-hist-item"
                      style={
                        { "--i": Math.min(idx, 10) } as React.CSSProperties
                      }
                    >
                      <div className="tr-hist-top">
                        <div className="tr-hist-route">
                          <span className="tr-spot-chip from">{rec.from}</span>
                          <span className="tr-arrow">→</span>
                          <span className="tr-spot-chip to">{rec.to}</span>
                        </div>
                        <span className="adm-tr-time">
                          {formatTime(rec.createdAt)}
                        </span>
                      </div>
                      <div className="tr-hist-date">
                        {fmtName(rec.baristaName)}
                      </div>
                      <div className="tr-tags">
                        {rec.items.map((it, i) => (
                          <span key={i} className="tr-tag">
                            {it.name}
                            {it.qty && <b>{it.qty}</b>}
                          </span>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="empty-msg">
                  {isRo
                    ? "Fără transferuri în această zi"
                    : "Нет перемещений за этот день"}
                </p>
              )}
            </section>
          )}

          {tab === "baristas" && (
            <div className={`adm-b-stack${dirClass}`}>
              {pendingBaristas.length > 0 && (
                <section className="card adm-panel adm-pending-box">
                  <div className="adm-sec-head">
                    <span className="adm-pdot" aria-hidden="true" />
                    <h2>
                      {isRo
                        ? "Așteaptă confirmare"
                        : "Ожидают подтверждения"}
                    </h2>
                    <span className="adm-sec-cnt">{pendingBaristas.length}</span>
                  </div>

                  <div className="adm-b-list">
                    {pendingBaristas.map((b) => {
                      const rowBusy = bBusy?.id === b.id;
                      return (
                        <div
                          key={b.id}
                          className={`adm-b-row pending${
                            rowBusy ? " is-busy" : ""
                          }`}
                        >
                          <div className="adm-b-info">
                            <b>{fmtName(b.name)}</b>
                            <small>
                              {formatCreatedShort(
                                b.created_at,
                                t.shifts.monthsShort
                              )}
                            </small>
                          </div>
                          <div className="adm-b-acts">
                            <button
                              type="button"
                              className="adm-sm-btn approve"
                              disabled={Boolean(bBusy)}
                              onClick={() => handleApproveBarista(b)}
                            >
                              {rowBusy && bBusy?.action === "approve" ? (
                                <span className="adm-btn-spin light" />
                              ) : (
                                <>✓ {isRo ? "Confirmă" : "Принять"}</>
                              )}
                            </button>
                            <button
                              type="button"
                              className="adm-sm-btn danger"
                              disabled={Boolean(bBusy)}
                              aria-label={isRo ? "Respinge" : "Отклонить"}
                              onClick={() => handleRejectBarista(b)}
                            >
                              {rowBusy && bBusy?.action === "reject" ? (
                                <span className="adm-btn-spin" />
                              ) : (
                                "×"
                              )}
                            </button>
                          </div>
                          {rowBusy && (
                            <span
                              className="adm-row-prog"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="card adm-panel">
                <div className="adm-sec-head">
                  <h2>{isRo ? "Adaugă barista" : "Добавить баристу"}</h2>
                </div>
                <form onSubmit={handleCreateBarista} className="adm-b-add">
                  <input
                    type="text"
                    className="adm-b-name"
                    placeholder={isRo ? "Nume" : "Имя"}
                    maxLength={40}
                    value={newBName}
                    onChange={(e) => setNewBName(e.target.value)}
                  />
                  <input
                    type="text"
                    className="adm-b-pin"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="PIN (4-6)"
                    value={newBPin}
                    onChange={(e) =>
                      setNewBPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                  />
                  <button
                    type="submit"
                    className="adm-add-btn"
                    disabled={
                      newBName.trim().length < 2 || newBPin.trim().length < 4
                    }
                    aria-label={isRo ? "Adaugă" : "Добавить"}
                  >
                    +
                  </button>
                </form>
                {bMsg && (
                  <p className={`adm-b-msg ${bMsg.kind}`}>{bMsg.text}</p>
                )}

                <div className="adm-sec-head" style={{ marginTop: 16 }}>
                  <h2>{isRo ? "Activi" : "Активные"}</h2>
                  <span className="adm-sec-cnt">
                    {visibleActiveBaristas.length}
                  </span>
                </div>

                {activeDistrict && (
                  <SegmentedControl
                    size="sm"
                    items={[
                      {
                        id: "all",
                        label: `${isRo ? "Toți" : "Все"} (${
                          activeBaristas.length
                        })`,
                      },
                      {
                        id: "dist",
                        label: `${activeDistrict.name} (${districtBaristaCount})`,
                      },
                    ]}
                    value={baristaScopeOnlyDistrict ? "dist" : "all"}
                    onChange={(v) => setBaristaScopeOnlyDistrict(v === "dist")}
                    className="adm-b-dist-seg"
                  />
                )}

                {visibleActiveBaristas.length > 0 ? (
                  <div className="adm-b-list">
                    {visibleActiveBaristas.map((b) => {
                      const isResetting = resetTargetId === b.id;
                      const isDeleting = deleteTargetId === b.id;
                      const rowBusy = bBusy?.id === b.id;
                      const mainSpot = b.primary_loc || b.last_loc;
                      return (
                        <div
                          key={b.id}
                          className={`adm-b-card${rowBusy ? " is-busy" : ""}`}
                        >
                          <div className="adm-b-row">
                            <div className="adm-b-info">
                              <b>{fmtName(b.name)}</b>
                              <div className="adm-b-meta">
                                {mainSpot ? (
                                  <span className="adm-spot-pill">
                                    {mainSpot}
                                    {(b.primary_loc_shifts || 0) > 0 && (
                                      <em>· {b.primary_loc_shifts}</em>
                                    )}
                                  </span>
                                ) : (
                                  <small>
                                    {isRo ? "Fără ture" : "Нет смен"}
                                  </small>
                                )}
                              </div>
                            </div>
                            <div className="adm-b-acts">
                              <button
                                type="button"
                                className={`adm-sm-btn${
                                  isResetting ? " active" : ""
                                }`}
                                disabled={Boolean(bBusy)}
                                onClick={() => {
                                  buzz();
                                  setDeleteTargetId(null);
                                  setResetTargetId(isResetting ? null : b.id);
                                  setResetPinVal("");
                                }}
                              >
                                PIN
                              </button>
                              <button
                                type="button"
                                className={`adm-sm-btn del-txt${
                                  isDeleting ? " active" : ""
                                }`}
                                disabled={Boolean(bBusy)}
                                onClick={() => {
                                  buzz();
                                  setResetTargetId(null);
                                  setDeleteTargetId(isDeleting ? null : b.id);
                                }}
                              >
                                {rowBusy && bBusy?.action === "delete" ? (
                                  <span className="adm-btn-spin" />
                                ) : isRo ? (
                                  "Șterge"
                                ) : (
                                  "Удалить"
                                )}
                              </button>
                            </div>
                          </div>

                          <Collapse open={isResetting}>
                            <div className="adm-pin-drawer">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                placeholder={
                                  isRo ? "PIN nou (4–6)" : "Новый PIN (4–6)"
                                }
                                value={resetPinVal}
                                onChange={(e) =>
                                  setResetPinVal(
                                    e.target.value
                                      .replace(/\D/g, "")
                                      .slice(0, 6)
                                  )
                                }
                              />
                              <button
                                type="button"
                                className="adm-sm-btn ok"
                                disabled={Boolean(bBusy)}
                                onClick={() => handleResetPin(b.id)}
                              >
                                {rowBusy && bBusy?.action === "pin" ? (
                                  <span className="adm-btn-spin light" />
                                ) : isRo ? (
                                  "Salvează"
                                ) : (
                                  "Сохранить"
                                )}
                              </button>
                              <button
                                type="button"
                                className="adm-sm-btn"
                                disabled={Boolean(bBusy)}
                                onClick={() => setResetTargetId(null)}
                              >
                                ×
                              </button>
                            </div>
                          </Collapse>

                          <Collapse open={isDeleting}>
                            <div className="adm-del-drawer">
                              <span>
                                {isRo
                                  ? `Ștergi contul lui ${fmtName(b.name)}?`
                                  : `Удалить баристу ${fmtName(b.name)}?`}
                              </span>
                              <div className="adm-del-acts">
                                <button
                                  type="button"
                                  className="adm-sm-btn danger-solid"
                                  disabled={Boolean(bBusy)}
                                  onClick={() => handleDeleteBarista(b)}
                                >
                                  {rowBusy && bBusy?.action === "delete" ? (
                                    <span className="adm-btn-spin light" />
                                  ) : isRo ? (
                                    "Da, șterge"
                                  ) : (
                                    "Удалить"
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className="adm-sm-btn"
                                  disabled={Boolean(bBusy)}
                                  onClick={() => setDeleteTargetId(null)}
                                >
                                  {t.picker.cancel}
                                </button>
                              </div>
                            </div>
                          </Collapse>

                          {rowBusy && (
                            <span
                              className="adm-row-prog"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="empty-msg">
                    {isRo ? "Niciun barista activ" : "Нет активных барист"}
                  </p>
                )}

                {disabledBaristas.length > 0 && (
                  <>
                    <div className="adm-sec-head" style={{ marginTop: 16 }}>
                      <h2>{isRo ? "Dezactivați" : "Отключённые"}</h2>
                      <span className="adm-sec-cnt">
                        {disabledBaristas.length}
                      </span>
                    </div>
                    <div className="adm-b-list">
                      {disabledBaristas.map((b) => {
                        const rowBusy = bBusy?.id === b.id;
                        const mainSpot = b.primary_loc || b.last_loc;
                        return (
                          <div
                            key={b.id}
                            className={`adm-b-row inactive${
                              rowBusy ? " is-busy" : ""
                            }`}
                          >
                            <div className="adm-b-info">
                              <b>{fmtName(b.name)}</b>
                              <small>{mainSpot || "—"}</small>
                            </div>
                            <div className="adm-b-acts">
                              <button
                                type="button"
                                className="adm-sm-btn approve"
                                disabled={Boolean(bBusy)}
                                onClick={() => handleToggleActive(b)}
                              >
                                {rowBusy && bBusy?.action === "toggle" ? (
                                  <span className="adm-btn-spin light" />
                                ) : isRo ? (
                                  "Activează"
                                ) : (
                                  "Вкл"
                                )}
                              </button>
                              <button
                                type="button"
                                className="adm-sm-btn danger"
                                disabled={Boolean(bBusy)}
                                aria-label={isRo ? "Șterge" : "Удалить"}
                                onClick={() => handleDeleteBarista(b)}
                              >
                                {rowBusy && bBusy?.action === "delete" ? (
                                  <span className="adm-btn-spin" />
                                ) : (
                                  "×"
                                )}
                              </button>
                            </div>
                            {rowBusy && (
                              <span
                                className="adm-row-prog"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      <BottomSheet
        open={districtModalOpen}
        onClose={() => setDistrictModalOpen(false)}
        className="adm-dist-sheet"
      >
        <div className="sheet-bar">
          <button
            type="button"
            className="sheet-act ghost"
            onClick={() => setDistrictModalOpen(false)}
          >
            {t.picker.cancel}
          </button>
          <strong>
            {editingDistrictId
              ? isRo
                ? "Editare zonă"
                : "Район"
              : isRo
                ? "Zonă nouă"
                : "Новый район"}
          </strong>
          <button
            type="button"
            className="sheet-act done"
            disabled={!distName.trim() || distLocs.length === 0 || distBusy}
            onClick={saveDistrict}
          >
            {t.picker.done}
          </button>
        </div>

        <div className="adm-dist-inputs">
          <input
            type="text"
            className="adm-sheet-inp"
            maxLength={40}
            placeholder={
              isRo
                ? "Denumire (ex. Râșcani, Punctele mele)"
                : "Название (напр. Рышкановка, Мои точки)"
            }
            value={distName}
            onChange={(e) => setDistName(e.target.value)}
          />
          <IosSearchBar
            value={distSearch}
            onChange={setDistSearch}
            placeholder={t.picker.searchPlaceholder}
          />
        </div>

        <div className="adm-dist-meta">
          <span>
            {isRo ? "Selectate" : "Выбрано"}: <b>{distLocs.length}</b> /{" "}
            {LOCATIONS.length}
          </span>
          {distLocs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                buzz();
                setDistLocs([]);
              }}
            >
              {isRo ? "Curăță" : "Сбросить"}
            </button>
          )}
        </div>

        <div className="adm-dist-list">
          {filteredModalLocs.map((loc) => {
            const checked = distLocs.includes(loc);
            return (
              <button
                key={loc}
                type="button"
                className={`adm-loc-pick${checked ? " checked" : ""}`}
                onClick={() => {
                  buzz();
                  setDistLocs((prev) =>
                    prev.includes(loc)
                      ? prev.filter((x) => x !== loc)
                      : [...prev, loc]
                  );
                }}
              >
                <span>{loc}</span>
                <b>{checked ? "✓" : ""}</b>
              </button>
            );
          })}
        </div>

        {editingDistrictId && (
          <button
            type="button"
            className="adm-dist-del"
            onClick={() => deleteDistrict(editingDistrictId)}
          >
            {isRo ? "Șterge zona" : "Удалить район"}
          </button>
        )}
      </BottomSheet>

      {/* Customizable Report Copy Configurator BottomSheet */}
      <BottomSheet
        open={copySheetOpen}
        onClose={() => setCopySheetOpen(false)}
        ariaLabel={isRo ? "Copiere raport" : "Копирование отчёта"}
        className="adm-copy-sheet"
      >
        <div className="adm-cs-head">
          <strong>
            {isRo ? "Configurare copiere" : "Настройка копирования"}
          </strong>
          <button
            type="button"
            className="ios-pill-ghost"
            onClick={() => setCopySheetOpen(false)}
          >
            {t.picker.done}
          </button>
        </div>

        {/* 1-Tap Quick Copy Pills for the 3 Totals */}
        <div className="adm-cs-quick">
          <button
            type="button"
            className={`adm-cs-qpill${copiedKey === "q-cash" ? " copied" : ""}`}
            onClick={() =>
              copyPlainText(
                `${isRo ? "Numerar" : "Наличные"}: ${fmtCopyAmt(selectedCashTotal)}`,
                "q-cash"
              )
            }
          >
            <span>{isRo ? "Numerar" : "Наличные"}</span>
            <b>
              {copiedKey === "q-cash" ? "✓" : fmtCopyAmt(selectedCashTotal)}
            </b>
          </button>

          <button
            type="button"
            className={`adm-cs-qpill${copiedKey === "q-card" ? " copied" : ""}`}
            onClick={() =>
              copyPlainText(
                `${isRo ? "Card" : "Карта"}: ${fmtCopyAmt(selectedCardTotal)}`,
                "q-card"
              )
            }
          >
            <span>{isRo ? "Card" : "Карта"}</span>
            <b>
              {copiedKey === "q-card" ? "✓" : fmtCopyAmt(selectedCardTotal)}
            </b>
          </button>

          <button
            type="button"
            className={`adm-cs-qpill${copiedKey === "q-total" ? " copied" : ""}`}
            onClick={() =>
              copyPlainText(
                `${isRo ? "Total" : "Итого"}: ${fmtCopyAmt(selectedTotal)}`,
                "q-total"
              )
            }
          >
            <span>{isRo ? "Total" : "Итого"}</span>
            <b>{copiedKey === "q-total" ? "✓" : fmtCopyAmt(selectedTotal)}</b>
          </button>

          <button
            type="button"
            className={`adm-cs-qpill accent${
              copiedKey === "q-trio" ? " copied" : ""
            }`}
            onClick={() =>
              copyPlainText(
                [
                  `${isRo ? "Numerar" : "Наличные"}: ${fmtCopyAmt(selectedCashTotal)}`,
                  `${isRo ? "Card" : "Карта"}: ${fmtCopyAmt(selectedCardTotal)}`,
                  `${isRo ? "Total" : "Итого"}: ${fmtCopyAmt(selectedTotal)}`,
                ].join("\n"),
                "q-trio"
              )
            }
          >
            <span>{isRo ? "Toate 3" : "Все 3 итога"}</span>
            <b>{copiedKey === "q-trio" ? "✓" : "⎘"}</b>
          </button>
        </div>

        {/* Toggle Pills: What to include */}
        <div className="adm-cs-sec">
          <span className="adm-cs-lbl">
            {isRo ? "Totale generale (toate punctele)" : "Общие итоги (все точки)"}
          </span>
          <div className="adm-cs-pills">
            <button
              type="button"
              className={`adm-cs-toggle${copyCfg.showTotalCash ? " on" : ""}`}
              aria-pressed={copyCfg.showTotalCash}
              onClick={() => toggleCopyCfg("showTotalCash")}
            >
              <span>{isRo ? "Numerar" : "Наличные"}</span>
              <i>{copyCfg.showTotalCash ? "✓" : "+"}</i>
            </button>
            <button
              type="button"
              className={`adm-cs-toggle${copyCfg.showTotalCard ? " on" : ""}`}
              aria-pressed={copyCfg.showTotalCard}
              onClick={() => toggleCopyCfg("showTotalCard")}
            >
              <span>{isRo ? "Card" : "Карта"}</span>
              <i>{copyCfg.showTotalCard ? "✓" : "+"}</i>
            </button>
            <button
              type="button"
              className={`adm-cs-toggle${copyCfg.showTotalAll ? " on" : ""}`}
              aria-pressed={copyCfg.showTotalAll}
              onClick={() => toggleCopyCfg("showTotalAll")}
            >
              <span>{isRo ? "Total" : "Итого"}</span>
              <i>{copyCfg.showTotalAll ? "✓" : "+"}</i>
            </button>
          </div>
        </div>

        <div className="adm-cs-sec">
          <span className="adm-cs-lbl">
            {isRo ? "Detalii raport" : "Детали отчёта"}
          </span>
          <div className="adm-cs-pills">
            <button
              type="button"
              className={`adm-cs-toggle${copyCfg.showHeader ? " on" : ""}`}
              aria-pressed={copyCfg.showHeader}
              onClick={() => toggleCopyCfg("showHeader")}
            >
              <span>{isRo ? "Dată / Zonă" : "Дата и район"}</span>
              <i>{copyCfg.showHeader ? "✓" : "+"}</i>
            </button>
            <button
              type="button"
              className={`adm-cs-toggle${copyCfg.showSpots ? " on" : ""}`}
              aria-pressed={copyCfg.showSpots}
              onClick={() => toggleCopyCfg("showSpots")}
            >
              <span>{isRo ? "Lista puncte" : "По точкам"}</span>
              <i>{copyCfg.showSpots ? "✓" : "+"}</i>
            </button>
            {copyCfg.showSpots && (
              <>
                <button
                  type="button"
                  className={`adm-cs-toggle${copyCfg.showSpotSplit ? " on" : ""}`}
                  aria-pressed={copyCfg.showSpotSplit}
                  onClick={() => toggleCopyCfg("showSpotSplit")}
                >
                  <span>{isRo ? "Num./Card pe punct" : "Нал/Карта точек"}</span>
                  <i>{copyCfg.showSpotSplit ? "✓" : "+"}</i>
                </button>
                <button
                  type="button"
                  className={`adm-cs-toggle${copyCfg.showBarista ? " on" : ""}`}
                  aria-pressed={copyCfg.showBarista}
                  onClick={() => toggleCopyCfg("showBarista")}
                >
                  <span>{isRo ? "Barista" : "Бариста"}</span>
                  <i>{copyCfg.showBarista ? "✓" : "+"}</i>
                </button>
              </>
            )}
            <button
              type="button"
              className={`adm-cs-toggle${copyCfg.showCurrency ? " on" : ""}`}
              aria-pressed={copyCfg.showCurrency}
              onClick={() => toggleCopyCfg("showCurrency")}
            >
              <span>{isRo ? `Monedă (${cur})` : `Валюта (${cur})`}</span>
              <i>{copyCfg.showCurrency ? "✓" : "+"}</i>
            </button>
          </div>
        </div>

        {/* Live Preview */}
        <div className="adm-cs-preview">
          <pre>
            {previewReportText ||
              (isRo
                ? "Selectează cel puțin un bloc…"
                : "Выбери хотя бы один пункт…")}
          </pre>
        </div>

        <button
          type="button"
          className={`wo-pill-cta adm-cs-submit${
            copiedKey === "custom-report" ? " saved" : ""
          }`}
          disabled={!previewReportText}
          onClick={() => copyPlainText(previewReportText, "custom-report")}
        >
          {copiedKey === "custom-report"
            ? isRo
              ? "✓ Copiat"
              : "✓ Скопировано"
            : isRo
              ? "Copiază raportul"
              : "Скопировать отчёт"}
        </button>
      </BottomSheet>

      {/* Admin Write-Off Creator BottomSheet */}
      <BottomSheet
        open={woSheetOpen}
        onClose={() => setWoSheetOpen(false)}
        ariaLabel={isRo ? "Creează casare" : "Создать списание"}
        className="adm-wo-sheet"
      >
        <div className="adm-cs-head">
          <strong>{isRo ? "Casare nouă" : "Новое списание"}</strong>
          <button
            type="button"
            className="ios-pill-ghost"
            onClick={() => setWoSheetOpen(false)}
          >
            {t.picker.cancel}
          </button>
        </div>

        <div className="wo-ctx-row" style={{ marginBottom: 0 }}>
          <div className="wo-ctx-spot">
            <LocationPicker
              value={woLoc}
              locations={LOCATIONS}
              onChange={(val) => setWoLoc(val || "")}
            />
          </div>
          <div className="wo-ctx-date">
            <DatePicker
              value={woDateVal}
              onChange={setWoDateVal}
              quickDate="yesterday"
            />
          </div>
        </div>

        <div
          className={`wo-input-bar${woEditingIdx !== null ? " editing" : ""}`}
        >
          <input
            ref={woInputRef}
            type="text"
            className="wo-name-field"
            placeholder={isRo ? "Ce casezi?…" : "Что списать?…"}
            value={woItemName}
            onChange={(e) => setWoItemName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAdminWoAddCustom();
              } else if (e.key === "Escape" && woEditingIdx !== null) {
                setWoEditingIdx(null);
                setWoItemName("");
              }
            }}
          />
          <input
            type="text"
            inputMode="decimal"
            className="wo-qty-field"
            value={woItemQty}
            aria-label="Quantity"
            onChange={(e) =>
              setWoItemQty(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAdminWoAddCustom();
              }
            }}
          />
          <button
            type="button"
            className="wo-unit-pill"
            onClick={cycleAdminWoUnit}
            aria-label={isRo ? "Schimbă unitatea" : "Сменить единицу"}
          >
            <span className="wo-unit-label">{woUnitLabel(woUnit)}</span>
            <svg
              className="wo-unit-chev"
              viewBox="0 0 12 12"
              aria-hidden="true"
            >
              <path d="M3.5 4.5 6 2l2.5 2.5" />
              <path d="M3.5 7.5 6 10l2.5-2.5" />
            </svg>
          </button>
          <button
            type="button"
            className={`wo-plus-orb${woEditingIdx !== null ? " is-save" : ""}`}
            disabled={!woItemName.trim()}
            aria-label={
              woEditingIdx !== null
                ? isRo
                  ? "Salvează"
                  : "Сохранить"
                : t.transfers.addAria
            }
            onClick={handleAdminWoAddCustom}
          >
            {woEditingIdx !== null ? "✓" : "+"}
          </button>
        </div>

        <div className="wo-quick-strip" style={{ marginTop: 0 }}>
          {ADMIN_WO_QUICK.map((q) => {
            const label = isRo ? q.ro : q.ru;
            const existing = woItems.find((it) => it.name === label);
            const isSelected =
              woEditingIdx === null && woItemName.trim() === label;
            return (
              <button
                key={q.id}
                type="button"
                className={`wo-qpill${isSelected || existing ? " active" : ""}`}
                onClick={() => handleAdminWoQuickPick(q)}
              >
                <span>{label}</span>
                {existing && <b>{existing.qtyNum}</b>}
              </button>
            );
          })}
        </div>

        <Collapse open={woItems.length > 0}>
          <div className="wo-basket" style={{ marginTop: 0 }}>
            <div className="wo-basket-list">
              {woItems.map((it, idx) => (
                <div
                  key={`${it.name}-${idx}`}
                  className={`wo-basket-row${
                    woEditingIdx === idx ? " editing" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="wo-bname-btn"
                    onClick={() => {
                      buzz();
                      setWoEditingIdx(idx);
                      setWoItemName(it.name);
                      setWoItemQty(String(it.qtyNum));
                      setWoUnit(it.unit);
                      woInputRef.current?.focus();
                    }}
                  >
                    <span className="wo-bname">{it.name}</span>
                    <span className="wo-bedit-hint" aria-hidden="true">
                      ✎
                    </span>
                  </button>
                  <div className="wo-bstepper">
                    <button
                      type="button"
                      aria-label="−"
                      onClick={() => bumpAdminWoItem(idx, -1)}
                    >
                      −
                    </button>
                    <span>
                      {it.qtyNum} {woUnitLabel(it.unit)}
                    </span>
                    <button
                      type="button"
                      aria-label="+"
                      onClick={() => bumpAdminWoItem(idx, 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="wo-reason-row">
              {ADMIN_WO_REASONS.map((r) => {
                const label = isRo ? r.ro : r.ru;
                const active = woReason === label;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`wo-rchip${active ? " active" : ""}`}
                    onClick={() => {
                      buzz();
                      setWoReason((prev) => (prev === label ? "" : label));
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </Collapse>

        <p className="adm-wo-note">
          {isRo
            ? "Va fi vizibil pentru barista din tura acelei zile și pentru seniorii punctului."
            : "Увидят баристы, работавшие в этот день на точке, и старшие этой точки."}
        </p>

        <button
          type="button"
          className="wo-pill-cta adm-cs-submit"
          disabled={!woLoc || woItems.length === 0 || woSaving}
          onClick={handleAdminCreateWriteOff}
        >
          {woSaving
            ? isRo
              ? "Se salvează…"
              : "Сохранение…"
            : woItems.length > 0
              ? `${isRo ? "Creează casare" : "Создать списание"} · ${woItems.length}`
              : isRo
                ? "Creează casare"
                : "Создать списание"}
        </button>
      </BottomSheet>
    </main>
  );
}

export default function AdminDashboard() {
  return (
    <I18nProvider>
      <AdminDashboardInner />
    </I18nProvider>
  );
}
