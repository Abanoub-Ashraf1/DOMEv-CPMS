import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { simulateTelemetryTick, USE_MOCK_DATA } from '../../api/chargers/chargersApi.js';

const SimulationContext = createContext(null);

export function useSimulation() {
  return useContext(SimulationContext);
}

export function SimulationProvider({ children }) {
  const [liveSim, setLiveSim] = useState(false);
  const [tickCount, setTickCount] = useState(0);

  useEffect(() => {
    if (!liveSim || !USE_MOCK_DATA) return undefined;

    // Immediate first tick after 2s, then every 2s so kWh & session timers visibly advance
    const timer = setInterval(() => {
      simulateTelemetryTick(2);
      setTickCount((c) => c + 1);
    }, 2000);

    return () => clearInterval(timer);
  }, [liveSim]);

  const value = useMemo(
    () => ({
      liveSim,
      setLiveSim,
      toggleLiveSim: () => setLiveSim((v) => !v),
      tickCount,
    }),
    [liveSim, tickCount]
  );

  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
}
