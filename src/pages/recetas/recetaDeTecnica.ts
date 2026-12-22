// Receta completa a partir de una técnica de «Cocina con…» y del producto
// elegido (p. ej. «Cola de Rape en brochetas»), para que se abra igual que
// las del recetario: raciones, despensa, pasos y botón de cesta.
import type { Producto } from '@/types/producto';
import { pickLang } from '@/types/producto';
import { precioDeTexto } from '@/lib/unidadVenta';
import type { Etiqueta, Preparacion, Receta } from '@/lib/recetas';
import { FAMILIAS, tecnicasPara, type Tecnica } from '@/lib/recetasIdeas';
import { PASOS_TECNICA } from '@/lib/recetasIdeasPasos';

/** Pescado para 4: kilos si se vende al peso, unidades si va por unidad.
 *  Lo que se vende en envase («Txangurro (1/2 kg)», «Zamburiña (6-8 ud)»)
 *  cuenta como 1 unidad. */
const CANTIDAD: Record<string, { kg: number; ud?: number }> = {
  'listo/tosta': { kg: 0.4, ud: 2 },
  'kokotxa/rebozadas': { kg: 0.5 },
  'cocido/frio': { kg: 1, ud: 2 },
  'cangrejo/cocer': { kg: 1.8 },
  'crustaceo/cocer': { kg: 0.8, ud: 2 },
  'bivalvo/plancha': { kg: 1 },
  'concha/plancha': { kg: 0.6, ud: 8 },
  'concha/crudo': { kg: 0.5, ud: 12 },
  'cefalopodo/plancha': { kg: 1 },
  'cefalopodo/rabas': { kg: 0.8 },
  'azul-grande/plancha': { kg: 0.8 },
  'azul-grande/encebollado': { kg: 0.8 },
  'azul-grande/horno': { kg: 0.75 },
  'azul/vinagre': { kg: 1 },
  'azul/horno': { kg: 1.2, ud: 4 },
  'rape/marinera': { kg: 1 },
  'rape/brocheta': { kg: 0.6 },
  'merluza/romana': { kg: 1.2 },
  'merluza/bilbaina': { kg: 0.8 },
  'plano/meuniere': { kg: 1.2, ud: 4 },
  'plano/plancha': { kg: 1.2, ud: 4 },
  'blanco-entero/espalda': { kg: 1.6, ud: 2 },
  'blanco-entero/papillote': { kg: 0.75, ud: 4 },
};

const PREP_ES: Record<Preparacion, string> = {
  whole: 'entero',
  cleaned: 'limpio',
  filleted: 'en filetes',
  steaks: 'en rodajas',
  butterflied: 'abierto en mariposa',
  oven_ready: 'listo para el horno',
};
const PREP_EU: Record<Preparacion, string> = {
  whole: 'osorik',
  cleaned: 'garbituta',
  filleted: 'xerratan',
  steaks: 'xerra lodietan',
  butterflied: 'tximeleta erara irekita',
  oven_ready: 'labean sartzeko prest',
};

/** Técnicas que ya tienen foto de plato en public/recetas/tecnicas/<familia>-<técnica>.jpg.
 *  Al añadir una foto nueva, se apunta aquí su clave «familia/técnica». */
const FOTOS_TECNICA = new Set<string>([
  'listo/tosta',
  'kokotxa/rebozadas',
  'cocido/frio',
  'crustaceo/cocer',
  'bivalvo/plancha',
  'concha/plancha',
  'cefalopodo/plancha',
  'cefalopodo/rabas',
  'azul-grande/plancha',
  'azul-grande/encebollado',
  'azul-grande/horno',
  'azul/vinagre',
  'azul/horno',
  'rape/marinera',
  'rape/brocheta',
  'merluza/romana',
  'merluza/bilbaina',
  'plano/meuniere',
  'plano/plancha',
  'blanco-entero/espalda',
  'blanco-entero/papillote',
]);

export function fotoTecnica(familia: string, tecnica: string): string | undefined {
  return FOTOS_TECNICA.has(`${familia}/${tecnica}`) ? `/recetas/tecnicas/${familia}-${tecnica}.jpg` : undefined;
}

/** Familias sin espinas (marisco, cefalópodos, lomos y tacos). */
const SIN_ESPINAS = new Set(['listo', 'kokotxa', 'cocido', 'cangrejo', 'crustaceo', 'bivalvo', 'concha', 'cefalopodo', 'azul-grande', 'rape']);
const AL_HORNO = new Set(['horno', 'sal', 'papillote', 'gratinar', 'txangurro']);

function etiquetasTecnica(familia: string, tec: Tecnica): Etiqueta[] {
  const e: Etiqueta[] = [];
  if (SIN_ESPINAS.has(familia) || tec.pedir === 'filleted') e.push('sin_espinas');
  if (AL_HORNO.has(tec.id)) e.push('horno');
  return e;
}

const PREFIJO = 'tec:';

export function idTecnica(familia: string, tecnica: string, productoId: string): string {
  return `${PREFIJO}${familia}/${tecnica}:${productoId}`;
}

export function esIdTecnica(id: string | null): id is string {
  return Boolean(id?.startsWith(PREFIJO));
}

function minuscula(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export function recetaDeTecnica(id: string, productos: Producto[]): Receta | null {
  const m = /^tec:([^/]+)\/([^:]+):(.+)$/.exec(id);
  if (!m) return null;
  const [, famId, tecId, productoId] = m;
  const fam = FAMILIAS.find((f) => f.id === famId);
  const producto = productos.find((p) => p.id === productoId);
  // Solo técnicas que valen para ese producto (un enlace viejo o cambiado
  // no debe dar «langostino» con la receta del carabinero).
  const tec = fam && producto ? tecnicasPara(fam, producto.nombre_es).find((t) => t.id === tecId) : undefined;
  const pasos = PASOS_TECNICA[`${famId}/${tecId}`];
  if (!fam || !tec || !pasos || !producto) return null;

  const cant = CANTIDAD[`${famId}/${tecId}`] ?? { kg: 1 };
  const envase = /\(\s*[\d.,/\s–-]+\s*(ud|kg|g)\s*\)/i.test(producto.nombre_es);
  // Pieza cara por unidad (≥ 25 €/ud: caja, bandeja o pieza grande): se cuenta una.
  const porUnidad = /\/\s*(ud|un)\b/i.test(producto.precio);
  const cara = precioDeTexto(producto.precio) >= 25;
  const cantidad = porUnidad ? (envase || cara ? 1 : cant.ud ?? 1) : cant.kg;
  const nombreEs = producto.nombre_es;
  const nombreEu = pickLang(producto, 'nombre', 'eu');

  return {
    id,
    titulo: `${nombreEs} ${minuscula(tec.nombre)}`,
    titulo_eu: `${nombreEu}, ${minuscula(tec.nombre_eu)}`,
    resumen: tec.como,
    minutos: tec.minutos,
    dificultad: 'facil',
    ocasiones: ['diario'],
    imagen: fotoTecnica(famId, tecId),
    etiquetas: etiquetasTecnica(famId, tec),
    tipo: fam.id === 'bivalvo' || fam.id === 'concha' || fam.id === 'crustaceo' || fam.id === 'cangrejo' || fam.id === 'cocido' ? 'marisco' : 'pescado',
    pescaderia: [
      {
        texto: tec.pedir ? `${nombreEs} (${PREP_ES[tec.pedir]})` : nombreEs,
        principal: true,
        preparacion: tec.pedir,
        alternativas: [{ nombre: nombreEs, cantidad }],
      },
    ],
    despensa: pasos.ingredientes,
    pasos: pasos.pasos,
    consejo: tec.pedir
      ? `Pídenoslo ${PREP_ES[tec.pedir]} y te lo preparamos al momento.`
      : 'Si dudas con la cantidad o la pieza, pregúntanos en tienda y te aconsejamos.',
  };
}

/** Nombre del producto en euskera: el título vasco sin «, <técnica>» del final. */
function nombreEu(r: Receta, tec: Tecnica): string {
  const cola = `, ${minuscula(tec.nombre_eu)}`;
  return r.titulo_eu.endsWith(cola) ? r.titulo_eu.slice(0, -cola.length) : r.titulo_eu;
}

/** La misma receta con los textos en euskera. */
export function recetaDeTecnicaEu(r: Receta): Receta {
  const m = /^tec:([^/]+)\/([^:]+):/.exec(r.id);
  const tec = m ? FAMILIAS.find((f) => f.id === m[1])?.tecnicas.find((t) => t.id === m[2]) : undefined;
  const pasos = m ? PASOS_TECNICA[`${m[1]}/${m[2]}`] : undefined;
  if (!tec || !pasos) return r;
  return {
    ...r,
    resumen: tec.como_eu,
    pescaderia: r.pescaderia.map((ing) => ({ ...ing, texto: tec.pedir ? `${nombreEu(r, tec)} (${PREP_EU[tec.pedir]})` : nombreEu(r, tec) })),
    despensa: pasos.ingredientes_eu,
    pasos: pasos.pasos_eu,
    consejo: tec.pedir
      ? `Eskatu ${PREP_EU[tec.pedir]} eta unean bertan prestatuko dizugu.`
      : 'Kantitateaz edo piezaz zalantzarik baduzu, galdetu dendan eta aholkatuko dizugu.',
  };
}
