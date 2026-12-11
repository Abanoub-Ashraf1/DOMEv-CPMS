import { getStations } from '../../api/chargers/chargersApi.js';
import { usePolling } from '../usePolling/usePolling.js';

export function useChargers(intervalMs = 15000) {
  const { data, loading, error, refresh } = usePolling(getStations, intervalMs);
  return {
    stations: data ?? [],
    chargers: data ?? [], // alias
    loading: loading && !data,
    error,
    refresh,
  };
}
