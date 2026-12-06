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
  transfers: CloudTransfer[];
}

interface CloudCtx {
  loading: boolean;
  configured: boolean;
  authenticated: boolean;
  bundle: CloudBundle | null;
  hasLocalToImport: boolean;
  setBundleFromAuth: (bundle: CloudBundle) => void;
  refreshBundle: () => Promise<void>;
  syncCloud: (payload: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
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
  setBundleFromAuth: () => {},
  refreshBundle: async () => {},
  syncCloud: async () => null,
  importLocalToCloud: async () => false,
  dismissImport: () => {},
  logout: async () => {},
});

function detectLocalData(): boolean {
  try {
    if (localStorage.getItem("like_cloud_imported") === "1") return false;
    const s = JSON.parse(localStorage.getItem("shifts_v1") || "null");
    const hasShifts = Boolean(s?.days && Object.keys(s.days).length > 0);
    const w = JSON.parse(localStorage.getItem("halva_history_v1") || "null");
    const hasWo = Array.isArray(w) && w.length > 0;
    const tr = JSON.parse(localStorage.getItem("transfers_v1") || "null");
    const hasTr = Array.isArray(tr) && tr.length > 0;
    return hasShifts || hasWo || hasTr;
  } catch {
    return false;
  }
}

export function CloudProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [bundle, setBundle] = useState<CloudBundle | null>(null);
  const [hasLocalToImport, setHasLocalToImport] = useState(false);

  const checkImportOffer = useCallback((b: CloudBundle) => {
    const cloudEmpty =
      Object.keys(b.shiftsState.days).length === 0 &&
      b.writeOffs.length === 0 &&
      b.transfers.length === 0;
    setHasLocalToImport(cloudEmpty && detectLocalData());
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
          transfers: data.transfers || [],
        };
        setBundle(nextBundle);
        setAuthenticated(true);
        checkImportOffer(nextBundle);
      } else {
        setAuthenticated(false);
        setBundle(null);
      }
    } catch {
      // Offline fallback: stay usable locally
    } finally {
      setLoading(false);
    }
  }, [checkImportOffer]);

  useEffect(() => {
    refreshBundle();
  }, [refreshBundle]);

  const setBundleFromAuth = useCallback(
    (nextBundle: CloudBundle) => {
      setConfigured(true);
      setAuthenticated(true);
      setBundle(nextBundle);
      checkImportOffer(nextBundle);
    },
    [checkImportOffer]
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
    try {
      const shiftsState = JSON.parse(localStorage.getItem("shifts_v1") || "null");
      const writeOffs = JSON.parse(
        localStorage.getItem("halva_history_v1") || "null"
      );
      const transfers = JSON.parse(localStorage.getItem("transfers_v1") || "null");

      const res = await syncCloud({
        action: "importLocal",
        shiftsState,
        writeOffs,
        transfers,
      });

      if (res && res.ok) {
        localStorage.setItem("like_cloud_imported", "1");
        setHasLocalToImport(false);
        await refreshBundle();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [syncCloud, refreshBundle]);

  const dismissImport = useCallback(() => {
    try {
      localStorage.setItem("like_cloud_imported", "1");
    } catch {
      // Ignore
    }
    setHasLocalToImport(false);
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
