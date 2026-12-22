/**
 * Coste del envío a domicilio según el código postal.
 *
 *   envío = SALIDA + POR_KM × km (redondeado a 0,50 €)
 *
 * Los km son por carretera desde la tienda (Calle Jesús Aramburu 1,
 * Erandio) hasta el centro de cada código postal de Bizkaia: calculados
 * una vez con OpenStreetMap (Nominatim + OSRM) el 22-12-2026; Santurtzi
 * corregido a mano porque la ruta cruzaba por el Puente Colgante.
 *
 * Barakaldo tiene precio especial (le pilla a David de camino a casa): se
 * cobra como si estuviera junto a la tienda.
 *
 * Fuera de Bizkaia (o un CP que no está en la tabla) no hay reparto: se
 * ofrece la recogida en tienda o consultar por WhatsApp.
 *
 * OJO: la Edge Function crear-sesion-pago-stripe aún cobra 3,50 € fijos.
 * Mientras el pago online siga desactivado da igual; antes de activarlo,
 * llevar este cálculo allí también.
 */

/** Precio de salida, €. */
export const ENVIO_SALIDA = 2;
/** € por km de ida. */
export const ENVIO_POR_KM = 0.25;
/** Hasta estos km se cobra solo la salida. */
export const ENVIO_KM_SOLO_SALIDA = 3;
/** Pedido mínimo (productos, estimado) para hacer envío a domicilio, €. */
export const ENVIO_PEDIDO_MINIMO = 30;
/** Envío gratis a partir de este importe de productos, según los km. */
export const ENVIO_GRATIS_TRAMOS: ReadonlyArray<{ hastaKm: number; gratisDesde: number }> = [
  { hastaKm: 3, gratisDesde: 60 },
  { hastaKm: 6, gratisDesde: 75 },
  { hastaKm: 10, gratisDesde: 90 },
  { hastaKm: 20, gratisDesde: 120 },
  { hastaKm: Infinity, gratisDesde: 180 },
];
/** CPs con precio especial (como si estuvieran junto a la tienda). */
export const ENVIO_CP_ESPECIAL: ReadonlySet<string> = new Set(['48900', '48901', '48902', '48903']);

/** CP → [km por carretera desde la tienda, localidad]. */
export const ENVIO_KM_POR_CP: Readonly<Record<string, readonly [number, string]>> = {
  '48001': [10.1, 'Bilbao'],
  '48002': [9.5, 'Bilbao'],
  '48003': [13.7, 'Bilbao'],
  '48004': [12, 'Bilbao'],
  '48005': [11.2, 'Bilbao'],
  '48006': [12.2, 'Bilbao'],
  '48007': [10.6, 'Bilbao'],
  '48008': [10.4, 'Bilbao'],
  '48009': [9.3, 'Bilbao'],
  '48010': [7.6, 'Bilbao'],
  '48011': [7.2, 'Bilbao'],
  '48012': [8.1, 'Bilbao'],
  '48013': [6.1, 'Bilbao'],
  '48014': [5.4, 'Bilbao'],
  '48015': [7.2, 'Bilbao'],
  '48100': [21.1, 'Mungia'],
  '48110': [23.2, 'Gatika'],
  '48111': [13.3, 'Laukiz'],
  '48112': [25, 'Maruri-Jatabe'],
  '48113': [23, 'Gamiz-Fika'],
  '48114': [29.6, 'Arrieta'],
  '48115': [28.9, 'Morga'],
  '48116': [28.1, 'Fruiz'],
  '48120': [26, 'Meñaka'],
  '48130': [32.2, 'Bakio'],
  '48140': [33.5, 'Igorre'],
  '48141': [40.6, 'Dima'],
  '48142': [38.6, 'Artea'],
  '48143': [40.5, 'Areatza'],
  '48144': [41.5, 'Zeanuri'],
  '48145': [63.6, 'Ubide'],
  '48150': [6.9, 'Sondika'],
  '48160': [13.5, 'Derio'],
  '48170': [14.1, 'Zamudio'],
  '48180': [7.3, 'Loiu'],
  '48190': [28.8, 'Sopuerta'],
  '48191': [31.9, 'Galdames'],
  '48192': [24.2, 'Gordexola'],
  '48194': [24.4, 'Gordexola'],
  '48195': [22.5, 'Larrabetzu'],
  '48196': [16.4, 'Lezama'],
  '48200': [38.6, 'Durango'],
  '48210': [55.7, 'Otxandio'],
  '48211': [62.2, 'Abadiño'],
  '48212': [42.9, 'Mañaria'],
  '48213': [40.5, 'Izurtza'],
  '48215': [38.7, 'Iurreta'],
  '48220': [41.7, 'Abadiño'],
  '48230': [48.2, 'Elorrio'],
  '48240': [44.6, 'Berriz'],
  '48249': [43.2, 'Berriz'],
  '48250': [46.3, 'Zaldibar'],
  '48260': [49.9, 'Ermua'],
  '48269': [52.2, 'Mallabia'],
  '48270': [58, 'Markina-Xemein'],
  '48276': [59.8, 'Markina-Xemein'],
  '48277': [59.5, 'Etxebarria'],
  '48278': [56.2, 'Ziortza-Bolibar'],
  '48280': [72.5, 'Lekeitio'],
  '48287': [54, 'Ea'],
  '48288': [56.6, 'Ispaster'],
  '48289': [70, 'Amoroto'],
  '48291': [48.2, 'Atxondo'],
  '48300': [40.4, 'Gernika-Lumo'],
  '48309': [35.3, 'Errigoiti'],
  '48310': [52.7, 'Elantxobe'],
  '48311': [53.3, 'Ibarrangelu'],
  '48312': [49.8, 'Nabarniz'],
  '48313': [48.7, 'Ereño'],
  '48314': [46, 'Gautegiz Arteaga'],
  '48315': [44, 'Kortezubi'],
  '48320': [41.4, 'Ajangiz'],
  '48330': [29.9, 'Lemoa'],
  '48340': [27.5, 'Amorebieta-Etxano'],
  '48350': [45.8, 'Busturia'],
  '48360': [41.4, 'Mundaka'],
  '48370': [38.3, 'Bermeo'],
  '48380': [51.5, 'Aulesti'],
  '48381': [45.8, 'Munitibar'],
  '48382': [43.3, 'Mendata'],
  '48383': [44.1, 'Arratzu'],
  '48390': [26.4, 'Bedia'],
  '48391': [37.2, 'Muxika'],
  '48392': [35.5, 'Muxika'],
  '48393': [44, 'Forua'],
  '48394': [46.6, 'Murueta'],
  '48395': [43.1, 'Sukarrieta'],
  '48410': [35, 'Orozko'],
  '48419': [40.4, 'Orozko'],
  '48450': [15, 'Etxebarri'],
  '48460': [49.5, 'Orduña'],
  '48480': [21.9, 'Arrigorriaga'],
  '48490': [23.4, 'Ugao-Miraballes'],
  '48498': [27.8, 'Arakaldo'],
  '48499': [27, 'Zeberio'],
  '48500': [18.1, 'Abanto-Zierbena'],
  '48508': [19.1, 'Zierbena'],
  '48510': [10, 'Trapagaran'],
  '48520': [22.9, 'Trapagaran'],
  '48530': [12.9, 'Ortuella'],
  '48550': [21.5, 'Muskiz'],
  '48600': [13.4, 'Sopela'],
  '48610': [19, 'Urduliz'],
  '48620': [30.5, 'Plentzia'],
  '48630': [22.5, 'Gorliz'],
  '48640': [12.3, 'Berango'],
  '48650': [17, 'Barrika'],
  '48700': [68.9, 'Ondarroa'],
  '48710': [63.4, 'Berriatua'],
  '48800': [37.8, 'Balmaseda'],
  '48810': [13.2, 'Alonsotegi'],
  '48820': [16.6, 'Güeñes'],
  '48830': [21.9, 'Güeñes'],
  '48840': [21.7, 'Güeñes'],
  '48850': [27.9, 'Zalla'],
  '48860': [30.3, 'Zalla'],
  '48869': [32, 'Zalla'],
  '48870': [35.3, 'Zalla'],
  '48879': [39.8, 'Artzentales'],
  '48880': [47.8, 'Trucios-Turtzioz'],
  '48890': [58.8, 'Karrantza'],
  '48891': [65.7, 'Karrantza'],
  '48895': [82.3, 'Lanestosa'],
  '48900': [7.3, 'Barakaldo'],
  '48901': [6.5, 'Barakaldo'],
  '48902': [6.4, 'Barakaldo'],
  '48903': [6.8, 'Barakaldo'],
  '48910': [10.6, 'Sestao'],
  '48920': [12.3, 'Portugalete'],
  '48930': [5.5, 'Getxo'],
  '48940': [4.5, 'Leioa'],
  '48950': [0.9, 'Erandio'],
  '48960': [21.4, 'Galdakao'],
  '48970': [19, 'Basauri'],
  '48980': [14.5, 'Santurtzi'],
  '48990': [10.8, 'Getxo'],
  '48991': [10.2, 'Getxo'],
  '48992': [9.3, 'Getxo'],
  '48993': [12.7, 'Getxo'],
  '48998': [10.1, 'Getxo'],
};

export type EnvioCalculo =
  | { estado: 'sin_cp' }
  | { estado: 'fuera_zona'; cp: string }
  | {
      estado: 'ok';
      cp: string;
      localidad: string;
      km: number;
      /** Coste del envío según la distancia, antes de aplicar el gratis. */
      tarifa: number;
      /** Lo que se cobra: 0 si el pedido llega al importe de envío gratis. */
      coste: number;
      gratisDesde: number;
      /** Lo que falta de productos para el envío gratis (0 si ya llega). */
      faltaParaGratis: number;
      /** Lo que falta para el pedido mínimo de envío (0 si ya llega). */
      faltaParaMinimo: number;
    };

const redondear50 = (n: number) => Math.round(n * 2) / 2;
const centimos = (n: number) => Math.round(n * 100) / 100;

export function normalizarCp(cp: string): string {
  return cp.replace(/\D/g, '').slice(0, 5);
}

/** Calcula el envío para un CP y un importe estimado de productos (€). */
export function calcularEnvio(cpTexto: string, subtotal: number): EnvioCalculo {
  const cp = normalizarCp(cpTexto);
  if (cp.length < 5) return { estado: 'sin_cp' };
  const fila = ENVIO_KM_POR_CP[cp];
  if (!fila) return { estado: 'fuera_zona', cp };
  const [kmExacto, localidad] = fila;
  // Km enteros: así «10,1 km» no salta de tramo por una décima.
  const km = Math.round(kmExacto);
  const kmTarifa = ENVIO_CP_ESPECIAL.has(cp) ? 0 : km;
  const tarifa = kmTarifa <= ENVIO_KM_SOLO_SALIDA
    ? ENVIO_SALIDA
    : redondear50(ENVIO_SALIDA + ENVIO_POR_KM * kmTarifa);
  const gratisDesde = ENVIO_GRATIS_TRAMOS.find(t => kmTarifa <= t.hastaKm)!.gratisDesde;
  const gratis = subtotal >= gratisDesde;
  return {
    estado: 'ok',
    cp,
    localidad,
    km,
    tarifa,
    coste: gratis ? 0 : tarifa,
    gratisDesde,
    faltaParaGratis: gratis ? 0 : centimos(gratisDesde - subtotal),
    faltaParaMinimo: Math.max(0, centimos(ENVIO_PEDIDO_MINIMO - subtotal)),
  };
}

/** Coste a sumar al total (0 si aún no hay CP válido o está fuera de zona). */
export function costeEnvio(cpTexto: string, subtotal: number): number {
  const c = calcularEnvio(cpTexto, subtotal);
  return c.estado === 'ok' ? c.coste : 0;
}
