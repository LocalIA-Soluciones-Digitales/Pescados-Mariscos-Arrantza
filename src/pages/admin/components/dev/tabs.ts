export type Tab = 'informes' | 'embudo' | 'errores' | 'sistema' | 'resumen';

// 'informes' mantiene su valor (antes era la única pestaña de tráfico) para
// que los enlaces ?tab=informes guardados sigan funcionando.
export const TABS: { value: Tab; label: string; icon: string }[] = [
  { value: 'informes', label: 'Tráfico', icon: 'ri-line-chart-line' },
  { value: 'embudo', label: 'Embudo', icon: 'ri-filter-3-line' },
  { value: 'errores', label: 'Errores', icon: 'ri-bug-line' },
  { value: 'sistema', label: 'Sistema', icon: 'ri-server-line' },
  { value: 'resumen', label: 'Resumen', icon: 'ri-file-text-line' },
];
