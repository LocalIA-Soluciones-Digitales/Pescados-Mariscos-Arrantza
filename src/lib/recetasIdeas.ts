// «Cocina con…»: para cualquier pescado o marisco de la tienda, unas cuantas
// formas de prepararlo según su familia (pescado blanco entero, azul,
// cefalópodos…). Así cualquier producto tiene ideas aunque no tenga receta
// completa; si la hay, la técnica enlaza con ella.
import { normalizeSearch } from '@/types/producto';
import type { Preparacion } from '@/lib/recetas';

export interface Tecnica {
  id: string;
  nombre: string;
  nombre_eu: string;
  minutos: number;
  /** Una o dos frases: lo justo para hacerlo sin receta. */
  como: string;
  como_eu: string;
  /** Cómo pedírselo a David. */
  pedir?: Preparacion;
  /** Receta completa del recetario, si la hay. */
  receta?: string;
  /** Solo para estos productos de la familia (mismas claves que Familia). */
  solo?: string[];
}

export interface Familia {
  id: string;
  nombre: string;
  nombre_eu: string;
  /** Comienzo de palabra en el nombre del producto (sin tildes, minúsculas).
   *  Con $ al final, palabra completa ("salmon$" no es «salmonete»). */
  claves: string[];
  tecnicas: Tecnica[];
}

// El orden importa: gana la primera familia que encaja
// (p. ej. «Pulpo Cocido» es listo para servir antes que cefalópodo).
export const FAMILIAS: Familia[] = [
  {
    id: 'listo',
    nombre: 'Listo para servir',
    nombre_eu: 'Zerbitzatzeko prest',
    claves: ['pulpo cocido', 'gula', 'gilda', 'vinagre', 'pil-pil', 'tarro', 'txipi tinta', 'ahumado', 'pepinillo', 'salazon', 'mejillon limpio'],
    tecnicas: [
      { id: 'tosta', nombre: 'En tosta o pintxo', nombre_eu: 'Txigortan edo pintxoan', minutos: 5, como: 'Sobre pan tostado con un hilo de aceite, piparra o pimiento asado. Aperitivo resuelto.', como_eu: 'Ogi txigortuaren gainean, olio pixka batekin eta piparra edo piper erreekin. Hamaiketakoa prest.' },
      { id: 'ensalada', solo: ['pulpo cocido', 'mejillon limpio'], nombre: 'En ensalada', nombre_eu: 'Entsaladan', minutos: 10, como: 'Con lechuga, tomate, cebolleta y una vinagreta de Jerez. Añádelo al final para que no se rompa.', como_eu: 'Letxuga, tomate, tipula berde eta Jerezko ozpin-olioarekin. Bukaeran gehitu, ez dadin hautsi.', receta: 'salpicon-de-marisco' },
      { id: 'calentar', solo: ['pulpo cocido'], nombre: 'Calentar y servir', nombre_eu: 'Berotu eta zerbitzatu', minutos: 5, como: 'Si es un guiso, a fuego muy suave en cazuela, sin que hierva. Si es pulpo cocido, un minuto en agua hirviendo.', como_eu: 'Gisatua bada, su oso motelean eltzean, irakin gabe. Olagarro egosia bada, minutu bat ur irakinetan.', receta: 'pulpo-a-la-gallega' },
    ],
  },
  {
    id: 'kokotxa',
    nombre: 'Kokotxas y carrilleras',
    nombre_eu: 'Kokotxak eta masailak',
    claves: ['kokotxa', 'carrillera'],
    tecnicas: [
      { id: 'salsa-verde', nombre: 'En salsa verde', nombre_eu: 'Saltsa berdean', minutos: 15, como: 'Ajo, aceite y perejil en cazuela de barro; mueve en vaivén hasta que la gelatina ligue la salsa.', como_eu: 'Baratxuria, olioa eta perrexila buztinezko kazuelan; mugitu kulunka gelatinak saltsa lotu arte.', receta: 'kokotxas-salsa-verde' },
      { id: 'pil-pil', nombre: 'Al pil-pil', nombre_eu: 'Pil-pilean', minutos: 15, como: 'Confitadas a fuego muy suave en aceite con ajo y guindilla, emulsionando la salsa.', como_eu: 'Su oso motelean konfitatuak, olioan baratxuri eta piperminarekin, saltsa emultsionatuz.', receta: 'bakalao-pil-pil' },
      { id: 'rebozadas', nombre: 'Rebozadas', nombre_eu: 'Arrautzaztatuak', minutos: 10, como: 'Harina y huevo, y fritura rápida en aceite caliente. Crujientes por fuera y melosas por dentro.', como_eu: 'Irina eta arrautza, eta frijitze azkarra olio beroan. Kanpotik kurruskariak eta barrutik samurrak.' },
    ],
  },
  {
    id: 'cocido',
    nombre: 'Marisco cocido',
    nombre_eu: 'Itsaski egosia',
    claves: ['cocido', 'cocida'],
    tecnicas: [
      { id: 'frio', nombre: 'Frío, tal cual', nombre_eu: 'Hotzean, dagoen bezala', minutos: 5, como: 'Sácalo de la nevera 15 minutos antes y sírvelo con limón o mayonesa casera.', como_eu: 'Atera hozkailutik 15 minutu lehenago eta zerbitzatu limoiarekin edo etxeko maionesarekin.' },
      { id: 'salpicon', nombre: 'En salpicón', nombre_eu: 'Salpikoian', minutos: 20, como: 'Pelado y troceado con pimientos y cebolleta picados y vinagreta. Mejor hecho unas horas antes.', como_eu: 'Zurituta eta zatituta, piper eta tipula berde txikituekin eta ozpin-olioarekin. Hobe ordu batzuk lehenago eginda.', receta: 'salpicon-de-marisco' },
      { id: 'txangurro', nombre: 'Gratinado', nombre_eu: 'Gratinatuta', minutos: 40, como: 'La carne con un sofrito lento de cebolla, puerro y tomate, pan rallado y grill.', como_eu: 'Haragia tipula, porru eta tomate sofrito motelarekin, ogi birrindua eta grilla.', receta: 'txangurro-donostiarra' },
    ],
  },
  {
    id: 'cangrejo',
    nombre: 'Buey, nécora y centollo',
    nombre_eu: 'Idiskoa, txangurro txikia eta txangurroa',
    claves: ['buey', 'nekora', 'necora', 'centoll', 'txangurro', 'cangrejo'],
    tecnicas: [
      { id: 'cocer', receta: 'buey-cocido', nombre: 'Cocido', nombre_eu: 'Egosia', minutos: 25, como: 'Agua con 70 g de sal por litro. Desde que rompe a hervir: unos 15 min por kilo (nécora, 5–6 min). Enfría en agua con hielo.', como_eu: 'Ura, litroko 70 g gatzarekin. Irakiten hasten denetik: 15 min inguru kiloko (txangurro txikia, 5–6 min). Hoztu izotz-uretan.' },
      { id: 'txangurro', nombre: 'Txangurro gratinado', nombre_eu: 'Txangurro gratinatua', minutos: 45, como: 'Toda la carne con sofrito lento y un toque de brandy, en su concha, con pan rallado y grill.', como_eu: 'Haragi guztia sofrito motelarekin eta brandy ukitu batekin, bere oskolean, ogi birrinduarekin eta grillan.', receta: 'txangurro-donostiarra' },
      { id: 'salpicon', nombre: 'En salpicón', nombre_eu: 'Salpikoian', minutos: 20, como: 'La carne cocida con verduras picadas y vinagreta. Entrante fresco.', como_eu: 'Haragi egosia barazki txikituekin eta ozpin-olioarekin. Hasierako plater freskoa.', receta: 'salpicon-de-marisco' },
    ],
  },
  {
    id: 'crustaceo',
    nombre: 'Gambas, langostinos y cigalas',
    nombre_eu: 'Ganbak, otarrainxkak eta zigalak',
    claves: ['langostino', 'gamba', 'gambon', 'cigala', 'carabinero', 'camaron', 'kiskilla', 'bogavante', 'langosta', 'santiagui'],
    tecnicas: [
      { id: 'plancha-grande', solo: ['carabinero', 'cigala', 'langosta', 'bogavante'], receta: 'carabineros-cigalas-plancha', nombre: 'A la plancha', nombre_eu: 'Plantxan', minutos: 10, como: 'Plancha muy caliente, sal gorda y 2–3 minutos por lado. Lo mejor, el jugo de la cabeza.', como_eu: 'Plantxa oso beroa, gatz larria eta 2–3 minutu alde bakoitzeko. Onena, buruko zukua.' },
      { id: 'arroz', solo: ['bogavante', 'langosta'], receta: 'arroz-caldoso-bogavante', nombre: 'Arroz caldoso', nombre_eu: 'Arroz saldatsua', minutos: 60, como: 'Sofrito con la cabeza, caldo de marisco y arroz; el bogavante troceado, en los últimos minutos.', como_eu: 'Buruarekin sofritoa, itsaski-salda eta arroza; otarraina zatituta, azken minutuetan.' },
      { id: 'plancha', nombre: 'A la plancha con sal gorda', nombre_eu: 'Plantxan gatz larriarekin', minutos: 10, como: 'Plancha humeante, sal gruesa y 1–2 minutos por lado, hasta que cambien de color.', como_eu: 'Plantxa ke-botatzen, gatz larria eta 1–2 minutu alde bakoitzeko, kolorea aldatu arte.', receta: 'langostinos-a-la-plancha' },
      { id: 'cocer', nombre: 'Cocidos', nombre_eu: 'Egosiak', minutos: 10, como: 'Agua con 60 g de sal por litro; al volver a hervir, 1–2 min (gamba) o 2–3 min (langostino grande). Corta con agua y hielo.', como_eu: 'Ura, litroko 60 g gatzarekin; berriro irakitean, 1–2 min (ganba) edo 2–3 min (otarrainxka handia). Moztu ur eta izotzarekin.' },
      { id: 'ajillo', nombre: 'Al ajillo', nombre_eu: 'Baratxuritan', minutos: 10, como: 'Pelados, en cazuelita con aceite, ajo laminado y guindilla. Un minuto y a la mesa.', como_eu: 'Zurituta, kazuela txikian olioarekin, baratxuri xerratuekin eta piperminarekin. Minutu bat eta mahaira.', receta: 'gambas-al-ajillo' },
      { id: 'sopa', nombre: 'En sopa o arroz', nombre_eu: 'Zopan edo arrozean', minutos: 60, como: 'Las cabezas y cáscaras, doradas, dan un caldo buenísimo; las colas se echan al final.', como_eu: 'Buru eta azal urreztatuek salda bikaina ematen dute; buztanak bukaeran gehitzen dira.', receta: 'sopa-de-pescado' },
    ],
  },
  {
    id: 'bivalvo',
    nombre: 'Almejas, mejillones y conchas',
    nombre_eu: 'Txirlak, muskuiluak eta maskorrak',
    claves: ['almeja', 'txirla', 'berberecho', 'mejillon', 'navaja', 'coquina', 'caracolillo'],
    tecnicas: [
      { id: 'marinera', nombre: 'A la marinera', nombre_eu: 'Itsas erara', minutos: 25, como: 'Sofrito de cebolla y ajo, harina, pimentón y vino blanco; se abren tapadas en la salsa.', como_eu: 'Tipula eta baratxuri sofritoa, irina, piperrautsa eta ardo zuria; saltsan estalita irekitzen dira.', receta: 'almejas-a-la-marinera' },
      { id: 'vapor', nombre: 'Al vapor', nombre_eu: 'Lurrunetan', minutos: 10, como: 'Olla tapada con un chorrito de vino, laurel y limón, a fuego fuerte hasta que se abran.', como_eu: 'Lapiko estalia ardo pixka batekin, ereinotzarekin eta limoiarekin, su biziz ireki arte.', receta: 'mejillones-al-vapor' },
      { id: 'plancha', nombre: 'A la plancha', nombre_eu: 'Plantxan', minutos: 5, como: 'Navajas y almejas gordas: plancha muy caliente hasta que abran, y un aliño de ajo, perejil y aceite.', como_eu: 'Datilak eta txirla lodiak: plantxa oso beroan ireki arte, eta baratxuri, perrexil eta olio ongailua.' },
      { id: 'salsa-verde', nombre: 'Con merluza en salsa verde', nombre_eu: 'Legatzarekin saltsa berdean', minutos: 30, como: 'Un puñado en la cazuela de la merluza: dan sabor y alegran el plato.', como_eu: 'Eskukada bat legatzaren kazuelan: zaporea ematen dute eta platera alaitzen dute.', receta: 'merluza-salsa-verde' },
    ],
  },
  {
    id: 'concha',
    nombre: 'Vieiras, zamburiñas y ostras',
    nombre_eu: 'Bieirak, zanburiñak eta ostrak',
    claves: ['vieira', 'zamburi', 'volandeira', 'bolandeira', 'ostra', 'erizo', 'percebe'],
    tecnicas: [
      { id: 'percebes', solo: ['percebe'], receta: 'percebes-cocidos', nombre: 'Cocidos', nombre_eu: 'Egosiak', minutos: 10, como: 'Agua como la del mar y una hoja de laurel; al volver a hervir, 1 minuto. Se sirven templados.', como_eu: 'Itsasoko ura bezalakoa eta ereinotz hosto bat; berriro irakitean, minutu bat. Epel zerbitzatzen dira.' },
      { id: 'ostras', solo: ['ostra'], receta: 'ostras-al-natural', nombre: 'Al natural', nombre_eu: 'Naturalean', minutos: 10, como: 'Recién abiertas, en su agua, con unas gotas de limón o una vinagreta de chalota.', como_eu: 'Ireki berriak, beren uretan, limoi tanta batzuekin edo txalota-ozpinarekin.' },
      { id: 'gratinar', solo: ['vieira', 'zamburi', 'volandeira', 'bolandeira'], nombre: 'Gratinadas', nombre_eu: 'Gratinatuta', minutos: 30, como: 'Con cebolla pochada y pan rallado sobre la concha; grill a 220 °C, 8–10 minutos.', como_eu: 'Tipula gorrituarekin eta ogi birrinduarekin maskorraren gainean; grilla 220 °C-tan, 8–10 minutu.', receta: 'vieiras-gratinadas' },
      { id: 'plancha', solo: ['vieira', 'zamburi', 'volandeira', 'bolandeira'], nombre: 'A la plancha', nombre_eu: 'Plantxan', minutos: 5, como: 'En su concha, con ajo, perejil y aceite, 2–3 minutos. No las pases.', como_eu: 'Bere maskorrean, baratxuri, perrexil eta olioarekin, 2–3 minutu. Ez pasatu.' },
      { id: 'crudo', solo: ['erizo'], nombre: 'Al natural', nombre_eu: 'Naturalean', minutos: 5, como: 'Ostras y erizos, recién abiertos, con unas gotas de limón. Percebes: 1 minuto en agua hirviendo con sal.', como_eu: 'Ostrak eta itsas trikuak, ireki berriak, limoi tanta batzuekin. Lanperna: minutu bat ur irakinetan gatzarekin.' },
    ],
  },
  {
    id: 'cefalopodo',
    nombre: 'Txipirones, calamares, sepia y pulpo',
    nombre_eu: 'Txipiroiak, txibiak eta olagarroa',
    claves: ['txipiron', 'calamar', 'sepia', 'pota$', 'pulpo', 'rabas', 'txaka', 'begihandi'],
    tecnicas: [
      { id: 'tinta', solo: ['txipiron', 'calamar', 'sepia', 'pota', 'begihandi', 'txaka'], nombre: 'En su tinta', nombre_eu: 'Bere tintan', minutos: 75, como: 'Rellenos de sus patas y guisados en sofrito de cebolla con su tinta. Mejor de un día para otro.', como_eu: 'Hankez beteak eta tipula sofritoan beren tintarekin gisatuak. Hobe egun batetik bestera.', pedir: 'cleaned', receta: 'txipirones-en-su-tinta' },
      { id: 'plancha', nombre: 'Encebollados a la plancha', nombre_eu: 'Plantxan, tipularekin', minutos: 30, como: 'Cebolla pochada muy despacio aparte; el txipirón, plancha fuerte y vuelta y vuelta.', como_eu: 'Tipula oso poliki gorritua bestetik; txipiroia, plantxa bizian eta buelta eta buelta.', pedir: 'cleaned' },
      { id: 'rabas', solo: ['txipiron', 'calamar', 'sepia', 'pota', 'begihandi', 'txaka', 'anilla', 'rabas', 'a la romana'], nombre: 'Rabas fritas', nombre_eu: 'Rabak frijituta', minutos: 15, como: 'En tiras, enharinadas y fritas en aceite muy caliente, en tandas pequeñas.', como_eu: 'Zerrendatan, irinztatuta eta olio oso beroan frijituta, txandaka.', pedir: 'cleaned' },
      { id: 'gallega', solo: ['pulpo'], nombre: 'A la gallega (pulpo)', nombre_eu: 'Galiziar erara (olagarroa)', minutos: 60, como: 'Cocido 40–50 min, con cachelos, sal gruesa, pimentón y aceite.', como_eu: '40–50 min egosia, patatekin, gatz larriarekin, piperrautsarekin eta olioarekin.', receta: 'pulpo-a-la-gallega' },
    ],
  },
  {
    id: 'azul-grande',
    nombre: 'Bonito, atún y salmón',
    nombre_eu: 'Hegaluzea, atuna eta izokina',
    claves: ['bonito', 'atun', 'salmon$'],
    tecnicas: [
      { id: 'marmitako', nombre: 'Marmitako', nombre_eu: 'Marmitakoa', minutos: 45, como: 'Guiso de patata con pimiento choricero; el pescado en dados, al final y con el fuego apagado.', como_eu: 'Patata-gisatua txorizo-piperrarekin; arraina dadotan, bukaeran eta sua itzalita.', receta: 'marmitako' },
      { id: 'plancha', nombre: 'Vuelta y vuelta', nombre_eu: 'Buelta eta buelta', minutos: 10, como: 'Tacos o lomos gruesos, plancha muy caliente 1 minuto por lado. Rosado por dentro.', como_eu: 'Taco edo hegal lodiak, plantxa oso beroan minutu bat alde bakoitzeko. Barrutik arrosa.', pedir: 'filleted' },
      { id: 'encebollado', nombre: 'Encebollado', nombre_eu: 'Tipularekin', minutos: 40, como: 'Mucha cebolla pochada con un chorrito de vino y vinagre; el pescado en tacos, 3–4 minutos al final.', como_eu: 'Tipula asko gorrituta ardo eta ozpin pixka batekin; arraina takotan, 3–4 minutu bukaeran.' },
      { id: 'horno', solo: ['salmon$'], nombre: 'Al horno (salmón)', nombre_eu: 'Labean (izokina)', minutos: 20, como: 'Lomo con sal, eneldo y limón, 12–15 minutos a 190 °C.', como_eu: 'Hegala gatzarekin, aneta eta limoiarekin, 12–15 minutu 190 °C-tan.', pedir: 'filleted' },
    ],
  },
  {
    id: 'azul',
    nombre: 'Pescado azul pequeño',
    nombre_eu: 'Arrain urdin txikia',
    claves: ['anchoa', 'antxoa', 'sardina', 'txitxarr', 'verdel', 'lirio', 'karioka', 'faneca'],
    tecnicas: [
      { id: 'plancha', nombre: 'A la plancha con refrito', nombre_eu: 'Plantxan, baratxuri-olioarekin', minutos: 20, como: 'Abierto, por el lado de la piel 3–4 minutos y vuelta. Refrito de ajo y guindilla con vinagre.', como_eu: 'Irekita, azalaren aldetik 3–4 minutu eta buelta. Baratxuri eta pipermin olioa ozpinarekin.', pedir: 'butterflied', receta: 'txitxarro-a-la-plancha' },
      { id: 'rebozado', nombre: 'Rebozado', nombre_eu: 'Arrautzaztatua', minutos: 20, como: 'Abierto en librito, harina y huevo, y fritura corta en aceite bien caliente.', como_eu: 'Liburuxka erara irekita, irina eta arrautza, eta frijitze laburra olio oso beroan.', pedir: 'butterflied', receta: 'anchoas-rebozadas' },
      { id: 'vinagre', nombre: 'En vinagre', nombre_eu: 'Ozpinetan', minutos: 15, como: 'Lomos limpios en vinagre y sal unas horas; luego en aceite con ajo y perejil. Antes, congélalos 5 días.', como_eu: 'Hegal garbiak ozpinetan eta gatzetan ordu batzuk; gero olioan baratxuri eta perrexilarekin. Aurretik, izoztu 5 egunez.', pedir: 'filleted' },
      { id: 'horno', nombre: 'Al horno', nombre_eu: 'Labean', minutos: 25, como: 'Entero sobre patata panadera, 12–15 minutos a 200 °C, y refrito por encima.', como_eu: 'Osorik patata-ohe gainean, 12–15 minutu 200 °C-tan, eta baratxuri-olioa gainetik.', pedir: 'cleaned' },
    ],
  },
  {
    id: 'rape',
    nombre: 'Rape, congrio y raya',
    nombre_eu: 'Zapoa, itsas aingira eta arraia',
    claves: ['rape$', 'sapito', 'congrio', 'raya$'],
    tecnicas: [
      { id: 'alangostado', nombre: 'Alangostado', nombre_eu: 'Otarrain erara', minutos: 30, como: 'Cola atada, cocida 12–15 min, rebozada en pimentón y fría con salsa rosa.', como_eu: 'Buztana lotuta, 12–15 min egosia, piperrautsetan bildua eta hotzean, saltsa arrosarekin.', pedir: 'cleaned', receta: 'rape-alangostado' },
      { id: 'marinera', nombre: 'En salsa marinera', nombre_eu: 'Itsas saltsan', minutos: 35, como: 'En medallones sobre un sofrito con vino blanco y fumet, con unas almejas o gambas.', como_eu: 'Medailoietan, ardo zuri eta fumetedun sofrito baten gainean, txirla edo ganba batzuekin.', pedir: 'steaks' },
      { id: 'sopa', nombre: 'Sopa o caldo', nombre_eu: 'Zopa edo salda', minutos: 60, como: 'Cabezas y espinas para el caldo; los tacos al final, 5 minutos.', como_eu: 'Buruak eta hezurrak saldarako; takoak bukaeran, 5 minutu.', receta: 'sopa-de-pescado' },
      { id: 'brocheta', nombre: 'En brochetas', nombre_eu: 'Brotxetatan', minutos: 15, como: 'Tacos de rape con langostino y pimiento, a la plancha con ajo y perejil.', como_eu: 'Zapo-takoak otarrainxka eta piperrarekin, plantxan baratxuri eta perrexilarekin.', pedir: 'cleaned' },
    ],
  },
  {
    id: 'merluza',
    nombre: 'Merluza, bakalao y pescado en filetes',
    nombre_eu: 'Legatza, bakailaoa eta xerrak',
    claves: ['merluza', 'pescadilla', 'bakalao', 'abadejo', 'lotxa', 'perca', 'filete', 'skrei'],
    tecnicas: [
      { id: 'salsa-verde', nombre: 'En salsa verde', nombre_eu: 'Saltsa berdean', minutos: 30, como: 'Rodajas en cazuela con ajo, perejil, un poco de harina y caldo, moviendo en vaivén.', como_eu: 'Xerrak kazuelan baratxuri, perrexil, irin pixka bat eta saldarekin, kulunka mugituz.', pedir: 'steaks', receta: 'merluza-salsa-verde' },
      { id: 'romana', nombre: 'Rebozada (a la romana)', nombre_eu: 'Arrautzaztatua', minutos: 20, como: 'Rodajas o filetes con harina y huevo, fritos en aceite caliente. Con pimientos verdes fritos.', como_eu: 'Xerrak edo filetak irina eta arrautzarekin, olio beroan frijituta. Piper berde frijituekin.', pedir: 'steaks' },
      { id: 'bilbaina', nombre: 'A la bilbaína', nombre_eu: 'Bilboko erara', minutos: 20, como: 'Lomo a la plancha por la piel y refrito de ajo, guindilla y vinagre por encima.', como_eu: 'Hegala plantxan azalaren aldetik, eta baratxuri, pipermin eta ozpin olioa gainetik.', pedir: 'filleted' },
      { id: 'pil-pil', solo: ['bakalao', 'skrei'], nombre: 'Al pil-pil (bakalao)', nombre_eu: 'Pil-pilean (bakailaoa)', minutos: 40, como: 'Lomos confitados en aceite con ajo; la gelatina emulsiona la salsa.', como_eu: 'Hegalak olioan konfitatuak baratxuriarekin; gelatinak saltsa emultsionatzen du.', receta: 'bakalao-pil-pil' },
    ],
  },
  {
    id: 'plano',
    nombre: 'Pescado plano',
    nombre_eu: 'Arrain laua',
    claves: ['lenguado', 'gallo$', 'gallito', 'rodaballo', 'breca'],
    tecnicas: [
      { id: 'horno', nombre: 'Al horno con refrito', nombre_eu: 'Labean, baratxuri-olioarekin', minutos: 35, como: 'Entero, piel oscura arriba, 220 °C unos 20–25 min por cada 2 kg; refrito con vinagre de sidra.', como_eu: 'Osorik, azal iluna gora, 220 °C-tan 20–25 min inguru 2 kiloko; baratxuri-olioa sagardo-ozpinarekin.', pedir: 'cleaned', receta: 'rodaballo-al-horno' },
      { id: 'meuniere', nombre: 'A la mantequilla', nombre_eu: 'Gurinarekin', minutos: 15, como: 'Enharinado y a la sartén con mantequilla; termina con limón y perejil. Ideal para lenguado y gallo.', como_eu: 'Irinztatuta eta zartaginean gurinarekin; amaitu limoi eta perrexilarekin. Mihiarrain eta oilarrentzat aproposa.', pedir: 'cleaned' },
      { id: 'plancha', nombre: 'A la plancha', nombre_eu: 'Plantxan', minutos: 10, como: 'Piezas pequeñas enteras, 3–4 minutos por lado con sal gruesa y un hilo de aceite.', como_eu: 'Pieza txikiak osorik, 3–4 minutu alde bakoitzeko gatz larriarekin eta olio pixka batekin.', pedir: 'cleaned' },
    ],
  },
  {
    id: 'blanco-entero',
    nombre: 'Pescado blanco entero',
    nombre_eu: 'Arrain zuri osoa',
    claves: ['lubina', 'dorada', 'besugo', 'pargo', 'corvina', 'mero$', 'rey$', 'san martin', 'xargo', 'mojarra', 'kabratxo', 'salmonete', 'zapatero'],
    tecnicas: [
      { id: 'horno', nombre: 'Al horno con refrito', nombre_eu: 'Labean, baratxuri-olioarekin', minutos: 45, como: 'Sobre cama de patata y cebolla, 200 °C unos 20 minutos; refrito de ajos bien caliente por encima.', como_eu: 'Patata eta tipula ohe gainean, 200 °C-tan 20 minutu inguru; baratxuri-olio oso beroa gainetik.', pedir: 'oven_ready', receta: 'besugo-al-horno' },
      { id: 'sal', nombre: 'A la sal', nombre_eu: 'Gatzetan', minutos: 35, como: 'Limpio pero con escamas, cubierto de sal gruesa; 25 minutos a 220 °C para 1,5 kg.', como_eu: 'Garbia baina ezkatekin, gatz larriz estalia; 25 minutu 220 °C-tan 1,5 kiloko.', pedir: 'cleaned', receta: 'lubina-a-la-sal' },
      { id: 'espalda', nombre: 'A la espalda', nombre_eu: 'Bizkarretik irekita', minutos: 20, como: 'Abierto, a la plancha o al horno muy fuerte por la piel; refrito de ajo y guindilla.', como_eu: 'Irekita, plantxan edo labe oso beroan azalaren aldetik; baratxuri eta pipermin olioa.', pedir: 'butterflied' },
      { id: 'papillote', nombre: 'En papillote', nombre_eu: 'Papillotean', minutos: 25, como: 'Lomos en papel de horno con verduras en juliana, limón y un chorrito de vino; 15 minutos a 200 °C.', como_eu: 'Hegalak labe-paperean barazki zerrendatuekin, limoiarekin eta ardo pixka batekin; 15 minutu 200 °C-tan.', pedir: 'filleted' },
    ],
  },
];

// «Tarro de Tinta» es un ingrediente (va en los txipirones), no un pescado.
const NO_ES_PESCADO = ['boletus', 'aceite', 'servicio', 'domicilio', 'tarro de tinta'];

export function esDelMar(nombre: string): boolean {
  const n = normalizeSearch(nombre);
  return !NO_ES_PESCADO.some((c) => n.includes(c));
}

function encaja(nombre: string, clave: string): boolean {
  const completa = clave.endsWith('$');
  const c = (completa ? clave.slice(0, -1) : clave).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${c}${completa ? '(?![a-z0-9])' : ''}`).test(nombre);
}

export function familiaDe(nombre: string): Familia | null {
  if (!esDelMar(nombre)) return null;
  const n = normalizeSearch(nombre);
  return FAMILIAS.find((f) => f.claves.some((c) => encaja(n, c))) ?? null;
}

/** Técnicas de la familia que valen para este producto. Cabezas y espinas
 *  solo valen para caldo; lo que ya viene rebozado («a la Romana»), para freír. */
export function tecnicasPara(fam: Familia, nombreProducto: string): Tecnica[] {
  const n = normalizeSearch(nombreProducto);
  const validas = fam.tecnicas.filter((t) => !t.solo || t.solo.some((c) => encaja(n, c)));
  if (encaja(n, 'cabeza') || encaja(n, 'espina')) return validas.filter((t) => t.id === 'sopa');
  if (n.includes('a la romana')) return validas.filter((t) => t.id === 'rabas' || t.id === 'romana');
  return validas;
}

/** Como lo escribe la gente → como se llama en la tienda (por el comienzo). */
const SINONIMOS: [string, string][] = [
  ['bacal', 'bakal'],
  ['chipi', 'txipi'],
  ['chicharr', 'txitxarr'],
  ['jurel', 'txitxarr'],
  ['cococh', 'kokotx'],
  ['boqueron', 'anchoa'],
  ['changurr', 'txangurr'],
  ['chirla', 'txirla'],
  ['camaron', 'quisquilla'],
];

/** Palabras genéricas: no son un producto ni algo «de casa». */
export const GENERICOS = ['pescado', 'pescados', 'marisco', 'mariscos', 'pez', 'peces'];

/** Formas de buscar lo escrito: tal cual, con el nombre de la tienda y en
 *  singular («bacalao» → «bakalao», «gambas» → «gamba»). Ya normalizadas. */
export function variantesBusqueda(texto: string): string[] {
  const q = normalizeSearch(texto.trim());
  if (!q) return [];
  const v = new Set([q]);
  for (const [de, a] of SINONIMOS) if (q.includes(de)) v.add(q.split(de).join(a));
  for (const x of [...v]) {
    if (x.length > 4 && x.endsWith('es')) v.add(x.slice(0, -2));
    if (x.length > 3 && x.endsWith('s')) v.add(x.slice(0, -1));
  }
  return [...v];
}
