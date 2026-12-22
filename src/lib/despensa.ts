// Lo que el cliente tiene en casa (ajo, cebolla, patatas…): vocabulario para
// reconocerlo en las recetas, y cantidades de la despensa que cambian con
// las raciones.
import { normalizeSearch } from '@/types/producto';

export interface IngredienteCasa {
  id: string;
  es: string;
  eu: string;
  /** Comienzos de palabra (sin tildes) que lo identifican en un texto, en
   *  castellano y euskera. Con $ al final, palabra completa. */
  claves: string[];
  /** Claves que, si aparecen justo después, lo convierten en otra cosa
   *  ("pan rallado" no es "pan"). */
  excepto?: string[];
}

export const DESPENSA_VOCAB: IngredienteCasa[] = [
  { id: 'ajo', es: 'Ajo', eu: 'Baratxuria', claves: ['ajo', 'ajos', 'baratxuri'] },
  { id: 'cebolleta', es: 'Cebolleta', eu: 'Tipula berdea', claves: ['cebolleta', 'tipula berde'] },
  { id: 'cebolla', es: 'Cebolla', eu: 'Tipula', claves: ['cebolla', 'tipula'], excepto: ['berde'] },
  { id: 'puerro', es: 'Puerro', eu: 'Porrua', claves: ['puerro', 'porru'] },
  { id: 'patata', es: 'Patatas', eu: 'Patatak', claves: ['patata', 'cachelo'] },
  { id: 'tomate', es: 'Tomate', eu: 'Tomatea', claves: ['tomate'] },
  { id: 'pimiento-verde', es: 'Pimiento verde', eu: 'Piper berdea', claves: ['pimiento verde', 'pimientos verdes', 'piper berde'] },
  { id: 'pimiento-rojo', es: 'Pimiento rojo', eu: 'Piper gorria', claves: ['pimiento rojo', 'pimientos rojos', 'piper gorri', 'pimiento asado', 'piper erre'] },
  { id: 'choricero', es: 'Pimiento choricero', eu: 'Txorizo-piperra', claves: ['choricero', 'txorizo-piper', 'txorizo piper'] },
  { id: 'guindilla', es: 'Guindilla', eu: 'Pipermina', claves: ['guindilla', 'pipermin', 'piparra'] },
  { id: 'perejil', es: 'Perejil', eu: 'Perrexila', claves: ['perejil', 'perrexil'] },
  { id: 'limon', es: 'Limón', eu: 'Limoia', claves: ['limon', 'limoi'] },
  { id: 'laurel', es: 'Laurel', eu: 'Ereinotza', claves: ['laurel', 'ereinotz'] },
  { id: 'vino', es: 'Vino blanco', eu: 'Ardo zuria', claves: ['vino', 'ardo'] },
  { id: 'brandy', es: 'Brandy', eu: 'Brandya', claves: ['brandy'] },
  { id: 'harina', es: 'Harina', eu: 'Irina', claves: ['harina', 'irin'] },
  { id: 'huevo', es: 'Huevos', eu: 'Arrautzak', claves: ['huevo', 'claras', 'arrautza'] },
  { id: 'pan-rallado', es: 'Pan rallado', eu: 'Ogi birrindua', claves: ['pan rallado', 'ogi birrindu'] },
  { id: 'pan', es: 'Pan', eu: 'Ogia', claves: ['pan$', 'ogi'], excepto: ['rallado', 'birrindu'] },
  { id: 'arroz', es: 'Arroz', eu: 'Arroza', claves: ['arroz'] },
  { id: 'mantequilla', es: 'Mantequilla', eu: 'Gurina', claves: ['mantequilla', 'gurin'] },
  { id: 'aceite', es: 'Aceite de oliva', eu: 'Oliba-olioa', claves: ['aceite', 'olio'] },
  { id: 'vinagre', es: 'Vinagre', eu: 'Ozpina', claves: ['vinagre', 'vinagreta', 'ozpin'] },
  { id: 'pimenton', es: 'Pimentón', eu: 'Piperrautsa', claves: ['pimenton', 'piperrauts'] },
  { id: 'zanahoria', es: 'Zanahoria', eu: 'Azenarioa', claves: ['zanahoria', 'azenario'] },
  { id: 'mayonesa', es: 'Mayonesa', eu: 'Maionesa', claves: ['mayonesa', 'maionesa'] },
  { id: 'caldo', es: 'Caldo de pescado', eu: 'Arrain-salda', claves: ['caldo', 'fumet', 'salda'] },
  { id: 'jamon', es: 'Jamón', eu: 'Urdaiazpikoa', claves: ['jamon', 'urdaiazpiko'] },
  { id: 'eneldo', es: 'Eneldo', eu: 'Aneta', claves: ['eneldo', 'aneta'] },
];

function escapar(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patron(clave: string): RegExp {
  const completa = clave.endsWith('$');
  const c = escapar(completa ? clave.slice(0, -1) : clave);
  return new RegExp(`(^|[^a-z0-9])${c}${completa ? '(?![a-z0-9])' : ''}`);
}

/** Ids del vocabulario que aparecen en un texto. */
export function ingredientesEnTexto(texto: string): string[] {
  const n = normalizeSearch(texto);
  return DESPENSA_VOCAB.filter((v) =>
    v.claves.some((c) => {
      const re = new RegExp(patron(c).source, 'g');
      for (const m of n.matchAll(re)) {
        const despues = n.slice((m.index ?? 0) + m[0].length).trimStart();
        if (!v.excepto?.some((e) => despues.startsWith(e))) return true;
      }
      return false;
    }),
  ).map((v) => v.id);
}

/** Lo que escribe el cliente en el buscador → ingredientes del vocabulario. */
export function buscarEnDespensa(texto: string): IngredienteCasa[] {
  const q = normalizeSearch(texto.trim());
  if (q.length < 2) return [];
  return DESPENSA_VOCAB.filter(
    (v) => normalizeSearch(v.es).startsWith(q) || normalizeSearch(v.eu).startsWith(q) || v.claves.some((c) => c.replace('$', '').startsWith(q)),
  ).sort((a, b) => a.es.length - b.es.length);
}


function formatear(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

const SIN_TILDE: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };

/** Plural/singular sencillo de la palabra que sigue al número (castellano). */
function concordar(palabra: string, plural: boolean): string {
  if (!/^[a-záéíóúñ]+$/i.test(palabra)) return palabra;
  const esPlural = /[aeiouáéíóú]s$/i.test(palabra) || /[nrld]es$/i.test(palabra);
  if (plural && !esPlural) {
    if (/[aeiou]$/i.test(palabra)) return palabra + 's';
    if (/[nrld]$/i.test(palabra)) return palabra.replace(/[áéíóú](?=[nrld]$)/i, (v) => SIN_TILDE[v.toLowerCase()] ?? v) + 'es';
    return palabra;
  }
  if (!plural && esPlural) {
    if (/[nrld]es$/i.test(palabra)) return palabra.slice(0, -2).replace(/([aeiou])([nrl])$/i, (_, v: string, c: string) => (v === 'o' && c === 'n' ? 'ó' : v) + c);
    return palabra.slice(0, -1);
  }
  return palabra;
}

/** Adjetivos que acompañan a lo que se cuenta («2 tomates maduros»). */
const ADJETIVOS = new Set([
  'mediano', 'mediana', 'grande', 'pequeño', 'pequeña', 'maduro', 'madura', 'verde', 'rojo', 'roja', 'asado', 'asada',
  'fresco', 'fresca', 'entero', 'entera', 'morado', 'morada', 'blanco', 'blanca', 'gordo', 'gorda', 'dulce', 'seco', 'seca',
  'tierno', 'tierna', 'cocido', 'cocida', 'pelado', 'pelada', 'italiano', 'italiana',
]);

function esAdjetivo(palabra: string): boolean {
  const p = palabra.toLowerCase();
  return ADJETIVOS.has(p) || ADJETIVOS.has(p.replace(/s$/, '')) || ADJETIVOS.has(p.replace(/es$/, ''));
}

/** Concuerda lo que sigue al nombre: adjetivos («verdes») y un segundo nombre
 *  tras «o» («lenguados o gallos»). Se para en lo demás («de», «y»…). */
function concordarResto(resto: string, plural: boolean): string {
  let seguir = true;
  let trasO = false;
  return resto.replace(/(\s+)([a-záéíóúñ]+)/gi, (todo, esp: string, w: string) => {
    if (!seguir) return todo;
    if (trasO) {
      trasO = false;
      return esp + concordar(w, plural);
    }
    if (esAdjetivo(w)) return esp + concordar(w, plural);
    if (w === 'o' || w === 'u') {
      trasO = true;
      return todo;
    }
    seguir = false;
    return todo;
  });
}

/** Cambia las cantidades de una línea de despensa de 4 raciones a `raciones`.
 *  Mililitros y gramos se redondean a 10 (a 50 si pasan de 200); litros y
 *  kilos, a cuartos; lo que se cuenta (dientes, huevos, cebollas), a
 *  unidades, nunca menos de 1, ajustando el plural en castellano. Lo que no
 *  lleva número («sal») no cambia. */
export function escalarLinea(linea: string, raciones: number, base = 4, castellano = true): string {
  if (raciones === base) return linea;
  const factor = raciones / base;
  return linea.replace(
    /(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?(\s+)?([a-záéíóúñ]+)?((?:\s+[a-záéíóúñ]+){0,3})/gi,
    (todo, a: string, b: string | undefined, espacio: string | undefined, palabra: string | undefined, resto: string) => {
      const unidad = palabra && /^(ml|g|cl|l|kg)$/i.test(palabra) ? palabra.toLowerCase() : undefined;
      const conv = (x: string) => {
        const v = parseFloat(x.replace(',', '.')) * factor;
        if (unidad === 'ml' || unidad === 'g' || unidad === 'cl') {
          const paso = v > 200 ? 50 : 10;
          return Math.max(paso, Math.round(v / paso) * paso);
        }
        if (unidad === 'l' || unidad === 'kg') return Math.max(0.25, Math.round(v * 4) / 4);
        return Math.max(1, Math.round(v));
      };
      let na = conv(a);
      let nb = b ? conv(b) : null;
      // 1200 g → 1,2 kg; 1500 ml → 1,5 l.
      let unidadFinal = palabra;
      if ((unidad === 'g' || unidad === 'ml') && (nb ?? na) >= 1000) {
        na = Math.round(na / 100) / 10;
        nb = nb !== null ? Math.round(nb / 100) / 10 : null;
        unidadFinal = unidad === 'g' ? 'kg' : 'l';
      }
      const cifra = nb !== null && nb !== na ? `${formatear(na)}–${formatear(nb)}` : formatear(na);
      if (!palabra) return cifra + (espacio ?? '') + resto;
      if (unidadFinal !== palabra) return cifra + (espacio ?? '') + unidadFinal + resto;
      if (unidad || !castellano) return cifra + (espacio ?? '') + palabra + resto;
      const plural = (nb ?? na) > 1;
      return cifra + (espacio ?? '') + concordar(palabra, plural) + concordarResto(resto, plural);
    },
  );
}

// Lo que el cliente escribe y no está en el vocabulario («kiwi») también vale
// como «lo tengo en casa»: se guarda como `libre:kiwi` y se busca tal cual
// en el texto de las recetas.
const LIBRE = 'libre:';

export function idLibre(texto: string): string {
  return LIBRE + normalizeSearch(texto.trim()).replace(/\s+/g, ' ');
}

export function esLibre(id: string): boolean {
  return id.startsWith(LIBRE);
}

/** Nombre para enseñar de algo de casa (del vocabulario o escrito a mano). */
export function nombreDeCasa(id: string, eu: boolean): string {
  if (esLibre(id)) {
    const t = id.slice(LIBRE.length);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  const v = DESPENSA_VOCAB.find((x) => x.id === id);
  return v ? (eu ? v.eu : v.es) : id;
}

/** De lo que hay en casa, lo que aparece en este texto. */
export function casaEnTexto(texto: string, casa: string[]): string[] {
  if (!casa.length) return [];
  const delVocab = ingredientesEnTexto(texto);
  const n = normalizeSearch(texto);
  return casa.filter((id) => (esLibre(id) ? patron(id.slice(LIBRE.length)).test(n) : delVocab.includes(id)));
}
