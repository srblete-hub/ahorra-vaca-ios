// Port de domain/Spend.kt: tipos de gasto, clasificador por palabras clave y gastos escritos como frase.
import type { Category, Expense } from '../data/models'
import type { LocalDate } from '../data/dates'
import { capFirst, minusD } from './kt'
import { Merchants } from './Merchants'
import { MerchantDictionary } from './MerchantDictionary'

/**
 * En qué se va el dinero. `need` separa lo necesario (va a "Necesidades") de lo prescindible
 * (va a "Ocio y caprichos"). Las palabras clave se buscan como palabras enteras, sin tildes.
 */
export type SpendTag =
  | 'SUPER' | 'FOOD' | 'TRANSPORT' | 'HOME' | 'SUBSCRIPTIONS' | 'CLOTHES' | 'SHOPPING' | 'HEALTH' | 'LEISURE' | 'TRAVEL' | 'SPORT' | 'GIFTS' | 'EDUCATION' | 'PETS' | 'OTHER'

export const SPEND_TAG_VALUES: SpendTag[] = [
  'SUPER', 'FOOD', 'TRANSPORT', 'HOME', 'SUBSCRIPTIONS', 'CLOTHES', 'SHOPPING', 'HEALTH', 'LEISURE', 'TRAVEL', 'SPORT', 'GIFTS', 'EDUCATION', 'PETS', 'OTHER',
]

export const SPEND_TAG_INFO: Record<SpendTag, { label: string; need: boolean; keywords: string[] }> = {
  SUPER: {
    label: 'Supermercado', need: true,
    keywords: [
      'mercadona', 'lidl', 'carrefour', 'aldi', 'alcampo', 'eroski', 'consum', 'hipercor', 'supercor', 'bonpreu',
      'condis', 'ahorramas', 'froiz', 'gadis', 'caprabo', 'spar', 'coviran', 'dia', 'supermercado', 'super',
      'la compra', 'compra semanal', 'fruteria', 'carniceria', 'panaderia', 'pescaderia', 'mercado', 'alcampo', 'hipercor', 'bm supermercados',
      'gadis', 'simply', 'supersol', 'masymas', 'mas y mas', 'hiperdino', 'dia market', 'la sirena', 'aldi supermercados', 'lidl supermercados',
      'eroski center', 'caprabo', 'bonarea', 'bon area', 'consum cooperativa', 'mercadona sa', 'carrefour express', 'carrefour market', 'supercor exprés', 'spar',
      'covirán', 'condis', 'el jamon', 'family cash', 'e leclerc', 'leclerc', 'makro', 'costco', 'hiperber', 'ahorramas',
      'plusfresc', 'tu super', 'cash fresh', 'froiz', 'vegalsa', 'uvesco', 'bm urban', 'alimerka', 'claudio', 'maskom',
      'mercado', 'fruteria', 'frutas', 'verduleria', 'carniceria', 'charcuteria', 'polleria', 'pescaderia', 'panaderia', 'horno',
      'pasteleria', 'ultramarinos', 'colmado', 'badulaque', 'alimentacion', 'supermercado', 'hipermercado', 'glovo super', 'getir', 'gorillas',
    ],
  },
  FOOD: {
    label: 'Restaurantes y bares', need: false,
    keywords: [
      'restaurante', 'bar', 'cafeteria', 'cafe', 'cena', 'comida', 'almuerzo', 'desayuno', 'brunch', 'tapas',
      'cervezas', 'copas', 'glovo', 'just eat', 'uber eats', 'deliveroo', 'mcdonald', 'mcdonalds', 'burger king', 'telepizza',
      'dominos', 'domino s', 'kfc', 'starbucks', 'foster', 'vips', 'goiko', 'montaditos', 'five guys', 'pizzeria',
      'pizza', 'sushi', 'kebab', 'popeyes', 'llaollao', '100 montaditos', 'taco bell', 'tgb', 'vips smart', 'panaderia cafeteria',
      'heladeria', 'cerveceria', 'taberna', 'meson', 'asador', 'bocateria', 'churreria', 'pasteleria', 'brasa', 'tagliatella',
      'rodilla', 'pans company', 'tim hortons', 'foodhall', 'telepizza', 'papa johns', 'pizza hut', 'domino s pizza', 'dominos pizza', 'goiko grill',
      'lizarran', 'cervecerias', 'vips club', 'ginos', 'la tagliatella', 'foster s hollywood', 'fosters', 'tgi fridays', 'subway', 'taco bell',
      'popeyes', 'five guys', 'carls jr', 'tommy mel s', '100 montaditos', 'cien montaditos', 'la sureña', 'honest greens', 'sibuya', 'udon',
      'wok', 'ramen', 'poke', 'burrito', 'taqueria', 'tacos', 'brasa', 'asador', 'marisqueria', 'arroceria',
      'creperia', 'gofres', 'churros', 'heladeria', 'llaollao', 'smoy', 'yogurteria', 'starbucks', 'tim hortons', 'costa coffee',
      'café', 'cafeteria', 'cafe bar', 'granja', 'chocolateria', 'tasca', 'bodega', 'vermuteria', 'terraza', 'chiringuito',
      'glovo', 'just eat', 'uber eats', 'deliveroo', 'rodilla', 'pans', 'panaria', 'granier', '365 obrador', 'manolo bakes',
      'la mafia', 'vicio', 'goiko', 'burger', 'hamburgueseria', 'kebab', 'durum', 'pizzeria', 'sushi', 'mcdonalds',
      'burger king', 'kfc', 'restaurante', 'bar ',
    ],
  },
  TRANSPORT: {
    label: 'Transporte', need: true,
    keywords: [
      'uber', 'cabify', 'bolt', 'freenow', 'free now', 'taxi', 'renfe', 'metro', 'emt', 'tmb',
      'bus', 'autobus', 'alsa', 'blablacar', 'telpark', 'parking', 'aparcamiento', 'parquimetro', 'zona azul', 'ora',
      'peaje', 'autopista', 'via t', 'itv', 'cooltra', 'acciona', 'yego', 'bicing', 'lime', 'moeve',
      'ballenoil', 'plenoil', 'petroprix', 'bonarea gasolinera', 'cargador', 'gasolina', 'gasoil', 'diesel', 'gasolinera', 'repsol',
      'cepsa', 'bp', 'shell', 'galp', 'moeve', 'ballenoil', 'plenoil', 'petronor', 'parking', 'aparcamiento',
      'peaje', 'itv', 'taller', 'seguro coche', 'seguro del coche', 'abono transporte', 'bicing', 'lime', 'gasolinera', 'estacion de servicio',
      'carburante', 'combustible', 'galp', 'cepsa', 'moeve', 'repsol', 'petronor', 'ballenoil', 'plenoil', 'petroprix',
      'q8', 'esso', 'meroil', 'tamoil', 'bonarea energia', 'cabify', 'uber', 'bolt', 'free now', 'freenow',
      'taxi', 'radio taxi', 'blablacar', 'renfe', 'cercanias', 'rodalies', 'metro de madrid', 'tmb', 'emt', 'tussam',
      'bizkaibus', 'alsa', 'avanza', 'monbus', 'flixbus', 'ouigo', 'iryo', 'trainline', 'parking', 'empark',
      'saba', 'telpark', 'parclick', 'elparking', 'ora', 'ser madrid', 'peaje', 'autopista', 'via t', 'abertis',
      'itv', 'taller', 'neumaticos', 'norauto', 'midas', 'feu vert', 'lavado', 'lavacoches', 'cooltra', 'acciona',
      'yego', 'zity', 'share now', 'wible', 'bicimad', 'bicing', 'abono', 'tarjeta transporte', 'multa trafico', 'dgt',
    ],
  },
  HOME: {
    label: 'Casa y facturas', need: true,
    keywords: [
      'alquiler', 'hipoteca', 'comunidad', 'luz', 'agua', 'gas', 'iberdrola', 'endesa', 'naturgy', 'holaluz',
      'totalenergies', 'repsol luz', 'movistar', 'vodafone', 'orange', 'digi', 'yoigo', 'masmovil', 'pepephone', 'lowi',
      'simyo', 'jazztel', 'o2', 'internet', 'fibra', 'telefono', 'movil', 'seguro hogar', 'ikea', 'leroy merlin',
      'bricomart', 'brico', 'limpieza', 'ibi', 'basura', 'iberdrola', 'endesa', 'naturgy', 'holaluz', 'repsol electricidad',
      'totalenergies', 'octopus energy', 'lucera', 'som energia', 'factor energia', 'aldro', 'canal de isabel ii', 'aguas de', 'emasesa', 'aigues de barcelona',
      'movistar', 'vodafone', 'orange', 'o2', 'digi', 'yoigo', 'masmovil', 'pepephone', 'lowi', 'simyo',
      'finetwork', 'jazztel', 'adamo', 'avatel', 'ikea', 'leroy merlin', 'bricomart', 'bricodepot', 'bauhaus', 'conforama',
      'maisons du monde', 'zara home', 'h m home', 'jysk', 'kave home', 'sklum', 'el corte ingles hogar', 'comunidad propietarios', 'administrador de fincas', 'seguro hogar',
      'mapfre hogar', 'linea directa hogar', 'securitas direct', 'prosegur',
    ],
  },
  SUBSCRIPTIONS: {
    label: 'Suscripciones', need: false,
    keywords: [
      'netflix', 'spotify', 'hbo', 'hbo max', 'disney', 'prime video', 'amazon prime', 'icloud', 'apple one', 'apple music',
      'youtube premium', 'chatgpt', 'openai', 'claude', 'google one', 'xbox', 'playstation', 'ps plus', 'nintendo', 'twitch',
      'patreon', 'dazn', 'movistar plus', 'filmin', 'audible', 'kindle unlimited', 'suscripcion', 'crunchyroll', 'skyshowtime', 'duolingo',
      'x premium', 'x corp', 'twitter', 'github', 'notion', 'canva', 'adobe', 'microsoft 365', 'office 365', 'dropbox',
      '1password', 'nordvpn', 'expressvpn', 'tinder', 'bumble', 'strava', 'midjourney', 'anthropic', 'max', 'atresplayer',
      'tidal', 'deezer', 'storytel',
    ],
  },
  CLOTHES: {
    label: 'Ropa', need: false,
    keywords: [
      'zara', 'pull bear', 'pull and bear', 'bershka', 'stradivarius', 'massimo dutti', 'oysho', 'lefties', 'mango', 'primark',
      'h m', 'springfield', 'cortefiel', 'pedro del hierro', 'women secret', 'sfera', 'kiabi', 'uniqlo', 'arket', 'weekday',
      'monki', 'and other stories', 'levis', 'levi s', 'tommy hilfiger', 'calvin klein', 'ralph lauren', 'lacoste', 'hugo boss', 'guess',
      'pepe jeans', 'desigual', 'el ganso', 'silbon', 'scalpers', 'hackett', 'polo club', 'ecoalf', 'sepiia', 'hoff',
      'bimba y lola', 'bimba lola', 'uterque', 'parfois', 'misako', 'pdpaola', 'singularu', 'tous', 'eme studios', 'eme studio',
      'scuffers', 'twojeys', 'two jeys', 'nude project', 'nudeproject', 'bluebanana', 'blue banana', 'sidiver', 'bdk', 'ellesse',
      'carhartt', 'stussy', 'supreme', 'palace', 'kith', 'bape', 'corteiz', 'trapstar', 'fear of god', 'essentials',
      'represent', 'cole buxton', 'axel arigato', 'golden goose', 'veja', 'new balance', 'nike', 'adidas', 'puma', 'reebok',
      'asics', 'vans', 'converse', 'dr martens', 'timberland', 'clarks', 'skechers', 'jd sports', 'foot locker', 'snipes',
      'courir', 'zalando', 'asos', 'about you', 'shein', 'vinted', 'lounge underwear', 'intimissimi', 'calzedonia', 'tezenis',
      'victoria s secret', 'pull&bear', 'ropa', 'camiseta', 'camisetas', 'pantalon', 'pantalones', 'vaqueros', 'sudadera', 'chaqueta',
      'abrigo', 'vestido', 'falda', 'jersey', 'camisa', 'zapatillas', 'zapatos', 'botas', 'calcetines', 'gorra',
      'bolso', 'cinturon', 'bañador', 'zapateria', 'textil',
    ],
  },
  SHOPPING: {
    label: 'Compras', need: false,
    keywords: [
      'amazon', 'el corte ingles', 'corte ingles', 'aliexpress', 'temu', 'mediamarkt', 'media markt', 'decathlon', 'fnac', 'apple store',
      'pccomponentes', 'worten', 'sephora', 'druni', 'primor', 'tienda', 'compras', 'mochila', 'auriculares', 'movil',
      'portatil', 'consola', 'wallapop', 'tiger', 'action', 'normal', 'game', 'el corte', 'carrefour online', 'miravia',
      'apple com',
    ],
  },
  HEALTH: {
    label: 'Salud y deporte', need: true,
    keywords: [
      'farmacia', 'medico', 'dentista', 'clinica', 'hospital', 'sanitas', 'adeslas', 'asisa', 'dkv', 'optica',
      'fisio', 'fisioterapia', 'psicologo', 'peluqueria', 'barberia', 'estetica', 'manicura', 'depilacion', 'masaje', 'podologo',
      'parafarmacia', 'mifarma', 'atida', 'promofarma', 'analisis', 'laboratorio', 'seguro medico', 'oculista', 'lentillas', 'farmacia',
      'farmacias', 'botica', 'dosfarma', 'farmaciasdirect', 'primor', 'clinica dental', 'vitaldent', 'dentix', 'sanitas dental', 'quiron',
      'quironsalud', 'hm hospitales', 'vithas', 'ribera', 'mapfre salud', 'cigna', 'fiatc', 'general optica', 'multiopticas', 'alain afflelou',
      'afflelou', 'opticalia', 'visionlab', 'federopticos', 'fisioterapeuta', 'osteopata', 'nutricionista', 'dietista', 'psicologia', 'terapia',
      'logopeda', 'podologia', 'peluqueria', 'barber', 'barbershop', 'llongueras', 'marco aldany', 'jean louis david', 'nails', 'spa',
    ],
  },
  LEISURE: {
    label: 'Ocio', need: false,
    keywords: [
      'cine', 'cines', 'cinesa', 'yelmo', 'kinepolis', 'ocine', 'odeon', 'multicines', 'filmoteca', 'concierto',
      'conciertos', 'entradas', 'entrada', 'ticketmaster', 'fever', 'eventbrite', 'dice', 'taquilla', 'teatro', 'musical',
      'opera', 'museo', 'exposicion', 'zoo', 'acuario', 'parque de atracciones', 'port aventura', 'portaventura', 'warner', 'parque',
      'steam', 'epic games', 'nintendo eshop', 'videojuego', 'videojuegos', 'juego', 'juegos', 'game', 'bolera', 'karaoke',
      'karting', 'paintball', 'laser tag', 'escape room', 'escape', 'discoteca', 'pub', 'copas', 'cocktail', 'coctel',
      'fiesta', 'festival', 'loteria', 'apuestas', 'casino', 'billar', 'dardos', 'recreativos', 'salon de juegos', 'neocine',
      'neocines', 'cinesa', 'yelmo cines', 'kinepolis', 'ocine', 'odeon', 'artesiete', 'cines la dehesa', 'cinebox', 'mk2',
      'cines verdi', 'golem', 'renoir', 'multicines', 'cines', 'entradas com', 'atrapalo', 'ticketea', 'taquilla com', 'fnac espectaculos',
      'el corte ingles entradas', 'giglon', 'wegow', 'fever', 'dice fm', 'songkick', 'festival', 'mad cool', 'primavera sound', 'sonar',
      'bbk live', 'arenal sound', 'medusa', 'viña rock', 'resurrection fest', 'discoteca', 'pub', 'copas', 'cubata', 'botellon',
      'chupito', 'gin tonic', 'bowling', 'bolera', 'karting', 'laser', 'escape room', 'parque warner', 'port aventura', 'terra mitica',
      'isla magica', 'aqualand', 'aquopolis', 'parque acuatico', 'faunia', 'zoo aquarium', 'bioparc', 'loro parque', 'museo del prado', 'reina sofia',
      'thyssen', 'museo', 'exposicion', 'teatro', 'musical', 'monologo', 'comedia', 'steam', 'epic games', 'playstation store',
      'nintendo eshop', 'xbox store', 'game stop', 'game', 'twitch bits', 'loterias', 'bet365', 'codere', 'sportium', 'betfair',
      'pokerstars', 'casino',
    ],
  },
  TRAVEL: {
    label: 'Viajes', need: false,
    keywords: [
      'ryanair', 'vueling', 'iberia', 'easyjet', 'air europa', 'volotea', 'booking', 'airbnb', 'hotel', 'hostal',
      'expedia', 'edreams', 'trainline', 'ouigo', 'iryo', 'viaje', 'vuelo', 'vacaciones', 'apartamento', 'booking com',
      'airbnb', 'vrbo', 'hotels com', 'trivago', 'rumbo', 'destinia', 'logitravel', 'viajes el corte ingles', 'halcon viajes', 'barcelo',
      'nh hotel', 'melia', 'riu', 'ibis', 'hilton', 'marriott', 'hostel', 'albergue', 'camping', 'parador',
      'ryanair', 'vueling', 'iberia express', 'binter', 'wizz air', 'transavia', 'lufthansa', 'air france', 'klm', 'aena',
      'aeropuerto', 'duty free', 'maleta', 'seguro de viaje', 'hertz', 'europcar', 'sixt', 'avis', 'goldcar', 'centauro',
      'record go', 'okmobility', 'alquiler coche', 'rent a car',
    ],
  },
  SPORT: {
    label: 'Deporte', need: false,
    keywords: [
      'futbol', 'futbito', 'futbol 7', 'futbol sala', 'padel', 'tenis', 'squash', 'baloncesto', 'voley', 'rugby',
      'golf', 'gimnasio', 'gym', 'basic fit', 'mcfit', 'altafit', 'vivagym', 'holmes place', 'go fit', 'dir',
      'anytime fitness', 'crossfit', 'piscina', 'natacion', 'yoga', 'pilates', 'boxeo', 'kickboxing', 'artes marciales', 'escalada',
      'rocodromo', 'ski', 'esqui', 'forfait', 'surf', 'kitesurf', 'running', 'maraton', 'carrera popular', 'dorsal',
      'triatlon', 'ciclismo', 'bici', 'spinning', 'playtomic', 'polideportivo', 'club deportivo', 'alquiler de pista', 'pista', 'liga',
      'inscripcion', 'decathlon', 'sprinter', 'deporte', 'deportes', 'entrenador', 'entrenamiento', 'basic-fit', 'basicfit', 'mc fit',
      'anytime', 'altafit', 'vivagym', 'synergym', 'go fit', 'dreamfit', 'o2 centro wellness', 'metropolitan', 'fitness park', 'smartfit',
      'duet fit', 'ifitness', 'gym', 'fitness', 'crossfit box', 'box crossfit', 'playtomic', 'padel', 'padelnuestro', 'ocio deportivo',
      'rocodromo', 'sputnik climbing', 'boulder', 'forfait', 'sierra nevada', 'baqueira', 'formigal', 'grandvalira', 'dorsal', 'inscripcion carrera',
      'runnea', 'fitbit',
    ],
  },
  GIFTS: {
    label: 'Regalos', need: false,
    keywords: [
      'regalo', 'regalos', 'cumpleanos', 'boda', 'flores', 'floristeria', 'detalle',
    ],
  },
  EDUCATION: {
    label: 'Formación', need: true,
    keywords: [
      'curso', 'academia', 'udemy', 'libro', 'libros', 'libreria', 'universidad', 'matricula', 'coursera', 'platzi',
    ],
  },
  PETS: {
    label: 'Mascotas', need: true,
    keywords: [
      'veterinario', 'tiendanimal', 'kiwoko', 'mascota', 'pienso', 'perro', 'gato',
    ],
  },
  OTHER: { label: 'Otros', need: false, keywords: [] },
}

/** SpendTag.of(name): el tipo por su nombre, o null. */
export function spendTagOf(name: string | null | undefined): SpendTag | null {
  return name != null && (SPEND_TAG_VALUES as string[]).includes(name) ? (name as SpendTag) : null
}
export const tagLabel = (t: SpendTag): string => SPEND_TAG_INFO[t].label
export const tagNeed = (t: SpendTag): boolean => SPEND_TAG_INFO[t].need

/** Minúsculas, sin tildes y solo letras y números separados por un espacio. */
function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

// Las frases más largas primero: "uber eats" gana a "uber" y "seguro coche" a "seguro".
let indexCache: Array<[string, SpendTag]> | null = null
function index(): Array<[string, SpendTag]> {
  if (!indexCache) {
    const own: Array<[string, SpendTag]> = []
    for (const t of SPEND_TAG_VALUES) for (const k of SPEND_TAG_INFO[t].keywords) own.push([normalize(k), t])
    const known = new Set(own.map((x) => x[0]))
    // Diccionario amplio de comercios (importado): suma lo que la app no tenía; las reglas propias ganan.
    const extra: Array<[string, SpendTag]> = []
    for (const [t, ws] of MerchantDictionary.WORDS) for (const w of ws) { const n = normalize(w); if (!known.has(n)) extra.push([n, t]) }
    indexCache = [...own, ...extra].sort((a, b) => b[0].length - a[0].length)
  }
  return indexCache
}

/** Trozos que, dentro de cualquier palabra, ya dicen el tipo de gasto. */
const CONTAINS: Array<[string, SpendTag]> = [
  ['cine', 'LEISURE'], ['teatr', 'LEISURE'], ['concert', 'LEISURE'], ['ticket', 'LEISURE'],
  ['burger', 'FOOD'], ['pizz', 'FOOD'], ['sushi', 'FOOD'], ['kebab', 'FOOD'], ['taqueri', 'FOOD'],
  ['restaur', 'FOOD'], ['cafeter', 'FOOD'], ['cervecer', 'FOOD'], ['bocater', 'FOOD'], ['churrer', 'FOOD'],
  ['gasolin', 'TRANSPORT'], ['parking', 'TRANSPORT'], ['aparcam', 'TRANSPORT'], ['taxi', 'TRANSPORT'],
  ['farmac', 'HEALTH'], ['dental', 'HEALTH'], ['optica', 'HEALTH'], ['peluquer', 'HEALTH'], ['barber', 'HEALTH'],
  ['fitness', 'SPORT'], ['padel', 'SPORT'], ['gimnas', 'SPORT'],
  ['supermerc', 'SUPER'], ['hipermerc', 'SUPER'], ['fruter', 'SUPER'], ['carnicer', 'SUPER'], ['panader', 'SUPER'],
  ['zapater', 'CLOTHES'], ['textil', 'CLOTHES'],
  ['hotel', 'TRAVEL'], ['hostal', 'TRAVEL'], ['airline', 'TRAVEL'],
  ['veterin', 'PETS'], ['libreri', 'EDUCATION'], ['floris', 'GIFTS'],
]

const guessCache = new Map<string, SpendTag | null>()

function guessUncached(note: string): SpendTag | null {
  if (note.trim() === '') return null
  // Primero con el nombre limpio ("MPVinted*" → "Vinted"), luego con el texto tal cual.
  for (const t of [Merchants.clean(note), note]) {
    const n = ` ${normalize(t)} `
    if (n.trim() === '') continue
    const hit = index().find(([kw]) => n.includes(` ${kw} `))
    if (hit) return hit[1]
  }
  // Trozos de palabra que delatan el tipo aunque vayan pegados a otra cosa: "Neocine", "Multicines", "BurgerLab"…
  const joined = normalize(Merchants.clean(note)).split(' ')
  const frag = [...CONTAINS, ...MerchantDictionary.FRAGMENTS].find(([f]) => joined.some((w) => w.includes(f)))
  if (frag) return frag[1]
  const words = normalize(note).split(' ').filter((w) => w.length >= 4)
  const hit = index().find(([kw]) => kw.length >= 4 && !kw.includes(' ') && words.some((w) => w.startsWith(kw) || (kw.startsWith(w) && w.length >= 5)))
  return hit ? hit[1] : null
}

export const Classifier = {
  normalize,

  /** Tipo de gasto por palabras clave, o null si no se reconoce. */
  guess(note: string): SpendTag | null {
    // El resultado solo depende del texto: se guarda para no repetir la búsqueda en cada análisis.
    const cached = guessCache.get(note)
    if (cached !== undefined) return cached
    const t = guessUncached(note)
    if (guessCache.size > 5000) guessCache.clear()
    guessCache.set(note, t)
    return t
  },

  /**
   * Primero aprende de ti: si ya clasificaste un gasto con la misma descripción, usa ese tipo.
   * Si no, por palabras clave; y si nada encaja, "Otros".
   */
  classify(note: string, history: Expense[] = []): SpendTag {
    const n = normalize(note)
    if (n !== '') {
      for (let i = history.length - 1; i >= 0; i--) {
        const e = history[i]
        if (e.tag.trim() !== '' && normalize(e.note) === n) {
          const t = spendTagOf(e.tag)
          if (t) return t
          break
        }
      }
    }
    return Classifier.guess(note) ?? 'OTHER'
  },

  /** Categoría del reparto que le toca a un tipo de gasto: necesidades u ocio. Null = sin preferencia. */
  bucketFor(tag: SpendTag, categories: Category[]): number | null {
    if (tag === 'OTHER') return null
    const spending = categories.filter((c) => !c.isSavings)
    if (spending.length === 0) return null
    if (SPEND_TAG_INFO[tag].need) {
      return (spending.find((c) => normalize(c.name).includes('necesidad')) ?? spending[0]).id
    }
    return (spending.find((c) => { const n = normalize(c.name); return n.includes('ocio') || n.includes('capricho') }) ?? spending[1] ?? spending[0]).id
  },
}

/** Tipo de un gasto (Expense.spendTag() en Kotlin): tus reglas mandan; luego la categoría que elegiste y, si no, la que se deduce de la descripción. */
export function spendTag(e: Expense): SpendTag {
  return SpendRules.match(e.note)?.tag ?? spendTagOf(e.tag) ?? Classifier.guess(e.note) ?? 'OTHER'
}

// ---------- Reglas ("Siempre que ponga… → categoría / ocultar") ----------
// En Kotlin están en OriginTools.kt; aquí viven junto a spendTag() para no crear importaciones circulares.

/** Si la descripción contiene `contains`, el gasto va a `tag` y/o se oculta de tus números. */
export interface SpendRule { contains: string; tag: SpendTag | null; hide: boolean }

export function makeSpendRule(contains: string, tag: SpendTag | null, hide: boolean): SpendRule { return { contains, tag, hide } }
/** SpendRule.matches(note). */
export function spendRuleMatches(r: SpendRule, note: string): boolean {
  return r.contains.trim() !== '' && Classifier.normalize(note).includes(Classifier.normalize(r.contains))
}
/** SpendRule.encode(). */
export function encodeSpendRule(r: SpendRule): string {
  return `${r.contains.replace(/\|/g, ' ').replace(/;/g, ' ')}|${r.tag ?? ''}|${r.hide ? 1 : 0}`
}
export const sameSpendRule = (a: SpendRule, b: SpendRule): boolean => a.contains === b.contains && a.tag === b.tag && a.hide === b.hide

export const SpendRules = {
  /** Las reglas del usuario (las pone el almacén con Settings.rulesRaw, como Prefs en Android). */
  all: [] as SpendRule[],
  parse(raw: string): SpendRule[] {
    return raw.split(';').flatMap((p) => {
      const f = p.split('|')
      return f.length !== 3 || f[0].trim() === '' ? [] : [makeSpendRule(f[0], spendTagOf(f[1]), f[2] === '1')]
    })
  },
  encode(list: SpendRule[]): string { return list.map(encodeSpendRule).join(';') },
  match(note: string): SpendRule | null { return SpendRules.all.find((r) => spendRuleMatches(r, note)) ?? null },
  hides(e: Expense): boolean { return SpendRules.match(e.note)?.hide === true },
}

/** Un gasto leído de una frase: "18 € en una cena con amigos". daysAgo = 1 si dice "ayer". */
export interface ParsedExpense { amount: number; note: string; tag: SpendTag; daysAgo: number }
/** ParsedExpense.date(today). */
export function parsedExpenseDate(p: ParsedExpense, today: LocalDate): LocalDate { return minusD(today, p.daysAgo) }

const AMOUNT = /(\d+(?:[.,]\d{1,2})?)\s*(€|euros?|eur|pavos)?/i
const SEPARATORS = /\s+y\s+|\s+e\s+|,(?!\d)|;|\+|\n|\s+m[aá]s\s+|\s+tambi[eé]n\s+/i
const LEADING = new RegExp(
  '^(?:(?:hoy|ayer|esta (?:ma[ñn]ana|tarde|noche)|anoche)\\s+)?(?:me\\s+)?(?:he\\s+)?' +
    '(?:pagado|gastado|gast[eé]|pagu[eé]|comprado|compr[eé]|apunta|apuntar|a[ñn]ade)?\\s*',
  'i',
)
const FILLER = /^(?:(?:en|de|por|para|un|una|unos|unas|el|la|los|las|al|del|me|he|euros?|€)\s+)+/gi

function trimEndChars(s: string, chars: string): string {
  let i = s.length
  while (i > 0 && chars.includes(s[i - 1])) i--
  return s.slice(0, i)
}

/**
 * Apuntar gastos escribiendo como hablas:
 * "He pagado 18 € en una cena con amigos y 12 € en gasolina" → dos gastos ya clasificados.
 */
export const NaturalEntry = {
  parse(text: string, history: Expense[] = []): ParsedExpense[] {
    const yesterday = /\b(ayer|anoche)\b/i.test(text)
    const clauses = text.split(new RegExp(SEPARATORS.source, 'gi')).map((c) => c.trim()).filter((c) => c !== '')
    // Las partes sin importe se pegan a la siguiente que lo tenga ("pan y leche 5 €").
    const merged: string[] = []
    let pending = ''
    for (const c of clauses) {
      if (AMOUNT.exec(c)?.[1] != null && /\d/.test(c)) {
        merged.push(pending !== '' ? `${pending} y ${c}` : c); pending = ''
      } else if (merged.length === 0) pending = pending === '' ? c : `${pending} y ${c}`
      else merged[merged.length - 1] = merged[merged.length - 1] + ' y ' + c
    }
    const out: ParsedExpense[] = []
    for (const clause of merged) {
      const m = AMOUNT.exec(clause)
      if (!m) continue
      const amount = Number(m[1].replace(',', '.'))
      if (!Number.isFinite(amount) || !(amount > 0)) continue
      let note = (clause.slice(0, m.index) + clause.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim()
      note = note.replace(LEADING, '').trim()
      note = trimEndChars(note.replace(FILLER, '').trim(), '.!,')
      note = capFirst(note)
      out.push({ amount, note: note.trim() === '' ? 'Gasto' : note, tag: Classifier.classify(note, history), daysAgo: yesterday ? 1 : 0 })
    }
    return out
  },
}
