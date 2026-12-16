import type { RangeKey } from '@/lib/devAnalytics';

// Colores, formatos y rangos del panel de desarrollo. Van aparte de ui.tsx
// porque ese fichero solo puede exportar componentes (regla react-refresh).

export const CHART = {
  ink: '#182b38', // primary-500
  inkSoft: '#7e92a3', // primary-300
  accent: '#49645c', // accent-500
  warm: '#948777', // secondary-500
  grid: '#e7e4df', // background-200
  axis: '#6c7376', // foreground-400
  danger: '#b42318',
};

export const fmtInt = (n: number) => n.toLocaleString('es-ES');
export const fmtPct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

export function fmtDuration(sec: number): string {
  if (sec <= 0) return '—';
  if (sec < 60) return `${Math.round(sec)} s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m} min ${String(s).padStart(2, '0')} s`;
}

export function fmtAgo(iso: string | Date): string {
  const t = typeof iso === 'string' ? new Date(iso).getTime() : iso.getTime();
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'hace un momento';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

export function fmtShortDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: '7d', label: '7 días' },
  { value: '28d', label: '28 días' },
  { value: '90d', label: '90 días' },
  { value: 'all', label: 'Todo' },
];
