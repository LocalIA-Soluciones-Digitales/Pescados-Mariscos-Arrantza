// Cuadre semanal con el gremio: el listado que manda cada sábado contra lo
// que hay en Gastos. Una casilla por semana (verde: cuadra; ámbar: no) y,
// de la elegida, el resultado en grande y qué es lo que no cuadra.
import { useMemo, useState } from 'react';
import { MAX_ROWS } from '@/hooks/useCompras';
import type { CorreoCompras } from '@/hooks/useCorreoCompras';
import { cuadraListado, leerNotaListado, type NotaListado } from '@/lib/comprasListado';
import type { Compra, CompraCorreo } from '@/types/compra';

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

function motivos(l: NotaListado): string {
  const falta = redondear(l.faltan.reduce((t, f) => t + (f.importe ?? 0), 0));
  return [
    l.faltan.length && `${l.faltan.length === 1 ? 'falta 1 factura' : `faltan ${l.faltan.length} facturas`} (${formatEUR(falta)})`,
    l.distintos.length && `${l.distintos.length} con otro importe`,
    l.sobran.length && `${l.sobran.length} de más en Gastos`,
  ]
    .filter(Boolean)
    .join(' · ')
    .replace(/^./, (c) => c.toUpperCase());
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
  const [ver, setVer] = useState(false);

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
  const abierto = ver && !cuadra;

  const verListado = async () => {
    const url = await correo.urlArchivo(sem.item.archivo_path);
    if (url) window.open(url, '_blank', 'noopener');
  };
  const cifra = (texto: string, valor: string, clase = 'text-foreground-950') => (
    <div>
      <dt className="text-[11px] text-foreground-500 whitespace-nowrap">{texto}</dt>
      <dd className={`text-sm font-semibold tabular-nums whitespace-nowrap ${clase}`}>{valor}</dd>
    </div>
  );

  return (
    <section
      aria-label="Cuadre semanal con el gremio"
      className="mb-4 lg:mb-6 bg-background-50 border border-background-200/70 rounded-2xl shadow-card overflow-hidden"
    >
      <div className="flex flex-col lg:flex-row">
        <div className={`flex-1 min-w-0 p-4 lg:px-5 ${cuadra ? 'bg-emerald-50' : 'bg-amber-50'}`}>
          <div className="flex items-center gap-3.5">
            <span
              className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 text-2xl text-white ${
                cuadra ? 'bg-emerald-600' : 'bg-amber-600'
              }`}
            >
              <i className={cuadra ? 'ri-check-line' : 'ri-error-warning-line'}></i>
            </span>
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="text-xs text-foreground-600">{nombreSemana(sem.fin)} · gremio</p>
              <h2 className={`text-xl font-semibold leading-tight ${cuadra ? 'text-emerald-800' : 'text-amber-900'}`}>
                {cuadra ? 'Cuadra' : 'No cuadra'}
              </h2>
              <p className="text-xs text-foreground-700 leading-snug">
                {cuadra ? `Las ${l.recibos} facturas del gremio están en Gastos` : motivos(l)}
                {l.porConfirmar > 0 && ` · ${l.porConfirmar} por confirmar`}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
            <dl className="flex flex-wrap gap-x-6 gap-y-2">
              {cifra('Gremio', formatEUR(l.total))}
              {cifra('En Gastos', formatEUR(l.enGastos))}
              {!cuadra && diferencia != null && cifra('Diferencia', `${diferencia > 0 ? '+' : ''}${formatEUR(diferencia)}`, 'text-amber-800')}
            </dl>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={verListado}
                className="h-9 lg:h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1 text-foreground-600 hover:text-foreground-950 hover:bg-background-50/70 transition-colors"
              >
                <i className="ri-file-pdf-2-line"></i>
                Listado
              </button>
              {!cuadra && (
                <button
                  type="button"
                  onClick={() => setVer((v) => !v)}
                  aria-expanded={abierto}
                  className="h-9 lg:h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 bg-amber-700 text-white hover:bg-amber-800 transition-colors"
                >
                  {abierto ? 'Ocultar' : 'Ver qué falla'}
                  <i className={`ri-arrow-down-s-line text-sm transition-transform ${abierto ? 'rotate-180' : ''}`}></i>
                </button>
              )}
            </div>
          </div>
        </div>

        {semanas.length > 1 && (
          <div className="lg:w-[46%] flex-shrink-0 p-4 border-t lg:border-t-0 lg:border-l border-background-200/70 flex flex-col justify-center">
            <p className="text-xs text-foreground-600 mb-2">
              Últimas semanas: <span className="font-semibold text-foreground-950">{semanas.filter((s) => s.cuadra).length}</span> de {semanas.length}{' '}
              cuadran
            </p>
            {/* De la más vieja a la más nueva, como un calendario. */}
            <ul className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {[...semanas].reverse().map((s) => {
                const activa = s.item.id === sem.item.id;
                const detalle = s.cuadra ? 'cuadra' : `no cuadra. ${motivos(s.l)}`;
                return (
                  <li key={s.item.id}>
                    <button
                      type="button"
                      aria-pressed={activa}
                      aria-label={`${nombreSemana(s.fin)}: ${detalle}`}
                      title={`${nombreSemana(s.fin)}: ${detalle}`}
                      onClick={() => {
                        setElegida(s.item.id);
                        setVer(true);
                      }}
                      className={`w-full flex flex-col items-center gap-0.5 rounded-xl py-2 transition-shadow ${
                        s.cuadra ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200/70' : 'bg-amber-100 text-amber-900 hover:bg-amber-200/70'
                      } ${activa ? 'ring-2 ring-foreground-950' : ''}`}
                    >
                      <i className={`text-lg leading-none ${s.cuadra ? 'ri-check-line' : 'ri-error-warning-line'}`}></i>
                      <span className="text-[11px] font-medium whitespace-nowrap">{corta(s.fin)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {abierto && <Detalle l={l} compras={compras} onAbrir={onAbrir} />}
    </section>
  );
}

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
  const bloque = (nombre: string, ayuda: string, filas: React.ReactNode[]) =>
    filas.length > 0 && (
      <div className="flex-1 min-w-0 lg:max-w-xl p-4 lg:px-5">
        <h3 className="text-sm font-semibold text-foreground-950">
          {nombre} <span className="font-normal text-foreground-500 tabular-nums">{filas.length}</span>
        </h3>
        <p className="text-xs text-foreground-500">{ayuda}</p>
        <ul className="mt-2 divide-y divide-background-200/60">{filas}</ul>
      </div>
    );
  const fila = (nombre: string, debajo: string, importe: string, extra?: React.ReactNode) => (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-foreground-950 truncate">{nombre}</span>
        <span className="block text-xs text-foreground-500 tabular-nums">{debajo}</span>
      </span>
      <span className="text-sm font-semibold text-foreground-950 tabular-nums whitespace-nowrap">{importe}</span>
      {extra}
    </>
  );
  const cls = 'w-full flex items-center gap-2 py-2 text-left';

  return (
    <div className="flex flex-col lg:flex-row border-t border-background-200/70 divide-y lg:divide-y-0 lg:divide-x divide-background-200/70">
      {bloque(
        'Faltan en Gastos',
        'El gremio las trae: hay que subirlas o reenviarlas.',
        l.faltan.map((f, i) => (
          <li key={i} className={cls}>
            {fila(titulo(f.proveedor), `${fechaDia(f.dia)} · nº ${f.factura}`, formatEUR(f.importe))}
          </li>
        )),
      )}
      {bloque(
        'Con otro importe',
        'Puede faltar un albarán o estar mal leída.',
        l.distintos.map((d, i) => (
          <li key={i} className={cls}>
            {fila(
              titulo(d.proveedor),
              `nº ${d.factura} · en Gastos ${formatEUR(d.guardado)}${
                d.importe != null && d.guardado != null
                  ? ` · ${d.importe > d.guardado ? 'faltan' : 'sobran'} ${formatEUR(redondear(Math.abs(d.importe - d.guardado)))}`
                  : ''
              }`,
              formatEUR(d.importe),
            )}
          </li>
        )),
      )}
      {bloque(
        'De más en Gastos',
        'El gremio no las trae: pueden estar repetidas o mal leídas.',
        l.sobran.map((s, i) => {
          const compra = compraDe(s);
          return (
            <li key={i}>
              {compra ? (
                <button type="button" onClick={() => onAbrir(compra.id)} title="Abrir en Gastos" className={`${cls} hover:bg-background-100/60 transition-colors`}>
                  {fila(s.proveedor, fechaDia(s.dia), formatEUR(s.total), <i className="ri-arrow-right-s-line text-foreground-400"></i>)}
                </button>
              ) : (
                <div className={cls}>{fila(s.proveedor, fechaDia(s.dia), formatEUR(s.total))}</div>
              )}
            </li>
          );
        }),
      )}
    </div>
  );
}
