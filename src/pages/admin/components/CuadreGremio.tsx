// Cuadre semanal con el gremio: el listado que manda cada sábado contra lo
// que hay en Gastos. De la semana elegida, un cuadrito por factura (verde:
// está; ámbar: falla) y qué falla, por proveedor; al lado, una columna por
// semana para compararlas.
import { useMemo, useState } from 'react';
import { MAX_ROWS } from '@/hooks/useCompras';
import type { CorreoCompras } from '@/hooks/useCorreoCompras';
import { cuadraListado, leerNotaListado, type NotaListado } from '@/lib/comprasListado';
import type { Compra, CompraCorreo } from '@/types/compra';
import { abrirEnPestana } from '@/lib/abrirEnPestana';

const SEMANAS = 8;
const DIA_MS = 86_400_000;

const formatEUR = (n: number | null) => (n == null ? '—' : n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }));
const redondear = (n: number) => Math.round(n * 100) / 100;
// «ARRAINKO ANAIAK» → «Arrainko Anaiak».
const titulo = (s: string) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
const corta = (d: Date) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const fechaDia = (dia: string) => {
  const [d, m] = dia.split('-').map(Number);
  return corta(new Date(2000, m - 1, d));
};

interface Semana {
  item: CompraCorreo;
  l: NotaListado;
  cuadra: boolean;
  fin: Date;
}

// El día «al» del listado, con el año del correo en que llegó.
function finDe(item: CompraCorreo, al: string | null): Date {
  const llego = new Date(item.recibido ?? item.created_at);
  if (!al) return llego;
  const [d, m] = al.split('-').map(Number);
  const fin = new Date(llego.getFullYear(), m - 1, d);
  // Listado de finales de diciembre que llega en enero.
  if (fin.getTime() - llego.getTime() > 180 * DIA_MS) fin.setFullYear(fin.getFullYear() - 1);
  return fin;
}

function nombreSemana(fin: Date): string {
  const lunes = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - ((fin.getDay() + 6) % 7));
  return `Semana del ${lunes.getMonth() === fin.getMonth() ? lunes.getDate() : corta(lunes)} al ${corta(fin)}`;
}

const problemas = (l: NotaListado) => l.faltan.length + l.distintos.length + l.sobran.length;

function motivos(l: NotaListado): string {
  const n = (k: number, uno: string, varios: string) => (k === 0 ? null : k === 1 ? uno : `${k} ${varios}`);
  return [
    l.faltan.length ? `${l.faltan.length === 1 ? 'falta' : 'faltan'} ${l.faltan.length}` : null,
    n(l.distintos.length, '1 con otro importe', 'con otro importe'),
    n(l.sobran.length, '1 de más', 'de más'),
  ]
    .filter(Boolean)
    .join(', ');
}

export function CuadreGremio({
  correo,
  compras,
  cargando,
  onAbrir,
}: {
  correo: CorreoCompras;
  compras: Compra[];
  cargando: boolean;
  onAbrir: (id: string) => void;
}) {
  const [elegida, setElegida] = useState<string | null>(null);

  // De la más nueva a la más vieja, una por semana.
  const semanas = useMemo(() => {
    // Solo se cargan las últimas compras: una semana anterior a la más vieja
    // saldría «sin facturas» sin ser verdad.
    const desde = compras.length >= MAX_ROWS ? Math.min(...compras.map((c) => Date.parse(c.created_at))) + 8 * DIA_MS : -Infinity;
    const vistas = new Set<string>();
    return correo.listados
      .flatMap((item): Semana[] => {
        const l = leerNotaListado(item.nota, compras);
        // Los listados viejos no guardaron las facturas: no hay qué comparar.
        if (!l || l.recibos == null || Date.parse(item.created_at) < desde) return [];
        const fin = finDe(item, l.al);
        const clave = fin.toDateString();
        if (vistas.has(clave)) return [];
        vistas.add(clave);
        return [{ item, l, cuadra: cuadraListado(l), fin }];
      })
      .slice(0, SEMANAS);
  }, [correo.listados, compras]);

  if (cargando || !semanas.length) return null;
  const sem = semanas.find((s) => s.item.id === elegida) ?? semanas[0];
  const { l, cuadra } = sem;
  const diferencia = l.enGastos != null && l.total != null ? redondear(l.enGastos - l.total) : null;

  const verListado = async () => {
    await abrirEnPestana(() => correo.urlArchivo(sem.item.archivo_path));
  };
  const cifra = (texto: string, valor: string, clase = 'text-foreground-950') => (
    <div>
      <dt className="text-xs text-foreground-500 whitespace-nowrap">{texto}</dt>
      <dd className={`text-base font-semibold tabular-nums whitespace-nowrap ${clase}`}>{valor}</dd>
    </div>
  );

  return (
    <section
      aria-label="Cuadre semanal con el gremio"
      className="order-2 lg:order-none lg:col-span-2 min-w-0 bg-background-50 border border-background-200/70 rounded-2xl shadow-card overflow-hidden"
    >
      <div className="flex flex-col lg:flex-row">
        <div className="flex-1 min-w-0 p-4 lg:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0" aria-live="polite">
              <p className="text-xs text-foreground-500">Cuadre con el gremio</p>
              <h2 className="text-lg font-semibold text-foreground-950 leading-tight">{nombreSemana(sem.fin)}</h2>
            </div>
            <span
              className={`h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-sm font-semibold text-white whitespace-nowrap ${
                cuadra ? 'bg-emerald-700' : 'bg-amber-700'
              }`}
            >
              <i className={cuadra ? 'ri-check-line' : 'ri-error-warning-line'}></i>
              {cuadra ? 'Cuadra' : 'No cuadra'}
            </span>
          </div>

          {/* Un cuadrito por factura: de un vistazo, cuántas están y cuántas no. */}
          <div className="mt-4 flex gap-[3px]" aria-hidden="true">
            {Array.from({ length: (l.estan ?? 0) + problemas(l) }, (_, i) => (
              <span key={i} className={`h-6 flex-1 rounded-[3px] ${i < (l.estan ?? 0) ? 'bg-emerald-500' : 'bg-amber-400'}`}></span>
            ))}
          </div>
          <p className="mt-2 text-sm text-foreground-700">
            <span className="font-semibold text-foreground-950 tabular-nums">
              {l.estan} de {l.recibos}
            </span>{' '}
            facturas bien en Gastos
            {!cuadra && <span className="font-medium text-amber-800"> · {motivos(l)}</span>}
            {l.porConfirmar > 0 && <span className="text-foreground-500"> · {l.porConfirmar} por confirmar</span>}
          </p>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <dl className="flex flex-wrap gap-x-5 sm:gap-x-7 gap-y-2">
              {cifra('Según el gremio', formatEUR(l.total))}
              {cifra('En Gastos', formatEUR(l.enGastos))}
              {!cuadra && diferencia != null && cifra('Diferencia', `${diferencia > 0 ? '+' : ''}${formatEUR(diferencia)}`, 'text-amber-800')}
            </dl>
            <button
              type="button"
              onClick={verListado}
              className="h-9 lg:h-8 px-3 rounded-full border border-background-200 text-xs font-medium inline-flex items-center gap-1.5 text-foreground-700 hover:text-foreground-950 hover:bg-background-100 transition-colors"
            >
              <i className="ri-file-pdf-2-line"></i>
              Ver el listado
            </button>
          </div>
        </div>

        {semanas.length > 1 && (
          <div className="lg:w-[42%] flex-shrink-0 p-4 lg:p-5 border-t lg:border-t-0 lg:border-l border-background-200/70">
            <p className="text-xs text-foreground-500">Facturas sin cuadrar, por semana</p>
            {/* De la más vieja a la más nueva. La columna entera son las
                facturas de la semana; lo ámbar, las que fallan. */}
            <ul className="mt-2 grid grid-cols-8 gap-0.5 sm:gap-1">
              {[...semanas].reverse().map((s) => {
                const activa = s.item.id === sem.item.id;
                const n = problemas(s.l);
                const detalle = `${nombreSemana(s.fin)}: ${s.cuadra ? 'cuadra' : `no cuadra, ${motivos(s.l)}`}`;
                return (
                  <li key={s.item.id}>
                    <button
                      type="button"
                      aria-pressed={activa}
                      aria-label={detalle}
                      title={detalle}
                      onClick={() => setElegida(s.item.id)}
                      className={`w-full flex flex-col items-center gap-1 rounded-xl px-0.5 py-2 transition-colors ${
                        activa ? 'bg-background-200/80' : 'hover:bg-background-100'
                      }`}
                    >
                      <span className={`h-5 text-sm leading-5 font-semibold tabular-nums ${s.cuadra ? 'text-emerald-700' : 'text-amber-800'}`}>
                        {s.cuadra ? <i className="ri-check-line text-base"></i> : n}
                      </span>
                      <span className="w-5 sm:w-7 h-14 rounded-md overflow-hidden flex flex-col bg-emerald-500">
                        {!s.cuadra && (
                          <span
                            className="bg-amber-400 border-b-2 border-background-50"
                            style={{ height: `${Math.max(12, (n / ((s.l.estan ?? 0) + n)) * 100)}%` }}
                          ></span>
                        )}
                      </span>
                      <span className={`text-[11px] leading-tight text-center ${activa ? 'font-semibold text-foreground-950' : 'text-foreground-600'}`}>
                        {corta(s.fin)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {!cuadra && <Detalle l={l} compras={compras} onAbrir={onAbrir} />}
    </section>
  );
}

interface Grupo {
  nombre: string;
  que: string;
  ayuda: string;
  total: number;
  filas: { texto: string; importe: number | null; abrir?: string }[];
}

// Lo que no cuadra, por proveedor: así se le pide todo de una vez.
function Detalle({ l, compras, onAbrir }: { l: NotaListado; compras: Compra[]; onAbrir: (id: string) => void }) {
  // La compra de Gastos que el listado no trae, para poder abrirla.
  const compraDe = (s: NotaListado['sobran'][number]) =>
    compras.find(
      (c) =>
        c.estado !== 'anulada' &&
        c.proveedor === s.proveedor &&
        `${c.fecha.slice(8, 10)}-${c.fecha.slice(5, 7)}` === s.dia &&
        (s.total == null ? c.total == null : c.total != null && Math.abs(c.total - s.total) <= 0.01),
    );
  const grupos = new Map<string, Grupo>();
  const meter = (nombre: string, que: string, ayuda: string, importe: number | null, fila: Grupo['filas'][number]) => {
    const clave = `${que}|${nombre}`;
    const g = grupos.get(clave) ?? { nombre, que, ayuda, total: 0, filas: [] };
    g.total = redondear(g.total + (importe ?? 0));
    g.filas.push(fila);
    grupos.set(clave, g);
  };
  for (const f of l.faltan)
    meter(titulo(f.proveedor), 'Falta', 'Pídela o reenvíala al correo', f.importe, { texto: `nº ${f.factura} · ${fechaDia(f.dia)}`, importe: f.importe });
  for (const d of l.distintos) {
    const dif = d.importe != null && d.guardado != null ? redondear(d.importe - d.guardado) : null;
    meter(titulo(d.proveedor), 'Otro importe', dif != null && dif < 0 ? 'En Gastos hay de más' : 'En Gastos falta parte', dif == null ? null : Math.abs(dif), {
      texto: `nº ${d.factura} · en Gastos ${formatEUR(d.guardado)}`,
      importe: d.importe,
    });
  }
  for (const s of l.sobran)
    meter(s.proveedor, 'De más', 'El gremio no la trae: ¿repetida?', s.total, { texto: fechaDia(s.dia), importe: s.total, abrir: compraDe(s)?.id });

  return (
    <div className="border-t border-background-200/70 px-4 lg:px-5 py-4 grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
      {[...grupos.values()].map((g) => (
        <div key={`${g.que}|${g.nombre}`} className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-foreground-950 truncate">{g.nombre}</p>
            <p className="text-sm font-semibold text-foreground-950 tabular-nums whitespace-nowrap">{formatEUR(g.total)}</p>
          </div>
          <p className="text-xs text-foreground-500">
            <span className="font-semibold text-amber-800">{g.que === 'Falta' && g.filas.length > 1 ? `Faltan ${g.filas.length}` : g.que}</span>
            {' · '}
            {g.filas.length > 1 && g.que === 'Falta' ? 'Pídelas o reenvíalas al correo' : g.ayuda}
          </p>
          <ul className="mt-1.5">
            {g.filas.map((f, i) => {
              return (
                <li key={i} className="text-xs text-foreground-700">
                  {f.abrir ? (
                    <button
                      type="button"
                      onClick={() => onAbrir(f.abrir!)}
                      title="Abrir en Gastos"
                      className="w-full min-h-[36px] lg:min-h-0 py-1 flex items-center gap-2 text-left hover:text-foreground-950"
                    >
                      <span className="truncate">{f.texto}</span>
                      <span className="ml-auto font-semibold text-foreground-950 underline underline-offset-2 whitespace-nowrap">Abrir para revisar</span>
                    </button>
                  ) : (
                    <div className="py-1 flex items-center gap-2">
                      <span className="truncate">{f.texto}</span>
                      <span className="ml-auto tabular-nums whitespace-nowrap">{formatEUR(f.importe)}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
