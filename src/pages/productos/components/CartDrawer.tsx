import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { CartItem, CartCustomerInfo, OrderHistoryEntry } from '@/hooks/useCart';
import { enMinimo } from '@/hooks/useCart';
import type { Producto } from '@/types/producto';
import { pickLang } from '@/types/producto';
import RollingNumber from '@/components/base/RollingNumber';
import ProductImagePlaceholder from '@/components/base/ProductImagePlaceholder';
import { useTurnstile } from '@/hooks/useTurnstile';
import TurnstileWidget from '@/components/feature/TurnstileWidget';
import { isTurnstileEnabled } from '@/config/turnstile';
import { logConversion } from '@/lib/visitLog';
import { logPedido } from '@/lib/pedidosLog';
import { getDeviceId } from '@/lib/deviceId';
import { PAGO_ONLINE_DISPONIBLE, crearSesionPagoStripe } from '@/lib/pagoStripe';
import { calcularEnvio, costeEnvio, normalizarCp, ENVIO_PEDIDO_MINIMO } from '@/lib/envio';
import { admitePiezas, esPorUnidad, formatCantidad, formatNumKg, formatPiezas, kgPorPieza, pasoCantidad } from '@/lib/unidadVenta';

/* ------------------------------------------------------------------ */
/*  Badge style — same muted palette as catalogue                     */
/* ------------------------------------------------------------------ */
const badgeStyleMap: Record<Producto['estado'], { dot: string; bg: string; text: string }> = {
  available: { dot: 'bg-emerald-500', bg: 'bg-emerald-100/80', text: 'text-emerald-700' },
  new:      { dot: 'bg-sky-500',      bg: 'bg-sky-100/80',      text: 'text-sky-700' },
  premium:  { dot: 'bg-amber-500',    bg: 'bg-amber-100/80',    text: 'text-amber-700' },
  seasonal: { dot: 'bg-orange-500',    bg: 'bg-orange-100/80',   text: 'text-orange-700' },
};

function getBadgeLabelKey(badge: Producto['estado']): string {
  const map: Record<string, string> = {
    available: 'cart.badge_available',
    seasonal: 'cart.badge_seasonal',
    premium:  'cart.badge_premium',
    new:      'cart.badge_new',
  };
  return map[badge] || 'cart.badge_available';
}

/* ------------------------------------------------------------------ */
/*  Price helpers                                                      */
/* ------------------------------------------------------------------ */
function extractPricePerKg(priceStr: string): number {
  // Admite decimales con coma o punto: "19,90€/kg" y "7.90€/kg".
  const match = priceStr.match(/(\d+(?:[.,]\d+)?)/);
  return match ? parseFloat(match[1].replace(',', '.')) : 0;
}

function formatPrice(amount: number): string {
  return `${amount.toFixed(2)} €`;
}

/* ------------------------------------------------------------------ */
/*  Format kg display                                                  */
/* ------------------------------------------------------------------ */
function formatKg(kg: number): string {
  if (kg === 1) return '1 kg';
  if (kg % 1 === 0) return `${kg} kg`;
  return `${kg} kg`;
}

/* ------------------------------------------------------------------ */
/*  WhatsApp message builder (shared by preview + send)               */
/* ------------------------------------------------------------------ */
function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function generateWhatsAppMessage(params: {
  customer: CartCustomerInfo;
  items: CartItem[];
  totalProducts: number;
  totalWeight: number;
  subTotalAmount: number;
  deliveryCost: number;
  /** «Leioa, 5 km»: para que el pescadero vea de dónde sale el envío. */
  deliveryDetail?: string;
  getProductName: (productId: string) => string;
  getPreparationLabel: (prep: string) => string;
  productMap: Map<string, Producto>;
}): string {
  const { customer, items, totalProducts, totalWeight, subTotalAmount, deliveryCost, deliveryDetail, getProductName, getPreparationLabel, productMap } = params;
  const sep = '━━━━━━━━━━━━━━━━━━━━━━';
  const isHomeDelivery = customer.deliveryMethod === 'home';
  const finalTotal = subTotalAmount + deliveryCost;

  const lines: string[] = [];

  // ══════════════════ HEADER ══════════════════
  lines.push('🦞 NUEVO PEDIDO');
  lines.push('');
  lines.push(sep);

  // ══════════════════ CUSTOMER INFO ══════════════════
  lines.push('');
  lines.push('👤 Cliente');
  lines.push(customer.name);
  lines.push('');
  lines.push('📞 Teléfono');
  lines.push(customer.phone);

  if (customer.email && customer.email.trim()) {
    lines.push('');
    lines.push('📧 Correo electrónico');
    lines.push(customer.email.trim());
  }

  if (customer.business && customer.business.trim()) {
    lines.push('');
    lines.push('🏢 Negocio');
    lines.push(customer.business.trim());
  }

  // ══════════════════ DELIVERY INFO ══════════════════
  lines.push('');
  lines.push(sep);
  lines.push('');

  if (isHomeDelivery) {
    lines.push('🚚 Envío a Domicilio');
    lines.push('');
    lines.push('📅 Fecha');
    lines.push(formatDisplayDate(customer.preferredDate));
    lines.push('');
    lines.push('🕒 Hora');
    lines.push(customer.preferredTime);
    lines.push('');
    lines.push('📍 Dirección de Entrega');
    lines.push(customer.address);
    lines.push(`${customer.city} ${normalizarCp(customer.postalCode) || customer.postalCode}`);
    if (customer.deliveryInstructions && customer.deliveryInstructions.trim()) {
      lines.push('');
      lines.push('📌 Instrucciones de Entrega');
      lines.push(customer.deliveryInstructions.trim());
    }
  } else {
    lines.push('🏪 Recogida en Tienda');
    lines.push('');
    lines.push('📅 Fecha');
    lines.push(formatDisplayDate(customer.preferredDate));
    lines.push('');
    lines.push('🕒 Hora');
    lines.push(customer.preferredTime);
    lines.push('');
    lines.push('📍 Dirección de Recogida');
    lines.push('Pescados y Mariscos Arrantza');
    lines.push('Calle Jesús Aramburu, 1');
    lines.push('48950 Erandio, Bizkaia');
  }

  // ══════════════════ ORDER DETAILS ══════════════════
  lines.push('');
  lines.push(sep);

  for (const item of items) {
    const name = getProductName(item.productId);
    const product = productMap.get(item.productId);
    const pricePerKg = product ? extractPricePerKg(product.precio) : 0;
    const subtotal = pricePerKg * item.kg;
    const prepLabel = getPreparationLabel(item.preparation || 'whole');

    lines.push('');
    lines.push(`🐟 ${name}`);
    lines.push('');
    const porUnidad = esPorUnidad(product?.precio ?? '');
    if (item.piezas) {
      lines.push(`🐟 Piezas: ${formatPiezas(item.piezas, item.kg)}`);
    } else {
      lines.push(porUnidad ? `📦 Cantidad: ${item.kg} ud` : `⚖ Peso: ${formatKg(item.kg)}`);
    }
    lines.push(`🔪 Preparación: ${prepLabel}`);
    lines.push(`💶 Precio: ${pricePerKg} €/${porUnidad ? 'ud' : 'Kg'}`);
    lines.push('');
    lines.push(`Subtotal: ${formatPrice(subtotal)}`);

    // ── Per-item product instructions (only if entered) ──
    if (item.note && item.note.trim()) {
      lines.push('');
      lines.push(`📝 Instrucciones: ${item.note.trim()}`);
    }

    lines.push('');
    lines.push(sep);
  }

  // ══════════════════ ORDER SUMMARY ══════════════════
  lines.push('');
  lines.push('📦 RESUMEN DEL PEDIDO');
  lines.push('');
  lines.push(`Productos: ${totalProducts}`);
  lines.push('');
  lines.push(`Peso Estimado: ${formatKg(totalWeight)}`);
  lines.push('');
  lines.push(`Subtotal: ${formatPrice(subTotalAmount)}`);

  if (isHomeDelivery) {
    lines.push('');
    lines.push(`Coste de Envío${deliveryDetail ? ` (${deliveryDetail})` : ''}: ${deliveryCost > 0 ? formatPrice(deliveryCost) : 'Gratis'}`);
  }

  lines.push('');
  lines.push(sep);
  lines.push('');
  lines.push('💶 TOTAL');
  lines.push('');
  lines.push(formatPrice(finalTotal));
  lines.push('');
  lines.push(sep);

  // ══════════════════ CUSTOMER NOTES ══════════════════
  if (customer.notes && customer.notes.trim()) {
    lines.push('');
    lines.push('📝 Observaciones del Cliente');
    lines.push('');
    lines.push(customer.notes.trim());
    lines.push('');
    lines.push(sep);
  }

  // ══════════════════ THANK YOU ══════════════════
  lines.push('');
  lines.push('¡Gracias por tu pedido!');
  lines.push('');
  lines.push('Pescados y Mariscos Arrantza,');
  lines.push('del mar a su plantza.');
  lines.push('');
  lines.push('Designed & Developed by LocalIA');

  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/*  Preparation options                                               */
/* ------------------------------------------------------------------ */
const PREPARATIONS = [
  { key: 'whole',           labelKey: 'cart.prep_whole' },
  { key: 'cleaned',         labelKey: 'cart.prep_cleaned' },
  { key: 'filleted',        labelKey: 'cart.prep_filleted' },
  { key: 'steaks',          labelKey: 'cart.prep_steaks' },
  { key: 'butterflied',     labelKey: 'cart.prep_butterflied' },
  { key: 'oven_ready',      labelKey: 'cart.prep_oven_ready' },
  { key: 'vacuum_packed',   labelKey: 'cart.prep_vacuum_packed' },
  { key: 'cooked',          labelKey: 'cart.prep_cooked' },
  { key: 'other',           labelKey: 'cart.prep_other' },
] as const;

const PICKUP_TIME_SLOTS = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
] as const;

const DELIVERY_TIME_SLOTS = [
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
  '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00',
] as const;

const BIZUM_PHONE_WA = '34619609888';

// Tienda cerrada domingo (0) y lunes (1): sin reparto a domicilio esos días
function isDeliveryClosedDay(dateStr: string): boolean {
  if (!dateStr) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 1;
}

/* ------------------------------------------------------------------ */
/*  Cart line item                                                     */
/* ------------------------------------------------------------------ */
function CartLineItem({
  cartItem,
  product,
  onIncrease,
  onDecrease,
  onRemove,
  onPreparationChange,
  onNoteChange,
  onSetKg,
  onEditPiezas,
  justAddedId,
}: {
  cartItem: CartItem;
  product: Producto;
  onIncrease: () => void;
  onDecrease: () => void;
  onRemove: () => void;
  onPreparationChange: (preparation: string) => void;
  onNoteChange: (note: string) => void;
  onSetKg: (kg: number) => void;
  onEditPiezas?: () => void;
  justAddedId: string | null;
}) {
  const { t, i18n } = useTranslation();
  const badgeStyle = badgeStyleMap[product.estado];
  const pricePerKg = extractPricePerKg(product.precio);
  const subtotal = pricePerKg * cartItem.kg;
  const porUnidad = esPorUnidad(product.precio);
  const paso = pasoCantidad(product.precio);
  const minimo = enMinimo(cartItem, paso);
  // Lo que se puede pedir por piezas se edita en el selector, no a mano.
  const conPiezas = Boolean(onEditPiezas) && admitePiezas(product);

  // ── Green flash when this item is newly added ──
  useEffect(() => {
    if (justAddedId === cartItem.productId) {
      setRowFlashing(true);
      setWeightPopping(true);
      const t = setTimeout(() => {
        setRowFlashing(false);
        setWeightPopping(false);
      }, 750);
      return () => clearTimeout(t);
    }
  }, [justAddedId, cartItem.productId]);
  const [editWeightValue, setEditWeightValue] = useState('');
  const [isEditingWeight, setIsEditingWeight] = useState(false);
  const [minShaking, setMinShaking] = useState(false);
  const [plusBouncing, setPlusBouncing] = useState(false);
  const [rowFlashing, setRowFlashing] = useState(false);
  const [weightPopping, setWeightPopping] = useState(false);
  const prevKgRef = useRef(cartItem.kg);

  // ── Weight pop on any kg change (from +/-, direct edit, or new item) ──
  useEffect(() => {
    if (cartItem.kg !== prevKgRef.current) {
      prevKgRef.current = cartItem.kg;
      if (!weightPopping) {
        setWeightPopping(true);
        const t = setTimeout(() => setWeightPopping(false), 350);
        return () => clearTimeout(t);
      }
    }
  }, [cartItem.kg, weightPopping]);

  const handleStartEditWeight = () => {
    if (conPiezas && onEditPiezas) {
      onEditPiezas();
      return;
    }
    setIsEditingWeight(true);
    setEditWeightValue(String(cartItem.kg));
  };

  const handleConfirmEditWeight = () => {
    const parsed = parseFloat(editWeightValue.replace(',', '.'));
    if (!isNaN(parsed) && parsed >= paso) {
      onSetKg(parsed);
    }
    setIsEditingWeight(false);
  };

  const handleWeightKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleConfirmEditWeight();
    } else if (e.key === 'Escape') {
      setIsEditingWeight(false);
    }
  };

  // Note field starts open only if it already carries text; otherwise it's
  // a small toggle — most orders don't need a per-product instruction, and
  // showing an empty input for every line was most of why cards ran long.
  const [noteOpen, setNoteOpen] = useState(() => Boolean(cartItem.note && cartItem.note.trim()));
  const hasNote = Boolean(cartItem.note && cartItem.note.trim());

  return (
    <div className={`flex gap-2.5 py-3 border-b border-background-200/60 last:border-b-0 rounded-lg transition-shadow duration-200 ${rowFlashing ? 'animate-row-flash' : ''}`}>
      {/* Thumbnail */}
      <div className="w-12 h-12 rounded-md overflow-hidden bg-background-100 flex-shrink-0">
        {product.imagen_url ? (
          <img
            src={product.imagen_url}
            alt={pickLang(product, 'nombre', i18n.language)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <ProductImagePlaceholder className="[&>i]:text-base [&>span]:hidden" />
        )}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-foreground-950 truncate">
              {pickLang(product, 'nombre', i18n.language)}
            </h4>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-[10px] text-foreground-400 inline-flex items-center gap-0.5">
                <i className="ri-map-pin-line text-[9px]"></i>
                {pickLang(product, 'origen', i18n.language)}
              </span>
              {!product.disponible ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-foreground-200/90 text-foreground-700 text-[9px] font-medium whitespace-nowrap">
                  <span className="w-1 h-1 rounded-full bg-foreground-500"></span>
                  {t('products.badge_agotado')}
                </span>
              ) : (
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full ${badgeStyle.bg} ${badgeStyle.text} text-[9px] font-medium whitespace-nowrap`}>
                  <span className={`w-1 h-1 rounded-full ${badgeStyle.dot}`}></span>
                  {t(getBadgeLabelKey(product.estado))}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onRemove}
            className="w-6 h-6 flex items-center justify-center rounded-full text-foreground-400 hover:text-red-500 hover:bg-red-50 cursor-pointer whitespace-nowrap flex-shrink-0 transition-all duration-200"
            aria-label={t('cart.remove')}
          >
            <i className="ri-close-line text-sm"></i>
          </button>
        </div>

        {/* Quantity stepper + preparation, one row */}
        <div className="flex items-center gap-1.5 mt-2">
          <div className="flex items-center bg-background-100 rounded-full p-0.5 flex-shrink-0">
            <div className={`relative group rounded-full ${minShaking ? 'animate-min-ring' : ''}`}>
              <button
                type="button"
                onClick={() => {
                  if (minimo) {
                    setMinShaking(true);
                    setTimeout(() => setMinShaking(false), 500);
                    return;
                  }
                  onDecrease();
                }}
                disabled={minimo}
                className={`w-6 h-6 flex items-center justify-center rounded-full text-sm font-medium whitespace-nowrap transition-all duration-200 ${
                  minimo
                    ? `text-foreground-300 cursor-not-allowed ${minShaking ? 'animate-min-shake' : ''}`
                    : 'text-foreground-600 hover:bg-background-200/70 hover:text-foreground-950 cursor-pointer'
                }`}
                aria-label="Reducir cantidad"
              >
                −
              </button>
              {minimo && (
                <span className="absolute -top-[26px] left-1/2 -translate-x-1/2 px-2 py-0.5 rounded text-[10px] font-medium text-background-50 bg-foreground-800 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10">
                  {cartItem.piezas ? '1 pieza mín' : porUnidad ? '1 ud mín' : '0.5 kg mín'}
                  <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-foreground-800"></span>
                </span>
              )}
            </div>
            {isEditingWeight ? (
              <input
                type="number"
                value={editWeightValue}
                onChange={(e) => setEditWeightValue(e.target.value)}
                onBlur={handleConfirmEditWeight}
                onKeyDown={handleWeightKeyDown}
                className="w-[48px] text-center text-xs font-semibold text-foreground-950 bg-transparent border-0 outline-none appearance-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none tabular-nums"
                step={porUnidad ? 1 : 0.1}
                min={paso}
                autoFocus
                inputMode={porUnidad ? 'numeric' : 'decimal'}
                aria-label={porUnidad ? 'Editar unidades' : 'Editar peso en kg'}
              />
            ) : (
              <span
                onClick={handleStartEditWeight}
                className={`min-w-[40px] text-center text-xs font-semibold text-foreground-950 tabular-nums cursor-pointer hover:text-primary-600 transition-colors duration-200 select-none inline-block ${weightPopping ? 'animate-weight-pop' : ''}`}
                title={conPiezas ? t('pieces.edit_hint') : t('cart.weight_hint_short')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleStartEditWeight(); } }}
                aria-label={conPiezas ? t('pieces.edit_hint') : porUnidad ? 'Haz clic para editar las unidades' : 'Haz clic para editar el peso'}
              >
                {cartItem.piezas
                  ? `${cartItem.piezas} × ${formatNumKg(kgPorPieza(cartItem.kg, cartItem.piezas))} kg`
                  : formatCantidad(cartItem.kg, product.precio)}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setPlusBouncing(true);
                setTimeout(() => setPlusBouncing(false), 400);
                onIncrease();
              }}
              className={`w-6 h-6 flex items-center justify-center rounded-full text-sm font-medium text-foreground-600 hover:bg-background-200/70 hover:text-foreground-950 cursor-pointer whitespace-nowrap transition-all duration-200 ${plusBouncing ? 'animate-plus-bounce' : ''}`}
              aria-label="Aumentar cantidad"
            >
              +
            </button>
          </div>

          <div className="relative flex-1 min-w-0">
            <select
              value={cartItem.preparation || 'whole'}
              onChange={(e) => onPreparationChange(e.target.value)}
              aria-label={t('cart.preparation_label')}
              className="w-full truncate appearance-none bg-background-100 border border-background-200/70 rounded-full pl-3 pr-7 py-1 text-xs font-medium text-foreground-950 cursor-pointer focus:outline-none focus:border-foreground-300/60 focus:ring-1 focus:ring-foreground-200/40 transition-all duration-200"
            >
              {PREPARATIONS.map((p) => (
                <option key={p.key} value={p.key}>
                  {t(p.labelKey)}
                </option>
              ))}
            </select>
            <span className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 flex items-center justify-center text-foreground-400 pointer-events-none">
              <i className="ri-arrow-down-s-line text-xs"></i>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setNoteOpen(v => !v)}
            title={t('cart.item_note_tooltip')}
            aria-label={t('cart.item_note_label')}
            aria-pressed={noteOpen}
            className={`relative w-7 h-7 flex-shrink-0 flex items-center justify-center rounded-full transition-all duration-200 ${
              hasNote
                ? 'bg-emerald-100/80 text-emerald-600'
                : 'bg-background-100 text-foreground-400 hover:text-foreground-700 hover:bg-background-200/70'
            }`}
          >
            <i className="ri-edit-2-line text-xs"></i>
          </button>
        </div>

        {/* Per-item note — collapsed by default, tucked behind the pencil icon above */}
        {noteOpen && (
          <div className="relative mt-1.5">
            <input
              type="text"
              value={cartItem.note || ''}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder={t('cart.item_note_placeholder')}
              maxLength={60}
              autoFocus={!hasNote}
              className="w-full bg-background-100 border border-background-200/70 rounded-full pl-3.5 pr-3 py-1.5 text-xs text-foreground-950 placeholder:text-foreground-300 focus:outline-none focus:border-foreground-300/60 focus:ring-1 focus:ring-foreground-200/40 transition-all duration-200"
            />
          </div>
        )}

        {/* Price per kg + subtotal, one compact line */}
        <div className="flex items-center justify-between mt-1.5">
          <span className="text-[10px] text-foreground-400 tabular-nums">
            {cartItem.piezas && `${t('pieces.summary_total', { kg: formatNumKg(cartItem.kg) })} · `}
            {pricePerKg} {porUnidad ? '€/ud' : t('cart.price_label')}
          </span>
          <span className="text-sm font-semibold text-foreground-950 whitespace-nowrap overflow-hidden">
            <RollingNumber value={formatPrice(subtotal)} />
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  CartDrawer — full right-side sliding panel                        */
/* ------------------------------------------------------------------ */
interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  productos: Producto[];
  items: CartItem[];
  customer: CartCustomerInfo;
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  onClearCart: () => void;
  onCustomerChange: <K extends keyof CartCustomerInfo>(field: K, value: CartCustomerInfo[K]) => void;
  onPreparationChange: (productId: string, preparation: string) => void;
  onNoteChange: (productId: string, note: string) => void;
  onSetKg: (productId: string, kg: number) => void;
  // Abre el selector de piezas/peso (solo la tienda; hostelería no lo usa).
  onEditPiezas?: (productId: string) => void;
  totalProducts: number;
  justAddedId: string | null;
  orderHistory: OrderHistoryEntry[];
  onSaveLastOrder: () => void;
  onLoadOrder: (orderId: string) => void;
  // Solo para el catálogo privado de hostelería: añade una tercera forma
  // de pago que no pasa por WhatsApp ni Stripe — registra el pedido para que
  // el pescadero lo apunte en su albarán y lo facture con el resto de la
  // cuenta del cliente (semanal o mensual, según el trato con cada uno).
  allowAccountPayment?: boolean;
}

export default function CartDrawer({
  open,
  onClose,
  productos,
  items,
  customer,
  onIncrease,
  onDecrease,
  onRemove,
  onClearCart,
  onCustomerChange,
  onPreparationChange,
  onNoteChange,
  onSetKg,
  onEditPiezas,
  totalProducts,
  justAddedId,
  orderHistory,
  onSaveLastOrder,
  onLoadOrder,
  allowAccountPayment = false,
}: CartDrawerProps) {
  const { t, i18n } = useTranslation();
  const productMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);
  // Peso estimado: solo lo que se vende al peso; las unidades no suman kilos.
  const esKg = useCallback(
    (productId: string) => !esPorUnidad(productMap.get(productId)?.precio ?? ''),
    [productMap],
  );
  const totalWeight = useMemo(
    () => items.filter(i => esKg(i.productId)).reduce((sum, i) => sum + i.kg, 0),
    [items, esKg],
  );
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [showPreview, setShowPreview] = useState(false);
  const [showOrderHistory, setShowOrderHistory] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [viewOrderId, setViewOrderId] = useState<string | null>(null);
  const [orderConfirmed, setOrderConfirmed] = useState(false);
  const [confirmationKind, setConfirmationKind] = useState<'whatsapp' | 'account'>('whatsapp');
  const [payingWithCard, setPayingWithCard] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [payingWithBizum, setPayingWithBizum] = useState(false);
  const [paymentChoice, setPaymentChoice] = useState<'local' | 'online' | 'account' | null>(null);
  const hasLastOrder = orderHistory.length > 0;

  // ── Turnstile verification (currently always passes) ──
  const turnstile = useTurnstile();

  // Envío según el código postal y lo que vale el pedido (src/lib/envio.ts).
  const subtotalProductos = useMemo(
    () => items.reduce((sum, item) => {
      const product = productMap.get(item.productId);
      return product ? sum + extractPricePerKg(product.precio) * item.kg : sum;
    }, 0),
    [items, productMap],
  );
  const envio = useMemo(
    () => calcularEnvio(customer.postalCode, subtotalProductos),
    [customer.postalCode, subtotalProductos],
  );
  const deliveryCost = customer.deliveryMethod === 'home' && envio.estado === 'ok' ? envio.coste : 0;
  const deliveryDetail = envio.estado === 'ok' ? `${envio.localidad}, ${envio.km} km` : undefined;
  // CP tal cual lo guarda el pedido: sin espacios si es válido ("48 950" → "48950").
  const cpPedido = envio.estado === 'ok' ? envio.cp : customer.postalCode;

  // Lock body scroll when open
  useEffect(() => {
    if (open) {
      setAnimating(true);
      document.body.style.overflow = 'hidden';
      document.body.style.paddingRight = 'var(--scrollbar-width, 0px)';
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.setProperty('--scrollbar-width', `${scrollbarWidth}px`);
    } else {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    };
  }, [open]);

  const handleClose = useCallback(() => {
    setAnimating(false);
    setOrderConfirmed(false);
    setPaymentChoice(null);
    setTimeout(onClose, 200);
  }, [onClose]);

  const handleClearConfirm = useCallback(() => {
    onClearCart();
    setPaymentChoice(null);
    setShowClearConfirm(false);
  }, [onClearCart]);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) handleClose();
    },
    [handleClose],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    },
    [handleClose],
  );

  const validateOrder = useCallback((): boolean => {
    const errors: Record<string, string> = {};

    // Payment method — local vs online vs (hostelería) account, always
    // required, checked first since it decides which button in the footer
    // even applies.
    if (paymentChoice !== 'local' && paymentChoice !== 'online' && paymentChoice !== 'account') {
      errors.paymentMethod = t('cart.validation_payment_method_required');
    }

    // Delivery method (always required)
    if (!customer.deliveryMethod || (customer.deliveryMethod !== 'home' && customer.deliveryMethod !== 'pickup')) {
      errors.deliveryMethod = t('cart.validation_delivery_required');
    }

    // Preferred date (always required)
    if (!customer.preferredDate) {
      errors.preferredDate = t('cart.validation_date_required');
    } else if (customer.deliveryMethod === 'home' && isDeliveryClosedDay(customer.preferredDate)) {
      errors.preferredDate = t('cart.validation_delivery_closed_day');
    }

    // Preferred time (always required)
    if (!customer.preferredTime) {
      errors.preferredTime = t('cart.validation_time_required');
    }

    // Customer name (always required)
    if (!customer.name.trim()) {
      errors.name = t('cart.validation_name_required');
    }

    // Phone (always required)
    const digitsOnly = customer.phone.replace(/\D/g, '');
    if (!customer.phone.trim()) {
      errors.phone = t('cart.validation_phone_required');
    } else if (digitsOnly.length < 9) {
      errors.phone = t('cart.validation_phone_invalid');
    }

    // If home delivery, validate address fields
    if (customer.deliveryMethod === 'home') {
      if (!customer.address.trim()) {
        errors.address = t('cart.validation_address_required');
      }
      if (!customer.city.trim()) {
        errors.city = t('cart.validation_city_required');
      }
      if (!customer.postalCode.trim()) {
        errors.postalCode = t('cart.validation_postal_code_required');
      } else if (envio.estado === 'sin_cp') {
        errors.postalCode = t('cart.validation_postal_code_invalid');
      } else if (envio.estado === 'fuera_zona') {
        errors.postalCode = t('checkout.delivery_out_of_zone');
      } else if (envio.faltaParaMinimo > 0) {
        errors.postalCode = t('cart.validation_delivery_min_order', {
          min: formatPrice(ENVIO_PEDIDO_MINIMO),
          amount: formatPrice(envio.faltaParaMinimo),
        });
      }
    }

    setValidationErrors(errors);

    if (Object.keys(errors).length > 0) {
      const firstErrorField = Object.keys(errors)[0];
      const el = document.getElementById(`checkout-field-${firstErrorField}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const input = el.querySelector('input, textarea, select');
        if (input) {
          setTimeout(() => (input as HTMLElement).focus(), 400);
        }
      }
      return false;
    }

    return true;
  }, [customer, envio, paymentChoice, t]);

  /**
   * Order confirmation pipeline:
   *
   *   1. Cart validation       ← validateOrder()
   *   2. Checkout validation   ← (same, combined)
   *   3. Turnstile verification ← isTurnstileEnabled() ? turnstile.verified : true
   *   4. WhatsApp message gen  ← generateWhatsAppMessage()
   *   5. Order confirmation    ← window.open(whatsappUrl)
   *
   * Today, step 3 always passes because Turnstile is disabled.
   * When Turnstile is enabled, the button will be gated on
   * `turnstile.verified` in addition to the existing checks.
   */
  const handleSendOrder = () => {
    if (!validateOrder()) return;

    // ── Turnstile gate (always passes when disabled) ──
    if (isTurnstileEnabled() && !turnstile.verified) {
      // Verification required but not yet completed
      return;
    }

    const subTotalAmount = items.reduce((sum, item) => {
      const product = productMap.get(item.productId);
      if (!product) return sum;
      return sum + extractPricePerKg(product.precio) * item.kg;
    }, 0);

    const message = generateWhatsAppMessage({
      customer,
      items,
      totalProducts,
      totalWeight,
      subTotalAmount,
      deliveryCost,
      deliveryDetail,
      getProductName: (productId) => {
        const product = productMap.get(productId);
        return product ? pickLang(product, 'nombre', i18n.language) : productId;
      },
      getPreparationLabel: (prep) => t(`cart.prep_${prep}` as any),
      productMap,
    });

    // api.whatsapp.com en vez de wa.me: wa.me es un acortador que redirige
    // (hop adicional que en algunos dispositivos/navegadores llega a
    // corromper los emojis de textos largos); api.whatsapp.com/send es el
    // endpoint documentado por Meta y evita esa redirección.
    const encoded = encodeURIComponent(message);
    const whatsappUrl = `https://api.whatsapp.com/send?phone=${BIZUM_PHONE_WA}&text=${encoded}`;

    // ── Save as last order for Buy Again ──
    onSaveLastOrder();

    logConversion('whatsapp_click');

    // Persiste el detalle del pedido (antes solo se registraba el clic).
    void logPedido({
      items: items.map((item) => {
        const product = productMap.get(item.productId);
        return {
          productoId: item.productId,
          nombre: product ? pickLang(product, 'nombre', i18n.language) : item.productId,
          kg: item.kg,
          preparacion: item.preparation,
          nota: item.note,
          precioKg: product ? extractPricePerKg(product.precio) : 0,
          unidad: product && esPorUnidad(product.precio) ? ('ud' as const) : ('kg' as const),
          ...(item.piezas ? { piezas: item.piezas } : {}),
        };
      }),
      totalProductos: totalProducts,
      pesoTotal: totalWeight,
      importeEstimado: Math.round((subTotalAmount + deliveryCost) * 100) / 100,
      metodoEntrega: customer.deliveryMethod,
      clienteNombre: customer.name,
      clienteNegocio: customer.business,
      clienteTelefono: customer.phone,
      clienteEmail: customer.email,
      clienteDireccion: customer.address,
      clienteCiudad: customer.city,
      clienteCp: cpPedido,
      instruccionesEntrega: customer.deliveryMethod === 'home' ? customer.deliveryInstructions : '',
      fechaPreferida: customer.preferredDate,
      horaPreferida: customer.preferredTime,
      notas: customer.notes,
      deviceId: getDeviceId(),
    });

    window.open(whatsappUrl, '_blank');

    // ── Reset the drawer to a clean state and show the thank-you popup ──
    onClearCart();
    setValidationErrors({});
    setPaymentChoice(null);
    setConfirmationKind('whatsapp');
    setOrderConfirmed(true);
  };

  // Pedido "a cuenta" (solo hostelería): no pasa por WhatsApp ni Stripe —
  // simplemente queda registrado en Pedidos para que el pescadero lo apunte
  // en su albarán, igual que si se lo hubieran pedido en persona o por
  // teléfono, y lo facture junto con el resto de su cuenta.
  const handleChargeToAccount = () => {
    if (!validateOrder()) return;
    if (isTurnstileEnabled() && !turnstile.verified) return;

    const subTotalAmount = items.reduce((sum, item) => {
      const product = productMap.get(item.productId);
      if (!product) return sum;
      return sum + extractPricePerKg(product.precio) * item.kg;
    }, 0);

    onSaveLastOrder();

    void logPedido({
      items: items.map((item) => {
        const product = productMap.get(item.productId);
        return {
          productoId: item.productId,
          nombre: product ? pickLang(product, 'nombre', i18n.language) : item.productId,
          kg: item.kg,
          preparacion: item.preparation,
          nota: item.note,
          precioKg: product ? extractPricePerKg(product.precio) : 0,
          unidad: product && esPorUnidad(product.precio) ? ('ud' as const) : ('kg' as const),
          ...(item.piezas ? { piezas: item.piezas } : {}),
        };
      }),
      totalProductos: totalProducts,
      pesoTotal: totalWeight,
      importeEstimado: Math.round((subTotalAmount + deliveryCost) * 100) / 100,
      metodoEntrega: customer.deliveryMethod,
      clienteNombre: customer.name,
      clienteNegocio: customer.business,
      clienteTelefono: customer.phone,
      clienteEmail: customer.email,
      clienteDireccion: customer.address,
      clienteCiudad: customer.city,
      clienteCp: cpPedido,
      instruccionesEntrega: customer.deliveryMethod === 'home' ? customer.deliveryInstructions : '',
      fechaPreferida: customer.preferredDate,
      horaPreferida: customer.preferredTime,
      notas: customer.notes,
      deviceId: getDeviceId(),
      metodoPago: 'cuenta',
    });

    onClearCart();
    setValidationErrors({});
    setPaymentChoice(null);
    setConfirmationKind('account');
    setOrderConfirmed(true);
  };

  // Mismas validaciones que el pedido por WhatsApp; a diferencia de aquel,
  // aquí un fallo sí debe detener el flujo (sin sesión de pago no hay nada
  // que cobrar), así que no se limpia el carrito hasta que Stripe confirme.
  const handlePayWithCard = async () => {
    if (!validateOrder()) return;
    if (isTurnstileEnabled() && !turnstile.verified) return;

    setPaymentError(null);
    setPayingWithCard(true);
    try {
      const url = await crearSesionPagoStripe(items, customer, getDeviceId());
      window.location.href = url;
    } catch {
      setPaymentError(t('cart.card_payment_error'));
      setPayingWithCard(false);
    }
  };

  // Bizum vía Stripe Checkout: mismo flujo que la tarjeta (misma Edge
  // Function, mismo webhook de confirmación), forzando 'bizum' como método
  // en la sesión. A diferencia del pago manual de antes, aquí Stripe
  // confirma el pago solo — no hace falta que el pescadero lo marque a mano.
  const handlePayWithBizum = async () => {
    if (!validateOrder()) return;
    if (isTurnstileEnabled() && !turnstile.verified) return;

    setPaymentError(null);
    setPayingWithBizum(true);
    try {
      const url = await crearSesionPagoStripe(items, customer, getDeviceId(), 'bizum');
      window.location.href = url;
    } catch {
      setPaymentError(t('cart.bizum_payment_error'));
      setPayingWithBizum(false);
    }
  };

  if (!open) return null;

  // Compute estimated total (incl. delivery)
  const subTotalAmount = items.reduce((sum, item) => {
    const product = productMap.get(item.productId);
    if (!product) return sum;
    return sum + extractPricePerKg(product.precio) * item.kg;
  }, 0);
  const estimatedTotal = subTotalAmount + deliveryCost;

  const ticketDate = new Date().toLocaleString(i18n.language === 'eu' ? 'eu-ES' : 'es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const isEmpty = items.length === 0;

  const viewOrder = orderHistory.find(o => o.id === viewOrderId) ?? null;
  const viewOrderWeight = viewOrder ? viewOrder.items.filter(i => esKg(i.productId)).reduce((sum, i) => sum + i.kg, 0) : 0;
  const viewOrderDate = viewOrder
    ? new Date(viewOrder.date).toLocaleString(i18n.language === 'eu' ? 'eu-ES' : 'es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  const viewOrderSubtotal = viewOrder
    ? viewOrder.items.reduce((sum, item) => {
        const product = productMap.get(item.productId);
        if (!product) return sum;
        return sum + extractPricePerKg(product.precio) * item.kg;
      }, 0)
    : 0;
  const viewOrderDeliveryCost = viewOrder && viewOrder.deliveryMethod === 'home' ? costeEnvio(customer.postalCode, viewOrderSubtotal) : 0;
  const viewOrderTotal = viewOrderSubtotal + viewOrderDeliveryCost;

  const orderHistorySection = hasLastOrder && (
    <>
      {/* ── Buy Again button ── */}
      <button
        type="button"
        onClick={() => setPendingOrderId(orderHistory[0].id)}
        className="w-full mb-2 mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-background-100 text-foreground-600 border border-background-200/70 hover:bg-background-200/70 hover:text-foreground-950 cursor-pointer whitespace-nowrap transition-all duration-200 active:scale-[0.98]"
      >
        <span className="w-4 h-4 flex items-center justify-center">
          <i className="ri-refresh-line text-sm"></i>
        </span>
        {t('cart.buy_again')}
      </button>

      {/* ── Order history (Pedidos anteriores) ── */}
      <div className="mb-4">
        <button
          type="button"
          onClick={() => setShowOrderHistory(v => !v)}
          className="w-full flex items-center justify-between px-1 py-1.5 text-xs font-medium text-foreground-400 hover:text-foreground-700 cursor-pointer whitespace-nowrap transition-colors duration-200"
          aria-expanded={showOrderHistory}
        >
          <span className="inline-flex items-center gap-1.5">
            <i className="ri-history-line text-sm"></i>
            {t('cart.order_history_title')}
          </span>
          <i className={`ri-arrow-down-s-line text-sm transition-transform duration-200 ${showOrderHistory ? 'rotate-180' : ''}`}></i>
        </button>
        <div
          className={`overflow-hidden transition-all duration-300 ease-out ${
            showOrderHistory ? 'max-h-[600px] opacity-100 mt-1' : 'max-h-0 opacity-0'
          }`}
        >
          <div className="space-y-2 pb-1">
            {orderHistory.map(order => {
              const names = order.items.map(i => {
                const product = productMap.get(i.productId);
                return product ? pickLang(product, 'nombre', i18n.language) : i.productId;
              });
              const summary = names.length > 1
                ? t('cart.order_history_summary_more', { first: names[0], count: names.length - 1 })
                : names[0];
              const orderDate = new Date(order.date).toLocaleDateString(i18n.language === 'eu' ? 'eu-ES' : 'es-ES', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              });
              return (
                <div
                  key={order.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setViewOrderId(order.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setViewOrderId(order.id);
                    }
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-background-100/60 border border-background-200/50 hover:bg-background-200/50 hover:border-background-300/60 cursor-pointer transition-all duration-200 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground-800 truncate">{summary}</p>
                    <p className="text-[10px] text-foreground-400 tabular-nums">{orderDate}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingOrderId(order.id);
                    }}
                    className="flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-medium bg-background-200/70 text-foreground-700 hover:bg-background-300/60 hover:text-foreground-950 cursor-pointer whitespace-nowrap transition-all duration-200"
                  >
                    {t('cart.order_history_reorder')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label={t('cart.title')}
    >
      {/* Backdrop */}
      <div
        className={`absolute inset-0 bg-foreground-950/30 transition-opacity duration-300 ${
          animating ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={handleBackdropClick}
      />

      {/* Panel */}
      <div
        className={`relative w-full max-w-[420px] bg-background-50 h-full shadow-2xl flex flex-col transition-transform duration-300 ease-out ${
          animating ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-background-200/60 flex-shrink-0">
          <h2 className="text-lg font-heading font-semibold text-foreground-950">
            {t('cart.title')}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 flex items-center justify-center rounded-full text-foreground-400 hover:text-foreground-950 hover:bg-background-100 cursor-pointer whitespace-nowrap transition-all duration-200"
            aria-label={t('cart.close_label')}
          >
            <i className="ri-close-line text-lg"></i>
          </button>
        </div>


        {/* Clear confirmation overlay */}
        {showClearConfirm ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <span className="w-14 h-14 flex items-center justify-center rounded-full bg-red-50 text-red-500 mb-5">
              <i className="ri-delete-bin-line text-2xl"></i>
            </span>
            <h3 className="text-lg font-heading font-semibold text-foreground-950 mb-2">
              {t('cart.clear_confirm_title')}
            </h3>
            <p className="text-sm text-foreground-500 mb-8 max-w-[280px] leading-relaxed">
              {t('cart.clear_confirm_text')}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-5 py-2.5 rounded-full text-sm font-medium text-foreground-600 bg-background-100 hover:bg-background-200/70 cursor-pointer whitespace-nowrap transition-all duration-200"
              >
                {t('cart.clear_confirm_cancel')}
              </button>
              <button
                type="button"
                onClick={handleClearConfirm}
                className="px-5 py-2.5 rounded-full text-sm font-medium text-background-50 bg-red-500 hover:bg-red-600 cursor-pointer whitespace-nowrap transition-all duration-200"
              >
                {t('cart.clear_confirm_yes')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Scrollable body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {isEmpty ? (
                /* Empty state */
                <div className="flex flex-col h-full">
                  {hasLastOrder && (
                    <div className="px-5 pt-2">
                      {orderHistorySection}
                    </div>
                  )}
                  <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
                    <span className="w-16 h-16 flex items-center justify-center rounded-full bg-background-100 text-foreground-400 mb-5">
                      <i className="ri-shopping-cart-line text-2xl"></i>
                    </span>
                    <p className="text-base font-heading font-semibold text-foreground-600 mb-1.5">
                      {t('products.cart_empty')}
                    </p>
                    <p className="text-sm text-foreground-400 max-w-[240px] leading-relaxed mb-6">
                      {t('products.cart_empty_hint')}
                    </p>
                    <Link
                      to="/productos"
                      onClick={handleClose}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-primary-500 text-background-50 hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-all duration-300 active:scale-[0.98]"
                    >
                      <i className="ri-arrow-left-line"></i>
                      {t('products.continue_shopping')}
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="px-5">
                  {hasLastOrder && orderHistorySection}

                  {/* Product list */}
                  <div className="py-1">
                    {items.map(item => {
                      const product = productMap.get(item.productId);
                      if (!product) return null;
                      return (
                        <CartLineItem
                          key={item.productId}
                          cartItem={item}
                          product={product}
                          onIncrease={() => onIncrease(item.productId)}
                          onDecrease={() => onDecrease(item.productId)}
                          onRemove={() => onRemove(item.productId)}
                          onPreparationChange={(prep) => onPreparationChange(item.productId, prep)}
                          onNoteChange={(note) => onNoteChange(item.productId, note)}
                          onSetKg={(kg) => onSetKg(item.productId, kg)}
                          onEditPiezas={onEditPiezas ? () => onEditPiezas(item.productId) : undefined}
                          justAddedId={justAddedId}
                        />
                      );
                    })}
                  </div>

                  {/* Order summary — ticket style */}
                  <div className="mt-4 mb-5 rounded-lg bg-background-100/50 border border-background-200/50 overflow-hidden">
                    {/* Ticket header */}
                    <div className="flex items-center gap-2.5 px-4 pt-4 pb-3 border-b border-dashed border-background-300/80">
                      <span className="w-7 h-7 flex items-center justify-center rounded-full bg-primary-100 text-primary-600 flex-shrink-0">
                        <i className="ri-file-list-3-line text-sm"></i>
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-950">
                          {t('cart.summary_title')}
                        </h3>
                        <p className="text-[10px] text-foreground-400 tabular-nums">
                          {ticketDate}
                        </p>
                      </div>
                    </div>

                    {/* Itemized lines */}
                    <div className="px-4 py-3 border-b border-dashed border-background-300/80 space-y-2.5">
                      {items.map(item => {
                        const product = productMap.get(item.productId);
                        if (!product) return null;
                        const pricePerKg = extractPricePerKg(product.precio);
                        const itemSubtotal = pricePerKg * item.kg;
                        return (
                          <div key={item.productId} className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-foreground-800 truncate">
                                {pickLang(product, 'nombre', i18n.language)}
                              </p>
                              <p className="text-[10px] text-foreground-400 tabular-nums">
                                {item.piezas ? formatPiezas(item.piezas, item.kg) : formatCantidad(item.kg, product.precio)} × {pricePerKg} {esPorUnidad(product.precio) ? '€/ud' : t('cart.price_label')}
                              </p>
                            </div>
                            <span className="text-xs font-semibold text-foreground-950 tabular-nums whitespace-nowrap flex-shrink-0">
                              {formatPrice(itemSubtotal)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Totals block */}
                    <div className="px-4 py-3 space-y-2 border-b border-dashed border-background-300/80">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-foreground-500">
                          {t('cart.summary_products')}
                        </span>
                        <span className="text-sm font-semibold text-foreground-950 tabular-nums transition-all duration-300">
                          {totalProducts}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-foreground-500">
                          {t('cart.summary_estimated_weight')}
                        </span>
                        <span className="text-sm font-semibold text-foreground-950 tabular-nums transition-all duration-300">
                          {formatKg(totalWeight)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-foreground-500">
                          {t('cart.summary_subtotal')}
                        </span>
                        <span className="text-sm font-semibold text-foreground-950 tabular-nums transition-all duration-300">
                          {formatPrice(subTotalAmount)}
                        </span>
                      </div>
                      {customer.deliveryMethod === 'home' && (
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-foreground-500">
                            {t('cart.summary_delivery_cost')}
                          </span>
                          {envio.estado !== 'ok' ? (
                            <span className="text-xs text-foreground-400">
                              {t('cart.summary_delivery_pending')}
                            </span>
                          ) : envio.coste === 0 ? (
                            <span className="text-sm font-semibold text-emerald-700">
                              {t('cart.summary_delivery_free')}
                            </span>
                          ) : (
                            <span className="text-sm font-semibold text-foreground-950 tabular-nums transition-all duration-300">
                              {formatPrice(deliveryCost)}
                            </span>
                          )}
                        </div>
                      )}
                      {customer.deliveryMethod === 'home' && envio.estado === 'ok' && envio.faltaParaMinimo > 0 && (
                        <p className="pt-1 text-[11px] text-amber-800 flex items-start gap-1.5">
                          <span className="w-3.5 h-3.5 flex items-center justify-center mt-px"><i className="ri-information-line text-xs"></i></span>
                          {t('cart.delivery_min_missing', { min: formatPrice(ENVIO_PEDIDO_MINIMO), amount: formatPrice(envio.faltaParaMinimo) })}
                        </p>
                      )}
                      {customer.deliveryMethod === 'home' && envio.estado === 'ok' && envio.faltaParaMinimo === 0 && envio.faltaParaGratis > 0 && (
                        <div className="pt-1">
                          <div className="h-1.5 rounded-full bg-background-200/80 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                              style={{ width: `${Math.min(100, (subtotalProductos / envio.gratisDesde) * 100)}%` }}
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] text-foreground-500">
                            {t('cart.delivery_free_missing', { amount: formatPrice(envio.faltaParaGratis) })}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Total */}
                    <div className="flex items-center justify-between px-4 py-3 bg-background-200/30">
                      <span className="text-sm font-semibold text-foreground-950">
                        {t('cart.summary_estimated_total')}
                      </span>
                      <span className="text-base font-semibold text-foreground-950 whitespace-nowrap overflow-hidden">
                        <RollingNumber value={formatPrice(estimatedTotal)} />
                      </span>
                    </div>

                    {/* Pricing disclaimer — lives with the total it explains */}
                    <p className="px-4 py-2.5 text-[10px] text-foreground-400 leading-relaxed bg-background-100/40">
                      {t('cart.estimated_note')}
                    </p>
                  </div>

                  {/* === DELIVERY METHOD === */}
                  <div id="checkout-field-deliveryMethod" className="mb-6">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-foreground-400 mb-3">
                      {t('checkout.delivery_method')}
                    </h3>
                    <div className={`grid grid-cols-2 gap-3 p-0.5 rounded-xl transition-all duration-300 ${validationErrors.deliveryMethod ? 'ring-2 ring-red-400/60' : ''}`}>
                      {/* Home Delivery Card */}
                      <button
                        type="button"
                        aria-pressed={customer.deliveryMethod === 'home'}
                        onClick={() => {
                          onCustomerChange('deliveryMethod', 'home');
                          if (customer.deliveryMethod !== 'home') {
                            onCustomerChange('preferredTime', '');
                            if (isDeliveryClosedDay(customer.preferredDate)) onCustomerChange('preferredDate', '');
                          }
                          if (validationErrors.deliveryMethod) setValidationErrors(prev => { const next = { ...prev }; delete next.deliveryMethod; return next; });
                        }}
                        className={`relative flex flex-col items-center text-center p-4 rounded-xl border-2 cursor-pointer h-full transition-all duration-300 ${
                          customer.deliveryMethod === 'home'
                            ? 'border-primary-500 bg-primary-50/50'
                            : 'border-background-200/70 bg-background-50 hover:border-background-300/80 hover:bg-background-100/50'
                        }`}
                      >
                        {customer.deliveryMethod === 'home' && (
                          <span className="absolute top-2 right-2 w-5 h-5 flex items-center justify-center rounded-full bg-primary-500 text-background-50 animate-[scaleIn_0.3s_ease-out]">
                            <i className="ri-check-line text-[11px]"></i>
                          </span>
                        )}
                        <span className={`w-10 h-10 flex items-center justify-center rounded-full mb-3 text-xl transition-all duration-300 ${
                          customer.deliveryMethod === 'home'
                            ? 'bg-primary-100 text-primary-600'
                            : 'bg-background-100 text-foreground-400'
                        }`}>
                          <i className="ri-truck-line"></i>
                        </span>
                        <span className="text-sm font-semibold text-foreground-950 mb-2 whitespace-nowrap">
                          {t('checkout.delivery_home')}
                        </span>
                        <span className="text-[11px] text-foreground-400 leading-relaxed whitespace-normal max-w-[160px]">
                          {t('checkout.delivery_home_desc')}
                        </span>
                      </button>

                      {/* Store Pickup Card */}
                      <button
                        type="button"
                        aria-pressed={customer.deliveryMethod === 'pickup'}
                        onClick={() => { onCustomerChange('deliveryMethod', 'pickup'); if (customer.deliveryMethod !== 'pickup') onCustomerChange('preferredTime', ''); setValidationErrors(prev => { const next = { ...prev }; delete next.deliveryMethod; delete next.address; delete next.city; delete next.postalCode; return next; }); }}
                        className={`relative flex flex-col items-center text-center p-4 rounded-xl border-2 cursor-pointer h-full transition-all duration-300 ${
                          customer.deliveryMethod === 'pickup'
                            ? 'border-primary-500 bg-primary-50/50'
                            : 'border-background-200/70 bg-background-50 hover:border-background-300/80 hover:bg-background-100/50'
                        }`}
                      >
                        {customer.deliveryMethod === 'pickup' && (
                          <span className="absolute top-2 right-2 w-5 h-5 flex items-center justify-center rounded-full bg-primary-500 text-background-50 animate-[scaleIn_0.3s_ease-out]">
                            <i className="ri-check-line text-[11px]"></i>
                          </span>
                        )}
                        <span className={`w-10 h-10 flex items-center justify-center rounded-full mb-3 text-xl transition-all duration-300 ${
                          customer.deliveryMethod === 'pickup'
                            ? 'bg-primary-100 text-primary-600'
                            : 'bg-background-100 text-foreground-400'
                        }`}>
                          <i className="ri-store-2-line"></i>
                        </span>
                        <span className="text-sm font-semibold text-foreground-950 mb-2 whitespace-nowrap">
                          {t('checkout.delivery_pickup')}
                        </span>
                        <span className="text-[11px] text-foreground-400 leading-relaxed whitespace-normal max-w-[160px]">
                          {t('checkout.delivery_pickup_desc')}
                        </span>
                      </button>
                    </div>
                    {validationErrors.deliveryMethod && (
                      <p className="text-xs text-red-500 mt-2 ml-0.5 flex items-center gap-1.5 animate-fadeIn">
                        <span className="w-3.5 h-3.5 flex items-center justify-center">
                          <i className="ri-error-warning-line text-xs"></i>
                        </span>
                        {validationErrors.deliveryMethod}
                      </p>
                    )}
                  </div>

                  {/* === HOME DELIVERY FIELDS (animated) === */}
                  <div
                    className={`transition-all duration-500 ease-out overflow-hidden ${
                      customer.deliveryMethod === 'home'
                        ? 'max-h-[600px] opacity-100 mb-5'
                        : 'max-h-0 opacity-0 mb-0'
                    }`}
                  >
                    <div className="space-y-3">
                      <div id="checkout-field-address">
                        <label htmlFor="checkout-input-address" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                          {t('checkout.address_label')}
                        </label>
                        <textarea
                          id="checkout-input-address"
                          placeholder={t('checkout.address_placeholder')}
                          value={customer.address}
                          onChange={e => { onCustomerChange('address', e.target.value); if (validationErrors.address) setValidationErrors(prev => { const next = { ...prev }; delete next.address; return next; }); }}
                          rows={2}
                          className={`w-full px-3.5 py-2.5 bg-background-100 border rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:ring-1 transition-all duration-200 resize-none ${validationErrors.address ? 'border-red-400 focus:border-red-500 focus:ring-red-200/40' : 'border-background-200/70 focus:border-primary-300/60 focus:ring-primary-200/40'}`}
                        />
                        {validationErrors.address && (
                          <p className="text-[11px] text-red-500 mt-1 ml-0.5 flex items-center gap-1 animate-fadeIn">
                            <span className="w-3 h-3 flex items-center justify-center"><i className="ri-error-warning-line text-[10px]"></i></span>
                            {validationErrors.address}
                          </p>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div id="checkout-field-city">
                          <label htmlFor="checkout-input-city" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                            {t('checkout.city_label')}
                          </label>
                          <input
                            id="checkout-input-city"
                            type="text"
                            value={customer.city}
                            onChange={e => { onCustomerChange('city', e.target.value); if (validationErrors.city) setValidationErrors(prev => { const next = { ...prev }; delete next.city; return next; }); }}
                            className={`w-full px-3.5 py-2.5 bg-background-100 border rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:ring-1 transition-all duration-200 ${validationErrors.city ? 'border-red-400 focus:border-red-500 focus:ring-red-200/40' : 'border-background-200/70 focus:border-primary-300/60 focus:ring-primary-200/40'}`}
                          />
                          {validationErrors.city && (
                            <p className="text-[11px] text-red-500 mt-1 ml-0.5 flex items-center gap-1 animate-fadeIn">
                              <span className="w-3 h-3 flex items-center justify-center"><i className="ri-error-warning-line text-[10px]"></i></span>
                              {validationErrors.city}
                            </p>
                          )}
                        </div>
                        <div id="checkout-field-postalCode">
                          <label htmlFor="checkout-input-postalCode" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                            {t('checkout.postal_code_label')}
                          </label>
                          <input
                            id="checkout-input-postalCode"
                            type="text"
                            value={customer.postalCode}
                            inputMode="numeric"
                            autoComplete="postal-code"
                            onBlur={e => { const cp = normalizarCp(e.target.value); if (cp.length === 5 && cp !== e.target.value) onCustomerChange('postalCode', cp); }}
                            onChange={e => { onCustomerChange('postalCode', e.target.value); if (validationErrors.postalCode) setValidationErrors(prev => { const next = { ...prev }; delete next.postalCode; return next; }); }}
                            className={`w-full px-3.5 py-2.5 bg-background-100 border rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:ring-1 transition-all duration-200 ${validationErrors.postalCode ? 'border-red-400 focus:border-red-500 focus:ring-red-200/40' : 'border-background-200/70 focus:border-primary-300/60 focus:ring-primary-200/40'}`}
                          />
                          {validationErrors.postalCode && (
                            <p className="text-[11px] text-red-500 mt-1 ml-0.5 flex items-center gap-1 animate-fadeIn">
                              <span className="w-3 h-3 flex items-center justify-center"><i className="ri-error-warning-line text-[10px]"></i></span>
                              {validationErrors.postalCode}
                            </p>
                          )}
                        </div>
                      </div>
                      {!validationErrors.postalCode && envio.estado === 'ok' && (
                        <p className="text-[11px] text-foreground-600 bg-background-100 border border-background-200/70 rounded-lg px-3 py-2 flex items-start gap-1.5 animate-fadeIn">
                          <span className="w-3.5 h-3.5 flex items-center justify-center mt-px"><i className="ri-truck-line text-xs"></i></span>
                          <span>
                            {t('checkout.delivery_quote', {
                              place: envio.localidad,
                              km: envio.km,
                              price: formatPrice(envio.tarifa),
                              free: formatPrice(envio.gratisDesde),
                            })}
                            {envio.faltaParaMinimo > 0 && (
                              <> {t('checkout.delivery_min_order', { min: formatPrice(ENVIO_PEDIDO_MINIMO) })}</>
                            )}
                          </span>
                        </p>
                      )}
                      {!validationErrors.postalCode && envio.estado === 'fuera_zona' && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/70 rounded-lg px-3 py-2 flex items-start gap-1.5 animate-fadeIn">
                          <span className="w-3.5 h-3.5 flex items-center justify-center mt-px"><i className="ri-map-pin-line text-xs"></i></span>
                          <span>{t('checkout.delivery_out_of_zone')}</span>
                        </p>
                      )}
                      <div>
                        <label htmlFor="checkout-input-deliveryInstructions" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                          {t('checkout.delivery_instructions_label')}
                          <span className="text-foreground-300 ml-1 font-normal normal-case tracking-normal">— {t('common.optional')}</span>
                        </label>
                        <input
                          id="checkout-input-deliveryInstructions"
                          type="text"
                          placeholder={t('checkout.delivery_instructions_placeholder')}
                          value={customer.deliveryInstructions}
                          onChange={e => onCustomerChange('deliveryInstructions', e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-background-100 border border-background-200/70 rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:border-primary-300/60 focus:ring-1 focus:ring-primary-200/40 transition-all duration-200"
                        />
                      </div>
                    </div>
                  </div>

                  {/* === STORE PICKUP INFO CARD (animated) === */}
                  <div
                    className={`transition-all duration-500 ease-out overflow-hidden ${
                      customer.deliveryMethod === 'pickup'
                        ? 'max-h-[500px] opacity-100 mb-5'
                        : 'max-h-0 opacity-0 mb-0'
                    }`}
                  >
                    <div className="p-5 rounded-xl bg-background-100/70 border border-background-200/60">
                      <h4 className="text-xs font-semibold text-foreground-950 mb-4 flex items-center gap-2">
                        <span className="w-6 h-6 flex items-center justify-center rounded-full bg-primary-100 text-primary-600">
                          <i className="ri-information-line text-sm"></i>
                        </span>
                        {t('checkout.pickup_info_title')}
                      </h4>

                      <div className="flex items-start gap-3 mb-4">
                        <span className="w-8 h-8 flex items-center justify-center rounded-full bg-accent-100 text-accent-600 flex-shrink-0 mt-0.5">
                          <i className="ri-map-pin-line text-base"></i>
                        </span>
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-wider text-foreground-400 mb-2">
                            {t('checkout.pickup_address_title')}
                          </p>
                          <p className="text-sm font-semibold text-foreground-950">
                            {t('checkout.pickup_address_line1')}
                          </p>
                          <p className="text-sm text-foreground-600">{t('checkout.pickup_address_line2')}</p>
                          <p className="text-sm text-foreground-600">{t('checkout.pickup_address_line3')}</p>
                          <p className="text-sm text-foreground-600">{t('checkout.pickup_address_line4')}</p>
                        </div>
                      </div>

                      <p className="text-[11px] text-foreground-500 mb-4 flex items-center gap-1.5">
                        <span className="w-4 h-4 flex items-center justify-center text-foreground-400">
                          <i className="ri-time-line text-xs"></i>
                        </span>
                        {t('checkout.pickup_hours')}
                      </p>

                      <a
                        href="https://maps.app.goo.gl/hqSHLmm6UsavZVzM6"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-background-200/70 text-foreground-700 hover:bg-background-300/60 hover:text-foreground-950 cursor-pointer whitespace-nowrap transition-all duration-200"
                      >
                        <span className="w-4 h-4 flex items-center justify-center">
                          <i className="ri-map-pin-2-line text-sm"></i>
                        </span>
                        {t('checkout.open_in_maps')}
                        <span className="w-3.5 h-3.5 flex items-center justify-center">
                          <i className="ri-arrow-right-up-line text-[11px]"></i>
                        </span>
                      </a>
                    </div>
                  </div>

                  {/* === PREFERRED DATE === */}
                  <div id="checkout-field-preferredDate" className="mb-5">
                    <h3 id="checkout-label-preferredDate" className="text-xs font-medium uppercase tracking-wider text-foreground-400 mb-3">
                      {t('checkout.preferred_date')}
                    </h3>
                    <input
                      aria-labelledby="checkout-label-preferredDate"
                      type="date"
                      value={customer.preferredDate}
                      min={new Date().toISOString().split('T')[0]}
                      onChange={e => {
                        const value = e.target.value;
                        if (customer.deliveryMethod === 'home' && isDeliveryClosedDay(value)) {
                          setValidationErrors(prev => ({ ...prev, preferredDate: t('cart.validation_delivery_closed_day') }));
                          return;
                        }
                        onCustomerChange('preferredDate', value);
                        if (validationErrors.preferredDate) setValidationErrors(prev => { const next = { ...prev }; delete next.preferredDate; return next; });
                      }}
                      className={`w-full px-3.5 py-2.5 bg-background-100 border rounded-lg text-sm text-foreground-950 focus:outline-none focus:ring-1 transition-all duration-200 cursor-pointer ${validationErrors.preferredDate ? 'border-red-400 focus:border-red-500 focus:ring-red-200/40' : 'border-background-200/70 focus:border-primary-300/60 focus:ring-primary-200/40'}`}
                    />
                    {validationErrors.preferredDate ? (
                      <p className="text-[11px] text-red-500 mt-1.5 ml-0.5 flex items-center gap-1 animate-fadeIn">
                        <span className="w-3 h-3 flex items-center justify-center"><i className="ri-error-warning-line text-[10px]"></i></span>
                        {validationErrors.preferredDate}
                      </p>
                    ) : customer.deliveryMethod === 'home' && (
                      <p className="text-[11px] text-foreground-400 mt-1.5 ml-0.5 flex items-center gap-1">
                        <span className="w-3 h-3 flex items-center justify-center"><i className="ri-information-line text-[10px]"></i></span>
                        {t('cart.validation_delivery_closed_day')}
                      </p>
                    )}
                  </div>

                  {/* === PREFERRED TIME === */}
                  <div id="checkout-field-preferredTime" className="mb-5">
                    <h3 id="checkout-label-preferredTime" className="text-xs font-medium uppercase tracking-wider text-foreground-400 mb-3">
                      {t('checkout.preferred_time')}
                    </h3>
                    <div className="relative">
                      <select
                        aria-labelledby="checkout-label-preferredTime"
                        value={customer.preferredTime}
                        onChange={e => { onCustomerChange('preferredTime', e.target.value); if (validationErrors.preferredTime) setValidationErrors(prev => { const next = { ...prev }; delete next.preferredTime; return next; }); }}
                        className={`w-full appearance-none bg-background-100 border rounded-lg pl-3.5 pr-10 py-2.5 text-sm text-foreground-950 cursor-pointer focus:outline-none focus:ring-1 transition-all duration-200 ${validationErrors.preferredTime ? 'border-red-400 focus:border-red-500 focus:ring-red-200/40' : 'border-background-200/70 focus:border-primary-300/60 focus:ring-primary-200/40'}`}
                      >
                        <option value="">{t('checkout.preferred_time_placeholder')}</option>
                        {(customer.deliveryMethod === 'home' ? DELIVERY_TIME_SLOTS : PICKUP_TIME_SLOTS).map(slot => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </select>
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center text-foreground-400 pointer-events-none">
                        <i className="ri-arrow-down-s-line text-sm"></i>
                      </span>
                    </div>
                    {validationErrors.preferredTime && (
                      <p className="text-[11px] text-red-500 mt-1.5 ml-0.5 flex items-center gap-1 animate-fadeIn">
                        <span className="w-3 h-3 flex items-center justify-center"><i className="ri-error-warning-line text-[10px]"></i></span>
                        {validationErrors.preferredTime}
                      </p>
                    )}
                  </div>

                  {/* === CUSTOMER INFO === */}
                  <div className="mb-5">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-foreground-400 mb-3">
                      {t('checkout.customer_section')}
                    </h3>
                    <div className="space-y-3">
                      <div id="checkout-field-name">
                        <label htmlFor="checkout-input-name" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                          {t('cart.customer_name_label')}
                        </label>
                        <input
                          id="checkout-input-name"
                          type="text"
                          placeholder={t('cart.customer_name_placeholder')}
                          value={customer.name}
                          onChange={e => {
                            onCustomerChange('name', e.target.value);
                            if (validationErrors.name) setValidationErrors(prev => { const next = { ...prev }; delete next.name; return next; });
                          }}
                          className={`w-full px-3.5 py-2.5 bg-background-100 border rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:ring-1 transition-all duration-200 ${
                            validationErrors.name
                              ? 'border-red-400 focus:border-red-500 focus:ring-red-200/40'
                              : 'border-background-200/70 focus:border-primary-300/60 focus:ring-primary-200/40'
                          }`}
                        />
                        {validationErrors.name && (
                          <p className="text-[11px] text-red-500 mt-1 ml-0.5 flex items-center gap-1 animate-fadeIn">
                            <span className="w-3 h-3 flex items-center justify-center"><i className="ri-error-warning-line text-[10px]"></i></span>
                            {validationErrors.name}
                          </p>
                        )}
                      </div>
                      <div id="checkout-field-phone">
                        <label htmlFor="checkout-input-phone" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                          {t('cart.customer_phone_label')}
                        </label>
                        <input
                          id="checkout-input-phone"
                          type="text"
                          placeholder={t('cart.customer_phone_placeholder')}
                          value={customer.phone}
                          onChange={e => {
                            onCustomerChange('phone', e.target.value);
                            if (validationErrors.phone) setValidationErrors(prev => { const next = { ...prev }; delete next.phone; return next; });
                          }}
                          className={`w-full px-3.5 py-2.5 bg-background-100 border rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:ring-1 transition-all duration-200 ${
                            validationErrors.phone
                              ? 'border-red-400 focus:border-red-500 focus:ring-red-200/40'
                              : 'border-background-200/70 focus:border-primary-300/60 focus:ring-primary-200/40'
                          }`}
                        />
                        {validationErrors.phone && (
                          <p className="text-[11px] text-red-500 mt-1 ml-0.5 flex items-center gap-1 animate-fadeIn">
                            <span className="w-3 h-3 flex items-center justify-center"><i className="ri-error-warning-line text-[10px]"></i></span>
                            {validationErrors.phone}
                          </p>
                        )}
                      </div>
                      <p className="text-[10px] text-foreground-400 mt-1">
                        {t('cart.customer_phone_hint')}
                      </p>
                      <div>
                        <label htmlFor="checkout-input-email" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                          {t('cart.customer_email_label')}
                        </label>
                        <input
                          id="checkout-input-email"
                          type="email"
                          placeholder={t('checkout.customer_email_placeholder')}
                          value={customer.email}
                          onChange={e => onCustomerChange('email', e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-background-100 border border-background-200/70 rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:border-primary-300/60 focus:ring-1 focus:ring-primary-200/40 transition-all duration-200"
                        />
                      </div>
                      <div>
                        <label htmlFor="checkout-input-business" className="block text-[10px] uppercase tracking-wider text-foreground-400 mb-1.5">
                          {t('cart.customer_business_label')}
                        </label>
                        <input
                          id="checkout-input-business"
                          type="text"
                          placeholder={t('cart.customer_business_placeholder')}
                          value={customer.business}
                          onChange={e => onCustomerChange('business', e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-background-100 border border-background-200/70 rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:border-primary-300/60 focus:ring-1 focus:ring-primary-200/40 transition-all duration-200"
                        />
                      </div>
                    </div>
                  </div>

                  {/* === ORDER NOTES === */}
                  <div className="mb-5">
                    <div className="flex items-center gap-1 mb-1.5">
                      <h3 className="text-xs font-medium text-foreground-400">
                        {t('cart.notes_title')}
                      </h3>
                      <span className="group relative w-3.5 h-3.5 flex items-center justify-center text-foreground-300 hover:text-foreground-500 cursor-help transition-colors duration-200">
                        <i className="ri-information-line text-[11px]"></i>
                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-[220px] px-3 py-2 bg-foreground-800 text-background-50 rounded-lg text-[10px] leading-relaxed font-normal normal-case tracking-normal opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 pointer-events-none z-20 whitespace-normal">
                          {t('cart.notes_tooltip')}
                          <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-foreground-800"></span>
                        </span>
                      </span>
                    </div>
                    <p className="text-[10px] text-foreground-400/70 leading-relaxed mb-2.5">
                      {t('cart.notes_helper')}
                    </p>
                    <textarea
                      placeholder={t('cart.notes_placeholder')}
                      value={customer.notes}
                      onChange={e => onCustomerChange('notes', e.target.value)}
                      rows={2}
                      maxLength={500}
                      className="w-full px-3.5 py-2.5 bg-background-100 border border-background-200/70 rounded-lg text-sm text-foreground-950 placeholder:text-foreground-400 focus:outline-none focus:border-primary-300/60 focus:ring-1 focus:ring-primary-200/40 transition-all duration-200 resize-none"
                    />
                    <p className="text-[10px] text-foreground-400 mt-1.5 text-right">
                      {customer.notes.length}/500
                    </p>
                  </div>

                  {/* === PAYMENT METHOD — last question before confirming === */}
                  <div id="checkout-field-paymentMethod" className="mb-6">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-foreground-400 mb-3">
                      {t('cart.payment_method_title')}
                    </h3>

                    {allowAccountPayment && (
                      <button
                        type="button"
                        aria-pressed={paymentChoice === 'account'}
                        onClick={() => {
                          setPaymentChoice('account');
                          if (validationErrors.paymentMethod) setValidationErrors(prev => { const next = { ...prev }; delete next.paymentMethod; return next; });
                        }}
                        className={`w-full flex items-center gap-3 p-4 rounded-xl border-2 mb-3 text-left cursor-pointer transition-all duration-300 ${
                          paymentChoice === 'account'
                            ? 'border-primary-500 bg-primary-50/50'
                            : 'border-background-200/70 bg-background-50 hover:border-background-300/80 hover:bg-background-100/50'
                        }`}
                      >
                        <span className={`w-10 h-10 flex items-center justify-center rounded-full flex-shrink-0 text-xl transition-all duration-300 ${
                          paymentChoice === 'account' ? 'bg-primary-100 text-primary-600' : 'bg-background-100 text-foreground-400'
                        }`}>
                          <i className="ri-file-list-3-line"></i>
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-foreground-950">{t('cart.payment_account')}</span>
                          <span className="block text-[11px] text-foreground-400 leading-relaxed">{t('cart.payment_account_desc')}</span>
                        </span>
                        {paymentChoice === 'account' && (
                          <span className="ml-auto w-5 h-5 flex items-center justify-center rounded-full bg-primary-500 text-background-50 flex-shrink-0 animate-[scaleIn_0.3s_ease-out]">
                            <i className="ri-check-line text-[11px]"></i>
                          </span>
                        )}
                      </button>
                    )}

                    <div className={`grid grid-cols-2 gap-3 p-0.5 rounded-xl transition-all duration-300 ${validationErrors.paymentMethod ? 'ring-2 ring-red-400/60' : ''}`}>
                      {/* Pay locally */}
                      <button
                        type="button"
                        aria-pressed={paymentChoice === 'local'}
                        onClick={() => { setPaymentChoice('local'); if (validationErrors.paymentMethod) setValidationErrors(prev => { const next = { ...prev }; delete next.paymentMethod; return next; }); }}
                        className={`relative flex flex-col items-center text-center p-4 rounded-xl border-2 cursor-pointer h-full transition-all duration-300 ${
                          paymentChoice === 'local'
                            ? 'border-primary-500 bg-primary-50/50'
                            : 'border-background-200/70 bg-background-50 hover:border-background-300/80 hover:bg-background-100/50'
                        }`}
                      >
                        {paymentChoice === 'local' && (
                          <span className="absolute top-2 right-2 w-5 h-5 flex items-center justify-center rounded-full bg-primary-500 text-background-50 animate-[scaleIn_0.3s_ease-out]">
                            <i className="ri-check-line text-[11px]"></i>
                          </span>
                        )}
                        <span className={`w-10 h-10 flex items-center justify-center rounded-full mb-3 text-xl transition-all duration-300 ${
                          paymentChoice === 'local'
                            ? 'bg-primary-100 text-primary-600'
                            : 'bg-background-100 text-foreground-400'
                        }`}>
                          <i className="ri-store-2-line"></i>
                        </span>
                        <span className="text-sm font-semibold text-foreground-950 mb-2 whitespace-nowrap">
                          {t('cart.payment_local')}
                        </span>
                        <span className="text-[11px] text-foreground-400 leading-relaxed whitespace-normal max-w-[160px]">
                          {t('cart.payment_local_desc')}
                        </span>
                      </button>

                      {/* Pay online */}
                      <button
                        type="button"
                        disabled={!PAGO_ONLINE_DISPONIBLE}
                        aria-pressed={paymentChoice === 'online'}
                        onClick={() => { setPaymentChoice('online'); if (validationErrors.paymentMethod) setValidationErrors(prev => { const next = { ...prev }; delete next.paymentMethod; return next; }); }}
                        className={`relative flex flex-col items-center text-center p-4 rounded-xl border-2 h-full transition-all duration-300 ${
                          !PAGO_ONLINE_DISPONIBLE
                            ? 'border-dashed border-background-200/70 bg-background-100/50 cursor-not-allowed'
                            : paymentChoice === 'online'
                              ? 'border-primary-500 bg-primary-50/50 cursor-pointer'
                              : 'border-background-200/70 bg-background-50 hover:border-background-300/80 hover:bg-background-100/50 cursor-pointer'
                        }`}
                      >
                        {paymentChoice === 'online' && (
                          <span className="absolute top-2 right-2 w-5 h-5 flex items-center justify-center rounded-full bg-primary-500 text-background-50 animate-[scaleIn_0.3s_ease-out]">
                            <i className="ri-check-line text-[11px]"></i>
                          </span>
                        )}
                        <span className={`w-10 h-10 flex items-center justify-center rounded-full mb-3 text-xl transition-all duration-300 ${
                          paymentChoice === 'online'
                            ? 'bg-primary-100 text-primary-600'
                            : 'bg-background-100 text-foreground-400'
                        }`}>
                          <i className="ri-secure-payment-line"></i>
                        </span>
                        <span className="text-sm font-semibold text-foreground-950 mb-2 whitespace-nowrap">
                          {t(PAGO_ONLINE_DISPONIBLE ? 'cart.payment_online' : 'cart.payment_online_soon')}
                        </span>
                        <span className="text-[11px] text-foreground-400 leading-relaxed whitespace-normal max-w-[160px]">
                          {t(PAGO_ONLINE_DISPONIBLE ? 'cart.payment_online_desc' : 'cart.payment_online_soon_desc')}
                        </span>
                      </button>
                    </div>
                    {validationErrors.paymentMethod && (
                      <p className="text-xs text-red-500 mt-2 ml-0.5 flex items-center gap-1.5 animate-fadeIn">
                        <span className="w-3.5 h-3.5 flex items-center justify-center">
                          <i className="ri-error-warning-line text-xs"></i>
                        </span>
                        {validationErrors.paymentMethod}
                      </p>
                    )}
                  </div>

                  {/* Confirm area — this used to be a footer pinned below the
                      scrollable body, always visible even before the form
                      was filled in. It's now just the last thing in the
                      scroll, same as any other section, so nothing to
                      confirm shows up until you've actually scrolled
                      through the whole form. */}
                  <div className="pt-4 pb-2 space-y-2.5 border-t border-background-200/60">
              {Object.keys(validationErrors).length > 0 && (
                <p className="text-xs text-red-500 text-center leading-relaxed flex items-center justify-center gap-1.5">
                  <span className="w-3.5 h-3.5 flex items-center justify-center">
                    <i className="ri-error-warning-line text-xs"></i>
                  </span>
                  {t('cart.validation_general')}
                </p>
              )}

              {paymentError && (
                <p className="text-xs text-red-500 text-center leading-relaxed flex items-center justify-center gap-1.5">
                  <span className="w-3.5 h-3.5 flex items-center justify-center">
                    <i className="ri-error-warning-line text-xs"></i>
                  </span>
                  {paymentError}
                </p>
              )}

              {/* ── Cloudflare Turnstile placeholder (hidden when disabled) ── */}
              <TurnstileWidget onTokenReceived={turnstile.onTokenReceived} />

              {/* The local/online choice itself is the last question in the
                  form above (id="checkout-field-paymentMethod"), same
                  treatment as delivery method, date and time. It stays in
                  the normal scroll instead of pinned here, so this action
                  only comes into view once the rest of the form has. */}

              {/* Default action: WhatsApp order. Shown until "online" is
                  chosen above; if payment method wasn't chosen at all yet,
                  validateOrder() catches it and scrolls up to that field,
                  same as any other required field. */}
              {paymentChoice !== 'online' && paymentChoice !== 'account' && (
                <button
                  type="button"
                  disabled={isTurnstileEnabled() && !turnstile.verified}
                  onClick={handleSendOrder}
                  className={`w-full py-3 rounded-full text-sm font-semibold cursor-pointer whitespace-nowrap transition-all duration-300 ${
                    isTurnstileEnabled() && !turnstile.verified
                      ? 'bg-background-200/70 text-foreground-400 cursor-not-allowed'
                      : 'bg-primary-500 text-background-50 hover:bg-primary-600 active:scale-[0.98]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 overflow-hidden">
                    <span>{t('cart.confirm_order')} · </span>
                    <RollingNumber value={formatPrice(estimatedTotal)} />
                  </span>
                </button>
              )}

              {paymentChoice === 'account' && (
                <button
                  type="button"
                  disabled={isTurnstileEnabled() && !turnstile.verified}
                  onClick={handleChargeToAccount}
                  className={`w-full py-3 rounded-full text-sm font-semibold cursor-pointer whitespace-nowrap transition-all duration-300 ${
                    isTurnstileEnabled() && !turnstile.verified
                      ? 'bg-background-200/70 text-foreground-400 cursor-not-allowed'
                      : 'bg-primary-500 text-background-50 hover:bg-primary-600 active:scale-[0.98]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 overflow-hidden">
                    <span>{t('cart.account_confirm_button')} · </span>
                    <RollingNumber value={formatPrice(estimatedTotal)} />
                  </span>
                </button>
              )}

              {/* Online chosen: card / Bizum sub-choice, side by side */}
              {PAGO_ONLINE_DISPONIBLE && paymentChoice === 'online' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={payingWithCard || (isTurnstileEnabled() && !turnstile.verified)}
                    onClick={handlePayWithCard}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl text-[11px] font-semibold leading-tight text-center cursor-pointer transition-all duration-300 ${
                      payingWithCard || (isTurnstileEnabled() && !turnstile.verified)
                        ? 'bg-background-200/70 text-foreground-400 cursor-not-allowed'
                        : 'bg-foreground-950 text-background-50 hover:bg-foreground-800 active:scale-[0.98]'
                    }`}
                  >
                    <i className={`text-base ${payingWithCard ? 'ri-loader-4-line animate-spin' : 'ri-bank-card-line'}`}></i>
                    {payingWithCard ? t('cart.card_payment_loading') : t('cart.card_payment_button')}
                  </button>
                  <button
                    type="button"
                    disabled={payingWithBizum || (isTurnstileEnabled() && !turnstile.verified)}
                    onClick={handlePayWithBizum}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl text-[11px] font-semibold leading-tight text-center cursor-pointer transition-all duration-300 ${
                      payingWithBizum || (isTurnstileEnabled() && !turnstile.verified)
                        ? 'bg-background-200/70 text-foreground-400 cursor-not-allowed'
                        : 'bg-sky-500 text-background-50 hover:bg-sky-600 active:scale-[0.98]'
                    }`}
                  >
                    <i className={`text-base ${payingWithBizum ? 'ri-loader-4-line animate-spin' : 'ri-smartphone-line'}`}></i>
                    {payingWithBizum ? t('cart.bizum_payment_loading') : t('cart.bizum_payment_button')}
                  </button>
                </div>
              )}

              {/* Utility links — preview & clear, kept lightweight on purpose */}
              <div className="flex items-center justify-center gap-5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!validateOrder()) return;
                      setShowPreview(true);
                    }}
                    className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium text-foreground-500 hover:text-foreground-950 cursor-pointer whitespace-nowrap transition-colors duration-200"
                  >
                    <i className="ri-eye-line text-sm"></i>
                    {t('cart.preview_button')}
                  </button>
                  <span className="w-px h-3.5 bg-background-300/70" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm(true)}
                    className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium text-foreground-400 hover:text-red-500 cursor-pointer whitespace-nowrap transition-colors duration-200"
                  >
                    <i className="ri-delete-bin-line text-sm"></i>
                    {t('cart.clear')}
                  </button>
                </div>

              {/* Legal notice — smallest, least urgent line, last */}
              <p className="text-[10px] text-foreground-400 text-center leading-relaxed px-2">
                {t('cart.privacy_notice_pre')}{' '}
                <a
                  href="/privacidad"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-foreground-600"
                >
                  {t('cart.privacy_notice_link')}
                </a>
                .
              </p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* === LOAD ORDER CONFIRMATION DIALOG === */}
        {pendingOrderId !== null && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-background-50/95 backdrop-blur-sm px-6 text-center"
            role="dialog"
            aria-modal="true"
            aria-label={t('cart.buy_again_dialog_title')}
          >
            <span className="w-14 h-14 flex items-center justify-center rounded-full bg-background-100 text-foreground-500 mb-5">
              <i className="ri-refresh-line text-2xl"></i>
            </span>
            <h3 className="text-lg font-heading font-semibold text-foreground-950 mb-2">
              {t('cart.buy_again_dialog_title')}
            </h3>
            <p className="text-sm text-foreground-500 mb-8 max-w-[260px] leading-relaxed">
              {t('cart.buy_again_dialog_text')}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setPendingOrderId(null)}
                className="px-5 py-2.5 rounded-full text-sm font-medium text-foreground-600 bg-background-100 hover:bg-background-200/70 cursor-pointer whitespace-nowrap transition-all duration-200"
              >
                {t('cart.buy_again_cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadOrder(pendingOrderId);
                  setPendingOrderId(null);
                }}
                className="px-5 py-2.5 rounded-full text-sm font-medium text-background-50 bg-primary-500 hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-all duration-200 active:scale-[0.98]"
              >
                {t('cart.buy_again_load')}
              </button>
            </div>
          </div>
        )}

        {/* === ORDER HISTORY DETAIL MODAL === */}
        {viewOrder && (
          <div
            className="absolute inset-0 z-20 flex flex-col bg-background-50"
            role="dialog"
            aria-modal="true"
            aria-label={t('cart.order_history_detail_title')}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-background-200/60 flex-shrink-0">
              <h2 className="text-lg font-heading font-semibold text-foreground-950">
                {t('cart.order_history_detail_title')}
              </h2>
              <button
                type="button"
                onClick={() => setViewOrderId(null)}
                className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-full text-foreground-400 hover:text-foreground-950 hover:bg-background-100 cursor-pointer whitespace-nowrap transition-all duration-200"
                aria-label={t('common.close')}
              >
                <i className="ri-close-line text-lg"></i>
              </button>
            </div>

            {/* Modal body - itemized ticket */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
              <div className="rounded-lg bg-background-100/50 border border-background-200/50 overflow-hidden">
                {/* Ticket header */}
                <div className="flex items-center gap-2.5 px-4 pt-4 pb-3 border-b border-dashed border-background-300/80">
                  <span className="w-7 h-7 flex items-center justify-center rounded-full bg-primary-100 text-primary-600 flex-shrink-0">
                    <i className="ri-file-list-3-line text-sm"></i>
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-950">
                      {t('cart.summary_title')}
                    </h3>
                    <p className="text-[10px] text-foreground-400 tabular-nums">{viewOrderDate}</p>
                  </div>
                </div>

                {/* Itemized lines */}
                <div className="px-4 py-3 border-b border-dashed border-background-300/80 space-y-2.5">
                  {viewOrder.items.map((item, idx) => {
                    const product = productMap.get(item.productId);
                    const prepLabel = PREPARATIONS.find(p => p.key === item.preparation)?.labelKey;
                    const pricePerKg = product ? extractPricePerKg(product.precio) : null;
                    const itemSubtotal = pricePerKg !== null ? pricePerKg * item.kg : null;
                    return (
                      <div key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground-800 truncate">
                            {product ? pickLang(product, 'nombre', i18n.language) : item.productId}
                          </p>
                          <p className="text-[10px] text-foreground-400 tabular-nums">
                            {item.piezas ? formatPiezas(item.piezas, item.kg) : product ? formatCantidad(item.kg, product.precio) : formatKg(item.kg)}
                            {pricePerKg !== null && ` × ${pricePerKg} ${esPorUnidad(product?.precio ?? '') ? '€/ud' : t('cart.price_label')}`}
                            {prepLabel && ` · ${t(prepLabel as any)}`}
                          </p>
                          {item.note && (
                            <p className="text-[10px] text-foreground-400 italic mt-0.5 truncate">{item.note}</p>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-foreground-950 tabular-nums whitespace-nowrap flex-shrink-0">
                          {itemSubtotal !== null ? formatPrice(itemSubtotal) : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Totals block */}
                <div className="px-4 py-3 space-y-2 border-b border-dashed border-background-300/80">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-foreground-500">
                      {t('checkout.delivery_method')}
                    </span>
                    <span className="text-sm font-semibold text-foreground-950 inline-flex items-center gap-1.5">
                      <i className={viewOrder.deliveryMethod === 'home' ? 'ri-truck-line' : 'ri-store-2-line'}></i>
                      {viewOrder.deliveryMethod === 'home' ? t('checkout.delivery_home') : t('checkout.delivery_pickup')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-foreground-500">
                      {t('cart.summary_products')}
                    </span>
                    <span className="text-sm font-semibold text-foreground-950 tabular-nums">
                      {viewOrder.items.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-foreground-500">
                      {t('cart.order_history_detail_weight')}
                    </span>
                    <span className="text-sm font-semibold text-foreground-950 tabular-nums">
                      {formatKg(viewOrderWeight)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-foreground-500">
                      {t('cart.summary_subtotal')}
                    </span>
                    <span className="text-sm font-semibold text-foreground-950 tabular-nums">
                      {formatPrice(viewOrderSubtotal)}
                    </span>
                  </div>
                  {viewOrder.deliveryMethod === 'home' && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-foreground-500">
                        {t('cart.summary_delivery_cost')}
                      </span>
                      <span className="text-sm font-semibold text-foreground-950 tabular-nums">
                        {formatPrice(viewOrderDeliveryCost)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Total */}
                <div className="flex items-center justify-between px-4 py-3 bg-background-200/30">
                  <span className="text-sm font-semibold text-foreground-950">
                    {t('cart.summary_estimated_total')}
                  </span>
                  <span className="text-base font-semibold text-foreground-950 whitespace-nowrap">
                    {formatPrice(viewOrderTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal footer */}
            <div className="px-5 py-4 border-t border-background-200/60 flex-shrink-0 space-y-2">
              <button
                type="button"
                onClick={() => {
                  const orderId = viewOrder.id;
                  setViewOrderId(null);
                  setPendingOrderId(orderId);
                }}
                className="w-full py-3 rounded-full text-sm font-semibold bg-primary-500 text-background-50 hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-all duration-300 active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 flex items-center justify-center">
                    <i className="ri-refresh-line text-sm"></i>
                  </span>
                  {t('cart.order_history_reorder')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setViewOrderId(null)}
                className="w-full py-2 text-xs text-foreground-400 hover:text-foreground-600 cursor-pointer whitespace-nowrap transition-colors duration-200"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        )}

        {/* === PREVIEW MODAL === */}
        {showPreview && (
          <div
            className="absolute inset-0 z-10 flex flex-col bg-background-50"
            role="dialog"
            aria-modal="true"
            aria-label={t('cart.preview_title')}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-background-200/60 flex-shrink-0">
              <h2 className="text-lg font-heading font-semibold text-foreground-950">
                {t('cart.preview_title')}
              </h2>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="w-9 h-9 flex items-center justify-center rounded-full text-foreground-400 hover:text-foreground-950 hover:bg-background-100 cursor-pointer whitespace-nowrap transition-all duration-200"
                aria-label={t('common.close')}
              >
                <i className="ri-close-line text-lg"></i>
              </button>
            </div>

            {/* Modal body - message preview */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
              <div className="mb-4 p-3 rounded-lg bg-primary-50/40 border border-primary-200/50">
                <p className="text-xs text-foreground-500 flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 flex items-center justify-center text-primary-500">
                    <i className="ri-eye-line text-xs"></i>
                  </span>
                  {t('cart.preview_hint')}
                </p>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm text-foreground-950 leading-relaxed bg-background-100 border border-background-200/60 rounded-lg p-4 select-all">
                {generateWhatsAppMessage({
                  customer,
                  items,
                  totalProducts,
                  totalWeight,
                  subTotalAmount,
                  deliveryCost,
                  deliveryDetail,
                  getProductName: (productId) => {
                    const product = productMap.get(productId);
                    return product ? pickLang(product, 'nombre', i18n.language) : productId;
                  },
                  getPreparationLabel: (prep) => t(`cart.prep_${prep}` as any),
                  productMap,
                })}
              </pre>
            </div>

            {/* Modal footer */}
            <div className="px-5 py-4 border-t border-background-200/60 flex-shrink-0 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowPreview(false);
                  handleSendOrder();
                }}
                disabled={isEmpty}
                className={`w-full py-3 rounded-full text-sm font-semibold cursor-pointer whitespace-nowrap transition-all duration-300 ${
                  isEmpty
                    ? 'bg-background-200/70 text-foreground-400 cursor-not-allowed'
                    : 'bg-emerald-500 text-background-50 hover:bg-emerald-600 active:scale-[0.98]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 flex items-center justify-center">
                    <i className="ri-whatsapp-line text-sm"></i>
                  </span>
                  {t('cart.preview_send')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="w-full py-2 text-xs text-foreground-400 hover:text-foreground-600 cursor-pointer whitespace-nowrap transition-colors duration-200"
              >
                {t('cart.preview_back')}
              </button>
            </div>
          </div>
        )}

        {/* === ORDER CONFIRMED POPUP === */}
        {orderConfirmed && (
          <div
            className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-background-50 px-6 text-center"
            role="dialog"
            aria-modal="true"
            aria-label={t('cart.confirmation_title')}
          >
            <span className="w-14 h-14 flex items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-5 animate-[scaleIn_0.3s_ease-out]">
              <i className="ri-checkbox-circle-line text-3xl"></i>
            </span>
            <h3 className="text-lg font-heading font-semibold text-foreground-950 mb-2">
              {confirmationKind === 'account' ? t('cart.account_confirmation_title') : t('cart.confirmation_title')}
            </h3>
            <p className="text-sm text-foreground-500 mb-8 max-w-[280px] leading-relaxed">
              {confirmationKind === 'account' ? t('cart.account_confirmation_text') : t('cart.confirmation_text')}
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="px-6 py-2.5 rounded-full text-sm font-medium text-background-50 bg-primary-500 hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-all duration-200 active:scale-[0.98]"
            >
              {t('cart.confirmation_close')}
            </button>
          </div>
        )}

      </div>
    </div>
  );
}