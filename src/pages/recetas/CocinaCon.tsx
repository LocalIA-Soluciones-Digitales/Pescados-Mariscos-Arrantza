import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizeSearch, pickLang, type Producto } from '@/types/producto';
import { GENERICOS, esDelMar, familiaDe, tecnicasPara, variantesBusqueda, type Familia, type Tecnica } from '@/lib/recetasIdeas';
import { PASOS_TECNICA } from '@/lib/recetasIdeasPasos';
import { DESPENSA_VOCAB, casaEnTexto, nombreDeCasa } from '@/lib/despensa';
import { fotoTecnica, idTecnica } from './recetaDeTecnica';
import { RECETAS } from './recetas.data';
import { pasoCantidad } from '@/lib/unidadVenta';
import { useCart } from '@/hooks/useCart';

/* ------------------------------------------------------------------ */
/*  Asistente en 3 pasos, una pregunta cada vez:                       */
/*  1. ¿Qué te apetece? (blanco, marisco…)  2. ¿Cuál? (fotos)          */
/*  3. ¿Cómo lo quieres? (formas de prepararlo → receta completa).     */
/*  Lo de casa (ajo, cebolla…) es opcional y está en el paso 3.        */
/* ------------------------------------------------------------------ */

const MAX_SUGERENCIAS = 6;
/** Fichas del paso 2 antes de «Ver todos» (móvil / escritorio). */
const VISIBLES_MOVIL = 9;
const VISIBLES = 12;

/** Grupos del paso 1, en el orden en que los busca la gente, con la foto de
 *  un plato que lo represente. */
const GRUPOS: { id: string; familias: string[]; foto: string }[] = [
  { id: 'blanco', familias: ['merluza', 'blanco-entero', 'plano', 'rape', 'kokotxa'], foto: '/recetas/merluza-salsa-verde.jpg' },
  { id: 'marisco', familias: ['crustaceo', 'bivalvo', 'concha', 'cangrejo', 'cocido'], foto: '/recetas/langostinos-a-la-plancha.jpg' },
  { id: 'cefalopodo', familias: ['cefalopodo'], foto: '/recetas/txipirones-en-su-tinta.jpg' },
  { id: 'azul', familias: ['azul', 'azul-grande'], foto: '/recetas/txitxarro-a-la-plancha.jpg' },
  { id: 'listo', familias: ['listo'], foto: '/recetas/tecnicas/listo-tosta.jpg' },
];
const grupoDe = (p: Producto) => GRUPOS.find((g) => g.familias.includes(familiaDe(p.nombre_es)?.id ?? ''))?.id ?? null;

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
const ordenFichas = (a: Producto, b: Producto) =>
  Number(b.disponible) - Number(a.disponible) ||
  Number(soloCaldo(a)) - Number(soloCaldo(b)) ||
  relevancia(b) - relevancia(a) ||
  Number(Boolean(b.destacado)) - Number(Boolean(a.destacado)) ||
  a.nombre_es.localeCompare(b.nombre_es, 'es');

/** Hay algo que proponer para este producto (las cabezas, solo caldo…). */
function tieneIdeas(p: Producto): boolean {
  const fam = familiaDe(p.nombre_es);
  return Boolean(fam && tecnicasPara(fam, p.nombre_es).length);
}
/** Lo que más gente tiene en casa: atajo para marcarlo de un toque. */
const CASA_RAPIDO = ['ajo', 'cebolla', 'patata', 'tomate', 'pimiento-verde', 'huevo', 'limon', 'arroz', 'perejil', 'vino'];

export default function CocinaCon({
  productos,
  seleccion,
  casa,
  onChange,
  onChangeCasa,
  onAbrirReceta,
  onVerRecetario,
  relacionadas,
}: {
  productos: Producto[];
  /** Pescado elegido (uno): el asistente pregunta de uno en uno. */
  seleccion: string[];
  casa: string[];
  onChange: (ids: string[]) => void;
  onChangeCasa: (ids: string[]) => void;
  onAbrirReceta: (id: string, con?: string) => void;
  onVerRecetario: () => void;
  /** Paso 3: recetas de la casa con el pescado elegido (las pinta la página). */
  relacionadas?: React.ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const eu = i18n.language.startsWith('eu');
  const nombre = (p: Producto) => pickLang(p, 'nombre', i18n.language);
  const { addItem, isInCart } = useCart();

  const delMar = useMemo(
    () => productos.filter((p) => p.visible_web !== false && esDelMar(p.nombre_es) && tieneIdeas(p)),
    [productos],
  );
  const porGrupo = useMemo(() => {
    const mapa = new Map<string, Producto[]>();
    for (const g of GRUPOS) mapa.set(g.id, delMar.filter((p) => grupoDe(p) === g.id).sort(ordenFichas));
    return mapa;
  }, [delMar]);

  const elegido = delMar.find((p) => p.id === seleccion[0]) ?? null;
  const [grupoElegido, setGrupoElegido] = useState<string | null>(null);
  // Con pescado (también si llega desde la tienda), su grupo; si no, el tocado.
  const grupo = elegido ? grupoDe(elegido) : grupoElegido;
  const paso = elegido ? 3 : grupo ? 2 : 1;

  // Cada paso empieza arriba del asistente (en el móvil, lo nuevo queda debajo).
  const caja = useRef<HTMLDivElement>(null);
  const pasoAnterior = useRef(paso);
  useEffect(() => {
    if (pasoAnterior.current === paso) return;
    pasoAnterior.current = paso;
    caja.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [paso]);

  const irAPaso = (n: number) => {
    if (n <= 2) onChange([]);
    if (n === 1) setGrupoElegido(null);
  };
  const elegirPescado = (p: Producto) => {
    setGrupoElegido(grupoDe(p));
    onChange([p.id]);
  };
  const toggleCasa = (id: string) => onChangeCasa(casa.includes(id) ? casa.filter((x) => x !== id) : [...casa, id]);

  const pasos = [
    { n: 1, texto: grupo ? t(`recipes.group_${grupo}`) : t('recipes.step_1') },
    { n: 2, texto: elegido ? nombre(elegido) : t('recipes.step_2') },
    { n: 3, texto: t('recipes.step_3') },
  ];

  return (
    <section className="bg-background-50 pt-6 md:pt-10">
      <div className="container-wide px-4 md:px-6 lg:px-12">
        <div ref={caja} id="asistente" className="max-w-5xl mx-auto scroll-mt-36 md:scroll-mt-40">
          {/* Dónde estás: 1 Tipo › 2 Pescado › 3 Cómo */}
          <ol className="flex items-center justify-center gap-1.5 md:gap-3 mb-6 md:mb-8" aria-label={t('recipes.steps_label')}>
            {pasos.map((s, i) => {
              const hecho = s.n < paso;
              const actual = s.n === paso;
              return (
                <li key={s.n} className="flex items-center gap-1.5 md:gap-3 min-w-0">
                  {i > 0 && <span className={`w-4 md:w-8 h-px shrink-0 ${s.n <= paso ? 'bg-primary-500' : 'bg-background-300'}`} aria-hidden="true" />}
                  <button
                    type="button"
                    disabled={!hecho}
                    onClick={() => irAPaso(s.n)}
                    aria-current={actual ? 'step' : undefined}
                    className={`flex items-center gap-1.5 min-w-0 rounded-full ${hecho ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                  >
                    <span
                      className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold ${
                        hecho ? 'bg-primary-500 text-background-50' : actual ? 'bg-accent-500 text-white' : 'bg-background-200 text-foreground-500'
                      }`}
                    >
                      {hecho ? <i className="ri-check-line text-sm" aria-hidden="true"></i> : s.n}
                    </span>
                    <span className={`truncate max-w-[88px] md:max-w-none text-xs md:text-sm ${actual ? 'font-semibold text-foreground-950' : hecho ? 'font-medium text-foreground-700 underline underline-offset-4 decoration-background-300' : 'text-foreground-400'}`}>
                      {s.texto}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div key={paso} className="animate-fade-up">
            {paso === 1 && <PasoTipo porGrupo={porGrupo} delMar={delMar} onGrupo={setGrupoElegido} onPescado={elegirPescado} onVerRecetario={onVerRecetario} />}

            {paso === 2 && grupo && (
              <PasoPescado lista={porGrupo.get(grupo) ?? []} titulo={t(`recipes.group_${grupo}`)} onPescado={elegirPescado} onVolver={() => irAPaso(1)} />
            )}

            {paso === 3 && elegido && (() => {
              const p = elegido;
              const fam = familiaDe(p.nombre_es);
              if (!fam) return null;
              const enCesta = isInCart(p.id);
              const tecnicas = ordenarPorCasa(fam, p.nombre_es, casa, eu);
              return (
                <div>
                  <Cabecera
                    titulo={t('recipes.how_title')}
                    pista={t('recipes.how_hint')}
                    onVolver={() => irAPaso(2)}
                    volver={t('recipes.change_fish')}
                  />
                  {/* El pescado elegido, con su precio y para la cesta */}
                  <div className="flex items-center gap-3 md:gap-4 p-3 md:p-4 mb-4 rounded-2xl bg-white border border-background-200/80">
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-xl overflow-hidden bg-background-100 shrink-0">
                      {p.imagen_url && <img src={p.imagen_url} alt="" className={`w-full h-full ${p.foto_completa ? 'object-contain p-1' : 'object-cover'}`} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-base md:text-lg font-heading font-semibold text-foreground-950 leading-tight truncate">{nombre(p)}</p>
                      <p className="text-xs text-foreground-500 mt-0.5 flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${p.disponible ? 'bg-emerald-500' : 'bg-foreground-300'}`} />
                        <span className="truncate">{p.disponible ? `${t('recipes.available_today')} · ${p.precio}` : t('recipes.not_today')}</span>
                      </p>
                    </div>
                    {p.disponible && (
                      <button
                        type="button"
                        onClick={() => addItem(p.id, pasoCantidad(p.precio))}
                        className={`shrink-0 inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          enCesta ? 'bg-emerald-50 text-emerald-700' : 'bg-primary-500 text-background-50 hover:bg-primary-600'
                        }`}
                      >
                        <i className={enCesta ? 'ri-check-line' : 'ri-shopping-basket-line'} aria-hidden="true"></i>
                        <span>{enCesta ? t('recipes.in_cart') : t('recipes.add_one')}</span>
                      </button>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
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

                  {relacionadas}

                  {/* Opcional: lo que tienes en casa ordena las ideas */}
                  <div className="mt-6 rounded-2xl border border-dashed border-background-300 px-4 py-4 md:px-6">
                    <p className="text-sm font-medium text-foreground-900 text-center">
                      <i className="ri-home-4-line mr-1.5 text-secondary-600" aria-hidden="true"></i>
                      {t('recipes.home_label')}
                    </p>
                    <p className="text-xs text-foreground-500 text-center mt-0.5 mb-3">{t('recipes.home_hint')}</p>
                    <div className="flex flex-wrap justify-center gap-2">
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
                            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                              activo ? 'bg-secondary-100 border-secondary-200 text-secondary-900' : 'bg-white border-background-200 text-foreground-600 hover:border-foreground-300'
                            }`}
                          >
                            <i className={activo ? 'ri-check-line text-secondary-600' : 'ri-add-line text-foreground-400'} aria-hidden="true"></i>
                            {eu ? v.eu : v.es}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Título de cada paso, con «volver» a la izquierda. */
function Cabecera({ titulo, pista, onVolver, volver }: { titulo: string; pista?: string; onVolver?: () => void; volver?: string }) {
  return (
    <div className="relative text-center mb-5 md:mb-6">
      {onVolver && (
        <button
          type="button"
          onClick={onVolver}
          className="mb-3 md:mb-0 md:absolute md:left-0 md:top-1 inline-flex items-center gap-1 h-9 pl-2.5 pr-3.5 rounded-full bg-background-100 text-sm font-medium text-foreground-700 hover:text-foreground-950 cursor-pointer"
        >
          <i className="ri-arrow-left-line" aria-hidden="true"></i>
          {volver}
        </button>
      )}
      <h2 className="text-2xl md:text-3xl font-heading font-semibold text-foreground-950 leading-tight">{titulo}</h2>
      {pista && <p className="text-sm text-foreground-500 mt-1.5">{pista}</p>}
    </div>
  );
}

/** Paso 1: cinco fotos grandes y, debajo, «¿ya sabes cuál? escríbelo». */
function PasoTipo({
  porGrupo,
  delMar,
  onGrupo,
  onPescado,
  onVerRecetario,
}: {
  porGrupo: Map<string, Producto[]>;
  delMar: Producto[];
  onGrupo: (id: string) => void;
  onPescado: (p: Producto) => void;
  onVerRecetario: () => void;
}) {
  const { t } = useTranslation();
  const grupos = GRUPOS.filter((g) => (porGrupo.get(g.id) ?? []).length);
  // En el móvil (2 columnas), la última suelta ocupa el ancho entero.
  const ancha = (i: number) => i === grupos.length - 1 && grupos.length % 2 === 1;
  return (
    <div>
      <Cabecera titulo={t('recipes.step_1_title')} pista={t('recipes.step_1_hint')} />
      <ul className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4">
        {grupos.map((g, i) => {
          const hoy = (porGrupo.get(g.id) ?? []).filter((p) => p.disponible).length;
          return (
            <li key={g.id} className={ancha(i) ? 'col-span-2 md:col-span-1' : ''}>
              <button
                type="button"
                onClick={() => onGrupo(g.id)}
                className={`group relative block w-full ${ancha(i) ? 'aspect-[2/1]' : 'aspect-[4/3]'} md:aspect-[3/4] rounded-2xl overflow-hidden bg-background-100 text-left cursor-pointer`}
              >
                <img src={g.foto} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" aria-hidden="true" />
                <span className="absolute left-3 right-3 bottom-3 md:left-4 md:bottom-4">
                  <span className="block text-base md:text-lg font-heading font-semibold text-white leading-tight">{t(`recipes.group_${g.id}`)}</span>
                  {hoy > 0 && (
                    <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] md:text-xs text-white/85">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                      {t('recipes.group_today', { count: hoy })}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Buscador delMar={delMar} onPescado={onPescado} />
      <p className="mt-6 text-center">
        <button
          type="button"
          onClick={onVerRecetario}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground-700 hover:text-foreground-950 underline underline-offset-4 decoration-background-300 cursor-pointer"
        >
          <i className="ri-book-open-line" aria-hidden="true"></i>
          {t('recipes.prefer_house', { count: RECETAS.length })}
        </button>
      </p>
    </div>
  );
}

/** «¿Ya sabes cuál?»: busca solo pescado (con sinónimos y plurales). */
function Buscador({ delMar, onPescado }: { delMar: Producto[]; onPescado: (p: Producto) => void }) {
  const { t, i18n } = useTranslation();
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);

  const sugerencias = useMemo(() => {
    const q = normalizeSearch(texto.trim());
    if (!q || GENERICOS.includes(q)) return [];
    const variantes = variantesBusqueda(texto);
    return delMar
      .map((p) => {
        const n = normalizeSearch(`${p.nombre_es} ${p.nombre_eu ?? ''}`);
        const pos = variantes.map((v) => n.indexOf(v)).filter((i) => i >= 0);
        return { p, pos: pos.length ? Math.min(...pos) : -1 };
      })
      .filter((x) => x.pos >= 0)
      .sort((a, b) => Number(b.p.disponible) - Number(a.p.disponible) || a.pos - b.pos || a.p.nombre_es.length - b.p.nombre_es.length)
      .slice(0, MAX_SUGERENCIAS)
      .map((x) => x.p);
  }, [texto, delMar]);

  const elegir = (p: Producto) => {
    setTexto('');
    setAbierto(false);
    onPescado(p);
  };

  return (
    <div className="max-w-md mx-auto mt-6 md:mt-8">
      <p className="text-center text-sm text-foreground-500 mb-2">{t('recipes.know_which')}</p>
      <div className="relative">
        <i className="ri-search-line absolute left-4 top-1/2 -translate-y-1/2 text-foreground-400 pointer-events-none" aria-hidden="true"></i>
        <input
          type="search"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
            setResaltado(0);
          }}
          onFocus={() => setAbierto(true)}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setResaltado((i) => Math.min(i + 1, sugerencias.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setResaltado((i) => Math.max(i - 1, 0));
            } else if (e.key === 'Enter' && sugerencias[resaltado]) {
              e.preventDefault();
              elegir(sugerencias[resaltado]);
            } else if (e.key === 'Escape') setAbierto(false);
          }}
          placeholder={t('recipes.cook_with_placeholder')}
          aria-label={t('recipes.cook_with_title')}
          className="w-full h-12 pl-11 pr-4 rounded-full bg-white border border-background-200 text-base text-foreground-900 placeholder:text-foreground-400 shadow-[0_8px_30px_-18px_rgba(0,0,0,0.25)] focus:outline-none focus:border-foreground-300"
        />
        {abierto && texto.trim() && (
          <ul className="absolute z-40 left-0 right-0 mt-2 py-1.5 rounded-xl bg-white border border-background-200 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)] overflow-hidden" role="listbox">
            {sugerencias.length === 0 ? (
              <li className="px-4 py-3 text-sm text-foreground-500">
                {GENERICOS.includes(normalizeSearch(texto.trim())) ? t('recipes.generic_hint') : t('recipes.no_match')}
              </li>
            ) : (
              sugerencias.map((p, i) => (
                <li key={p.id} role="option" aria-selected={i === resaltado}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => elegir(p)}
                    onMouseEnter={() => setResaltado(i)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-left cursor-pointer ${i === resaltado ? 'bg-background-100' : ''}`}
                  >
                    <span className="w-10 h-10 rounded-md overflow-hidden bg-background-100 shrink-0">
                      {p.imagen_url && <img src={p.imagen_url} alt="" className="w-full h-full object-cover" />}
                    </span>
                    <span className="flex-1 min-w-0 text-sm font-medium text-foreground-900 truncate">{pickLang(p, 'nombre', i18n.language)}</span>
                    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${p.disponible ? 'text-emerald-700' : 'text-foreground-400'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${p.disponible ? 'bg-emerald-500' : 'bg-foreground-300'}`} />
                      {p.disponible ? t('recipes.available_today') : t('recipes.not_today')}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Paso 2: las fotos del grupo, primero lo que hay hoy. Tocar = elegir. */
function PasoPescado({ lista, titulo, onPescado, onVolver }: { lista: Producto[]; titulo: string; onPescado: (p: Producto) => void; onVolver: () => void }) {
  const { t, i18n } = useTranslation();
  const [todos, setTodos] = useState(false);
  const hayMasEscritorio = lista.length > VISIBLES;
  const hayMasMovil = lista.length > VISIBLES_MOVIL;
  return (
    <div>
      <Cabecera titulo={t('recipes.step_2_title')} pista={t('recipes.step_2_hint', { grupo: titulo })} onVolver={onVolver} volver={t('recipes.back')} />
      <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 md:gap-4">
        {lista.map((p, i) => {
          const oculto = !todos && (i >= VISIBLES ? 'hidden' : i >= VISIBLES_MOVIL ? 'hidden sm:block' : '');
          return (
            <li key={p.id} className={oculto || ''}>
              <button type="button" onClick={() => onPescado(p)} className="group w-full text-left cursor-pointer">
                <span className="relative block aspect-square rounded-xl overflow-hidden bg-background-100 transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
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
                  {p.disponible && <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" title={t('recipes.available_today')} />}
                </span>
                <span className="block mt-1.5 text-[12px] md:text-[13px] font-medium leading-tight text-foreground-900 line-clamp-2">{pickLang(p, 'nombre', i18n.language)}</span>
                {!p.disponible && <span className="block text-[11px] text-foreground-400">{t('recipes.not_today')}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {(hayMasMovil || hayMasEscritorio) && (
        <div className={`text-center mt-5 ${hayMasEscritorio ? '' : 'sm:hidden'}`}>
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
      className={`group text-left p-3 sm:p-4 flex sm:flex-col gap-3 sm:gap-0 h-full rounded-2xl border transition-all cursor-pointer hover:shadow-md hover:-translate-y-0.5 ${usa.length ? 'bg-secondary-50 border-secondary-200' : 'bg-white border-background-200/80'}`}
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
