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

  const performImportRequest = useCallback(async () => {
    try {
      const shiftsState = JSON.parse(
        localStorage.getItem("shifts_v1") || "null"
      );
      const writeOffs = JSON.parse(
        localStorage.getItem("halva_history_v1") || "null"
      );
      const generalWriteOffs = JSON.parse(
        localStorage.getItem("general_writeoffs_v1") || "null"
      );
      const transfers = JSON.parse(
        localStorage.getItem("transfers_v1") || "null"
      );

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
  }, []);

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

        const summary = getLocalDataSummary();
        setLocalSummary(summary);
        let wantAuto = false;
        try {
          wantAuto = localStorage.getItem("like_pending_auto_import") === "1";
        } catch {
          // Ignore
        }
        if (summary.hasData && wantAuto) {
          const ok = await performImportRequest();
          if (ok) {
            setJustAutoImported(true);
            setTimeout(() => setJustAutoImported(false), 3800);
            const r2 = await fetch("/api/barista/auth", { cache: "no-store" });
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
          setHasLocalToImport(summary.hasData);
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

      const summary = getLocalDataSummary();
      setLocalSummary(summary);

      let wantAuto = false;
      try {
        wantAuto = localStorage.getItem("like_pending_auto_import") === "1";
      } catch {
        // Ignore
      }

      if (summary.hasData && wantAuto) {
        void performImportRequest().then(async (ok) => {
          if (ok) {
            setJustAutoImported(true);
            setTimeout(() => setJustAutoImported(false), 3800);
            await refreshBundle();
          } else {
            setHasLocalToImport(true);
          }
        });
      } else {
        setHasLocalToImport(summary.hasData);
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
    const ok = await performImportRequest();
    if (ok) {
      await refreshBundle();
      return true;
    }
    return false;
  }, [performImportRequest, refreshBundle]);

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
