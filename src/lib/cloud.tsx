"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface CloudBarista {
  id: string;
  name: string;
  lang: "ru" | "ro";
  primaryLoc?: string;
  favoriteRecipes: string[];
}

export interface CloudShiftsState {
  pct: number;
  rn: number;
  rs: number;
  tax: number;
  taxOn: boolean;
  lastLoc?: string;
  lastRole?: "n" | "s";
  advances: Record<string, number>;
  days: Record<
    string,
    {
      w: boolean;
      p: number;
      t?: "n" | "s";
      loc?: string;
      autoLoc?: boolean;
      autoRole?: boolean;
      tips?: number;
      k: number[];
      cashLocked?: boolean;
      cashBy?: string;
    }
  >;
}

export interface CloudWriteOff {
  id: string;
  ts: number;
  gross: number;
  net: number;
  preps: number;
  halva: number;
  syrup: number;
  location?: string;
}

export interface CloudGeneralWriteOff {
  id: string;
  ts: number;
  date?: string;
  location: string;
  reason?: string;
  byAdmin?: boolean;
  items: { name: string; qty: string }[];
}

export interface CloudTransfer {
  id: string;
  ts: number;
  date?: string;
  from: string;
  to: string;
  items: { name: string; qty: string }[];
}

export interface CloudBundle {
  barista: CloudBarista;
  shiftsState: CloudShiftsState;
  writeOffs: CloudWriteOff[];
  generalWriteOffs: CloudGeneralWriteOff[];
  transfers: CloudTransfer[];
}

export interface LocalDataSummary {
  hasData: boolean;
  shiftsCount: number;
  writeOffsCount: number;
  transfersCount: number;
}

const EMPTY_LOCAL: LocalDataSummary = {
  hasData: false,
  shiftsCount: 0,
  writeOffsCount: 0,
  transfersCount: 0,
};

const LEGACY_LOCAL_KEYS = [
  "shifts_v1",
  "halva_history_v1",
  "general_writeoffs_v1",
  "transfers_v1",
  "like_pending_auto_import",
];

export function clearLocalLegacyData(): void {
  try {
    for (const k of LEGACY_LOCAL_KEYS) {
      localStorage.removeItem(k);
    }
    localStorage.setItem("like_cloud_imported", "1");
  } catch {
    // Ignore
  }
}

function tsToYmd(ts?: number): string {
  const d = new Date(ts || Date.now());
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

function normItemsKey(items: unknown): string {
  if (!Array.isArray(items)) return "";
  return items
    .map((it) => {
      const obj = it as { name?: string; qty?: string } | null;
      return `${(obj?.name || "").trim()}::${(obj?.qty || "").trim()}`;
    })
    .join("|");
}

function sameShiftDay(
  localDay: {
    w?: boolean;
    p?: number;
    t?: string;
    loc?: string;
    tips?: number;
    k?: number[];
  },
  cloudDay?: CloudShiftsState["days"][string]
): boolean {
  if (!cloudDay || !cloudDay.w) return false;
  const lRole = localDay.t === "s" ? "s" : "n";
  const cRole = cloudDay.t === "s" ? "s" : "n";
  const lPeople = Math.max(1, Math.min(10, Number(localDay.p) || 2));
  const cPeople = Math.max(1, Math.min(10, Number(cloudDay.p) || 2));
  const lLoc = (localDay.loc || "").trim();
  const cLoc = (cloudDay.loc || "").trim();
  const lTips = Math.max(0, Number(localDay.tips) || 0);
  const cTips = Math.max(0, Number(cloudDay.tips) || 0);
  const lCash = (Array.isArray(localDay.k) ? localDay.k : [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n !== 0)
    .join(",");
  const cCash = (Array.isArray(cloudDay.k) ? cloudDay.k : [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n !== 0)
    .join(",");

  return (
    lRole === cRole &&
    lPeople === cPeople &&
    lLoc === cLoc &&
    lTips === cTips &&
    lCash === cCash
  );
}

interface LocalCloudDiff {
  hadAnyLocalRaw: boolean;
  summary: LocalDataSummary;
  unsavedShiftsState: Record<string, unknown> | null;
  unsavedWriteOffs: unknown[];
  unsavedGeneralWriteOffs: unknown[];
  unsavedTransfers: unknown[];
}

function diffLocalAgainstCloud(bundle: CloudBundle): LocalCloudDiff {
  const empty: LocalCloudDiff = {
    hadAnyLocalRaw: false,
    summary: EMPTY_LOCAL,
    unsavedShiftsState: null,
    unsavedWriteOffs: [],
    unsavedGeneralWriteOffs: [],
    unsavedTransfers: [],
  };

  try {
    if (localStorage.getItem("like_cloud_imported") === "1") {
      return empty;
    }

    const rawShifts = JSON.parse(localStorage.getItem("shifts_v1") || "null");
    const rawWo = JSON.parse(localStorage.getItem("halva_history_v1") || "null");
    const rawGwo = JSON.parse(
      localStorage.getItem("general_writeoffs_v1") || "null"
    );
    const rawTr = JSON.parse(localStorage.getItem("transfers_v1") || "null");

    const localDaysObj =
      rawShifts?.days && typeof rawShifts.days === "object"
        ? (rawShifts.days as Record<
            string,
            {
              w?: boolean;
              p?: number;
              t?: string;
              loc?: string;
              tips?: number;
              k?: number[];
            }
          >)
        : {};
    const localWoArr = Array.isArray(rawWo) ? rawWo : [];
    const localGwoArr = Array.isArray(rawGwo) ? rawGwo : [];
    const localTrArr = Array.isArray(rawTr) ? rawTr : [];

    const hadAnyLocalRaw =
      Object.values(localDaysObj).some((d) => Boolean(d?.w)) ||
      localWoArr.length > 0 ||
      localGwoArr.length > 0 ||
      localTrArr.length > 0;

    if (!hadAnyLocalRaw) return empty;

    // 1. Compare shifts
    const unsavedDays: Record<string, unknown> = {};
    let unsavedShiftsCount = 0;
    for (const [dateKey, lDay] of Object.entries(localDaysObj)) {
      if (!lDay || !lDay.w) continue;
      const cDay = bundle.shiftsState.days[dateKey];
      if (!sameShiftDay(lDay, cDay)) {
        unsavedDays[dateKey] = lDay;
        unsavedShiftsCount += 1;
      }
    }

    // 2. Compare halva write-offs
    const cloudWoIds = new Set(bundle.writeOffs.map((w) => w.id));
    const cloudWoSigs = new Set(
      bundle.writeOffs.map(
        (w) =>
          `${tsToYmd(w.ts)}|${Math.round(w.gross)}|${Math.round(
            w.net
          )}|${Math.round(w.halva)}|${Math.round(w.syrup)}`
      )
    );
    const unsavedWriteOffs = localWoArr.filter((w) => {
      const obj = w as {
        id?: string;
        ts?: number;
        gross?: number;
        net?: number;
        halva?: number;
        syrup?: number;
      } | null;
      if (!obj) return false;
      if (obj.id && cloudWoIds.has(obj.id)) return false;
      const sig = `${tsToYmd(obj.ts)}|${Math.round(
        Number(obj.gross) || 0
      )}|${Math.round(Number(obj.net) || 0)}|${Math.round(
        Number(obj.halva) || 0
      )}|${Math.round(Number(obj.syrup) || 0)}`;
      return !cloudWoSigs.has(sig);
    });

    // 3. Compare general write-offs
    const cloudGwoIds = new Set(bundle.generalWriteOffs.map((g) => g.id));
    const cloudGwoSigs = new Set(
      bundle.generalWriteOffs.map(
        (g) =>
          `${g.date || tsToYmd(g.ts)}|${g.location || "—"}|${
            g.reason || ""
          }|${normItemsKey(g.items)}`
      )
    );
    const unsavedGeneralWriteOffs = localGwoArr.filter((g) => {
      const obj = g as {
        id?: string;
        ts?: number;
        date?: string;
        location?: string;
        reason?: string;
        items?: unknown[];
      } | null;
      if (!obj || !Array.isArray(obj.items) || obj.items.length === 0) {
        return false;
      }
      if (obj.id && cloudGwoIds.has(obj.id)) return false;
      const sig = `${obj.date || tsToYmd(obj.ts)}|${obj.location || "—"}|${
        obj.reason || ""
      }|${normItemsKey(obj.items)}`;
      return !cloudGwoSigs.has(sig);
    });

    // 4. Compare transfers
    const cloudTrIds = new Set(bundle.transfers.map((tr) => tr.id));
    const cloudTrSigs = new Set(
      bundle.transfers.map(
        (tr) =>
          `${tr.date || tsToYmd(tr.ts)}|${tr.from}|${tr.to}|${normItemsKey(
            tr.items
          )}`
      )
    );
    const unsavedTransfers = localTrArr.filter((tr) => {
      const obj = tr as {
        id?: string;
        ts?: number;
        date?: string;
        from?: string;
        to?: string;
        items?: unknown[];
      } | null;
      if (!obj || !obj.from || !obj.to) return false;
      if (obj.id && cloudTrIds.has(obj.id)) return false;
      const sig = `${obj.date || tsToYmd(obj.ts)}|${obj.from}|${
        obj.to
      }|${normItemsKey(obj.items)}`;
      return !cloudTrSigs.has(sig);
    });

    const writeOffsCount =
      unsavedWriteOffs.length + unsavedGeneralWriteOffs.length;
    const transfersCount = unsavedTransfers.length;
    const hasData =
      unsavedShiftsCount > 0 || writeOffsCount > 0 || transfersCount > 0;

    return {
      hadAnyLocalRaw,
      summary: {
        hasData,
        shiftsCount: unsavedShiftsCount,
        writeOffsCount,
        transfersCount,
      },
      unsavedShiftsState:
        unsavedShiftsCount > 0 && rawShifts
          ? { ...rawShifts, days: unsavedDays }
          : null,
      unsavedWriteOffs,
      unsavedGeneralWriteOffs,
      unsavedTransfers,
    };
  } catch {
    return empty;
  }
}

export function getLocalDataSummary(): LocalDataSummary {
  try {
    if (localStorage.getItem("like_cloud_imported") === "1") {
      return EMPTY_LOCAL;
    }
    const s = JSON.parse(localStorage.getItem("shifts_v1") || "null");
    const days = s?.days && typeof s.days === "object" ? Object.values(s.days) : [];
    const shiftsCount = days.filter(
      (d) => Boolean((d as { w?: boolean } | null)?.w)
    ).length;

    const w = JSON.parse(localStorage.getItem("halva_history_v1") || "null");
    const gw = JSON.parse(
      localStorage.getItem("general_writeoffs_v1") || "null"
    );
    const writeOffsCount =
      (Array.isArray(w) ? w.length : 0) + (Array.isArray(gw) ? gw.length : 0);

    const tr = JSON.parse(localStorage.getItem("transfers_v1") || "null");
    const transfersCount = Array.isArray(tr) ? tr.length : 0;

    return {
      hasData: shiftsCount > 0 || writeOffsCount > 0 || transfersCount > 0,
      shiftsCount,
      writeOffsCount,
      transfersCount,
    };
  } catch {
    return EMPTY_LOCAL;
  }
}

interface CloudCtx {
  loading: boolean;
  configured: boolean;
  authenticated: boolean;
  bundle: CloudBundle | null;
  hasLocalToImport: boolean;
  localSummary: LocalDataSummary;
  justAutoImported: boolean;
  setBundleFromAuth: (bundle: CloudBundle) => void;
  refreshBundle: () => Promise<void>;
  syncCloud: (
    payload: Record<string, unknown>
  ) => Promise<Record<string, unknown> | null>;
  importLocalToCloud: () => Promise<boolean>;
  dismissImport: () => void;
  logout: () => Promise<void>;
}

const CloudContext = createContext<CloudCtx>({
  loading: true,
  configured: false,
  authenticated: false,
  bundle: null,
  hasLocalToImport: false,
  localSummary: EMPTY_LOCAL,
  justAutoImported: false,
  setBundleFromAuth: () => {},
  refreshBundle: async () => {},
  syncCloud: async () => null,
  importLocalToCloud: async () => false,
  dismissImport: () => {},
  logout: async () => {},
});

export function CloudProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [bundle, setBundle] = useState<CloudBundle | null>(null);
  const [localSummary, setLocalSummary] =
    useState<LocalDataSummary>(EMPTY_LOCAL);
  const [hasLocalToImport, setHasLocalToImport] = useState(false);
  const [justAutoImported, setJustAutoImported] = useState(false);

  const performImportRequest = useCallback(
    async (targetBundle?: CloudBundle | null) => {
      try {
        const diff = targetBundle ? diffLocalAgainstCloud(targetBundle) : null;

        if (diff && !diff.summary.hasData) {
          clearLocalLegacyData();
          setHasLocalToImport(false);
          setLocalSummary(EMPTY_LOCAL);
          return true;
        }

        const shiftsState = diff
          ? diff.unsavedShiftsState
          : JSON.parse(localStorage.getItem("shifts_v1") || "null");
        const writeOffs = diff
          ? diff.unsavedWriteOffs
          : JSON.parse(localStorage.getItem("halva_history_v1") || "null");
        const generalWriteOffs = diff
          ? diff.unsavedGeneralWriteOffs
          : JSON.parse(localStorage.getItem("general_writeoffs_v1") || "null");
        const transfers = diff
          ? diff.unsavedTransfers
          : JSON.parse(localStorage.getItem("transfers_v1") || "null");

        const res = await fetch("/api/barista/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "importLocal",
            shiftsState,
            writeOffs,
            generalWriteOffs,
            transfers,
          }),
        });
        if (!res.ok) return false;
        const json = await res.json();
        if (json && json.ok) {
          clearLocalLegacyData();
          setHasLocalToImport(false);
          setLocalSummary(EMPTY_LOCAL);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    []
  );

  const refreshBundle = useCallback(async () => {
    try {
      const res = await fetch("/api/barista/auth", { cache: "no-store" });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      if (data.authenticated && data.barista) {
        const nextBundle: CloudBundle = {
          barista: data.barista,
          shiftsState: data.shiftsState,
          writeOffs: data.writeOffs || [],
          generalWriteOffs: data.generalWriteOffs || [],
          transfers: data.transfers || [],
        };
        setBundle(nextBundle);
        setAuthenticated(true);

        const diff = diffLocalAgainstCloud(nextBundle);
        if (!diff.summary.hasData) {
          if (diff.hadAnyLocalRaw) {
            clearLocalLegacyData();
          }
          setLocalSummary(EMPTY_LOCAL);
          setHasLocalToImport(false);
        } else {
          setLocalSummary(diff.summary);
          let wantAuto = false;
          try {
            wantAuto = localStorage.getItem("like_pending_auto_import") === "1";
          } catch {
            // Ignore
          }
          if (wantAuto) {
            const ok = await performImportRequest(nextBundle);
            if (ok) {
              setJustAutoImported(true);
              setTimeout(() => setJustAutoImported(false), 3800);
              const r2 = await fetch("/api/barista/auth", {
                cache: "no-store",
              });
              if (r2.ok) {
                const d2 = await r2.json();
                if (d2.authenticated && d2.barista) {
                  setBundle({
                    barista: d2.barista,
                    shiftsState: d2.shiftsState,
                    writeOffs: d2.writeOffs || [],
                    generalWriteOffs: d2.generalWriteOffs || [],
                    transfers: d2.transfers || [],
                  });
                }
              }
            } else {
              setHasLocalToImport(true);
            }
          } else {
            setHasLocalToImport(true);
          }
        }
      } else {
        setAuthenticated(false);
        setBundle(null);
        setLocalSummary(getLocalDataSummary());
      }
    } catch {
      // Offline fallback: stay usable locally
    } finally {
      setLoading(false);
    }
  }, [performImportRequest]);

  useEffect(() => {
    refreshBundle();
  }, [refreshBundle]);

  const setBundleFromAuth = useCallback(
    (nextBundle: CloudBundle) => {
      setConfigured(true);
      setAuthenticated(true);
      setBundle(nextBundle);

      const diff = diffLocalAgainstCloud(nextBundle);
      if (!diff.summary.hasData) {
        if (diff.hadAnyLocalRaw) {
          clearLocalLegacyData();
        }
        setLocalSummary(EMPTY_LOCAL);
        setHasLocalToImport(false);
        return;
      }

      setLocalSummary(diff.summary);

      let wantAuto = false;
      try {
        wantAuto = localStorage.getItem("like_pending_auto_import") === "1";
      } catch {
        // Ignore
      }

      if (wantAuto) {
        void performImportRequest(nextBundle).then(async (ok) => {
          if (ok) {
            setJustAutoImported(true);
            setTimeout(() => setJustAutoImported(false), 3800);
            await refreshBundle();
          } else {
            setHasLocalToImport(true);
          }
        });
      } else {
        setHasLocalToImport(true);
      }
    },
    [performImportRequest, refreshBundle]
  );

  const syncCloud = useCallback(
    async (payload: Record<string, unknown>) => {
      if (!configured || !authenticated) return null;
      try {
        const res = await fetch("/api/barista/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },
    [configured, authenticated]
  );

  const importLocalToCloud = useCallback(async () => {
    const ok = await performImportRequest(bundle);
    if (ok) {
      await refreshBundle();
      return true;
    }
    return false;
  }, [performImportRequest, bundle, refreshBundle]);

  const dismissImport = useCallback(() => {
    clearLocalLegacyData();
    setHasLocalToImport(false);
    setLocalSummary(EMPTY_LOCAL);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/barista/auth", { method: "DELETE" });
    } catch {
      // Ignore
    }
    setAuthenticated(false);
    setBundle(null);
    setHasLocalToImport(false);
  }, []);

  return (
    <CloudContext.Provider
      value={{
        loading,
        configured,
        authenticated,
        bundle,
        hasLocalToImport,
        localSummary,
        justAutoImported,
        setBundleFromAuth,
        refreshBundle,
        syncCloud,
        importLocalToCloud,
        dismissImport,
        logout,
      }}
    >
      {children}
    </CloudContext.Provider>
  );
}

export function useCloud() {
  return useContext(CloudContext);
}
