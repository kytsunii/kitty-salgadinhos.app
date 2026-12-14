"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

interface ConnectionContextValue {
  isOnline: boolean;
  realtimeConnected: boolean;
  setRealtimeConnected: (v: boolean) => void;
}

const ConnectionContext = createContext<ConnectionContextValue>({
  isOnline: true,
  realtimeConnected: true,
  setRealtimeConnected: () => undefined,
});

export function ConnectionProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [realtimeConnected, setRealtimeConnected] = useState(true);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return (
    <ConnectionContext.Provider
      value={{ isOnline, realtimeConnected, setRealtimeConnected }}
    >
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  return useContext(ConnectionContext);
}
