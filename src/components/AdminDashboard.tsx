"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import DatePicker from "./DatePicker";
import { LOCATIONS } from "@/data/locations";
import { fuzzyScore } from "@/lib/fuzzy";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { buzz, fmt, money, ymd } from "@/lib/utils";

type AdminTab = "cash" | "writeoffs" | "transfers" | "baristas";
type CashFilter = "all" | "submitted" | "missing";

interface District {
  id: string;
  owner_id: string | null;
  name: string;
  locations: string[];
  is_shared: boolean;
}

interface CashSpotInfo {
  total: number;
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
  last_loc: string | null;
  created_at: string;
}

interface OverviewPayload {
  date: string;
  adminEmail: string;
  cashByLocation: Record<string, CashSpotInfo>;
  writeOffs: AdminWriteOff[];
  transfers: AdminTransfer[];
  baristas: AdminBarista[];
  districts: District[];
}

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

function AdminDashboardInner() {
  const router = useRouter();
  const { lang, setLang, t } = useI18n();
  const isRo = lang === "ro";
  const cur = t.shifts.currency;
  const fmtMoney = (n: number) => money(n, cur);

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

  // Barista management
  const [newBName, setNewBName] = useState("");
  const [newBPin, setNewBPin] = useState("");
  const [bMsg, setBMsg] = useState("");
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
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

  const loadOverview = useCallback(async (targetDate: string) => {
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
  }, [router]);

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

  // Cash stats for scoped spots
  const cashRows = useMemo(() => {
    const map = data?.cashByLocation || {};
    return scopedSpots.map((loc) => {
      const info = map[loc];
      return {
        loc,
        total: info?.total || 0,
        entries: info?.entries || [],
        baristas: info?.baristas || [],
      };
    });
  }, [data, scopedSpots]);

  const submittedCount = cashRows.filter((r) => r.total > 0).length;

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
      const lines = checkedRows.map(
        (r) => `• ${r.loc} — ${fmtMoney(r.total)}`
      );
      const footer = isRo
        ? `Total (${checkedRows.length}): ${fmtMoney(selectedTotal)}`
        : `Итого (${checkedRows.length}): ${fmtMoney(selectedTotal)}`;
      text = `${header}\n${lines.join("\n")}\n——————————\n${footer}`;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedMode(mode);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedMode(null), 1600);
  };

  // Filtered write-offs
  const scopedSpotSet = useMemo(() => new Set(scopedSpots), [scopedSpots]);

  const filteredWriteOffs = useMemo(() => {
    const list = (data?.writeOffs || []).filter((w) => {
      if (activeDistrict && w.location !== "—" && !scopedSpotSet.has(w.location)) {
        return false;
      }
      if (!searchQ.trim()) return true;
      return fuzzyScore(searchQ, [w.location, w.baristaName]) !== null;
    });
    return list;
  }, [data, activeDistrict, scopedSpotSet, searchQ]);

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
          ...tr.items.map((i) => i.name),
        ]) !== null
      );
    });
  }, [data, activeDistrict, scopedSpotSet, searchQ]);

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
    setBMsg("");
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
      setBMsg(
        json.error === "pin_taken"
          ? isRo
            ? "PIN deja ocupat"
            : "Этот PIN уже занят"
          : isRo
            ? "Verifică numele și PIN-ul (4–6 cifre)"
            : "Проверь имя и PIN (4–6 цифр)"
      );
      return;
    }
    setNewBName("");
    setNewBPin("");
    setBMsg(isRo ? "Barista adăugat" : "Бариста добавлен");
    await loadOverview(date);
  };

  const handleResetPin = async (id: string) => {
    if (!/^\d{4,6}$/.test(resetPinVal.trim())) {
      setBMsg(isRo ? "PIN: 4–6 cifre" : "PIN должен быть 4–6 цифр");
      return;
    }
    buzz();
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
      setBMsg(
        json.error === "pin_taken"
          ? isRo
            ? "PIN deja ocupat"
            : "Этот PIN уже занят"
          : isRo
            ? "Eroare"
            : "Ошибка"
      );
      return;
    }
    setResetTargetId(null);
    setResetPinVal("");
    setBMsg(isRo ? "PIN actualizat" : "PIN обновлён");
  };

  const handleToggleActive = async (b: AdminBarista) => {
    buzz();
    await fetch("/api/admin/baristas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggleActive",
        id: b.id,
        isActive: !b.is_active,
      }),
    });
    await loadOverview(date);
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
                      ? "Editează zona"
                      : "Изменить район"
                    : isRo
                      ? "Zonă / Punctele mele"
                      : "Новый район / Мои точки"}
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
                  className="tr-name-inp"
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
                  className="tr-name-inp"
                  placeholder={t.picker.searchPlaceholder}
                  value={distSearch}
                  onChange={(e) => setDistSearch(e.target.value)}
                />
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
                  className="chip wide ghost"
                  style={{ marginTop: 10 }}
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
      <header className="brand adm-brand">
        <div>
          <div className="adm-brand-title">like</div>
          <p className="sub">
            {isRo ? "Panou administrator" : "Панель администратора"}
          </p>
        </div>
        <div className="brand-right">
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

      {/* District / My Spots Filter Bar */}
      <div className="adm-districts">
        <button
          type="button"
          className={`rec-fchip${districtId === "all" ? " active" : ""}`}
          onClick={() => selectDistrict("all")}
        >
          {isRo ? "Toate" : "Все точки"} ({LOCATIONS.length})
        </button>

        {districts.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`rec-fchip${districtId === d.id ? " active" : ""}`}
            onClick={() => selectDistrict(d.id)}
          >
            <span>{d.name}</span>
            <small className="adm-dcnt">{d.locations.length}</small>
          </button>
        ))}

        <button
          type="button"
          className="rec-fchip adm-add-dist"
          onClick={openNewDistrict}
        >
          + {isRo ? "Zonă" : "Район"}
        </button>

        {activeDistrict && (
          <button
            type="button"
            className="rec-fchip"
            aria-label="Edit district"
            onClick={() => openEditDistrict(activeDistrict)}
          >
            ✎
          </button>
        )}
      </div>

      {/* Date Bar (Defaults to Yesterday, NO Today button) */}
      <section className="card adm-date-card">
        <div className="adm-date-bar">
          <button
            type="button"
            className="nav"
            aria-label="Previous day"
            onClick={() => {
              buzz();
              setDate((d) => shiftDateYmd(d, -1));
            }}
          >
            ‹
          </button>
          <div className="adm-date-mid">
            <DatePicker value={date} onChange={setDate} />
          </div>
          <button
            type="button"
            className="nav"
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
        {(
          [
            { id: "cash", label: isRo ? "Case" : "Кассы" },
            { id: "writeoffs", label: isRo ? "Casări" : "Списания" },
            { id: "transfers", label: isRo ? "Transferuri" : "Перемещ." },
            { id: "baristas", label: isRo ? "Barista" : "Баристы" },
          ] as { id: AdminTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            className={`adm-tab-btn${tab === item.id ? " active" : ""}`}
            aria-selected={tab === item.id}
            onClick={() => {
              buzz();
              setTab(item.id);
              setSearchQ("");
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {loading && !data ? (
        <p className="empty-msg">{isRo ? "Se încarcă…" : "Загрузка…"}</p>
      ) : (
        <>
          {/* TAB 1: CASH REGISTER MORNING REPORT */}
          {tab === "cash" && (
            <>
              <section className="card" style={{ marginTop: 0 }}>
                <div className="sh-hero" style={{ marginTop: 0 }}>
                  <div className="sh-hero-main">
                    <span className="sh-hero-lbl">
                      {isRo ? "Total selectat" : "Итого выбрано"}
                    </span>
                    <b className="sh-hero-val">{fmtMoney(selectedTotal)}</b>
                  </div>
                  <div className="sh-hero-pills">
                    <span className="sh-hpill">
                      {isRo ? "Predat" : "Сдали"}: {submittedCount} /{" "}
                      {scopedSpots.length}
                    </span>
                    <span className="sh-hpill">
                      {isRo ? "Selectate" : "Выбрано"}: {checkedRows.length}
                    </span>
                  </div>
                </div>

                <div className="tr-actions" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className={`writeoff-btn tr-save${
                      copiedMode === "full" ? " saved" : ""
                    }`}
                    disabled={checkedRows.length === 0}
                    onClick={() => copyReport("full")}
                  >
                    {copiedMode === "full"
                      ? isRo
                        ? "✓ Copiat"
                        : "✓ Скопировано"
                      : isRo
                        ? "Copiază raport"
                        : "Скопировать отчёт"}
                  </button>
                  <button
                    type="button"
                    className={`chip tr-copy${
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
                  <div className="adm-filter-pills">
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
                        className={`tr-unit${cashFilter === f.id ? " active-dark" : ""}`}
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
                            <small>{row.baristas.join(", ")}</small>
                          )}
                        </span>
                        <span className="adm-crow-val">
                          {row.total > 0 ? fmtMoney(row.total) : "—"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* TAB 2: WRITE-OFFS */}
          {tab === "writeoffs" && (
            <section className="card" style={{ marginTop: 0 }}>
              <div className="calc-today-badges" style={{ marginBottom: 10 }}>
                <b className="ct-pill halva">
                  {t.calc.partHalva}: {fmt(totalHalva)} {t.calc.unitG}
                </b>
                <b className="ct-pill syrup">
                  {t.calc.partSyrup}: {fmt(totalSyrup)} {t.calc.unitG}
                </b>
              </div>

              <div className="search-box" style={{ marginTop: 0 }}>
                <input
                  type="text"
                  placeholder={
                    isRo ? "Caută punct sau barista…" : "Поиск точки или баристы…"
                  }
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
              </div>

              {filteredWriteOffs.length > 0 ? (
                <div className="calc-hist-cards">
                  {filteredWriteOffs.map((w) => (
                    <div key={w.id} className="calc-hcard">
                      <div className="calc-hcard-left">
                        <div className="calc-hpills">
                          <span className="tr-spot-chip from">{w.location}</span>
                          <span className="ct-pill halva">
                            {fmt(w.halva)} {t.calc.unitG}
                          </span>
                          <span className="ct-pill syrup">
                            {fmt(w.syrup)} {t.calc.unitG}
                          </span>
                        </div>
                        <span className="calc-hmeta">
                          {w.baristaName} · {fmt(w.net)} {t.calc.unitG} (
                          {fmt(w.preps)} {t.calc.prepsShort})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty-msg">
                  {isRo ? "Fără casări în această zi" : "Нет списаний за этот день"}
                </p>
              )}
            </section>
          )}

          {/* TAB 3: TRANSFERS */}
          {tab === "transfers" && (
            <section className="card" style={{ marginTop: 0 }}>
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
                      </div>
                      <div className="tr-hist-date">{rec.baristaName}</div>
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
            <section className="card" style={{ marginTop: 0 }}>
              <h2>{isRo ? "Adaugă barista" : "Добавить баристу"}</h2>
              <form onSubmit={handleCreateBarista} className="adm-b-add">
                <input
                  type="text"
                  placeholder={isRo ? "Nume" : "Имя"}
                  maxLength={40}
                  value={newBName}
                  onChange={(e) => setNewBName(e.target.value)}
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="PIN (4-6)"
                  value={newBPin}
                  onChange={(e) =>
                    setNewBPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                />
                <button type="submit" className="tr-add-fab">
                  +
                </button>
              </form>
              {bMsg && <p className="note">{bMsg}</p>}

              <div className="adm-b-list">
                {(data?.baristas || []).map((b) => (
                  <div
                    key={b.id}
                    className={`adm-b-row${b.is_active ? "" : " inactive"}`}
                  >
                    <div className="adm-b-info">
                      <b>{b.name}</b>
                      <small>{b.last_loc || "—"}</small>
                    </div>
                    <div className="adm-b-acts">
                      {resetTargetId === b.id ? (
                        <div className="adm-pin-reset">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="PIN"
                            value={resetPinVal}
                            onChange={(e) =>
                              setResetPinVal(
                                e.target.value.replace(/\D/g, "").slice(0, 6)
                              )
                            }
                          />
                          <button
                            type="button"
                            className="adm-sm-btn ok"
                            onClick={() => handleResetPin(b.id)}
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            className="adm-sm-btn"
                            onClick={() => setResetTargetId(null)}
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="adm-sm-btn"
                            onClick={() => {
                              setResetTargetId(b.id);
                              setResetPinVal("");
                            }}
                          >
                            PIN
                          </button>
                          <button
                            type="button"
                            className="adm-sm-btn"
                            onClick={() => handleToggleActive(b)}
                          >
                            {b.is_active
                              ? isRo
                                ? "Blochează"
                                : "Выкл"
                              : isRo
                                ? "Activează"
                                : "Вкл"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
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
