import { describe, expect, it } from 'vitest';
import { desglosePedido, subtotalLinea } from './pedidoDesglose';
import { etiquetaPreparacion } from './preparacion';

const linea = (kg: number, precioKg: number) => ({
  productoId: 'x', nombre: 'X', kg, precioKg, preparacion: 'whole', nota: '',
});

describe('desglose del pedido', () => {
  it('separa el envío en un pedido a domicilio', () => {
    expect(desglosePedido({ items: [linea(2, 29)], importe_estimado: 61.5, metodo_entrega: 'home' }))
      .toEqual({ productos: 58, envio: 3.5 });
  });

  it('no arrastra decimales', () => {
    expect(desglosePedido({ items: [linea(0.5, 19.9), linea(1, 13.5)], importe_estimado: 26.95, metodo_entrega: 'home' }))
      .toEqual({ productos: 23.45, envio: 3.5 });
    expect(subtotalLinea(linea(3, 7.9))).toBe(23.7);
  });

  it('sin envío en recogida ni cuando no hay importe', () => {
    expect(desglosePedido({ items: [linea(1, 10)], importe_estimado: 12, metodo_entrega: 'pickup' }).envio).toBe(0);
    expect(desglosePedido({ items: [linea(1, 10)], importe_estimado: null, metodo_entrega: 'home' }).envio).toBe(0);
  });

  it('la preparación se muestra también cuando es entero', () => {
    expect(etiquetaPreparacion('whole')).toBe('Entero');
    expect(etiquetaPreparacion('filleted')).toBe('En filetes');
    expect(etiquetaPreparacion(undefined)).toBe('');
  });
});
