import type { Pedido, PedidoItem } from '@/types/pedido';
import { formatLineaCantidad } from '@/lib/unidadVenta';
import { etiquetaPreparacion } from '@/lib/preparacion';
import { desglosePedido, subtotalLinea } from '@/lib/pedidoDesglose';

function formatPrecio(n: number | null): string {
  return n === null ? '—' : `${n.toFixed(2)} €`;
}

// Qué tiene que hacer David con el dinero de este pedido, en una frase.
function infoCobro(pedido: Pedido): { texto: string; color: string } {
  if (pedido.estado === 'cancelado') return { texto: 'Cancelado, no cobrar', color: 'text-foreground-500' };
  if (pedido.estado_pago === 'pagado') return { texto: 'Ya está pagado', color: 'text-emerald-700' };
  if (pedido.metodo_pago === 'cuenta') return { texto: 'A cuenta, no cobrar ahora', color: 'text-violet-700' };
  if (pedido.estado === 'completado') return { texto: 'Total', color: 'text-foreground-500' };
  return {
    texto: pedido.metodo_entrega === 'home' ? 'Cobrar en la entrega' : 'Cobrar al recoger',
    color: 'text-amber-700',
  };
}

/** Importe del pedido con lo que hay que hacer con él, para la cabecera. */
export function CobroPedido({ pedido }: { pedido: Pedido }) {
  const { texto, color } = infoCobro(pedido);
  return (
    <div className="flex-shrink-0 text-right">
      <p className="text-base font-semibold leading-tight text-foreground-950 tabular-nums">{formatPrecio(pedido.importe_estimado)}</p>
      <p className={`text-[11px] font-medium mt-0.5 ${color}`}>{texto}</p>
    </div>
  );
}

// Lo que pide trabajo (limpiar, filetear…) se resalta; «Entero» no.
function Preparacion({ item }: { item: PedidoItem }) {
  const texto = etiquetaPreparacion(item.preparacion);
  if (!texto) return null;
  return <span className={item.preparacion === 'whole' ? 'text-foreground-500' : 'font-semibold text-sky-700'}>{texto}</span>;
}

/** Líneas del pedido en tabla, con el envío y las indicaciones del cliente. */
export default function PedidoDetalle({
  pedido,
  codigoDe,
}: {
  pedido: Pedido;
  codigoDe: (item: PedidoItem) => string | null;
}) {
  const { envio } = desglosePedido(pedido);
  const indicaciones = [
    { titulo: 'Observaciones', texto: pedido.notas },
    { titulo: 'Entrega', texto: pedido.instrucciones_entrega },
  ].filter((i) => i.texto?.trim());

  return (
    <div className="max-w-3xl">
      <table className="w-full text-[13px] text-foreground-950">
        <thead>
          <tr className="text-left text-[11px] text-foreground-500 border-b border-background-300/70 [&>th]:font-medium [&>th]:pb-1">
            <th className="w-14 pr-3">Código</th>
            <th className="pr-3">Producto</th>
            <th className="pr-3 hidden sm:table-cell">Preparación</th>
            <th className="pr-3 text-right">Cantidad</th>
            <th className="pr-3 text-right hidden sm:table-cell">Precio</th>
            <th className="text-right">Importe</th>
          </tr>
        </thead>
        <tbody>
          {pedido.items.map((item, idx) => (
            <tr key={idx} className="align-top border-b border-background-200/70 [&>td]:py-1.5">
              <td className="pr-3 font-semibold tabular-nums text-primary-700">{codigoDe(item) ?? '—'}</td>
              <td className="pr-3 break-words">
                <span className="font-semibold">{item.nombre}</span>
                <span className="block text-xs sm:hidden"><Preparacion item={item} /></span>
                {item.nota && <span className="block text-xs text-amber-800 mt-0.5">Nota: {item.nota}</span>}
              </td>
              <td className="pr-3 hidden sm:table-cell"><Preparacion item={item} /></td>
              <td className="pr-3 text-right font-semibold tabular-nums sm:whitespace-nowrap">{formatLineaCantidad(item)}</td>
              <td className="pr-3 text-right text-foreground-500 tabular-nums whitespace-nowrap hidden sm:table-cell">
                {formatPrecio(item.precioKg)}/{item.unidad === 'ud' ? 'ud' : 'kg'}
              </td>
              <td className="text-right tabular-nums whitespace-nowrap">{formatPrecio(subtotalLinea(item))}</td>
            </tr>
          ))}
          {envio > 0 && (
            <tr className="text-foreground-500 [&>td]:pt-1.5">
              <td></td>
              <td colSpan={2}>Envío a domicilio</td>
              <td className="hidden sm:table-cell" colSpan={2}></td>
              <td className="text-right tabular-nums whitespace-nowrap">{formatPrecio(envio)}</td>
            </tr>
          )}
        </tbody>
      </table>
      {indicaciones.map((i) => (
        <p key={i.titulo} className="mt-1.5 text-[13px] text-amber-800 break-words">
          <span className="font-semibold">{i.titulo}:</span> {i.texto}
        </p>
      ))}
    </div>
  );
}
