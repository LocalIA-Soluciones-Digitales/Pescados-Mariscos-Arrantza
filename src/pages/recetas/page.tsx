import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '@/components/feature/Navbar';
import Footer from '@/pages/home/components/Footer';
import ProductImagePlaceholder from '@/components/base/ProductImagePlaceholder';
import { useProductosPublicos } from '@/hooks/useProductosPublicos';
import { useCart } from '@/hooks/useCart';
import { normalizeSearch, pickLang, type Producto } from '@/types/producto';
import { esPorUnidad, formatNumKg, precioDeTexto } from '@/lib/unidadVenta';
import {
  RACIONES_BASE,
  indexarProductos,
  ordenarRecomendadas,
  resolverReceta,
  type Dificultad,
  type Etiqueta,
  type IngredienteResuelto,
  type Ocasion,
  type Receta,
  type RecetaResuelta,
} from '@/lib/recetas';
import { familiaDe, tecnicasPara, variantesBusqueda } from '@/lib/recetasIdeas';
import { RECETAS } from './recetas.data';
import { RECETAS_EU } from './recetas.eu';
import CocinaCon from './CocinaCon';
import { casaEnTexto, escalarLinea, ingredientesEnTexto, nombreDeCasa } from '@/lib/despensa';
import { esIdTecnica, recetaDeTecnica, recetaDeTecnicaEu } from './recetaDeTecnica';

type FiltroOcasion = 'todas' | Ocasion;

const OCASIONES: { key: FiltroOcasion; labelKey: string; icon: string }[] = [
  { key: 'todas', labelKey: 'recipes.filter_all', icon: 'ri-book-open-line' },
  { key: 'diario', labelKey: 'recipes.occasion_diario', icon: 'ri-sun-line' },
  { key: 'finde', labelKey: 'recipes.occasion_finde', icon: 'ri-goblet-line' },
  { key: 'fiesta', labelKey: 'recipes.occasion_fiesta', icon: 'ri-sparkling-2-line' },
];

const DIFICULTAD_KEY: Record<Dificultad, string> = {
  facil: 'recipes.difficulty_facil',
  media: 'recipes.difficulty_media',
  elaborada: 'recipes.difficulty_elaborada',
};

const ETIQUETAS: { key: Etiqueta; labelKey: string; icon: string }[] = [
  { key: 'sin_espinas', labelKey: 'recipes.tag_sin_espinas', icon: 'ri-emotion-happy-line' },
  { key: 'horno', labelKey: 'recipes.tag_horno', icon: 'ri-fire-line' },
];

const DIFICULTAD_PUNTOS: Record<Dificultad, number> = { facil: 1, media: 2, elaborada: 3 };

function formatEuros(n: number): string {
  return `${n.toFixed(2).replace('.', ',')} €`;
}

function formatMinutos(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function formatCantidadIng(i: IngredienteResuelto): string {
  return i.porUnidad ? `${i.cantidad} ud` : `${formatNumKg(i.cantidad)} kg`;
}

function tituloReceta(r: Receta, lang: string): string {
  return lang.startsWith('eu') && r.titulo_eu ? r.titulo_eu : r.titulo;
}

/** La receta con sus textos en euskera (el título va aparte, en tituloReceta,
 *  y la nota de la cesta usa siempre el título en castellano para David). */
function localizar(r: Receta, lang: string): Receta {
  const eu = lang.startsWith('eu') ? RECETAS_EU[r.id] : undefined;
  if (!eu) return r;
  return {
    ...r,
    resumen: eu.resumen,
    temporada: r.temporada ? eu.temporada ?? r.temporada : undefined,
    pescaderia: r.pescaderia.map((ing, i) => ({ ...ing, texto: eu.pescaderia[i] ?? ing.texto })),
    despensa: eu.despensa,
    pasos: eu.pasos,
    consejo: eu.consejo,
  };
}

/* ------------------------------------------------------------------ */
/*  Piezas pequeñas                                                   */
/* ------------------------------------------------------------------ */
function DificultadPuntos({ dificultad }: { dificultad: Dificultad }) {
  const n = DIFICULTAD_PUNTOS[dificultad];
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <span key={i} className={`w-1 h-1 rounded-full ${i <= n ? 'bg-foreground-600' : 'bg-foreground-200'}`} />
      ))}
    </span>
  );
}

function EstadoHoy({ disponible, className = '' }: { disponible: boolean; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-sm text-[11px] font-medium whitespace-nowrap shadow-sm ${
        disponible ? 'text-foreground-950' : 'text-foreground-500'
      } ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${disponible ? 'bg-emerald-500' : 'bg-foreground-300'}`} />
      {disponible ? t('recipes.available_today') : t('recipes.not_today')}
    </span>
  );
}

function FotoReceta({ producto, imagen, alt, className = '' }: { producto: Producto | null; imagen?: string; alt: string; className?: string }) {
  const { t } = useTranslation();
  if (imagen) {
    return (
      <img src={imagen} alt={alt} loading="lazy" className={`w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 ${className}`} />
    );
  }
  if (!producto?.imagen_url) return <ProductImagePlaceholder label={t('products.image_coming_soon')} />;
  return (
    <img
      src={producto.imagen_url}
      alt={alt}
      loading="lazy"
      className={`w-full h-full ${producto.foto_completa ? 'object-contain p-4' : 'object-cover'} transition-transform duration-700 ease-out group-hover:scale-105 ${className}`}
    />
  );
}

function MetaReceta({ r, className = '', raciones = RACIONES_BASE }: { r: Receta; className?: string; raciones?: number }) {
  const { t } = useTranslation();
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground-500 ${className}`}>
      <span className="inline-flex items-center gap-1.5">
        <i className="ri-time-line text-foreground-400" aria-hidden="true"></i>
        {formatMinutos(r.minutos)}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <DificultadPuntos dificultad={r.dificultad} />
        {t(DIFICULTAD_KEY[r.dificultad])}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i className="ri-user-line text-foreground-400" aria-hidden="true"></i>
        {t('recipes.servings_n', { n: raciones })}
      </span>
    </div>
  );
}

/** Etiquetas de la receta («Sin espinas», «Al horno») como píldoras con icono. */
function EtiquetasReceta({ r, className = '' }: { r: Receta; className?: string }) {
  const { t } = useTranslation();
  const lista = ETIQUETAS.filter((e) => r.etiquetas?.includes(e.key));
  if (!lista.length) return null;
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {lista.map((e) => (
        <span key={e.key} className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-white/90 backdrop-blur-sm text-[11px] font-medium text-foreground-800 shadow-sm">
          <i className={`${e.icon} text-accent-600`} aria-hidden="true"></i>
          {t(e.labelKey)}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tarjeta de la rejilla                                             */
/* ------------------------------------------------------------------ */
/** Ingredientes de casa que pide la receta (sin repetir), en orden. */
function casaDeReceta(r: Receta): string[] {
  return [...new Set(r.despensa.flatMap((d) => ingredientesEnTexto(d)))];
}

function nombreCasa(id: string, eu: boolean): string {
  return nombreDeCasa(id, eu).toLowerCase();
}

/** Lo de casa que aprovecha la receta (del vocabulario o escrito a mano). */
function casaQueUsa(r: Receta, casa: string[]): string[] {
  return casaEnTexto(r.despensa.join(' · '), casa);
}

function TienesFalta({ r, casa }: { r: Receta; casa: string[] }) {
  const { t, i18n } = useTranslation();
  const eu = i18n.language.startsWith('eu');
  if (!casa.length) return null;
  const pide = casaDeReceta(r);
  const tienes = casaQueUsa(r, casa);
  const faltan = pide.filter((id) => !casa.includes(id) && id !== 'aceite');
  if (!tienes.length) return null;
  const listaFaltan = faltan.slice(0, 3).map((id) => nombreCasa(id, eu)).join(', ');
  return (
    <div className="mb-3 space-y-0.5 text-[12px] leading-snug">
      <p className="text-secondary-800">
        <i className="ri-check-line mr-1 text-secondary-600" aria-hidden="true"></i>
        {t('recipes.you_have', { lista: tienes.map((id) => nombreCasa(id, eu)).join(', ') })}
      </p>
      {faltan.length > 0 ? (
        <p className="text-foreground-500">
          <i className="ri-shopping-basket-line mr-1 text-foreground-400" aria-hidden="true"></i>
          {t('recipes.you_need', { lista: listaFaltan + (faltan.length > 3 ? ' +' + (faltan.length - 3) : '') })}
        </p>
      ) : (
        <p className="text-emerald-700 font-medium">{t('recipes.you_have_all')}</p>
      )}
    </div>
  );
}

/** Tarjeta pequeña (paso 3 del asistente): foto, nombre y tiempo. */
function RecetaMini({ rr, onOpen }: { rr: RecetaResuelta; onOpen: () => void }) {
  const { i18n } = useTranslation();
  const titulo = tituloReceta(rr.receta, i18n.language);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group snap-start shrink-0 w-[62%] sm:w-[40%] md:w-auto text-left rounded-xl overflow-hidden bg-white border border-background-200/80 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-background-100">
        <FotoReceta producto={rr.productoPrincipal} imagen={rr.receta.imagen} alt={titulo} />
      </div>
      <div className="px-3 py-2.5">
        <p className="text-sm font-heading font-semibold text-foreground-950 leading-snug line-clamp-2">{titulo}</p>
        <MetaReceta r={rr.receta} className="mt-1.5" />
      </div>
    </button>
  );
}

function RecetaCard({ rr, onOpen, casa }: { rr: RecetaResuelta; onOpen: () => void; casa: string[] }) {
  const { t, i18n } = useTranslation();
  const titulo = tituloReceta(rr.receta, i18n.language);
  const porRacion = rr.disponibleHoy && rr.importeTotal > 0 ? rr.importeTotal / RACIONES_BASE : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group text-left flex flex-col rounded-lg overflow-hidden bg-background-50 border border-background-200/70 transition-all duration-500 ease-out hover:-translate-y-1 hover:border-background-300/80 hover:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.18)] cursor-pointer"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-background-100">
        <FotoReceta producto={rr.productoPrincipal} imagen={rr.receta.imagen} alt={titulo} className={rr.disponibleHoy ? '' : 'grayscale-[35%]'} />
        <div className="absolute top-3 left-3">
          <EstadoHoy disponible={rr.disponibleHoy} />
        </div>
        <EtiquetasReceta r={rr.receta} className="absolute bottom-3 left-3 right-3" />
      </div>
      <div className="flex-1 flex flex-col px-4 pt-4 pb-4">
        <h3 className="text-base md:text-lg font-heading font-semibold text-foreground-950 leading-tight mb-1.5">{titulo}</h3>
        <p className="text-[13px] text-foreground-500 leading-relaxed line-clamp-2 mb-3">{rr.receta.resumen}</p>
        <TienesFalta r={rr.receta} casa={casa} />
        <MetaReceta r={rr.receta} className="mt-auto" />
        <div className="mt-3 pt-3 border-t border-background-200/70 flex items-center justify-between gap-2 text-xs">
          <span className="text-foreground-400 truncate">
            {rr.productoPrincipal ? pickLang(rr.productoPrincipal, 'nombre', i18n.language) : rr.receta.pescaderia[0]?.texto}
          </span>
          {porRacion !== null ? (
            <span className="text-foreground-700 font-medium whitespace-nowrap">
              ≈ {formatEuros(porRacion)} <span className="text-foreground-400 font-normal">{t('recipes.per_serving')}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-foreground-700 font-medium whitespace-nowrap group-hover:gap-1.5 transition-all">
              {t('recipes.see_recipe')} <i className="ri-arrow-right-line" aria-hidden="true"></i>
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Receta destacada (la recomendación del día)                       */
/* ------------------------------------------------------------------ */
function RecetaDestacada({ rr, onOpen }: { rr: RecetaResuelta; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const titulo = tituloReceta(rr.receta, i18n.language);
  const principales = rr.ingredientes.filter((i) => i.producto);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group w-full text-left grid md:grid-cols-[1.1fr_1fr] rounded-xl overflow-hidden bg-background-50 border border-background-200/70 transition-all duration-500 hover:border-background-300/80 hover:shadow-[0_16px_40px_-20px_rgba(0,0,0,0.2)] cursor-pointer"
    >
      <div className="relative aspect-[16/10] md:aspect-auto md:min-h-[340px] overflow-hidden bg-background-100">
        <FotoReceta producto={rr.productoPrincipal} imagen={rr.receta.imagen} alt={titulo} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent md:hidden" />
      </div>
      <div className="flex flex-col justify-center p-6 md:p-10">
        <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-accent-600 font-medium mb-3">
          <i className="ri-award-line" aria-hidden="true"></i>
          {t('recipes.featured_label')}
        </span>
        <h2 className="text-2xl md:text-3xl lg:text-4xl font-heading font-semibold text-foreground-950 leading-[1.15] mb-3">{titulo}</h2>
        <p className="hidden md:block text-sm md:text-base text-foreground-500 leading-relaxed mb-5">{rr.receta.resumen}</p>
        <MetaReceta r={rr.receta} className="mb-3" />
        <EtiquetasReceta r={rr.receta} className="mb-6" />
        <div className="flex flex-wrap gap-2 mb-7">
          {principales.map((i) => (
            <span key={i.ingrediente.texto} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-background-100 text-xs text-foreground-700">
              <span className={`w-1.5 h-1.5 rounded-full ${i.disponible ? 'bg-emerald-500' : 'bg-foreground-300'}`} />
              {pickLang(i.producto as Producto, 'nombre', i18n.language)}
            </span>
          ))}
        </div>
        <span className="inline-flex items-center self-start gap-2 h-11 px-6 rounded-full bg-primary-500 text-background-50 text-sm font-medium group-hover:bg-primary-600 transition-colors">
          {t('recipes.see_recipe')}
          <i className="ri-arrow-right-line transition-transform group-hover:translate-x-0.5" aria-hidden="true"></i>
        </span>
      </div>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Ficha de la receta                                                */
/* ------------------------------------------------------------------ */
function RecetaDetalle({
  receta,
  porNombre,
  casa,
  adaptadaA,
  adaptadaDe,
  onClose,
}: {
  receta: Receta;
  porNombre: Map<string, Producto>;
  casa: string[];
  /** Receta de la casa abierta desde otro pescado («Al horno» de la corvina). */
  adaptadaA?: Producto | null;
  /** Título de la receta de la casa de la que sale («Lubina a la sal»). */
  adaptadaDe?: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [raciones, setRaciones] = useState(RACIONES_BASE);
  const [anadido, setAnadido] = useState(false);
  const [hechos, setHechos] = useState<Set<number>>(() => new Set());
  const { setCantidad, setPreparation, setItemNote, getItem, totalProducts } = useCart();

  const rr = useMemo(() => resolverReceta(receta, porNombre, raciones), [receta, porNombre, raciones]);
  const titulo = tituloReceta(receta, i18n.language);
  const enCesta = rr.ingredientes.filter((i) => i.producto && i.disponible);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  useEffect(() => setAnadido(false), [raciones]);

  // Se suma a lo que ya hubiera en la cesta (no lo pisa), y la nota se añade.
  const anadirACesta = () => {
    for (const i of enCesta) {
      const p = i.producto as Producto;
      const previo = getItem(p.id);
      const nota = `${t('recipes.cart_note')}: ${receta.titulo}`;
      setCantidad(p.id, (previo?.kg ?? 0) + i.cantidad);
      if (i.ingrediente.preparacion && (!previo || previo.preparation === 'whole')) setPreparation(p.id, i.ingrediente.preparacion);
      if (!previo?.note) setItemNote(p.id, nota);
      else if (!previo.note.includes(nota)) setItemNote(p.id, `${previo.note} · ${nota}`);
    }
    setAnadido(true);
  };

  const togglePaso = (n: number) =>
    setHechos((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-foreground-950/50 backdrop-blur-[2px] animate-fade-in" onClick={onClose} />
      <div className="relative w-full md:max-w-4xl max-h-[94dvh] md:max-h-[90vh] overflow-y-auto overscroll-contain bg-background-50 rounded-t-2xl md:rounded-2xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35)] animate-fade-up">
        {/* Cabecera con foto */}
        <div className="relative h-48 md:h-64 bg-background-100 overflow-hidden">
          <FotoReceta producto={rr.productoPrincipal} imagen={rr.receta.imagen} alt={titulo} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center rounded-full bg-white/90 text-foreground-900 hover:bg-white shadow-sm cursor-pointer"
          >
            <i className="ri-close-line text-xl"></i>
          </button>
          <div className="absolute left-5 right-5 bottom-4 md:left-8 md:bottom-6">
            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              <EstadoHoy disponible={rr.disponibleHoy} />
              <EtiquetasReceta r={receta} />
            </div>
            <h2 className="text-2xl md:text-4xl font-heading font-semibold text-white leading-tight [text-shadow:0_1px_8px_rgba(0,0,0,0.4)]">
              {titulo}
            </h2>
          </div>
        </div>

        <div className="px-5 md:px-8 pt-5 pb-28 md:pb-8">
          {adaptadaA && (
            <p className="mb-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary-50 text-xs font-medium text-secondary-800">
              <i className="ri-swap-line" aria-hidden="true"></i>
              {t('recipes.adapted_to', { receta: adaptadaDe ?? '', nombre: pickLang(adaptadaA, 'nombre', i18n.language) })}
            </p>
          )}
          <p className="hidden md:block text-sm md:text-base text-foreground-500 leading-relaxed mb-4 max-w-2xl">{receta.resumen}</p>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-background-200/70">
            <MetaReceta r={receta} raciones={raciones} />
            {/* Raciones */}
            <div className="inline-flex items-center gap-3">
              <span className="text-xs text-foreground-500">{t('recipes.servings')}</span>
              <div className="inline-flex items-center rounded-full border border-background-200">
                <button
                  type="button"
                  onClick={() => setRaciones((r) => Math.max(1, r - 1))}
                  disabled={raciones <= 1}
                  aria-label={t('recipes.less_serving')}
                  className="w-9 h-9 flex items-center justify-center text-foreground-600 hover:text-foreground-950 disabled:opacity-30 cursor-pointer"
                >
                  <i className="ri-subtract-line"></i>
                </button>
                <span className="w-6 text-center text-sm font-semibold text-foreground-950 tabular-nums">{raciones}</span>
                <button
                  type="button"
                  onClick={() => setRaciones((r) => Math.min(12, r + 1))}
                  disabled={raciones >= 12}
                  aria-label={t('recipes.more_serving')}
                  className="w-9 h-9 flex items-center justify-center text-foreground-600 hover:text-foreground-950 disabled:opacity-30 cursor-pointer"
                >
                  <i className="ri-add-line"></i>
                </button>
              </div>
            </div>
          </div>

          {receta.temporada && !rr.disponibleHoy && (
            <div className="mt-5 flex items-start gap-2.5 px-4 py-3 rounded-lg bg-secondary-50 text-sm text-secondary-800">
              <i className="ri-calendar-event-line mt-0.5" aria-hidden="true"></i>
              {receta.temporada}
            </div>
          )}

          <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-8 md:gap-10 mt-6">
            {/* Ingredientes */}
            <div>
              <h3 className="section-label !mb-3">{t('recipes.from_shop')}</h3>
              <ul className="divide-y divide-background-200/70 border-y border-background-200/70 mb-6">
                {rr.ingredientes.map((i) => (
                  <li key={i.ingrediente.texto} className="flex items-center gap-3 py-3">
                    <div className="w-11 h-11 shrink-0 rounded-md overflow-hidden bg-background-100">
                      {i.producto?.imagen_url ? (
                        <img src={i.producto.imagen_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-foreground-300">
                          <i className="ri-restaurant-line"></i>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground-900 leading-snug">{i.ingrediente.texto}</p>
                      <p className="text-xs text-foreground-400 leading-snug mt-0.5 flex items-center gap-1.5 flex-wrap">
                        {i.producto ? (
                          <>
                            <span className={`w-1.5 h-1.5 rounded-full ${i.disponible ? 'bg-emerald-500' : 'bg-foreground-300'}`} />
                            <span>{pickLang(i.producto, 'nombre', i18n.language)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{i.disponible ? i.producto.precio : t('recipes.not_today')}</span>
                          </>
                        ) : (
                          <span>{t('recipes.ask_in_shop')}</span>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-foreground-950 tabular-nums">≈ {formatCantidadIng(i)}</p>
                      {i.ingrediente.principal && !i.porUnidad && (
                        <p className="text-[11px] text-foreground-500 tabular-nums whitespace-nowrap">
                          {t('recipes.per_person', { g: Math.round((i.cantidad * 1000) / raciones / 10) * 10 })}
                        </p>
                      )}
                      {i.disponible && i.importe !== null && (
                        <p className="text-xs text-foreground-400 tabular-nums">{formatEuros(i.importe)}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              <h3 className="section-label !mb-3">{t('recipes.pantry')}</h3>
              <ul className="space-y-2 mb-6">
                {receta.despensa.map((d) => {
                  const tengo = casaEnTexto(d, casa).length > 0;
                  return (
                    <li key={d} className={`flex items-start gap-2.5 text-sm leading-snug ${tengo ? 'text-secondary-800' : 'text-foreground-600'}`}>
                      {tengo ? (
                        <i className="ri-check-line text-secondary-600 -ml-0.5 shrink-0" aria-hidden="true"></i>
                      ) : (
                        <span className="w-1 h-1 rounded-full bg-foreground-300 mt-2 shrink-0" />
                      )}
                      {escalarLinea(d, raciones, RACIONES_BASE, !i18n.language.startsWith('eu'))}
                    </li>
                  );
                })}
              </ul>

              {/* Comprar: escritorio */}
              <div className="hidden md:block">
                <CompraRecetaBoton
                  enCesta={enCesta.length}
                  importe={rr.importeTotal}
                  anadido={anadido}
                  totalCesta={totalProducts}
                  onAnadir={anadirACesta}
                />
              </div>
            </div>

            {/* Elaboración */}
            <div>
              <h3 className="section-label !mb-3">{t('recipes.steps')}</h3>
              {raciones !== RACIONES_BASE && (
                <p className="-mt-1 mb-3 text-xs text-foreground-400">
                  <i className="ri-information-line mr-1" aria-hidden="true"></i>
                  {t('recipes.steps_for_4')}
                </p>
              )}
              <ol className="space-y-1">
                {receta.pasos.map((paso, n) => {
                  const hecho = hechos.has(n);
                  return (
                    <li key={n}>
                      <button
                        type="button"
                        onClick={() => togglePaso(n)}
                        className="w-full text-left flex gap-4 py-3 rounded-lg -mx-2 px-2 hover:bg-background-100/70 transition-colors cursor-pointer"
                      >
                        <span
                          className={`w-7 h-7 shrink-0 flex items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                            hecho ? 'bg-emerald-500 text-white' : 'bg-primary-500 text-background-50'
                          }`}
                        >
                          {hecho ? <i className="ri-check-line"></i> : n + 1}
                        </span>
                        <span className={`text-sm md:text-[15px] leading-relaxed pt-0.5 transition-colors ${hecho ? 'text-foreground-300 line-through' : 'text-foreground-700'}`}>
                          {paso}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>

              <div className="mt-6 flex gap-3 p-4 md:p-5 rounded-xl bg-accent-50 border border-accent-100">
                <img src="/logo-128.png" alt="" className="w-9 h-9 rounded-full shrink-0 object-cover" />
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-accent-600 font-medium mb-1">{t('recipes.tip_label')}</p>
                  <p className="text-sm text-accent-900 leading-relaxed">{receta.consejo}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Comprar: móvil, fijo abajo */}
        <div className="md:hidden sticky bottom-0 left-0 right-0 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-background-50/95 backdrop-blur-md border-t border-background-200/70">
          <CompraRecetaBoton
            enCesta={enCesta.length}
            importe={rr.importeTotal}
            anadido={anadido}
            totalCesta={totalProducts}
            onAnadir={anadirACesta}
          />
        </div>
      </div>
    </div>
  );
}

function CompraRecetaBoton({
  enCesta,
  importe,
  anadido,
  totalCesta,
  onAnadir,
}: {
  enCesta: number;
  importe: number;
  anadido: boolean;
  totalCesta: number;
  onAnadir: () => void;
}) {
  const { t } = useTranslation();
  if (enCesta === 0) {
    return (
      <p className="text-xs text-foreground-500 leading-relaxed">
        <i className="ri-information-line mr-1" aria-hidden="true"></i>
        {t('recipes.none_today')}
      </p>
    );
  }
  if (anadido) {
    return (
      <div className="flex items-center gap-2">
        <span className="flex-1 inline-flex items-center gap-2 h-12 px-4 rounded-full bg-emerald-50 text-emerald-700 text-sm font-medium">
          <i className="ri-check-line" aria-hidden="true"></i>
          {t('recipes.added')}
        </span>
        <Link
          to="/productos?cesta=1"
          className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-full bg-primary-500 text-background-50 text-sm font-medium hover:bg-primary-600 transition-colors whitespace-nowrap"
        >
          <i className="ri-shopping-cart-line" aria-hidden="true"></i>
          {t('recipes.go_to_cart')} ({totalCesta})
        </Link>
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        onClick={onAnadir}
        className="w-full inline-flex items-center justify-between gap-3 h-12 pl-5 pr-2 rounded-full bg-primary-500 text-background-50 text-sm font-medium hover:bg-primary-600 active:scale-[0.99] transition-all cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 min-w-0 text-left leading-tight text-[13px] sm:text-sm">
          <i className="ri-shopping-basket-line text-base" aria-hidden="true"></i>
          {t('recipes.add_to_cart', { count: enCesta })}
        </span>
        <span className="shrink-0 h-8 px-3 inline-flex items-center rounded-full bg-white/15 tabular-nums whitespace-nowrap">≈ {formatEuros(importe)}</span>
      </button>
      <p className="mt-2 text-[11px] text-foreground-400 text-center">{t('recipes.weight_note')}</p>
    </div>
  );
}

/** La receta de la casa con otro pescado como ingrediente principal
 *  («Besugo al horno» hecha con corvina): mismo peso si los dos se venden al
 *  kilo; si no, una pieza por persona (o una sola si la pieza es cara). */
function adaptarReceta(r: Receta, p: Producto, porNombre: Map<string, Producto>): Receta {
  // El título, con tu pescado y la técnica que la enlaza («Besugo a la sal»).
  const fam = familiaDe(p.nombre_es);
  const tec = fam ? tecnicasPara(fam, p.nombre_es).find((x) => x.receta === r.id) : undefined;
  const minus = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  const titulos = tec
    ? { titulo: `${p.nombre_es} ${minus(tec.nombre)}`, titulo_eu: `${pickLang(p, 'nombre', 'eu')}, ${minus(tec.nombre_eu)}` }
    : {};
  const i = r.pescaderia.findIndex((x) => x.principal);
  if (i < 0) return r;
  const ing = r.pescaderia[i];
  if (ing.alternativas.some((a) => normalizeSearch(a.nombre) === normalizeSearch(p.nombre_es))) return r;
  const base = ing.alternativas[0];
  const baseProducto = base ? porNombre.get(normalizeSearch(base.nombre).replace(/\s+/g, ' ').trim()) : undefined;
  const pUd = esPorUnidad(p.precio);
  const baseUd = baseProducto ? esPorUnidad(baseProducto.precio) : false;
  const cantidad = pUd === baseUd && base ? base.cantidad : pUd ? (precioDeTexto(p.precio) >= 25 ? 1 : RACIONES_BASE) : 1;
  const pescaderia = r.pescaderia.map((x, n) =>
    n === i ? { ...x, texto: p.nombre_es, alternativas: [{ nombre: p.nombre_es, cantidad }] } : x,
  );
  return { ...r, ...titulos, pescaderia };
}

/* ------------------------------------------------------------------ */
/*  Página                                                            */
/* ------------------------------------------------------------------ */
/** «¿Tienes otra receta en mente?»: se escribe aquí y se manda a la tienda
 *  por WhatsApp con el mensaje ya preparado. */
const TIENDA_WA = '34619609888';
function PreguntaReceta() {
  const { t } = useTranslation();
  const [texto, setTexto] = useState('');
  const href = `https://api.whatsapp.com/send?phone=${TIENDA_WA}&text=${encodeURIComponent(t('recipes.ask_message', { texto: texto.trim() }))}`;
  return (
    <div className="mt-12 md:mt-20 rounded-2xl bg-primary-500 text-background-50 px-5 py-8 md:px-12 md:py-12 grid md:grid-cols-[1fr_1.1fr] gap-6 md:gap-10 md:items-center">
      <div>
        <h2 className="text-2xl md:text-3xl font-heading font-semibold leading-tight mb-2">{t('recipes.cta_title')}</h2>
        <p className="text-sm md:text-base text-background-50/70 leading-relaxed">{t('recipes.cta_text')}</p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim()) window.open(href, '_blank', 'noopener');
        }}
      >
        <label htmlFor="pregunta-receta" className="sr-only">{t('recipes.ask_label')}</label>
        <textarea
          id="pregunta-receta"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          placeholder={t('recipes.ask_placeholder')}
          className="w-full rounded-xl bg-white text-foreground-900 placeholder:text-foreground-400 text-base px-4 py-3 resize-none focus:outline-none focus:ring-2 focus:ring-accent-400"
        />
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <button
            type="submit"
            disabled={!texto.trim()}
            className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-[#25D366] text-white text-sm font-semibold hover:brightness-95 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <i className="ri-whatsapp-line text-lg" aria-hidden="true"></i>
            {t('recipes.ask_button')}
          </button>
          <Link to="/productos" className="inline-flex items-center justify-center gap-1.5 text-sm text-background-50/80 hover:text-white underline underline-offset-4">
            {t('recipes.cta_button')}
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function RecetasPage() {
  const { t, i18n } = useTranslation();
  const { productos, loading } = useProductosPublicos();
  const [searchParams, setSearchParams] = useSearchParams();
  const [ocasion, setOcasion] = useState<FiltroOcasion>('todas');
  const [soloHoy, setSoloHoy] = useState(false);
  const [rapidas, setRapidas] = useState(false);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
  // Desde la ficha de la tienda («Cómo cocinarlo») llega ?pescado=<id>.
  const [seleccion, setSeleccion] = useState<string[]>(() => {
    const p = searchParams.get('pescado');
    return p ? [p] : [];
  });
  const [casa, setCasa] = useState<string[]>([]);
  // Dos formas de entrar, siempre a la vista: por pescado o el recetario.
  const [vista, setVistaEstado] = useState<'pescado' | 'recetario'>(() => (searchParams.get('ver') === 'recetario' ? 'recetario' : 'pescado'));
  const entradas = useRef<HTMLDivElement>(null);
  const inicio = useRef<HTMLDivElement>(null);
  // Al bajar y perder de vista las tarjetas, aparece una barra fina arriba.
  const [barra, setBarra] = useState(false);
  useEffect(() => {
    const el = entradas.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setBarra(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-80px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const setVista = (v: 'pescado' | 'recetario') => {
    setVistaEstado(v);
    setSearchParams(
      (prev) => {
        if (v === 'recetario') prev.set('ver', 'recetario');
        else prev.delete('ver');
        return prev;
      },
      { replace: true },
    );
    // Si ya se ha bajado, lo nuevo empieza arriba (bajo la barra fina).
    const el = inicio.current;
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - (window.innerWidth >= 768 ? 80 : 64) - 56;
      if (window.scrollY > y) window.scrollTo({ top: Math.max(y, 0), behavior: 'auto' });
    }
  };
  const [busqueda, setBusqueda] = useState('');

  const recetas = useMemo(() => RECETAS.map((r) => localizar(r, i18n.language)), [i18n.language]);
  const porNombre = useMemo(() => indexarProductos(productos), [productos]);
  const resueltas = useMemo(
    () => ordenarRecomendadas(recetas.map((r) => resolverReceta(r, porNombre))),
    [recetas, porNombre],
  );

  // Con pescado elegido, las recetas de la casa que lo llevan van primero
  // (no filtran: las formas de cocinar ese pescado ya salen arriba, en
  // «Cómo cocinarlo», y abajo queda el recetario entero).
  const elegidos = useMemo(() => productos.filter((p) => seleccion.includes(p.id)), [productos, seleccion]);
  const porPescado = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const rr of resueltas) {
      const nombres = new Set(rr.receta.pescaderia.flatMap((i) => i.alternativas.map((a) => normalizeSearch(a.nombre))));
      mapa.set(rr.receta.id, elegidos.filter((p) => nombres.has(normalizeSearch(p.nombre_es))).length * 10);
    }
    return mapa;
  }, [elegidos, resueltas]);

  // Solo ordena (no filtra): el pescado elegido pesa más que lo de casa.
  const afinidad = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const rr of resueltas) {
      const extra = casa.length ? casaQueUsa(rr.receta, casa).length * 2 : 0;
      mapa.set(rr.receta.id, (porPescado.get(rr.receta.id) ?? 0) + extra);
    }
    return mapa;
  }, [porPescado, casa, resueltas]);

  const filtradas = useMemo(() => {
    const variantes = variantesBusqueda(busqueda);
    return resueltas.filter((rr) => {
      const r = rr.receta;
      if (ocasion !== 'todas' && !r.ocasiones.includes(ocasion)) return false;
      if (soloHoy && !rr.disponibleHoy) return false;
      if (rapidas && r.minutos > 30) return false;
      if (etiquetas.some((e) => !r.etiquetas?.includes(e))) return false;
      if (variantes.length) {
        const texto = normalizeSearch(
          [r.titulo, r.titulo_eu, r.resumen, ...r.pescaderia.map((p) => p.texto), ...rr.ingredientes.map((i) => i.producto?.nombre_es ?? '')].join(' '),
        );
        if (!variantes.some((v) => texto.includes(v))) return false;
      }
      return true;
    }).sort((a, b) => (afinidad.get(b.receta.id) ?? 0) - (afinidad.get(a.receta.id) ?? 0));
  }, [resueltas, ocasion, soloHoy, rapidas, etiquetas, afinidad, busqueda]);

  const masFiltros = soloHoy || rapidas || etiquetas.length > 0 || busqueda.trim() !== '';
  const hayFiltros = ocasion !== 'todas' || masFiltros;
  const [verFiltros, setVerFiltros] = useState(false);
  const destacada = !hayFiltros ? filtradas.find((rr) => rr.disponibleHoy) ?? null : null;
  const rejilla = destacada ? filtradas.filter((rr) => rr !== destacada) : filtradas;
  const disponiblesHoy = resueltas.filter((rr) => rr.disponibleHoy).length;
  // Paso 3 del asistente: las recetas de la casa que llevan el pescado elegido.
  const opcionesVista = [
    { id: 'pescado', icon: 'ri-search-eye-line', titulo: t('recipes.tab_fish'), texto: t('recipes.tab_fish_desc') },
    { id: 'recetario', icon: 'ri-book-open-line', titulo: t('recipes.tab_house'), texto: t('recipes.tab_house_desc', { count: recetas.length }) },
  ] as const;
  const relacionadas = elegidos.length ? resueltas.filter((rr) => porPescado.get(rr.receta.id)) : [];

  const llegaConPescado = useRef(searchParams.get('pescado'));
  useEffect(() => {
    const id = llegaConPescado.current;
    if (!id || loading) return;
    llegaConPescado.current = null;
    setSearchParams(
      (prev) => {
        prev.delete('pescado');
        return prev;
      },
      { replace: true },
    );
    window.setTimeout(() => document.getElementById('asistente')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
  }, [loading, setSearchParams]);

  const idAbierta = searchParams.get('receta');
  const idCon = searchParams.get('con');
  const adaptadaA = useMemo(() => (idCon ? productos.find((p) => p.id === idCon) ?? null : null), [idCon, productos]);
  const abierta = useMemo(() => {
    const curada = recetas.find((r) => r.id === idAbierta);
    if (curada) return adaptadaA ? adaptarReceta(curada, adaptadaA, porNombre) : curada;
    if (!esIdTecnica(idAbierta)) return null;
    const r = recetaDeTecnica(idAbierta, productos);
    return r && i18n.language.startsWith('eu') ? recetaDeTecnicaEu(r) : r;
  }, [recetas, idAbierta, adaptadaA, porNombre, productos, i18n.language]);

  // Abierta desde la página, cerrar = volver atrás (así el botón «atrás» del
  // móvil no la reabre); si se llegó por enlace, se quita de la URL.
  const navigate = useNavigate();
  const abiertaAqui = useRef(false);
  const abrir = (id: string, con?: string) => {
    abiertaAqui.current = true;
    setSearchParams((prev) => {
      prev.set('receta', id);
      if (con) prev.set('con', con);
      else prev.delete('con');
      return prev;
    });
  };
  const cerrar = () => {
    if (abiertaAqui.current) {
      abiertaAqui.current = false;
      navigate(-1);
      return;
    }
    setSearchParams(
      (prev) => {
        prev.delete('receta');
        prev.delete('con');
        return prev;
      },
      { replace: true },
    );
  };

  const limpiar = () => {
    setOcasion('todas');
    setSoloHoy(false);
    setRapidas(false);
    setEtiquetas([]);
    setBusqueda('');
  };

  return (
    <>
      <Navbar />
      <main id="main-content">
        {/* Cabecera: título y las dos formas de entrar */}
        <section className="relative pt-20 md:pt-28 pb-2 bg-background-50 overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-64 bg-gradient-to-b from-background-100/60 to-transparent pointer-events-none" />
          <div className="relative container-wide px-4 md:px-6 lg:px-12">
            <div className="max-w-3xl mx-auto text-center">
              <h1 className="text-[28px] md:text-4xl font-heading font-semibold text-foreground-950 leading-[1.15] animate-fade-up-1 opacity-0">
                {t('recipes.title')}
              </h1>
              {!loading && (
                <p className="mt-2 inline-flex items-center gap-2 text-xs text-foreground-500 animate-fade-up-2 opacity-0">
                  <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {t('recipes.today_count', { n: disponiblesHoy, total: recetas.length })}
                </p>
              )}
            </div>
            <div ref={entradas} role="tablist" aria-label={t('recipes.tabs_label')} className="mt-5 md:mt-6 grid grid-cols-2 gap-2.5 md:gap-4 max-w-3xl mx-auto animate-fade-up-3 opacity-0">
              {opcionesVista.map((o) => {
                const activa = vista === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="tab"
                    aria-selected={activa}
                    onClick={() => setVista(o.id)}
                    className={`group relative flex flex-col md:flex-row md:items-center gap-2.5 md:gap-4 p-3.5 md:p-5 rounded-2xl border text-left transition-all cursor-pointer focus:outline-none ${
                      activa
                        ? 'bg-primary-500 border-primary-500 text-background-50 shadow-[0_14px_32px_-18px_rgba(15,35,50,0.6)]'
                        : 'bg-white border-background-200 text-foreground-900 hover:border-foreground-300 hover:shadow-md'
                    }`}
                  >
                    <span className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center text-xl md:text-2xl ${activa ? 'bg-white/10 text-background-50' : 'bg-background-100 text-accent-600'}`}>
                      <i className={o.icon} aria-hidden="true"></i>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] md:text-lg font-heading font-semibold leading-tight">{o.titulo}</span>
                      <span className={`block mt-0.5 text-xs md:text-sm leading-snug ${activa ? 'text-background-50/70' : 'text-foreground-500'}`}>{o.texto}</span>
                    </span>
                    <i
                      className={`hidden md:block text-xl ${activa ? 'ri-checkbox-circle-fill text-background-50' : 'ri-arrow-right-line text-foreground-300 group-hover:text-foreground-600 group-hover:translate-x-0.5 transition-transform'}`}
                      aria-hidden="true"
                    ></i>
                  </button>
                );
              })}
            </div>
          </div>
          <div ref={inicio} />
        </section>

        {/* Barra fina al bajar: cambiar de forma sin volver arriba */}
        <div
          className={`fixed left-0 right-0 top-16 md:top-20 z-30 bg-background-50/95 backdrop-blur-md border-b border-background-200/70 transition-all duration-300 ${
            barra ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0 pointer-events-none'
          }`}
          aria-hidden={!barra}
        >
          <div className="container-wide px-4 md:px-6 lg:px-12 py-2">
            <div className="grid grid-cols-2 gap-1 max-w-md mx-auto p-1 rounded-full bg-background-100">
              {opcionesVista.map((o) => {
                const activa = vista === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    tabIndex={barra ? 0 : -1}
                    onClick={() => setVista(o.id)}
                    className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full text-sm font-medium transition-all cursor-pointer whitespace-nowrap focus:outline-none ${
                      activa ? 'bg-primary-500 text-background-50' : 'text-foreground-600 hover:text-foreground-950'
                    }`}
                  >
                    <i className={o.icon} aria-hidden="true"></i>
                    {o.titulo}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {vista === 'pescado' && (
          <CocinaCon
            productos={productos}
            seleccion={seleccion}
            casa={casa}
            onChange={setSeleccion}
            onChangeCasa={setCasa}
            onAbrirReceta={abrir}
            relacionadas={
              relacionadas.length > 0 && (
                <div className="mt-8">
                  <h3 className="text-lg md:text-xl font-heading font-semibold text-foreground-950 mb-3">
                    {t('recipes.related_title', { nombre: elegidos.map((p) => pickLang(p, 'nombre', i18n.language)).join(', ') })}
                  </h3>
                  <div className="flex gap-3 overflow-x-auto scrollbar-hide snap-x -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-4 md:gap-4">
                    {relacionadas.map((rr) => (
                      <RecetaMini key={rr.receta.id} rr={rr} onOpen={() => abrir(rr.receta.id)} />
                    ))}
                  </div>
                </div>
              )
            }
          />
        )}

        {/* Recetas de la casa */}
        {vista === 'recetario' && (
        <section className="bg-background-50">
          <div className="container-wide px-4 md:px-6 lg:px-12 pt-6 md:pt-10">
            <h2 className="sr-only">{t('recipes.house_title')}</h2>
            {(hayFiltros || (elegidos.length > 0 && filtradas.some((rr) => porPescado.get(rr.receta.id)))) && (
            <div className="flex items-center justify-between gap-4 mb-3">
              <p className="text-sm text-foreground-500">
                {t('recipes.count', { count: filtradas.length })}
                {elegidos.length > 0 && filtradas.some((rr) => porPescado.get(rr.receta.id)) && (
                  <> · {t('recipes.house_first_with', { lista: elegidos.map((p) => pickLang(p, 'nombre', i18n.language)).join(', ') })}</>
                )}
              </p>
              {hayFiltros && (
                <button type="button" onClick={limpiar} className="shrink-0 text-xs font-medium text-foreground-600 hover:text-foreground-950 cursor-pointer">
                  <i className="ri-close-line mr-0.5" aria-hidden="true"></i>
                  {t('recipes.clear_filters')}
                </button>
              )}
            </div>
            )}

            {/* Filtros: la ocasión a la vista; lo demás, en «Filtrar» */}
            <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 md:mx-0 md:px-0 mb-3">
              <button
                type="button"
                onClick={() => setVerFiltros((v) => !v)}
                aria-expanded={verFiltros}
                className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  verFiltros || masFiltros ? 'border-primary-500 text-primary-600' : 'border-background-200 text-foreground-600 hover:text-foreground-950'
                }`}
              >
                <i className="ri-equalizer-line" aria-hidden="true"></i>
                {t('recipes.more_filters')}
                {masFiltros && <span className="w-1.5 h-1.5 rounded-full bg-accent-500" aria-hidden="true" />}
              </button>
              {OCASIONES.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => setOcasion(o.key)}
                  aria-pressed={ocasion === o.key}
                  className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    ocasion === o.key ? 'bg-primary-500 text-background-50' : 'bg-background-100 text-foreground-600 hover:text-foreground-950'
                  }`}
                >
                  <i className={o.icon} aria-hidden="true"></i>
                  {t(o.labelKey)}
                </button>
              ))}
            </div>
            {verFiltros && (
              <div className="flex flex-wrap items-center gap-2 mb-3 p-3 rounded-2xl bg-background-100/60 animate-fade-up">
                <button
                  type="button"
                  onClick={() => setSoloHoy((v) => !v)}
                  aria-pressed={soloHoy}
                  className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    soloHoy ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-background-200 bg-white text-foreground-600 hover:text-foreground-950'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {t('recipes.only_today')}
                </button>
                <button
                  type="button"
                  onClick={() => setRapidas((v) => !v)}
                  aria-pressed={rapidas}
                  className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    rapidas ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-background-200 bg-white text-foreground-600 hover:text-foreground-950'
                  }`}
                >
                  <i className="ri-timer-flash-line" aria-hidden="true"></i>
                  {t('recipes.quick')}
                </button>
                {ETIQUETAS.map((e) => {
                  const activa = etiquetas.includes(e.key);
                  return (
                    <button
                      key={e.key}
                      type="button"
                      onClick={() => setEtiquetas((prev) => (activa ? prev.filter((x) => x !== e.key) : [...prev, e.key]))}
                      aria-pressed={activa}
                      className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        activa ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-background-200 bg-white text-foreground-600 hover:text-foreground-950'
                      }`}
                    >
                      <i className={e.icon} aria-hidden="true"></i>
                      {t(e.labelKey)}
                    </button>
                  );
                })}
                <div className="relative w-full sm:w-64 sm:ml-auto">
                  <i className="ri-search-line absolute left-3.5 top-1/2 -translate-y-1/2 text-foreground-400 text-sm pointer-events-none" aria-hidden="true"></i>
                  <input
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder={t('recipes.search_placeholder')}
                    className="w-full h-9 pl-9 pr-3 rounded-full bg-white border border-background-200 text-base md:text-sm text-foreground-900 placeholder:text-foreground-400 focus:outline-none focus:border-foreground-300"
                  />
                </div>
              </div>
            )}

            <div className="mt-6">
              {loading ? (
                <div className="text-center py-20 text-sm text-foreground-400">{t('products.loading')}</div>
              ) : filtradas.length === 0 ? (
                <div className="text-center py-20">
                  <i className="ri-restaurant-line text-3xl text-foreground-300" aria-hidden="true"></i>
                  <p className="mt-3 text-sm text-foreground-500">{t('recipes.empty')}</p>
                  <button type="button" onClick={limpiar} className="mt-4 text-sm font-medium text-foreground-900 underline underline-offset-4 cursor-pointer">
                    {t('recipes.clear_filters')}
                  </button>
                </div>
              ) : (
                <>
                  {destacada && (
                    <div className="mb-8 md:mb-12">
                      <RecetaDestacada rr={destacada} onOpen={() => abrir(destacada.receta.id)} />
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 md:gap-6">
                    {rejilla.map((rr) => (
                      <RecetaCard key={rr.receta.id} rr={rr} casa={casa} onOpen={() => abrir(rr.receta.id)} />
                    ))}
                  </div>
                </>
              )}
            </div>

          </div>
        </section>
        )}

        {/* ¿Otra receta? Se pregunta a la tienda por WhatsApp */}
        <section className="bg-background-50">
          <div className="container-wide px-4 md:px-6 lg:px-12 pb-16 md:pb-24">
            <PreguntaReceta />
          </div>
        </section>
      </main>
      <Footer />

      {abierta && (
        <RecetaDetalle key={`${abierta.id}-${idCon ?? ''}`} receta={abierta} porNombre={porNombre} casa={casa} adaptadaA={adaptadaA}
          adaptadaDe={adaptadaA ? tituloReceta(recetas.find((r) => r.id === idAbierta) ?? abierta, i18n.language) : undefined}
          onClose={cerrar}
        />
      )}
    </>
  );
}
