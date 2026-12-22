import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizeSearch, pickLang, type Producto } from '@/types/producto';
import { GENERICOS, esDelMar, familiaDe, tecnicasPara, variantesBusqueda, type Familia, type Tecnica } from '@/lib/recetasIdeas';
import { PASOS_TECNICA } from '@/lib/recetasIdeasPasos';
import { DESPENSA_VOCAB, buscarEnDespensa, casaEnTexto, idLibre, nombreDeCasa, type IngredienteCasa } from '@/lib/despensa';
import { fotoTecnica, idTecnica } from './recetaDeTecnica';
import { RECETAS } from './recetas.data';
import { pasoCantidad } from '@/lib/unidadVenta';
import { useCart } from '@/hooks/useCart';

/* ------------------------------------------------------------------ */
/*  «¿Qué tienes o qué te apetece?»: pescado de la tienda y cosas que  */
/*  el cliente ya tiene en casa (ajo, cebolla…). Con el pescado salen  */
/*  formas de prepararlo; con lo de casa, se ordenan las ideas y las   */
/*  recetas por lo que ya tienes (eso último lo hace la página).       */
/* ------------------------------------------------------------------ */

const MAX_SUGERENCIAS = 7;
/** Fichas que se ven de cada grupo antes de «Ver todos» (móvil / escritorio). */
const VISIBLES_MOVIL = 6;
const VISIBLES = 12;

/** Grupos del selector con fotos, en el orden en que los busca la gente. */
const GRUPOS: { id: string; familias: string[] }[] = [
  { id: 'blanco', familias: ['merluza', 'blanco-entero', 'plano', 'rape', 'kokotxa'] },
  { id: 'marisco', familias: ['crustaceo', 'bivalvo', 'concha', 'cangrejo', 'cocido'] },
  { id: 'cefalopodo', familias: ['cefalopodo'] },
  { id: 'azul', familias: ['azul', 'azul-grande'] },
  { id: 'listo', familias: ['listo'] },
];

/** Foto del plato de cada receta de la casa, para las tarjetas de técnica. */
const FOTO_RECETA = new Map(RECETAS.filter((r) => r.imagen).map((r) => [r.id, r.imagen as string]));

/** Productos que lleva cada receta de la casa: si el elegido no está, la receta
 *  se abre adaptada a él (y es él lo que va a la cesta). */
const PRODUCTOS_RECETA = new Map(
  RECETAS.map((r) => [r.id, new Set(r.pescaderia.flatMap((i) => i.alternativas.map((a) => normalizeSearch(a.nombre))))]),
);

/** Familia del pescado principal de cada receta de la casa: solo se adapta a
 *  otro pescado de la misma familia (besugo por lubina, sí; navajas por
 *  merluza, no: la idea «con merluza en salsa verde» abre la receta tal cual). */
const FAMILIA_RECETA = new Map(
  RECETAS.map((r) => {
    const base = r.pescaderia.find((i) => i.principal)?.alternativas[0]?.nombre;
    return [r.id, base ? familiaDe(base)?.id : undefined];
  }),
);

/** Cabezas y espinas: valen para caldo, se enseñan al final del grupo. */
function soloCaldo(p: Producto): boolean {
  return /\b(cabeza|espinas?)\b/i.test(p.nombre_es);
}

/** Lo más buscado, primero: el pescado principal de una receta de la casa
 *  (Merluza, Besugo…) vale 2; cualquier otro que lleve una receta, 1. */
const PRINCIPALES = new Set(
  RECETAS.flatMap((r) => r.pescaderia.filter((i) => i.principal && i.alternativas[0]).map((i) => normalizeSearch(i.alternativas[0].nombre))),
);
const EN_RECETAS = new Set([...PRODUCTOS_RECETA.values()].flatMap((nombres) => [...nombres]));
const relevancia = (p: Producto) => {
  const n = normalizeSearch(p.nombre_es);
  return PRINCIPALES.has(n) ? 2 : EN_RECETAS.has(n) ? 1 : 0;
};

/** Hay algo que proponer para este producto (las cabezas, solo caldo…). */
function tieneIdeas(p: Producto): boolean {
  const fam = familiaDe(p.nombre_es);
  return Boolean(fam && tecnicasPara(fam, p.nombre_es).length);
}
/** Lo que más gente tiene en casa: atajo para marcarlo de un toque. */
const CASA_RAPIDO = ['ajo', 'cebolla', 'patata', 'tomate', 'pimiento-verde', 'huevo', 'limon', 'arroz', 'perejil', 'vino'];

type Sugerencia = { tipo: 'producto'; p: Producto } | { tipo: 'casa'; v: IngredienteCasa } | { tipo: 'libre'; texto: string };

export default function CocinaCon({
  productos,
  seleccion,
  casa,
  onChange,
  onChangeCasa,
  onAbrirReceta,
  casaSinUso,
}: {
  productos: Producto[];
  seleccion: string[];
  casa: string[];
  onChange: (ids: string[]) => void;
  onChangeCasa: (ids: string[]) => void;
  onAbrirReceta: (id: string, con?: string) => void;
  /** Cosas de casa que no lleva ninguna receta («kiwi»). */
  casaSinUso: string[];
}) {
  const { t, i18n } = useTranslation();
  const eu = i18n.language.startsWith('eu');
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const { addItem, isInCart } = useCart();

  const delMar = useMemo(
    () => productos.filter((p) => p.visible_web !== false && esDelMar(p.nombre_es) && tieneIdeas(p)),
    [productos],
  );
  const porId = useMemo(() => new Map(delMar.map((p) => [p.id, p])), [delMar]);
  const elegidos = seleccion.map((id) => porId.get(id)).filter((p): p is Producto => Boolean(p));

  const sugerencias = useMemo<Sugerencia[]>(() => {
    const q = normalizeSearch(texto.trim());
    if (!q || GENERICOS.includes(q)) return [];
    const variantes = variantesBusqueda(texto);
    const posicion = (p: Producto) => {
      const nombre = normalizeSearch(`${p.nombre_es} ${p.nombre_eu ?? ''}`);
      const pos = variantes.map((v) => nombre.indexOf(v)).filter((i) => i >= 0);
      return pos.length ? Math.min(...pos) : -1;
    };
    const casaSug: Sugerencia[] = buscarEnDespensa(texto)
      .filter((v) => !casa.includes(v.id))
      .slice(0, 3)
      .map((v) => ({ tipo: 'casa', v }));
    const prodSug: Sugerencia[] = delMar
      .filter((p) => !seleccion.includes(p.id))
      .map((p) => ({ p, pos: posicion(p) }))
      .filter((x) => x.pos >= 0)
      .sort((a, b) => Number(b.p.disponible) - Number(a.p.disponible) || a.pos - b.pos || a.p.nombre_es.length - b.p.nombre_es.length)
      .slice(0, MAX_SUGERENCIAS - casaSug.length)
      .map((x) => ({ tipo: 'producto', p: x.p }));
    // Si lo escrito es claramente de casa («ajo»), primero lo de casa.
    const lista = casaSug.length && !prodSug.some((s) => s.tipo === 'producto' && variantes.some((v) => normalizeSearch(s.p.nombre_es).startsWith(v)))
      ? [...casaSug, ...prodSug]
      : [...prodSug, ...casaSug];
    // Lo que no conocemos («kiwi») se puede añadir igualmente como de casa,
    // pero no si ya es un pescado de la tienda («sardina» → Sardinas).
    const exacto = prodSug.length > 0 || lista.some((x) => x.tipo === 'casa' && (normalizeSearch(x.v.es) === q || normalizeSearch(x.v.eu) === q));
    if (q.length >= 3 && !exacto && !casa.includes(idLibre(texto))) lista.push({ tipo: 'libre', texto: texto.trim() });
    return lista;
  }, [texto, delMar, seleccion, casa]);

  const limpiarTexto = () => {
    setTexto('');
    setAbierto(false);
    inputRef.current?.focus();
  };
  // Al elegir un pescado, se baja a sus ideas (en el móvil quedan debajo).
  const [irA, setIrA] = useState<string | null>(null);
  useEffect(() => {
    if (!irA) return;
    const id = window.setTimeout(() => {
      document.getElementById(`ideas-${irA}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setIrA(null);
    }, 60);
    return () => window.clearTimeout(id);
  }, [irA]);

  const elegir = (s: Sugerencia) => {
    if (s.tipo === 'producto') {
      if (!seleccion.includes(s.p.id)) onChange([...seleccion, s.p.id]);
      setIrA(s.p.id);
    } else {
      const id = s.tipo === 'casa' ? s.v.id : idLibre(s.texto);
      if (!casa.includes(id)) onChangeCasa([...casa, id]);
    }
    limpiarTexto();
  };
  const quitar = (id: string) => onChange(seleccion.filter((x) => x !== id));
  const quitarCasa = (id: string) => onChangeCasa(casa.filter((x) => x !== id));
  const toggleCasa = (id: string) => (casa.includes(id) ? quitarCasa(id) : onChangeCasa([...casa, id]));
  const togglePescado = (p: Producto) => {
    if (seleccion.includes(p.id)) quitar(p.id);
    else {
      onChange([...seleccion, p.id]);
      setIrA(p.id);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setResaltado((i) => Math.min(i + 1, sugerencias.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setResaltado((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && sugerencias[resaltado]) {
      e.preventDefault();
      elegir(sugerencias[resaltado]);
    } else if (e.key === 'Backspace' && !texto) {
      if (casa.length) quitarCasa(casa[casa.length - 1]);
      else if (seleccion.length) quitar(seleccion[seleccion.length - 1]);
    } else if (e.key === 'Escape') {
      setAbierto(false);
    }
  };

  const nombre = (p: Producto) => pickLang(p, 'nombre', i18n.language);
  const nombreCasa = (v: IngredienteCasa) => (eu ? v.eu : v.es);
  const nombreIdCasa = (id: string) => nombreDeCasa(id, eu);
  const hayAlgo = elegidos.length > 0 || casa.length > 0;

  return (
    <section className="bg-background-50 pb-6 md:pb-8">
      <div className="container-wide px-4 md:px-6 lg:px-12">
        <div className="max-w-3xl mx-auto">
          {/* Buscador con fichas */}
          <div className="relative">
            <div
              className="flex flex-wrap items-center gap-2 min-h-[56px] pl-4 pr-2 py-2 rounded-2xl bg-white border border-background-200 shadow-[0_8px_30px_-18px_rgba(0,0,0,0.25)] focus-within:border-foreground-300 transition-colors cursor-text"
              onClick={() => inputRef.current?.focus()}
            >
              <i className="ri-sparkling-2-line text-lg text-accent-500" aria-hidden="true"></i>
              {elegidos.map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1.5 h-9 pl-1 pr-1.5 rounded-full bg-primary-500 text-background-50 text-sm">
                  <span className="w-7 h-7 rounded-full overflow-hidden bg-background-100 shrink-0">
                    {p.imagen_url && <img src={p.imagen_url} alt="" className="w-full h-full object-cover" />}
                  </span>
                  {nombre(p)}
                  <BotonQuitar etiqueta={`${t('recipes.remove')} ${nombre(p)}`} onClick={() => quitar(p.id)} claro />
                </span>
              ))}
              {casa.map((id) => (
                <span
                  key={id}
                  className={`inline-flex items-center gap-1.5 h-9 pl-3 pr-1.5 rounded-full text-sm ${
                    casaSinUso.includes(id) ? 'bg-background-100 text-foreground-400 line-through decoration-foreground-300' : 'bg-secondary-100 text-secondary-900'
                  }`}
                >
                  <i className="ri-home-4-line text-secondary-600 no-underline" aria-hidden="true"></i>
                  {nombreIdCasa(id)}
                  <BotonQuitar etiqueta={`${t('recipes.remove')} ${nombreIdCasa(id)}`} onClick={() => quitarCasa(id)} />
                </span>
              ))}
              <input
                ref={inputRef}
                type="text"
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setAbierto(true);
                  setResaltado(0);
                }}
                onFocus={() => setAbierto(true)}
                onBlur={() => setTimeout(() => setAbierto(false), 150)}
                onKeyDown={onKeyDown}
                placeholder={hayAlgo ? t('recipes.cook_with_more') : t('recipes.cook_with_placeholder')}
                aria-label={t('recipes.cook_with_title')}
                className="flex-1 min-w-[180px] h-10 bg-transparent text-base text-foreground-900 placeholder:text-foreground-400 focus:outline-none"
              />
              {hayAlgo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange([]);
                    onChangeCasa([]);
                  }}
                  className="h-9 px-3 rounded-full text-xs font-medium text-foreground-500 hover:text-foreground-900 hover:bg-background-100 cursor-pointer"
                >
                  {t('recipes.clear_filters')}
                </button>
              )}
            </div>

            {abierto && texto.trim() && (
              <ul className="absolute z-40 left-0 right-0 mt-2 py-1.5 rounded-xl bg-white border border-background-200 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)] overflow-hidden" role="listbox">
                {sugerencias.length === 0 ? (
                  <li className="px-4 py-3 text-sm text-foreground-500">
                    {GENERICOS.includes(normalizeSearch(texto.trim())) ? t('recipes.generic_hint') : t('recipes.no_match')}
                  </li>
                ) : (
                  sugerencias.map((s, i) => (
                    <li key={s.tipo === 'producto' ? s.p.id : s.tipo === 'casa' ? `casa-${s.v.id}` : 'libre'} role="option" aria-selected={i === resaltado}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => elegir(s)}
                        onMouseEnter={() => setResaltado(i)}
                        className={`w-full flex items-center gap-3 px-3 py-2 text-left cursor-pointer ${i === resaltado ? 'bg-background-100' : ''}`}
                      >
                        {s.tipo === 'producto' ? (
                          <>
                            <span className="w-9 h-9 rounded-md overflow-hidden bg-background-100 shrink-0">
                              {s.p.imagen_url && <img src={s.p.imagen_url} alt="" className="w-full h-full object-cover" />}
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm font-medium text-foreground-900 truncate">{nombre(s.p)}</span>
                              <span className="block text-xs text-foreground-400 truncate">{nombreFamilia(familiaDe(s.p.nombre_es), eu)}</span>
                            </span>
                            <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${s.p.disponible ? 'text-emerald-700' : 'text-foreground-400'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${s.p.disponible ? 'bg-emerald-500' : 'bg-foreground-300'}`} />
                              {s.p.disponible ? t('recipes.available_today') : t('recipes.not_today')}
                            </span>
                          </>
                        ) : s.tipo === 'libre' ? (
                          <>
                            <span className="w-9 h-9 rounded-md border border-dashed border-background-300 text-foreground-400 flex items-center justify-center shrink-0">
                              <i className="ri-add-line" aria-hidden="true"></i>
                            </span>
                            <span className="flex-1 min-w-0 text-sm text-foreground-700">{t('recipes.add_free', { texto: s.texto })}</span>
                          </>
                        ) : (
                          <>
                            <span className="w-9 h-9 rounded-md bg-secondary-50 text-secondary-600 flex items-center justify-center shrink-0">
                              <i className="ri-home-4-line" aria-hidden="true"></i>
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm font-medium text-foreground-900 truncate">{nombreCasa(s.v)}</span>
                              <span className="block text-xs text-foreground-400 truncate">{t('recipes.at_home')}</span>
                            </span>
                          </>
                        )}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          {casaSinUso.length > 0 && (
            <p className="mt-2.5 text-center text-xs text-foreground-500">
              <i className="ri-information-line mr-1" aria-hidden="true"></i>
              {t('recipes.unused_home', { lista: casaSinUso.map((id) => nombreIdCasa(id).toLowerCase()).join(', ') })}
            </p>
          )}

        </div>

        {/* Elige tu pescado, con fotos */}
        <ElegirPescado productos={delMar} seleccion={seleccion} onToggle={togglePescado} />

        <div className="max-w-3xl mx-auto mt-8">
          {/* De casa */}
          <div>
            <FilaAtajos titulo={t('recipes.home_label')}>
              {CASA_RAPIDO.map((id) => {
                const v = DESPENSA_VOCAB.find((x) => x.id === id);
                if (!v) return null;
                const activo = casa.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleCasa(id)}
                    aria-pressed={activo}
                    className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      activo
                        ? 'bg-secondary-100 border-secondary-200 text-secondary-900'
                        : 'border-dashed border-background-300 text-foreground-600 hover:border-foreground-300 hover:text-foreground-950'
                    }`}
                  >
                    <i className={activo ? 'ri-check-line text-secondary-600' : 'ri-home-4-line text-foreground-400'} aria-hidden="true"></i>
                    {nombreCasa(v)}
                  </button>
                );
              })}
            </FilaAtajos>
          </div>
        </div>

        {/* Ideas para el pescado elegido */}
        {elegidos.length > 0 && (
          <div className="mt-8 md:mt-10 space-y-6 animate-fade-up">
            {elegidos.map((p) => {
              const fam = familiaDe(p.nombre_es);
              if (!fam) return null;
              const enCesta = isInCart(p.id);
              const tecnicas = ordenarPorCasa(fam, p.nombre_es, casa, eu);
              return (
                <div key={p.id} id={`ideas-${p.id}`} className="scroll-mt-36 md:scroll-mt-40 rounded-2xl border border-background-200/80 bg-white overflow-hidden">
                  <div className="flex items-center gap-4 px-4 md:px-6 py-4 border-b border-background-200/70 bg-background-50">
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-background-100 shrink-0">
                      {p.imagen_url && <img src={p.imagen_url} alt="" className="w-full h-full object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-foreground-400">{t('recipes.ideas_for')}</p>
                      <h3 className="text-lg md:text-xl font-heading font-semibold text-foreground-950 leading-tight truncate">{nombre(p)}</h3>
                      <p className="text-xs text-foreground-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span className={`w-1.5 h-1.5 rounded-full ${p.disponible ? 'bg-emerald-500' : 'bg-foreground-300'}`} />
                        {p.disponible ? `${t('recipes.available_today')} · ${p.precio}` : t('recipes.not_today')}
                        <span aria-hidden="true">·</span>
                        {nombreFamilia(fam, eu)}
                      </p>
                    </div>
                    {p.disponible && (
                      <button
                        type="button"
                        onClick={() => addItem(p.id, pasoCantidad(p.precio))}
                        className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          enCesta ? 'bg-emerald-50 text-emerald-700' : 'bg-primary-500 text-background-50 hover:bg-primary-600'
                        }`}
                      >
                        <i className={enCesta ? 'ri-check-line' : 'ri-add-line'} aria-hidden="true"></i>
                        <span className="hidden sm:inline">{enCesta ? t('recipes.in_cart') : t('recipes.add_one')}</span>
                      </button>
                    )}
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-background-200/70">
                    {tecnicas.map(({ tec, usa }) => (
                      <TecnicaCard
                        key={tec.id}
                        tec={tec}
                        usa={usa}
                        eu={eu}
                        foto={(tec.receta && FOTO_RECETA.get(tec.receta)) || fotoTecnica(fam.id, tec.id) || p.imagen_url || undefined}
                        fotoEsProducto={!((tec.receta && FOTO_RECETA.get(tec.receta)) || fotoTecnica(fam.id, tec.id))}
                        onAbrir={() =>
                          tec.receta
                            ? onAbrirReceta(
                                tec.receta,
                                PRODUCTOS_RECETA.get(tec.receta)?.has(normalizeSearch(p.nombre_es)) || FAMILIA_RECETA.get(tec.receta) !== fam.id ? undefined : p.id,
                              )
                            : onAbrirReceta(idTecnica(fam.id, tec.id, p.id))
                        }
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function nombreFamilia(fam: Familia | null, eu: boolean): string {
  return fam ? (eu ? fam.nombre_eu : fam.nombre) : '';
}

/** Técnicas de la familia, primero las que aprovechan más de lo que hay en casa. */
function ordenarPorCasa(fam: Familia, nombreProducto: string, casa: string[], eu: boolean): { tec: Tecnica; usa: string[] }[] {
  return tecnicasPara(fam, nombreProducto)
    .map((tec, i) => {
      const pasos = PASOS_TECNICA[`${fam.id}/${tec.id}`];
      const texto = [eu ? tec.como_eu : tec.como, ...(pasos ? (eu ? pasos.ingredientes_eu : pasos.ingredientes) : [])].join(' ');
      const usa = casaEnTexto(texto, casa);
      return { tec, usa, i };
    })
    .sort((a, b) => b.usa.length - a.usa.length || a.i - b.i)
    .map(({ tec, usa }) => ({ tec, usa }));
}

function TecnicaCard({
  tec,
  usa,
  eu,
  foto,
  fotoEsProducto,
  onAbrir,
}: {
  tec: Tecnica;
  usa: string[];
  eu: boolean;
  foto?: string;
  /** Sin foto del plato, la del pescado: se ve más pequeña y apagada. */
  fotoEsProducto: boolean;
  onAbrir: () => void;
}) {
  const { t } = useTranslation();
  const nombresUsa = usa.map((id) => nombreDeCasa(id, eu).toLowerCase());
  return (
    <button
      type="button"
      onClick={onAbrir}
      className={`group text-left p-3 sm:p-4 md:p-5 flex sm:flex-col gap-3 sm:gap-0 h-full hover:bg-background-50 transition-colors cursor-pointer ${usa.length ? 'bg-secondary-50/40' : ''}`}
    >
      <div className="w-24 h-24 sm:w-full sm:h-auto sm:aspect-[4/3] sm:mb-3 shrink-0 rounded-lg overflow-hidden bg-background-100">
        {foto ? (
          <img
            src={foto}
            alt=""
            loading="lazy"
            className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${fotoEsProducto ? 'saturate-[0.85]' : ''}`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-foreground-300">
            <i className="ri-restaurant-line text-2xl" aria-hidden="true"></i>
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col">
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <h4 className="text-[15px] font-semibold text-foreground-950 leading-snug">{eu ? tec.nombre_eu : tec.nombre}</h4>
        <span className="text-xs text-foreground-400 whitespace-nowrap">
          <i className="ri-time-line mr-0.5" aria-hidden="true"></i>
          {tec.minutos} min
        </span>
      </div>
      {usa.length > 0 && (
        <p className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-secondary-700">
          <i className="ri-home-4-line" aria-hidden="true"></i>
          {t('recipes.uses_yours', { lista: nombresUsa.join(', ') })}
        </p>
      )}
      <p className="text-[13px] text-foreground-600 leading-relaxed mb-2 sm:mb-3 line-clamp-2 sm:line-clamp-none">{eu ? tec.como_eu : tec.como}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2">
        {tec.pedir && (
          <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-secondary-50 text-[11px] text-secondary-800">
            <i className="ri-knife-line" aria-hidden="true"></i>
            {t('recipes.ask_for')}: {t(`cart.prep_${tec.pedir}`).toLowerCase()}
          </span>
        )}
        <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-700 group-hover:text-accent-900 group-hover:gap-1.5 transition-all">
          {t('recipes.full_recipe')}
          <i className="ri-arrow-right-line" aria-hidden="true"></i>
        </span>
      </div>
      </div>
    </button>
  );
}

function FilaAtajos({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.18em] text-foreground-400 mb-2 text-center">{titulo}</p>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap md:justify-center">{children}</div>
    </div>
  );
}

function BotonQuitar({ etiqueta, onClick, claro = false }: { etiqueta: string; onClick: () => void; claro?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={etiqueta}
      className={`w-6 h-6 flex items-center justify-center rounded-full cursor-pointer ${claro ? 'hover:bg-white/15' : 'hover:bg-secondary-200'}`}
    >
      <i className="ri-close-line"></i>
    </button>
  );
}

/** Selector con fotos: grupos (blanco, marisco…) y las fichas de cada uno,
 *  primero lo que hay hoy. Tocar una ficha la elige o la quita. */
function ElegirPescado({ productos, seleccion, onToggle }: { productos: Producto[]; seleccion: string[]; onToggle: (p: Producto) => void }) {
  const { t, i18n } = useTranslation();
  const [grupo, setGrupo] = useState(GRUPOS[0].id);
  const [todos, setTodos] = useState(false);

  const porGrupo = useMemo(() => {
    const mapa = new Map<string, Producto[]>();
    for (const g of GRUPOS) {
      const lista = productos
        .filter((p) => g.familias.includes(familiaDe(p.nombre_es)?.id ?? ''))
        .sort((a, b) => Number(b.disponible) - Number(a.disponible) || Number(soloCaldo(a)) - Number(soloCaldo(b)) || relevancia(b) - relevancia(a) || Number(Boolean(b.destacado)) - Number(Boolean(a.destacado)) || a.nombre_es.localeCompare(b.nombre_es, 'es'));
      mapa.set(g.id, lista);
    }
    return mapa;
  }, [productos]);

  // Si el grupo elegido se queda sin productos, el primero que tenga.
  const activo = (porGrupo.get(grupo) ?? []).length ? grupo : GRUPOS.find((g) => (porGrupo.get(g.id) ?? []).length)?.id ?? grupo;
  const lista = porGrupo.get(activo) ?? [];
  if (!productos.length) return null;
  const hayMasEscritorio = lista.length > VISIBLES;
  const hayMasMovil = lista.length > VISIBLES_MOVIL;

  return (
    <div className="mt-8 md:mt-10 max-w-5xl mx-auto">
      <div className="text-center mb-4">
        <h2 className="text-xl md:text-2xl font-heading font-semibold text-foreground-950">{t('recipes.pick_title')}</h2>
        <p className="text-xs md:text-sm text-foreground-500 mt-1">{t('recipes.pick_hint')}</p>
      </div>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 md:mx-0 md:px-0 md:justify-center mb-4">
        {GRUPOS.map((g) => {
          const n = (porGrupo.get(g.id) ?? []).filter((p) => p.disponible).length;
          if (!(porGrupo.get(g.id) ?? []).length) return null;
          const esActivo = g.id === activo;
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={esActivo}
              onClick={() => {
                setGrupo(g.id);
                setTodos(false);
              }}
              className={`shrink-0 inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                esActivo ? 'bg-primary-500 text-background-50' : 'bg-background-100 text-foreground-600 hover:text-foreground-950'
              }`}
            >
              {t(`recipes.group_${g.id}`)}
              {n > 0 && (
                <span className={`inline-flex items-center gap-1 text-xs tabular-nums ${esActivo ? 'text-background-50/80' : 'text-foreground-500'}`} title={t('recipes.available_today')}>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  {n}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 md:gap-4">
        {lista.map((p, i) => {
          const elegido = seleccion.includes(p.id);
          const oculto = !todos && (i >= VISIBLES ? 'hidden' : i >= VISIBLES_MOVIL ? 'hidden sm:block' : '');
          return (
            <li key={p.id} className={oculto || ''}>
              <button
                type="button"
                onClick={() => onToggle(p)}
                aria-pressed={elegido}
                className="group w-full text-left cursor-pointer"
              >
                <span
                  className={`relative block aspect-square rounded-xl overflow-hidden bg-background-100 transition-all ${
                    elegido ? 'ring-[3px] ring-primary-500 ring-offset-2 ring-offset-background-50' : 'group-hover:-translate-y-0.5 group-hover:shadow-md'
                  }`}
                >
                  {p.imagen_url ? (
                    <img
                      src={p.imagen_url}
                      alt=""
                      loading="lazy"
                      className={`w-full h-full ${p.foto_completa ? 'object-contain p-1.5' : 'object-cover'} ${p.disponible ? '' : 'grayscale opacity-60'}`}
                    />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center text-foreground-300">
                      <i className="ri-restaurant-line text-2xl" aria-hidden="true"></i>
                    </span>
                  )}
                  {elegido && (
                    <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-primary-500 text-background-50 flex items-center justify-center shadow">
                      <i className="ri-check-line text-sm" aria-hidden="true"></i>
                    </span>
                  )}
                </span>
                <span className="block mt-1.5 text-[12px] md:text-[13px] font-medium leading-tight text-foreground-900 line-clamp-2">
                  {pickLang(p, 'nombre', i18n.language)}
                </span>
                {!p.disponible && <span className="block text-[11px] text-foreground-400">{t('recipes.not_today')}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {(hayMasMovil || hayMasEscritorio) && (
        <div className={`text-center mt-4 ${hayMasEscritorio ? '' : 'sm:hidden'}`}>
          <button
            type="button"
            onClick={() => setTodos((v) => !v)}
            className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full border border-background-200 text-sm font-medium text-foreground-700 hover:border-foreground-300 hover:text-foreground-950 cursor-pointer"
          >
            {todos ? t('recipes.see_less') : t('recipes.see_all', { n: lista.length })}
            <i className={todos ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'} aria-hidden="true"></i>
          </button>
        </div>
      )}
    </div>
  );
}
