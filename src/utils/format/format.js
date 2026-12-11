export const STATUS_FILTERS = [
  'All',
  'Available',
  'Charging',
  'Preparing',
  'Faulted',
  'Offline',
];

export const ALL_OCPP_STATUSES = [
  'Available',
  'Charging',
  'Preparing',
  'Finishing',
  'Faulted',
  'Unavailable',
  'Offline',
];

export function isOnline(station) {
  return station?.connectionStatus === 'Online';
}

export function deriveStationStatus(station) {
  if (!isOnline(station)) return 'Offline';
  const statuses = (station?.connectors ?? []).map((k) => k.status);
  if (statuses.includes('Faulted')) return 'Faulted';
  if (statuses.includes('Charging')) return 'Charging';
  if (statuses.includes('Preparing')) return 'Preparing';
  if (statuses.includes('Finishing')) return 'Finishing';
  if (statuses.includes('Available')) return 'Available';
  return 'Unavailable';
}

export function getPrimaryConnector(station) {
  if (!station?.connectors?.length) return null;
  return (
    station.connectors.find((c) => c.status === 'Faulted') ??
    station.connectors.find((c) => c.status === 'Charging') ??
    station.connectors.find((c) => c.status === 'Preparing') ??
    station.connectors[0]
  );
}

export function timeAgo(iso) {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ${diffMin % 60}m ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationSeconds(totalSeconds) {
  if (totalSeconds == null || totalSeconds < 0) return '—';
  const secs = Math.floor(totalSeconds);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function formatDuration(startIso, stopIso, overrideSeconds = null) {
  if (overrideSeconds != null) return formatDurationSeconds(overrideSeconds);
  if (!startIso) return '—';
  const start = new Date(startIso).getTime();
  const end = stopIso ? new Date(stopIso).getTime() : Date.now();
  const diffSec = Math.max(0, Math.floor((end - start) / 1000));
  if (!stopIso) return formatDurationSeconds(diffSec);
  const totalMin = Math.floor(diffSec / 60);
  if (totalMin < 1) return `${diffSec}s`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function formatVolts(v) {
  return v == null ? '—' : `${Math.round(Number(v))} V`;
}

export function formatAmps(a) {
  return a == null ? '—' : `${Number(a).toFixed(a % 1 === 0 ? 0 : 1)} A`;
}

export function formatKw(kw) {
  return kw == null ? '—' : `${Number(kw).toFixed(1)} kW`;
}

export function formatKwh(kwh) {
  return kwh == null ? '—' : `${Number(kwh).toFixed(2)} kWh`;
}

export function formatSoc(soc) {
  return soc == null ? '—' : `${Math.round(Number(soc))}%`;
}

export function formatCurrency(amount, currency = 'USD') {
  if (amount == null || Number.isNaN(Number(amount))) return '—';
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}
