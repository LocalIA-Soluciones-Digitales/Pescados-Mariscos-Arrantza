// Recetas: cada ingrediente de la pescadería apunta a productos de la tienda
// por su nombre (nombre_es), en orden de preferencia. Se elige el primero que
// hoy está disponible; si ninguno lo está, el primero que existe (se enseña
// como «hoy no hay»). Si David renombra un producto, el ingrediente sale como
// texto, sin precio ni botón, pero la receta sigue viéndose.
import { normalizeSearch, type Producto } from '@/types/producto';
import { esPorUnidad, precioDeTexto } from '@/lib/unidadVenta';

const clave = (nombre: string) => normalizeSearch(nombre).replace(/\s+/g, ' ').trim();

export type Ocasion = 'diario' | 'finde' | 'fiesta';
export type Dificultad = 'facil' | 'media' | 'elaborada';
/** Etiquetas para el cliente: «Sin espinas» (también para niños) y «Al horno». */
export type Etiqueta = 'sin_espinas' | 'horno';
/** Mismas claves que la preparación de la cesta (cart.prep_*). */
export type Preparacion = 'whole' | 'cleaned' | 'filleted' | 'steaks' | 'butterflied' | 'oven_ready';

export interface AlternativaProducto {
  /** nombre_es exacto del producto en la tienda */
  nombre: string;
  /** Para 4 raciones: kg si se vende al peso, unidades si va por unidad. */
  cantidad: number;
}

export interface IngredientePescaderia {
  /** Cómo se llama en la receta ("Merluza en rodajas") */
  texto: string;
  alternativas: AlternativaProducto[];
  /** Sin él no hay receta (decide si la receta está «disponible hoy»). */
  principal?: boolean;
  /** Cómo se le pide a David que lo prepare; va a la línea de la cesta. */
  preparacion?: Preparacion;
}

export interface Receta {
  id: string;
  titulo: string;
  titulo_eu: string;
  resumen: string;
  minutos: number;
  dificultad: Dificultad;
  ocasiones: Ocasion[];
  tipo: 'pescado' | 'marisco';
  /** Texto de temporada cuando el género principal no es de todo el año. */
  temporada?: string;
  pescaderia: IngredientePescaderia[];
  despensa: string[];
  pasos: string[];
  consejo: string;
  /** Foto del plato (en public/recetas/). Sin ella, la del producto principal. */
  imagen?: string;
  etiquetas?: Etiqueta[];
}

export interface RecetaTextos { resumen: string; temporada?: string; pescaderia: string[]; despensa: string[]; pasos: string[]; consejo: string; }

export const RACIONES_BASE = 4;

export interface IngredienteResuelto {
  ingrediente: IngredientePescaderia;
  producto: Producto | null;
  /** Cantidad para las raciones pedidas, en kg o ud según el producto. */
  cantidad: number;
  porUnidad: boolean;
  disponible: boolean;
  /** Importe aproximado (null si no hay producto o precio). */
  importe: number | null;
}

export interface RecetaResuelta {
  receta: Receta;
  ingredientes: IngredienteResuelto[];
  /** Todos los ingredientes principales tienen producto disponible hoy. */
  disponibleHoy: boolean;
  /** Producto del primer ingrediente principal (foto y enlace). */
  productoPrincipal: Producto | null;
  importeTotal: number;
}

export function indexarProductos(productos: Producto[]): Map<string, Producto> {
  const mapa = new Map<string, Producto>();
  for (const p of productos) {
    if (p.visible_web === false) continue;
    mapa.set(clave(p.nombre_es), p);
  }
  return mapa;
}

/** Cantidad para `raciones` a partir de la de 4: unidades hacia arriba,
 *  kilos redondeados a 50 g (mínimo 100 g). */
export function escalarCantidad(cantidadBase: number, raciones: number, porUnidad: boolean): number {
  const bruta = (cantidadBase * raciones) / RACIONES_BASE;
  if (porUnidad) return Math.max(1, Math.ceil(bruta - 1e-9));
  return Math.max(0.1, Math.round(bruta * 20) / 20);
}

export function resolverIngrediente(
  ingrediente: IngredientePescaderia,
  porNombre: Map<string, Producto>,
  raciones: number,
): IngredienteResuelto {
  const candidatos = ingrediente.alternativas
    .map((alt) => ({ alt, producto: porNombre.get(clave(alt.nombre)) ?? null }))
    .filter((c): c is { alt: AlternativaProducto; producto: Producto } => c.producto !== null);
  const elegido = candidatos.find((c) => c.producto.disponible) ?? candidatos[0] ?? null;

  if (!elegido) {
    const alt = ingrediente.alternativas[0];
    return {
      ingrediente,
      producto: null,
      cantidad: alt ? escalarCantidad(alt.cantidad, raciones, false) : 0,
      porUnidad: false,
      disponible: false,
      importe: null,
    };
  }

  const porUnidad = esPorUnidad(elegido.producto.precio);
  const cantidad = escalarCantidad(elegido.alt.cantidad, raciones, porUnidad);
  const precio = precioDeTexto(elegido.producto.precio);
  return {
    ingrediente,
    producto: elegido.producto,
    cantidad,
    porUnidad,
    disponible: elegido.producto.disponible,
    importe: precio > 0 ? Math.round(precio * cantidad * 100) / 100 : null,
  };
}

export function resolverReceta(receta: Receta, porNombre: Map<string, Producto>, raciones = RACIONES_BASE): RecetaResuelta {
  const ingredientes = receta.pescaderia.map((ing) => resolverIngrediente(ing, porNombre, raciones));
  const principales = ingredientes.filter((i) => i.ingrediente.principal);
  const disponibleHoy = principales.length > 0 && principales.every((i) => i.disponible);
  const productoPrincipal = principales.find((i) => i.producto)?.producto ?? ingredientes.find((i) => i.producto)?.producto ?? null;
  const importeTotal = ingredientes.reduce((s, i) => s + (i.disponible && i.importe ? i.importe : 0), 0);
  return { receta, ingredientes, disponibleHoy, productoPrincipal, importeTotal: Math.round(importeTotal * 100) / 100 };
}

/** Orden de la lista: primero lo que se puede cocinar hoy; dentro, en
 *  diciembre van delante las de fiesta, y luego lo que David destaca. */
export function ordenarRecomendadas(lista: RecetaResuelta[], hoy = new Date()): RecetaResuelta[] {
  const navidad = hoy.getMonth() === 11;
  const puntos = (r: RecetaResuelta) =>
    (r.disponibleHoy ? 100 : 0) +
    (navidad && r.receta.ocasiones.includes('fiesta') ? 20 : 0) +
    (r.productoPrincipal?.destacado ? 10 : 0);
  return lista
    .map((r, i) => ({ r, i, p: puntos(r) }))
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map((x) => x.r);
}
