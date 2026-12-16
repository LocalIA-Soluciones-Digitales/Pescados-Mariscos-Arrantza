import type { Pedido } from '@/types/pedido';

const aCentimos = (n: number) => Math.round(n * 100);

export function subtotalLinea(item: { kg: number; precioKg: number }): number {
  return aCentimos((item.precioKg ?? 0) * item.kg) / 100;
}

/**
 * Productos y envío de un pedido. El envío no se guarda aparte: es lo que
 * importe_estimado lleva de más sobre los productos, así los pedidos antiguos
 * conservan el que se les cobró aunque cambie la tarifa.
 */
export function desglosePedido(
  pedido: Pick<Pedido, 'items' | 'importe_estimado' | 'metodo_entrega'>,
): { productos: number; envio: number } {
  const productos = pedido.items.reduce((sum, item) => sum + aCentimos(subtotalLinea(item)), 0);
  const total = pedido.importe_estimado === null ? productos : aCentimos(pedido.importe_estimado);
  const envio = pedido.metodo_entrega === 'home' ? Math.max(0, total - productos) : 0;
  return { productos: productos / 100, envio: envio / 100 };
}
