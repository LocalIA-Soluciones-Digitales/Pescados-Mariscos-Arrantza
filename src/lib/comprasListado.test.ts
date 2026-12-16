import { describe, expect, it } from 'vitest';
import { conRecibos, contrastarListado, cuadraListado, leerNotaListado, notaListado } from './comprasListado';

const compra = (proveedor: string, fecha: string, numero: string | null, total: number | null, estado = 'confirmada') => ({
  proveedor,
  fecha,
  numero,
  total,
  estado,
});

describe('contrastarListado', () => {
  it('cruza por importe o nº, avisa de lo que falta y de lo que tiene otro importe', () => {
    const c = contrastarListado(
      [
        { proveedor: 'CONIFRES, S.L.', fecha: '2026-10-16', factura: 'M10780', importe: 111.4 },
        { proveedor: 'PEREZ VIÑAS COMERCIAL, S.L.', fecha: '2026-10-14', factura: '910428', importe: 125.08 },
        { proveedor: 'ARRAINKO ANAIAK, S.L.', fecha: '2026-10-15', factura: '013337', importe: 34.94 },
        { proveedor: 'PESCADOS TRIANA, S.A.', fecha: '2026-10-16', factura: '011784', importe: 32.23 },
      ],
      [
        compra('Conifres, S.L.', '2026-10-16', 'AM/OUT/11121', 111.4),
        compra('Pérez Viñas Comercial, S.L.', '2026-10-14', '910428', 120),
        compra('Pescados Triana, S.A.', '2026-10-16', null, 32.23, 'anulada'),
      ],
    );
    expect(c.estan).toBe(1);
    expect(c.distintos).toEqual([{ recibo: expect.objectContaining({ factura: '910428' }), guardado: 120 }]);
    expect(c.faltan.map((f) => f.factura)).toEqual(['013337', '011784']);
    const nota = notaListado(c, '2026-10-17');
    expect(nota).toMatch(/^Listado del gremio al 17-10: no cuenta como gasto/);
    expect(nota).toContain('Faltan: ARRAINKO ANAIAK 15-10 nº 013337 34,94 €');
  });
});

describe('listado real del 17-10 contra Compras', () => {
  it('avisa del Arraiza repetido, del proveedor «Código» y de la diferencia de Capotinas', () => {
    const recibos = [
      ['ARRAINKO ANAIAK, S.L.', '2026-10-15', '013337', 34.94],
      ['PESCADOS TRIANA, S.A.', '2026-10-16', '011784', 32.23],
      ['CONIFRES, S.L.', '2026-10-14', 'M10643', 127.57],
      ['CONIFRES, S.L.', '2026-10-16', 'M10780', 111.4],
      ['CONIFRES, S.L.', '2026-10-17', 'M10837', 259.29],
      ['PEREZ VIÑAS COMERCIAL, S.L.', '2026-10-17', '910611', 245.19],
      ['LAS CAPOTINAS, S.A.', '2026-10-17', '007638', 2994.49],
      ['PESCADOS GAIZKA, S.L.', '2026-10-16', '000241', 19.38],
      ['ARRAIZA GUTIERREZ, S.L.', '2026-10-17', '022028', 109.55],
    ].map(([proveedor, fecha, factura, importe]) => ({ proveedor, fecha, factura, importe }) as { proveedor: string; fecha: string; factura: string; importe: number });
    const c = contrastarListado(recibos, [
      compra('Arraiza Gutiérrez, S.L.', '2026-10-17', null, 109.55),
      compra('Arraiza Gutiérrez, S.L.', '2026-10-17', null, 109.55),
      compra('Código', '2026-10-17', null, 245.19),
      compra('Conifres, S.L.', '2026-10-16', 'M10780', 111.4, 'anulada'),
      compra('Conifres, S.L.', '2026-10-16', 'M10780', 111.4),
      compra('Conifres, S.L.', '2026-10-17', 'M10837', 259.29),
      compra('Las Capotinas, S.A.', '2026-10-17', '27.713', 1245.02),
      compra('Las Capotinas, S.A.', '2026-10-17', null, 779.23),
      compra('Pescados Triana, S.A.', '2026-10-16', null, 32.23),
      compra('Pescados y Mariscos Adelaida, S.L.', '2026-10-16', 'A26/5.055', 244.47),
      compra('Pescados y Mariscos Gaizka, S.L.', '2026-10-16', '926.237', 19.38),
    ]);
    expect(c.estan).toBe(5);
    expect(c.faltan.map((f) => f.factura)).toEqual(['013337', 'M10643', '910611']);
    expect(c.distintos).toEqual([{ recibo: expect.objectContaining({ factura: '007638' }), guardado: 2024.25 }]);
    expect(c.sobran.map((s) => [s.proveedor, s.total])).toEqual([
      ['Arraiza Gutiérrez, S.L.', 109.55],
      ['Código', 245.19],
    ]);
  });
});

describe('listado real del 31-10 contra Compras', () => {
  const tipo = (c: ReturnType<typeof compra>, t: 'albaran' | 'factura') => ({ ...c, tipo: t });
  const recibos = [
    ['JOSE CRESPO, S.A.', '2026-10-29', '020196', 22.28],
    ['JOSE CRESPO, S.A.', '2026-10-30', '020344', 43.67],
    ['JOSE CRESPO, S.A.', '2026-10-31', '020443', 22.28],
    ['LAS CAPOTINAS, S.A.', '2026-10-31', '008024', 4565.13],
    ['PESCADOS TRIANA, S.A.', '2026-10-27', '012300', 10],
  ].map(([proveedor, fecha, factura, importe]) => ({ proveedor, fecha, factura, importe }) as { proveedor: string; fecha: string; factura: string; importe: number });
  const compras = [
    // Factura del listado anterior: no es la 020196 que falta.
    tipo(compra('José Crespo, S.A.', '2026-10-23', '19818', 44.56), 'factura'),
    tipo(compra('José Crespo, S.A.', '2026-10-30', '20344', 43.67), 'factura'),
    tipo(compra('Las Capotinas, S.A.', '2026-10-27', '29194', 1265.25), 'albaran'),
    tipo(compra('Las Capotinas, S.A.', '2026-10-28', '29357', 597.94), 'albaran'),
    tipo(compra('Las Capotinas, S.A.', '2026-10-29', '29521', 957.69), 'albaran'),
    tipo(compra('Las Capotinas, S.A.', '2026-10-30', '29662', 1097.24), 'albaran'),
    tipo(compra('Pescados Triana, S.A.', '2026-10-27', '12300', 10), 'factura'),
    // Ni nóminas ni impuestos salen nunca en el listado del gremio.
    tipo(compra('Nómina · Perez Lopez Ana', '2026-10-31', 'NÓMINA 10/2026', 1395), 'factura'),
    tipo(compra('Hacienda · Retenciones de la nómina (mod. 110)', '2026-10-28', 'W1', 490.98), 'factura'),
  ];

  it('las facturas de Crespo que no están faltan; Capotinas, la diferencia del albarán que falta', () => {
    const c = contrastarListado(recibos, compras);
    expect(c.faltan.map((f) => f.factura)).toEqual(['020196', '020443']);
    expect(c.distintos).toEqual([{ recibo: expect.objectContaining({ factura: '008024' }), guardado: 3918.12 }]);
    expect(c.sobran).toEqual([]);
    expect(c.estan).toBe(2);
  });
});

describe('Capotinas: el sábado manda factura y no albarán (listado real del 07-11)', () => {
  const recibos = [
    { proveedor: 'ARRAIZA GUTIERREZ, S.L.', fecha: '2026-11-03', factura: '023430', importe: 281.62 },
    { proveedor: 'LAS CAPOTINAS, S.A.', fecha: '2026-11-07', factura: '008225', importe: 3689.38 },
  ];
  const albaranes = [
    { ...compra('Arraiza Gutiérrez, S.L.', '2026-11-03', '23430', 281.62), tipo: 'factura' },
    { ...compra('Las Capotinas, S.A.', '2026-11-03', '29952', 1011.84), tipo: 'albaran' },
    { ...compra('Las Capotinas, S.A.', '2026-11-04', '30112', 846.7), tipo: 'albaran' },
    { ...compra('Las Capotinas, S.A.', '2026-11-06', '30450', 939.13), tipo: 'albaran' },
  ];
  // Guardada solo por la diferencia con los albaranes de la semana.
  const resto = { ...compra('Las Capotinas, S.A.', '2026-11-07', 'G 8225', 891.71), tipo: 'factura' };

  it('suma la diferencia de la factura a los albaranes de la semana y cuadra', () => {
    expect(contrastarListado(recibos, [...albaranes, resto])).toMatchObject({ estan: 2, faltan: [], distintos: [], sobran: [] });
  });

  it('sin esa factura, o con la de otra semana, sigue avisando de la diferencia', () => {
    const otra = { ...compra('Las Capotinas, S.A.', '2026-11-14', 'G 8417', 1283.77), tipo: 'factura' };
    for (const compras of [albaranes, [...albaranes, otra]]) {
      const c = contrastarListado(recibos, compras);
      expect(c.estan).toBe(1);
      expect(c.distintos).toEqual([{ recibo: recibos[1], guardado: 2797.67 }]);
    }
  });
});

describe('¿cuadra la semana?', () => {
  const recibos = [
    { proveedor: 'ARRAIZA GUTIERREZ, S.L.', fecha: '2026-12-01', factura: '025988', importe: 186.37 },
    { proveedor: 'ARRAINKO ANAIAK, S.L.', fecha: '2026-12-05', factura: '015965', importe: 261.07 },
  ];
  const nota = conRecibos('Listado del gremio al 05-12: no cuenta como gasto.', '2026-12-05', recibos);
  const arraiza = { ...compra('Arraiza Gutiérrez, S.L.', '2026-12-01', '25988', 186.37), tipo: 'factura' };
  const arrainko = { ...compra('Arrainko Anaiak, S.L.', '2026-12-05', null, 261.07, 'pendiente'), tipo: 'albaran' };
  const otros = [
    { ...compra('Alquiler de locales comerciales', '2026-12-01', null, 1632), origen: 'fijo' },
    { ...compra('Seguridad Incendios Sercoin, S.A.U.', '2026-12-01', null, 25.41), origen: 'email' },
  ];

  it('sí, aunque esa semana haya alquiler u otros gastos que no son del gremio', () => {
    const l = leerNotaListado(nota, [arraiza, arrainko, ...otros])!;
    expect(cuadraListado(l)).toBe(true);
    expect(l).toMatchObject({ enGastos: 447.44, porConfirmar: 1, sobran: [] });
  });

  it('no, si una está repetida', () => {
    const l = leerNotaListado(nota, [arraiza, arrainko, { ...arrainko, total: 289.45 }])!;
    expect(cuadraListado(l)).toBe(false);
    expect(l.enGastos).toBe(736.89);
  });

  it('no, si falta una; la de proveedor desconocido puede ser esa, el gasto fijo no', () => {
    const l = leerNotaListado(nota, [arraiza, ...otros])!;
    expect(cuadraListado(l)).toBe(false);
    expect(l.sobran.map((s) => s.total)).toEqual([25.41]);
    expect(l.enGastos).toBe(186.37);
  });
});
