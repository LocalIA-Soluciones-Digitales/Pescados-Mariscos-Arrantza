import { describe, expect, it } from 'vitest';
import type { Producto } from '@/types/producto';
import { escalarCantidad, indexarProductos, ordenarRecomendadas, resolverReceta, type Receta } from './recetas';
import { RECETAS } from '@/pages/recetas/recetas.data';
import { escalarLinea } from './despensa';
import { familiaDe, tecnicasPara, variantesBusqueda } from './recetasIdeas';

const prod = (nombre_es: string, precio: string, disponible = true, extra: Partial<Producto> = {}): Producto =>
  ({ id: nombre_es, nombre_es, precio, disponible, visible_web: true, destacado: false, ...extra }) as Producto;

const receta = (over: Partial<Receta> = {}): Receta => ({
  id: 'r',
  titulo: 'R',
  titulo_eu: 'R',
  resumen: '',
  minutos: 10,
  dificultad: 'facil',
  ocasiones: ['diario'],
  tipo: 'pescado',
  pescaderia: [
    { texto: 'Merluza', principal: true, alternativas: [{ nombre: 'Merluza', cantidad: 1.2 }, { nombre: 'Pescadilla', cantidad: 1.2 }] },
    { texto: 'Almejas', alternativas: [{ nombre: 'Txirla', cantidad: 0.3 }] },
  ],
  despensa: [],
  pasos: [],
  consejo: '',
  ...over,
});

describe('escalarCantidad', () => {
  it('kilos a 50 g y unidades hacia arriba', () => {
    expect(escalarCantidad(1.2, 4, false)).toBe(1.2);
    expect(escalarCantidad(1.2, 2, false)).toBe(0.6);
    expect(escalarCantidad(0.3, 3, false)).toBe(0.25);
    expect(escalarCantidad(8, 3, true)).toBe(6);
    expect(escalarCantidad(1, 1, true)).toBe(1);
    expect(escalarCantidad(0.05, 1, false)).toBe(0.1);
  });
});

describe('resolverReceta', () => {
  it('elige la primera alternativa disponible y calcula el importe', () => {
    const idx = indexarProductos([prod('Merluza', '18,90€/kg', false), prod('Pescadilla', '15,90€/kg'), prod('Txirla', '12,90€/kg')]);
    const rr = resolverReceta(receta(), idx);
    expect(rr.ingredientes[0].producto?.nombre_es).toBe('Pescadilla');
    expect(rr.disponibleHoy).toBe(true);
    expect(rr.importeTotal).toBeCloseTo(15.9 * 1.2 + 12.9 * 0.3, 2);
  });

  it('sin el principal hoy, la receta no está disponible pero enseña el producto', () => {
    const idx = indexarProductos([prod('Merluza', '18,90€/kg', false), prod('Txirla', '12,90€/kg')]);
    const rr = resolverReceta(receta(), idx);
    expect(rr.disponibleHoy).toBe(false);
    expect(rr.productoPrincipal?.nombre_es).toBe('Merluza');
    expect(rr.importeTotal).toBeCloseTo(12.9 * 0.3, 2);
  });

  it('cruza el nombre sin tildes ni mayúsculas y respeta la venta por unidad', () => {
    const idx = indexarProductos([prod('vieira para gratinar', '3,20€/ud')]);
    const r = receta({ pescaderia: [{ texto: 'Vieiras', principal: true, alternativas: [{ nombre: 'Vieira para Gratinar', cantidad: 8 }] }] });
    const rr = resolverReceta(r, idx, 2);
    expect(rr.ingredientes[0].porUnidad).toBe(true);
    expect(rr.ingredientes[0].cantidad).toBe(4);
    expect(rr.importeTotal).toBeCloseTo(12.8, 2);
  });

  it('ignora lo que no se ve en la web', () => {
    const idx = indexarProductos([prod('Merluza', '18,90€/kg', true, { visible_web: false })]);
    expect(resolverReceta(receta(), idx).ingredientes[0].producto).toBeNull();
  });
});

describe('ordenarRecomendadas', () => {
  it('primero lo disponible y en diciembre las de fiesta', () => {
    const idx = indexarProductos([prod('Merluza', '18,90€/kg'), prod('Besugo', '69€/kg')]);
    const diario = resolverReceta(receta({ id: 'd' }), idx);
    const fiesta = resolverReceta(
      receta({ id: 'f', ocasiones: ['fiesta'], pescaderia: [{ texto: 'B', principal: true, alternativas: [{ nombre: 'Besugo', cantidad: 1 }] }] }),
      idx,
    );
    const nada = resolverReceta(receta({ id: 'n', pescaderia: [{ texto: 'X', principal: true, alternativas: [{ nombre: 'X', cantidad: 1 }] }] }), idx);
    expect(ordenarRecomendadas([nada, diario, fiesta], new Date(2026, 11, 22)).map((r) => r.receta.id)).toEqual(['f', 'd', 'n']);
    expect(ordenarRecomendadas([nada, diario, fiesta], new Date(2026, 5, 1)).map((r) => r.receta.id)).toEqual(['d', 'f', 'n']);
  });
});

describe('recetario', () => {
  it('ids únicos y cada receta con un ingrediente principal, pasos y despensa', () => {
    expect(new Set(RECETAS.map((r) => r.id)).size).toBe(RECETAS.length);
    for (const r of RECETAS) {
      expect(r.pescaderia.some((i) => i.principal), r.id).toBe(true);
      expect(r.pasos.length, r.id).toBeGreaterThan(2);
      expect(r.despensa.length, r.id).toBeGreaterThan(0);
    }
  });
});

describe('escalarLinea', () => {
  it('concuerda nombre y adjetivos al cambiar raciones', () => {
    expect(escalarLinea('2 tomates maduros', 1)).toBe('1 tomate maduro');
    expect(escalarLinea('1 pimiento verde', 12)).toBe('3 pimientos verdes');
    expect(escalarLinea('3 patatas medianas y 1 cebolla', 1)).toBe('1 patata mediana y 1 cebolla');
    expect(escalarLinea('4 lenguados o gallos', 1)).toBe('1 lenguado o gallo');
    expect(escalarLinea('1 cucharada de harina', 8)).toBe('2 cucharadas de harina');
  });
  it('pasa a kilos y litros desde 1000', () => {
    expect(escalarLinea('400 g de arroz bomba', 12)).toBe('1,2 kg de arroz bomba');
    expect(escalarLinea('500 ml de caldo', 12)).toBe('1,5 l de caldo');
    expect(escalarLinea('Aceite de oliva y sal', 7)).toBe('Aceite de oliva y sal');
  });
});

describe('búsqueda e ideas', () => {
  it('entiende cómo lo escribe la gente', () => {
    expect(variantesBusqueda('bacalao')).toContain('bakalao');
    expect(variantesBusqueda('Chipirones')).toContain('txipiron');
    expect(variantesBusqueda('gambas')).toContain('gamba');
  });
  it('cada producto recibe solo sus técnicas', () => {
    const tec = (n: string) => {
      const f = familiaDe(n);
      return f ? tecnicasPara(f, n).map((t) => t.id) : [];
    };
    expect(tec('Langostino Vivo')).not.toContain('plancha-grande');
    expect(tec('Carabinero')).toContain('plancha-grande');
    expect(tec('Ostra')).not.toContain('gratinar');
    expect(tec('Pulpo')).not.toContain('tinta');
    expect(tec('Cabeza Congrio')).toEqual(['sopa']);
    expect(familiaDe('Tarro de Tinta')).toBeNull();
  });
});
