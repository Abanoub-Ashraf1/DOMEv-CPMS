import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeToMockUpdates, USE_MOCK_DATA } from '../../api/chargers/chargersApi.js';

/**
 * Polls an async API fetcher on an interval, and in mock mode immediately
 * re-fetches whenever a remote OCPP command or simulated telemetry tick fires.
 * Ready to be swapped for WebSocket/SSE subscriptions when connecting live backends.
 */
export function usePolling(fn, intervalMs = 10000, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fnRef = useRef(fn);
  const alive = useRef(true);
  fnRef.current = fn;

  const refresh = useCallback(async () => {
    try {
      const result = await fnRef.current();
      if (alive.current) {
        setData(result);
        setError(null);
      }
    } catch (err) {
      if (alive.current) setError(err.message);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    setLoading(true);
    refresh();

    const unsub = USE_MOCK_DATA ? subscribeToMockUpdates(() => refresh()) : () => {};
    const timer = intervalMs > 0 ? setInterval(refresh, intervalMs) : null;

    return () => {
      alive.current = false;
      unsub();
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, intervalMs, ...deps]);

  return { data, loading, error, refresh };
}
