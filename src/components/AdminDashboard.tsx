"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import DatePicker from "./DatePicker";
import { LOCATIONS } from "@/data/locations";
import { fuzzyScore } from "@/lib/fuzzy";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { localizeName } from "@/lib/nameI18n";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { buzz, fmt, money, ymd } from "@/lib/utils";

type AdminTab = "cash" | "writeoffs" | "transfers" | "baristas";
type CashFilter = "all" | "submitted" | "missing";
type WriteOffKindFilter = "all" | "general" | "halva";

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
  date: string;
  location: string;
  reason: string;
  items: { name: string; qty: string }[];
  createdAt: string;
}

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
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // District filter
  const [districtId, setDistrictId] = useState<string>("all");
  const [districtModalOpen, setDistrictModalOpen] = useState(false);
  const [editingDistrictId, setEditingDistrictId] = useState<string | null>(null);
  const [distName, setDistName] = useState("");
  const [distLocs, setDistLocs] = useState<string[]>([]);
  const [distSearch, setDistSearch] = useState("");
  const [distBusy, setDistBusy] = useState(false);

  // Cash selection & copy
  const [cashFilter, setCashFilter] = useState<CashFilter>("all");
  const [selectedSpots, setSelectedSpots] = useState<Record<string, boolean>>({});
  const [copiedMode, setCopiedMode] = useState<"full" | "sum" | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Search for write-offs / transfers
  const [searchQ, setSearchQ] = useState("");
  const [woFilter, setWoFilter] = useState<WriteOffKindFilter>("all");
  const [baristaScopeOnlyDistrict, setBaristaScopeOnlyDistrict] =
    useState(false);

  // Barista management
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

  // Spots visible under the active district filter
  const scopedSpots = useMemo(() => {
    if (!activeDistrict) return LOCATIONS;
    const set = new Set(activeDistrict.locations);
    return LOCATIONS.filter((loc) => set.has(loc));
  }, [activeDistrict]);

  // Sync default checkbox selection whenever district or date data updates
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

  // Baristas split by status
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

  // Cash stats for scoped spots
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

  const formatShortDate = (dStr: string) => {
    const parts = dStr.split("-").map(Number);
    if (parts.length !== 3) return dStr;
    return `${parts[2]} ${t.shifts.monthsShort[parts[1] - 1]}`;
  };

  const copyReport = (mode: "full" | "sum") => {
    if (checkedRows.length === 0) return;
    buzz();
    let text = "";
    if (mode === "sum") {
      text = fmtMoney(selectedTotal);
    } else {
      const distLabel = activeDistrict ? ` (${activeDistrict.name})` : "";
      const header = isRo
        ? `Case pentru ${formatShortDate(date)}${distLabel}:`
        : `Кассы за ${formatShortDate(date)}${distLabel}:`;
      const lines = checkedRows.map((r) => {
        if (r.card > 0) {
          const split = isRo
            ? `num. ${fmt(r.cash)} / card ${fmt(r.card)}`
            : `нал ${fmt(r.cash)} / карта ${fmt(r.card)}`;
          return `• ${r.loc} — ${fmtMoney(r.total)} (${split})`;
        }
        return `• ${r.loc} — ${fmtMoney(r.total)}`;
      });
      const footer = isRo
        ? `Total (${checkedRows.length}): ${fmtMoney(selectedTotal)}`
        : `Итого (${checkedRows.length}): ${fmtMoney(selectedTotal)}`;
      const splitFooter =
        selectedCardTotal > 0
          ? isRo
            ? `\nNumerar: ${fmtMoney(selectedCashTotal)} · Card: ${fmtMoney(selectedCardTotal)}`
            : `\nНаличные: ${fmtMoney(selectedCashTotal)} · Карта: ${fmtMoney(selectedCardTotal)}`
          : "";
      text = `${header}\n${lines.join("\n")}\n——————————\n${footer}${splitFooter}`;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedMode(mode);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedMode(null), 1600);
  };

  // Filtered write-offs (Halva + General)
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

  const totalHalva = filteredWriteOffs.reduce((s, w) => s + w.halva, 0);
  const totalSyrup = filteredWriteOffs.reduce((s, w) => s + w.syrup, 0);

  // Filtered transfers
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

  // District editor helpers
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

  // Barista management helpers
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
  const activeTabIdx = TAB_ORDER.indexOf(tab);

  const districtModal =
    districtModalOpen && mounted
      ? createPortal(
          <div
            className="sheet-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDistrictModalOpen(false);
            }}
          >
            <div className="sheet adm-dist-sheet">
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
                  disabled={
                    !distName.trim() || distLocs.length === 0 || distBusy
                  }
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
                <input
                  type="text"
                  className="adm-sheet-inp"
                  placeholder={t.picker.searchPlaceholder}
                  value={distSearch}
                  onChange={(e) => setDistSearch(e.target.value)}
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
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <main className="adm-main">
      {/* Header */}
      <header className="adm-brand">
        <div className="pin-top-glow" aria-hidden="true" />
        <div className="adm-brand-left">
          <div className="adm-brand-title">like</div>
          <p className="adm-brand-sub">
            {isRo ? "Panou manager" : "Панель менеджера"}
          </p>
        </div>
        <div className="adm-brand-right">
          <div className="lang-sw" role="group" aria-label="Language">
            <button
              type="button"
              aria-pressed={lang === "ru"}
              onClick={() => {
                buzz();
                setLang("ru");
              }}
            >
              RU
            </button>
            <button
              type="button"
              aria-pressed={lang === "ro"}
              onClick={() => {
                buzz();
                setLang("ro");
              }}
            >
              RO
            </button>
          </div>
          <button
            type="button"
            className="adm-out-btn"
            onClick={handleAdminLogout}
          >
            {isRo ? "Ieșire" : "Выйти"}
          </button>
        </div>
      </header>

      {/* Pending Barista Approvals Banner */}
      {pendingBaristas.length > 0 && tab !== "baristas" && (
        <button
          type="button"
          className="adm-pending-banner"
          onClick={() => {
            buzz();
            setTab("baristas");
            setSearchQ("");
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
      )}

      {/* District / My Spots Filter Bar */}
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
              title={isRo ? "Editează zona" : "Изменить район"}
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
            title={isRo ? "Zonă nouă" : "Новый район"}
            onClick={openNewDistrict}
          >
            +
          </button>
        </div>
      </div>

      {/* Date Bar (Defaults to Yesterday, NO Today button) */}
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
            <DatePicker
              value={date}
              onChange={setDate}
              quickDate="yesterday"
            />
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

      {/* Admin Section Tabs */}
      <nav className="tabs adm-tabs" role="tablist">
        <span
          className="tab-pill"
          aria-hidden="true"
          style={{ transform: `translateX(${activeTabIdx * 100}%)` }}
        />

        <button
          type="button"
          role="tab"
          className="tab adm-tab"
          aria-selected={tab === "cash"}
          onClick={() => {
            buzz();
            setTab("cash");
            setSearchQ("");
          }}
        >
          <svg viewBox="0 0 24 24">
            <rect x="2" y="6" width="20" height="12" rx="3" />
            <circle cx="12" cy="12" r="2.5" />
          </svg>
          <span>{isRo ? "Case" : "Кассы"}</span>
        </button>

        <button
          type="button"
          role="tab"
          className="tab adm-tab"
          aria-selected={tab === "writeoffs"}
          onClick={() => {
            buzz();
            setTab("writeoffs");
            setSearchQ("");
          }}
        >
          <svg viewBox="0 0 24 24">
            <path d="M9 3h6v4l3 11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L9 7V3Z" />
            <path d="M8 13h8" />
          </svg>
          <span>{isRo ? "Casări" : "Списания"}</span>
        </button>

        <button
          type="button"
          role="tab"
          className="tab adm-tab"
          aria-selected={tab === "transfers"}
          onClick={() => {
            buzz();
            setTab("transfers");
            setSearchQ("");
          }}
        >
          <svg viewBox="0 0 24 24">
            <path d="M4 8h15m0 0-4-4m4 4-4 4" />
            <path d="M20 16H5m0 0 4-4m-4 4 4 4" />
          </svg>
          <span>{isRo ? "Transfer" : "Перемещ."}</span>
        </button>

        <button
          type="button"
          role="tab"
          className="tab adm-tab"
          aria-selected={tab === "baristas"}
          onClick={() => {
            buzz();
            setTab("baristas");
            setSearchQ("");
          }}
        >
          {pendingBaristas.length > 0 && (
            <span className="adm-tab-badge">{pendingBaristas.length}</span>
          )}
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 19.5c1.5-3 4-4.5 7-4.5s5.5 1.5 7 4.5" />
          </svg>
          <span>{isRo ? "Barista" : "Баристы"}</span>
        </button>
      </nav>

      {loading && !data ? (
        <div className="card adm-loading-card">
          <span className="adm-spinner" aria-hidden="true" />
          <span>{isRo ? "Se încarcă…" : "Загрузка данных…"}</span>
        </div>
      ) : (
        <div className={`adm-body${loading ? " syncing" : ""}`}>
          {/* TAB 1: CASH REGISTER MORNING REPORT */}
          {tab === "cash" && (
            <section className="card adm-panel">
              <div className="adm-hero">
                <div className="adm-hero-top">
                  <span className="adm-hero-lbl">
                    {isRo ? "Total selectat" : "Итого выбрано"}
                  </span>
                  <b className="adm-hero-val">{fmtMoney(selectedTotal)}</b>
                </div>

                <div className="adm-hero-prog" aria-hidden="true">
                  <span style={{ width: `${submittedPct}%` }} />
                </div>

                <div className="adm-hero-pills">
                  <span className="sh-hpill">
                    {isRo ? "Predat" : "Сдали"}: {submittedCount} /{" "}
                    {scopedSpots.length}
                  </span>
                  {selectedTotal > 0 && (
                    <span className="sh-hpill">
                      {isRo ? "Num." : "Нал"}: {fmtMoney(selectedCashTotal)}
                    </span>
                  )}
                  {selectedCardTotal > 0 && (
                    <span className="sh-hpill">
                      {isRo ? "Card" : "Карта"}: {fmtMoney(selectedCardTotal)}
                    </span>
                  )}
                </div>
              </div>

              <div className="adm-copy-row">
                <button
                  type="button"
                  className={`adm-copy-main${
                    copiedMode === "full" ? " saved" : ""
                  }`}
                  disabled={checkedRows.length === 0}
                  onClick={() => copyReport("full")}
                >
                  {copiedMode === "full" ? (
                    <>
                      <span>✓</span>
                      <span>{isRo ? "Copiat" : "Скопировано"}</span>
                    </>
                  ) : (
                    <>
                      <svg className="tr-ico" viewBox="0 0 24 24">
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                      <span>
                        {isRo ? "Copiază raport" : "Скопировать отчёт"}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className={`adm-copy-sec${
                    copiedMode === "sum" ? " copied" : ""
                  }`}
                  disabled={checkedRows.length === 0}
                  onClick={() => copyReport("sum")}
                >
                  {copiedMode === "sum"
                    ? "✓"
                    : isRo
                      ? "Doar suma"
                      : "Только сумму"}
                </button>
              </div>

              <div className="adm-cash-tools">
                <div className="adm-seg-filter" role="group">
                  {(
                    [
                      { id: "all", label: isRo ? "Toate" : "Все" },
                      { id: "submitted", label: isRo ? "Cu casă" : "С кассой" },
                      { id: "missing", label: isRo ? "Lipsă" : "Не сдали" },
                    ] as { id: CashFilter; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`adm-fbtn${
                        cashFilter === f.id ? " active" : ""
                      }`}
                      aria-pressed={cashFilter === f.id}
                      onClick={() => {
                        buzz();
                        setCashFilter(f.id);
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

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
                <div className="adm-cash-list">
                  {visibleCashRows.map((row) => {
                    const checked = Boolean(selectedSpots[row.loc]);
                    return (
                      <button
                        key={row.loc}
                        type="button"
                        className={`adm-cash-row${checked ? " checked" : ""}${
                          row.total === 0 ? " missing" : ""
                        }`}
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
                            <small>
                              {row.baristas.map(fmtName).join(", ")}
                            </small>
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

          {/* TAB 2: WRITE-OFFS (HALVA + GENERAL) */}
          {tab === "writeoffs" && (
            <section className="card adm-panel">
              <div className="adm-wo-summary three">
                <div className="adm-wo-tile halva">
                  <span>{t.calc.partHalva}</span>
                  <b>
                    {fmt(totalHalva)} {t.calc.unitG}
                  </b>
                </div>
                <div className="adm-wo-tile syrup">
                  <span>{t.calc.partSyrup}</span>
                  <b>
                    {fmt(totalSyrup)} {t.calc.unitG}
                  </b>
                </div>
                <div className="adm-wo-tile general">
                  <span>{isRo ? "Generale" : "Обычные"}</span>
                  <b>{filteredGeneralWriteOffs.length}</b>
                </div>
              </div>

              <div className="adm-seg-filter" style={{ marginTop: 10 }}>
                {(
                  [
                    {
                      id: "all",
                      label: `${isRo ? "Toate" : "Все"} (${
                        filteredGeneralWriteOffs.length +
                        filteredWriteOffs.length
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
                  ] as { id: WriteOffKindFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`adm-fbtn${woFilter === f.id ? " active" : ""}`}
                    aria-pressed={woFilter === f.id}
                    onClick={() => {
                      buzz();
                      setWoFilter(f.id);
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="search-box">
                <input
                  type="text"
                  placeholder={
                    isRo
                      ? "Caută punct, barista sau produs…"
                      : "Поиск точки, баристы или товара…"
                  }
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
                {searchQ && (
                  <button
                    type="button"
                    className="search-clr"
                    aria-label="Clear"
                    onClick={() => setSearchQ("")}
                  >
                    ×
                  </button>
                )}
              </div>

              {/* General Write-Offs */}
              {(woFilter === "all" || woFilter === "general") &&
                filteredGeneralWriteOffs.length > 0 && (
                  <div className="tr-hist-cards">
                    {filteredGeneralWriteOffs.map((g) => (
                      <article key={g.id} className="tr-hist-card adm-gwo-card">
                        <div className="tr-hist-top">
                          <div className="tr-hist-route">
                            <span className="tr-spot-chip from">
                              {g.location}
                            </span>
                            {g.reason && (
                              <span className="gwo-reason-badge">
                                {g.reason}
                              </span>
                            )}
                          </div>
                          <span className="adm-tr-time">
                            {formatTime(g.createdAt)}
                          </span>
                        </div>
                        <div className="tr-hist-date">
                          {fmtName(g.baristaName)}
                        </div>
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

              {/* Halva Write-Offs */}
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
                            {t.calc.unitG} (
                            {fmt(w.preps)} {t.calc.prepsShort}) ·{" "}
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

          {/* TAB 3: TRANSFERS */}
          {tab === "transfers" && (
            <section className="card adm-panel">
              <div className="search-box" style={{ marginTop: 0 }}>
                <input
                  type="text"
                  placeholder={
                    isRo
                      ? "Caută punct, barista sau poziție…"
                      : "Поиск точки, баристы или позиции…"
                  }
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
                {searchQ && (
                  <button
                    type="button"
                    className="search-clr"
                    aria-label="Clear"
                    onClick={() => setSearchQ("")}
                  >
                    ×
                  </button>
                )}
              </div>

              {filteredTransfers.length > 0 ? (
                <div className="tr-hist-cards">
                  {filteredTransfers.map((rec) => (
                    <article key={rec.id} className="tr-hist-card">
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

          {/* TAB 4: BARISTAS */}
          {tab === "baristas" && (
            <div className="adm-b-stack">
              {/* Pending Approval Requests */}
              {pendingBaristas.length > 0 && (
                <section className="card adm-panel adm-pending-box">
                  <div className="adm-sec-head">
                    <span className="adm-pdot" aria-hidden="true" />
                    <h2>
                      {isRo
                        ? "Așteaptă confirmare"
                        : "Ожидают подтверждения"}
                    </h2>
                    <span className="adm-sec-cnt">
                      {pendingBaristas.length}
                    </span>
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

              {/* Add Barista + Active List */}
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

                <div className="adm-sec-head" style={{ marginTop: 18 }}>
                  <h2>{isRo ? "Activi" : "Активные"}</h2>
                  <span className="adm-sec-cnt">
                    {visibleActiveBaristas.length}
                  </span>
                </div>

                {activeDistrict && (
                  <div
                    className="adm-seg-filter two"
                    style={{ marginTop: 8 }}
                  >
                    <button
                      type="button"
                      className={`adm-fbtn${
                        !baristaScopeOnlyDistrict ? " active" : ""
                      }`}
                      onClick={() => {
                        buzz();
                        setBaristaScopeOnlyDistrict(false);
                      }}
                    >
                      {isRo ? "Toți" : "Все"} ({activeBaristas.length})
                    </button>
                    <button
                      type="button"
                      className={`adm-fbtn${
                        baristaScopeOnlyDistrict ? " active" : ""
                      }`}
                      onClick={() => {
                        buzz();
                        setBaristaScopeOnlyDistrict(true);
                      }}
                    >
                      {activeDistrict.name} ({districtBaristaCount})
                    </button>
                  </div>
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

                          {isResetting && (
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
                          )}

                          {isDeleting && (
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
                          )}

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
                    <div className="adm-sec-head" style={{ marginTop: 18 }}>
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

      {districtModal}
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
