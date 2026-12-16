import type { ReactNode } from 'react';
import type { Pedido, PedidoItem } from '@/types/pedido';
import { formatLineaCantidad } from '@/lib/unidadVenta';
import { etiquetaPreparacion } from '@/lib/preparacion';
import { desglosePedido, subtotalLinea } from '@/lib/pedidoDesglose';

function formatPrecio(n: number | null): string {
  return n === null ? '—' : `${n.toFixed(2)} €`;
}

// Qué tiene que hacer David con el dinero de este pedido, en una frase.
function infoCobro(pedido: Pedido): { texto: string; icono: string; estilo: string } {
  if (pedido.estado === 'cancelado') {
    return { texto: 'Cancelado, no cobrar', icono: 'ri-close-circle-line', estilo: 'bg-foreground-200/70 text-foreground-600' };
  }
  if (pedido.estado_pago === 'pagado') {
    return { texto: 'Ya está pagado', icono: 'ri-checkbox-circle-fill', estilo: 'bg-emerald-100 text-emerald-800' };
  }
  if (pedido.metodo_pago === 'cuenta') {
    return { texto: 'A cuenta, no cobrar ahora', icono: 'ri-file-list-3-line', estilo: 'bg-violet-100 text-violet-800' };
  }
  if (pedido.estado === 'completado') {
    return { texto: 'Pedido completado', icono: 'ri-check-double-line', estilo: 'bg-background-200/70 text-foreground-600' };
  }
  return {
    texto: pedido.metodo_entrega === 'home' ? 'Cobrar en la entrega' : 'Cobrar al recoger',
    icono: 'ri-hand-coin-line',
    estilo: 'bg-amber-100 text-amber-800',
  };
}

function Bloque({ icono, titulo, children }: { icono: string; titulo: string; children: ReactNode }) {
  return (
    <section className="h-full rounded-xl border border-background-200/70 bg-background-100/70 p-3.5 min-w-0">
      <h5 className="flex items-center gap-1.5 mb-3 font-body text-[13px] font-semibold text-foreground-600">
        <i className={`${icono} text-base leading-none`} aria-hidden="true"></i>
        {titulo}
      </h5>
      {children}
    </section>
  );
}

function Aviso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="mt-2.5 rounded-lg bg-amber-50 border border-amber-200/70 px-3 py-2 text-sm text-amber-900 break-words">
      <span className="block text-[11px] font-semibold text-amber-700">{titulo}</span>
      {children}
    </div>
  );
}

export default function PedidoDetalle({
  pedido,
  codigoDe,
}: {
  pedido: Pedido;
  codigoDe: (item: PedidoItem) => string | null;
}) {
  const desglose = desglosePedido(pedido);
  const cobro = infoCobro(pedido);
  const aDomicilio = pedido.metodo_entrega === 'home';

  return (
    <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr] mb-3">
      <div className="md:col-span-2 xl:col-span-1 min-w-0">
        <Bloque icono="ri-knife-line" titulo="Preparar">
          <ul className="space-y-3">
            {pedido.items.map((item, idx) => {
              const codigo = codigoDe(item);
              const preparacion = etiquetaPreparacion(item.preparacion);
              return (
                <li key={idx} className={idx > 0 ? 'pt-3 border-t border-background-200/70' : ''}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-foreground-950 leading-snug break-words">{item.nombre}</p>
                      <p className="text-sm text-foreground-950 mt-0.5">{formatLineaCantidad(item)}</p>
                    </div>
                    {codigo && (
                      <span className="flex-shrink-0 rounded-lg bg-primary-100/70 px-2.5 py-1 text-center text-primary-700">
                        <span className="block text-[10px] leading-tight">Código</span>
                        <span className="block font-mono text-base font-bold leading-tight">{codigo}</span>
                      </span>
                    )}
                  </div>
                  {preparacion && (
                    // Lo que hay que cortar o limpiar se resalta; «Entero» no pide trabajo.
                    <span
                      className={`inline-flex items-center mt-2 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        item.preparacion === 'whole' ? 'bg-background-200/70 text-foreground-600' : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {preparacion}
                    </span>
                  )}
                  {item.nota && <Aviso titulo="Nota del cliente">{item.nota}</Aviso>}
                </li>
              );
            })}
          </ul>
          {pedido.notas && (
            <div className="mt-3 pt-1 border-t border-background-200/70">
              <Aviso titulo="Observaciones de todo el pedido">{pedido.notas}</Aviso>
            </div>
          )}
        </Bloque>
      </div>

      <Bloque icono={aDomicilio ? 'ri-truck-line' : 'ri-store-2-line'} titulo={aDomicilio ? 'Llevar a domicilio' : 'Recoge en tienda'}>
        <p className="text-base font-semibold text-foreground-950 tabular-nums">
          {pedido.hora_preferida ? `A las ${pedido.hora_preferida}` : 'Hora sin indicar'}
        </p>
        {aDomicilio && (
          <p className="text-sm text-foreground-950 mt-1.5 leading-relaxed break-words">
            {pedido.cliente_direccion || 'Dirección sin indicar'}
            <span className="block text-foreground-500">
              {pedido.cliente_cp} {pedido.cliente_ciudad}
            </span>
          </p>
        )}
        {pedido.cliente_telefono && (
          <p className="flex items-center gap-1.5 text-sm text-foreground-600 mt-1.5 tabular-nums">
            <i className="ri-phone-line" aria-hidden="true"></i>
            {pedido.cliente_telefono}
          </p>
        )}
        {pedido.instrucciones_entrega && <Aviso titulo="Instrucciones de entrega">{pedido.instrucciones_entrega}</Aviso>}
      </Bloque>

      <Bloque icono="ri-money-euro-circle-line" titulo="Importe">
        <dl className="text-sm text-foreground-600 tabular-nums space-y-1.5">
          {pedido.items.map((item, idx) => (
            <div key={idx} className="flex items-start justify-between gap-3">
              <dt className="min-w-0 break-words">
                {item.nombre}
                <span className="block text-xs text-foreground-500">
                  {String(item.kg).replace('.', ',')} {item.unidad === 'ud' ? 'ud' : 'kg'} × {formatPrecio(item.precioKg)}
                </span>
              </dt>
              <dd className="flex-shrink-0">{formatPrecio(subtotalLinea(item))}</dd>
            </div>
          ))}
          {desglose.envio > 0 && (
            <div className="flex items-start justify-between gap-3">
              <dt>Envío a domicilio</dt>
              <dd className="flex-shrink-0">{formatPrecio(desglose.envio)}</dd>
            </div>
          )}
        </dl>
        <div className={`mt-3 rounded-lg px-3 py-2.5 flex items-center justify-between gap-3 ${cobro.estilo}`}>
          <span className="flex items-center gap-1.5 text-sm font-semibold leading-tight">
            <i className={`${cobro.icono} text-lg leading-none`} aria-hidden="true"></i>
            {cobro.texto}
          </span>
          <span className="text-xl font-bold tabular-nums whitespace-nowrap">{formatPrecio(pedido.importe_estimado)}</span>
        </div>
      </Bloque>
    </div>
  );
}
