// Port de domain/Merchants.kt: nombre limpio del comercio, su logo y gastos duplicados.
import type { Expense } from '../data/models'
import { groupBy } from './kt'
import { Classifier } from './Spend'

/** Intermediarios de pago que van delante del comercio de verdad. */
const PREFIX = /^(?:mp|pp|paypal|sq|sumup|sp|ztl|iz|izettle|zettle|google|gpay|apple ?pay|stripe|tpv|compra en|compra|pago en|pago|cargo|recibo|bizum|wl|cbk)\s*[*/:\-]+\s*/i
/** "MPVinted": el prefijo pegado al nombre (mayúsculas seguidas de Mayúscula+minúscula). */
const GLUED = /^(?:MP|PP|SQ|SP|ZTL|IZ|WL)(?=[A-Z][a-z])/

/** Marcas conocidas: patrón (sobre el texto normalizado) → nombre bonito. */
const KNOWN: Array<[RegExp, string]> = ([
  ['amzn|amazon', 'Amazon'], ['apple com|itunes|apple bill', 'Apple'], ['youtube', 'YouTube'], ['uber eats', 'Uber Eats'], ['uber', 'Uber'],
  ['netflix', 'Netflix'], ['spotify', 'Spotify'], ['vinted', 'Vinted'], ['wallapop', 'Wallapop'], ['mercadona', 'Mercadona'],
  ['lidl', 'Lidl'], ['carrefour', 'Carrefour'], ['aldi', 'Aldi'], ['eroski', 'Eroski'], ['alcampo', 'Alcampo'],
  ['dia supermercado|supermercados dia', 'Dia'], ['consum', 'Consum'], ['ahorramas', 'Ahorramas'], ['glovo', 'Glovo'], ['just eat', 'Just Eat'],
  ['deliveroo', 'Deliveroo'], ['telpark', 'Telpark'], ['repsol', 'Repsol'], ['cepsa|moeve', 'Cepsa'], ['galp', 'Galp'],
  ['openai|chatgpt', 'ChatGPT'], ['anthropic|claude ai', 'Claude'], ['x corp|twitter', 'X'], ['steam|valve', 'Steam'], ['renfe', 'Renfe'],
  ['ryanair', 'Ryanair'], ['vueling', 'Vueling'], ['iberia', 'Iberia'], ['booking', 'Booking'], ['airbnb', 'Airbnb'],
  ['zara', 'Zara'], ['primark', 'Primark'], ['decathlon', 'Decathlon'], ['ikea', 'IKEA'], ['mcdonald', "McDonald's"],
  ['burger king', 'Burger King'], ['starbucks', 'Starbucks'], ['bolt', 'Bolt'], ['cabify', 'Cabify'], ['free ?now', 'FreeNow'],
  ['lime', 'Lime'], ['telepizza', 'Telepizza'], ['domino', "Domino's"], ['aliexpress', 'AliExpress'], ['shein', 'Shein'],
  ['temu', 'Temu'], ['corte ingles', 'El Corte Inglés'], ['media ?markt', 'MediaMarkt'], ['pccomponentes', 'PcComponentes'], ['disney', 'Disney+'],
  ['hbo|max com', 'Max'], ['prime video|amazon prime', 'Amazon Prime'], ['icloud', 'iCloud'], ['playstation|psn', 'PlayStation'], ['xbox|microsoft', 'Microsoft'],
  ['google one|google storage', 'Google One'], ['movistar', 'Movistar'], ['vodafone', 'Vodafone'], ['orange', 'Orange'], ['digi', 'Digi'],
  ['iberdrola', 'Iberdrola'], ['endesa', 'Endesa'], ['naturgy', 'Naturgy'], ['holaluz', 'Holaluz'], ['basic ?fit', 'Basic-Fit'],
  ['druni', 'Druni'], ['sephora', 'Sephora'], ['primor', 'Primor'], ['fnac', 'Fnac'], ['leroy merlin', 'Leroy Merlin'],
  ['cinesa', 'Cinesa'], ['yelmo', 'Yelmo'], ['ticketmaster', 'Ticketmaster'], ['fever', 'Fever'], ['revolut', 'Revolut'],
  ['hipercor', 'Hipercor'], ['supercor', 'Supercor'], ['bm supermercados', 'BM'], ['gadis', 'Gadis'], ['simply', 'Simply'],
  ['masymas|mas y mas', 'masymas'], ['hiperdino', 'HiperDino'], ['caprabo', 'Caprabo'], ['bonpreu', 'Bonpreu'], ['condis', 'Condis'],
  ['spar', 'Spar'], ['coviran', 'Covirán'], ['froiz', 'Froiz'], ['family cash', 'Family Cash'], ['e leclerc|leclerc', 'E.Leclerc'],
  ['makro', 'Makro'], ['costco', 'Costco'], ['alimerka', 'Alimerka'], ['plusfresc', 'Plusfresc'], ['pull bear|pull and bear|pullandbear', 'Pull&Bear'],
  ['bershka', 'Bershka'], ['stradivarius', 'Stradivarius'], ['massimo dutti', 'Massimo Dutti'], ['oysho', 'Oysho'], ['lefties', 'Lefties'],
  ['mango', 'Mango'], ['h m|hm', 'H&M'], ['springfield', 'Springfield'], ['cortefiel', 'Cortefiel'], ['uniqlo', 'Uniqlo'],
  ['scalpers', 'Scalpers'], ['el ganso', 'El Ganso'], ['silbon', 'Silbon'], ['bimba y lola|bimba lola', 'Bimba y Lola'], ['eme studios|eme studio', 'Eme Studios'],
  ['scuffers', 'Scuffers'], ['twojeys|two jeys', 'Twojeys'], ['nude project|nudeproject', 'Nude Project'], ['bluebanana|blue banana', 'Blue Banana'], ['sidiver', 'Sidiver'],
  ['ecoalf', 'Ecoalf'], ['hoff', 'Hoff'], ['nike', 'Nike'], ['adidas', 'Adidas'], ['puma', 'Puma'],
  ['new balance', 'New Balance'], ['vans', 'Vans'], ['converse', 'Converse'], ['jd sports', 'JD Sports'], ['foot locker', 'Foot Locker'],
  ['snipes', 'Snipes'], ['zalando', 'Zalando'], ['asos', 'ASOS'], ['about you', 'About You'], ['levis|levi s', "Levi's"],
  ['carhartt', 'Carhartt'], ['stussy', 'Stüssy'], ['tommy hilfiger', 'Tommy Hilfiger'], ['lacoste', 'Lacoste'], ['intimissimi', 'Intimissimi'],
  ['calzedonia', 'Calzedonia'], ['women secret', "Women'secret"], ['parfois', 'Parfois'], ['neocine|neocines', 'Neocine'], ['kinepolis', 'Kinépolis'],
  ['ocine', 'Ocine'], ['artesiete', 'Artesiete'], ['odeon', 'Odeon'], ['mk2', 'mk2'], ['atrapalo', 'Atrápalo'],
  ['entradas com', 'Entradas.com'], ['eventbrite', 'Eventbrite'], ['wegow', 'Wegow'], ['port aventura|portaventura', 'PortAventura'], ['parque warner', 'Parque Warner'],
  ['epic games', 'Epic Games'], ['nintendo', 'Nintendo'], ['goiko', 'Goiko'], ['foster s|fosters', "Foster's Hollywood"], ['vips', 'VIPS'],
  ['ginos', 'Ginos'], ['tagliatella', 'La Tagliatella'], ['100 montaditos|cien montaditos', '100 Montaditos'], ['kfc', 'KFC'], ['taco bell', 'Taco Bell'],
  ['five guys', 'Five Guys'], ['popeyes', 'Popeyes'], ['subway', 'Subway'], ['papa johns', "Papa John's"], ['pizza hut', 'Pizza Hut'],
  ['rodilla', 'Rodilla'], ['granier', 'Granier'], ['llaollao', 'llaollao'], ['honest greens', 'Honest Greens'], ['tim hortons', 'Tim Hortons'],
  ['costa coffee', 'Costa Coffee'], ['lizarran', 'Lizarran'], ['udon', 'Udon'], ['sibuya', 'Sibuya'], ['moeve', 'Moeve'],
  ['petronor', 'Petronor'], ['ballenoil', 'Ballenoil'], ['plenoil', 'Plenoil'], ['petroprix', 'Petroprix'], ['shell', 'Shell'],
  ['blablacar', 'BlaBlaCar'], ['ouigo', 'Ouigo'], ['iryo', 'Iryo'], ['alsa', 'ALSA'], ['flixbus', 'FlixBus'],
  ['emt', 'EMT'], ['tmb', 'TMB'], ['empark', 'Empark'], ['parclick', 'Parclick'], ['elparking', 'ElParking'],
  ['mc fit|mcfit', 'McFit'], ['altafit', 'Altafit'], ['vivagym', 'VivaGym'], ['synergym', 'Synergym'], ['go fit', 'GO fit'],
  ['dreamfit', 'Dreamfit'], ['playtomic', 'Playtomic'], ['sprinter', 'Sprinter'], ['mifarma', 'Mifarma'], ['general optica', 'General Óptica'],
  ['multiopticas', 'Multiópticas'], ['afflelou', 'Afflelou'], ['vitaldent', 'Vitaldent'], ['sanitas', 'Sanitas'], ['adeslas', 'Adeslas'],
  ['kiwoko', 'Kiwoko'], ['tiendanimal', 'Tiendanimal'], ['bricomart', 'Bricomart'], ['tiger', 'Flying Tiger'], ['miniso', 'Miniso'],
  ['worten', 'Worten'], ['casa del libro', 'Casa del Libro'], ['yoigo', 'Yoigo'], ['masmovil', 'MásMóvil'], ['pepephone', 'Pepephone'],
  ['lowi', 'Lowi'], ['simyo', 'Simyo'], ['finetwork', 'Finetwork'], ['octopus', 'Octopus Energy'], ['trade republic', 'Trade Republic'],
  ['binance', 'Binance'], ['coinbase', 'Coinbase'],
] as Array<[string, string]>).map(([p, n]) => [new RegExp(`(^| )(?:${p})( |$)`), n])

/** Web de cada marca, para pedir su logo (servicio gratuito de iconos de webs). */
const DOMAINS: Record<string, string> = {
  'Amazon': 'amazon.es', 'Apple': 'apple.com', 'YouTube': 'youtube.com', 'Uber Eats': 'ubereats.com', 'Uber': 'uber.com',
  'Netflix': 'netflix.com', 'Spotify': 'spotify.com', 'Vinted': 'vinted.es', 'Wallapop': 'wallapop.com', 'Mercadona': 'mercadona.es',
  'Lidl': 'lidl.es', 'Carrefour': 'carrefour.es', 'Aldi': 'aldi.es', 'Eroski': 'eroski.es', 'Alcampo': 'alcampo.es',
  'Dia': 'dia.es', 'Consum': 'consum.es', 'Ahorramas': 'ahorramas.com', 'Glovo': 'glovoapp.com', 'Just Eat': 'just-eat.es',
  'Deliveroo': 'deliveroo.es', 'Telpark': 'telpark.com', 'Repsol': 'repsol.es', 'Cepsa': 'moeveglobal.com', 'Galp': 'galp.com',
  'ChatGPT': 'openai.com', 'Claude': 'claude.ai', 'X': 'x.com', 'Steam': 'steampowered.com', 'Renfe': 'renfe.com',
  'Ryanair': 'ryanair.com', 'Vueling': 'vueling.com', 'Iberia': 'iberia.com', 'Booking': 'booking.com', 'Airbnb': 'airbnb.es',
  'Zara': 'zara.com', 'Primark': 'primark.com', 'Decathlon': 'decathlon.es', 'IKEA': 'ikea.com', "McDonald's": 'mcdonalds.es',
  'Burger King': 'burgerking.es', 'Starbucks': 'starbucks.es', 'Bolt': 'bolt.eu', 'Cabify': 'cabify.com', 'FreeNow': 'free-now.com',
  'Lime': 'li.me', 'Telepizza': 'telepizza.es', "Domino's": 'dominospizza.es', 'AliExpress': 'aliexpress.com', 'Shein': 'shein.com',
  'Temu': 'temu.com', 'El Corte Inglés': 'elcorteingles.es', 'MediaMarkt': 'mediamarkt.es', 'PcComponentes': 'pccomponentes.com', 'Disney+': 'disneyplus.com',
  'Max': 'max.com', 'Amazon Prime': 'primevideo.com', 'iCloud': 'icloud.com', 'PlayStation': 'playstation.com', 'Microsoft': 'microsoft.com',
  'Google One': 'one.google.com', 'Movistar': 'movistar.es', 'Vodafone': 'vodafone.es', 'Orange': 'orange.es', 'Digi': 'digimobil.es',
  'Iberdrola': 'iberdrola.es', 'Endesa': 'endesa.com', 'Naturgy': 'naturgy.es', 'Holaluz': 'holaluz.com', 'Basic-Fit': 'basic-fit.com',
  'Druni': 'druni.es', 'Sephora': 'sephora.es', 'Primor': 'primor.eu', 'Fnac': 'fnac.es', 'Leroy Merlin': 'leroymerlin.es',
  'Cinesa': 'cinesa.es', 'Yelmo': 'yelmocines.es', 'Ticketmaster': 'ticketmaster.es', 'Fever': 'feverup.com', 'Revolut': 'revolut.com',
  'Hipercor': 'hipercor.es', 'Supercor': 'supercor.es', 'BM': 'bmsupermercados.es', 'Gadis': 'gadisline.com', 'Simply': 'simply.es',
  'masymas': 'masymas.com', 'HiperDino': 'hiperdino.es', 'Caprabo': 'caprabo.com', 'Bonpreu': 'bonpreuesclat.cat', 'Condis': 'condis.es',
  'Spar': 'spar.es', 'Covirán': 'coviran.es', 'Froiz': 'froiz.com', 'Family Cash': 'familycash.es', 'E.Leclerc': 'e-leclerc.es',
  'Makro': 'makro.es', 'Costco': 'costco.es', 'Alimerka': 'alimerka.es', 'Plusfresc': 'plusfresc.cat', 'Pull&Bear': 'pullandbear.com',
  'Bershka': 'bershka.com', 'Stradivarius': 'stradivarius.com', 'Massimo Dutti': 'massimodutti.com', 'Oysho': 'oysho.com', 'Lefties': 'lefties.com',
  'Mango': 'mango.com', 'H&M': 'hm.com', 'Springfield': 'myspringfield.com', 'Cortefiel': 'cortefiel.com', 'Uniqlo': 'uniqlo.com',
  'Scalpers': 'scalperscompany.com', 'El Ganso': 'elganso.com', 'Silbon': 'silbon.es', 'Bimba y Lola': 'bimbaylola.com', 'Eme Studios': 'emestudios.com',
  'Scuffers': 'scuffers.com', 'Twojeys': 'twojeys.com', 'Nude Project': 'nude-project.com', 'Blue Banana': 'bluebanana.com', 'Sidiver': 'sidiver.com',
  'Ecoalf': 'ecoalf.com', 'Hoff': 'thehoffbrand.com', 'Nike': 'nike.com', 'Adidas': 'adidas.es', 'Puma': 'puma.com',
  'New Balance': 'newbalance.es', 'Vans': 'vans.es', 'Converse': 'converse.com', 'JD Sports': 'jdsports.es', 'Foot Locker': 'footlocker.es',
  'Snipes': 'snipes.com', 'Zalando': 'zalando.es', 'ASOS': 'asos.com', 'About You': 'aboutyou.es', "Levi's": 'levi.com',
  'Carhartt': 'carhartt-wip.com', 'Stüssy': 'stussy.com', 'Tommy Hilfiger': 'tommy.com', 'Lacoste': 'lacoste.com', 'Intimissimi': 'intimissimi.com',
  'Calzedonia': 'calzedonia.com', "Women'secret": 'womensecret.com', 'Parfois': 'parfois.com', 'Neocine': 'neocine.es', 'Kinépolis': 'kinepolis.es',
  'Ocine': 'ocine.es', 'Artesiete': 'artesiete.es', 'Odeon': 'odeonmulticines.es', 'mk2': 'mk2.com', 'Atrápalo': 'atrapalo.com',
  'Entradas.com': 'entradas.com', 'Eventbrite': 'eventbrite.es', 'DICE': 'dice.fm', 'Wegow': 'wegow.com', 'PortAventura': 'portaventuraworld.com',
  'Parque Warner': 'parquewarner.com', 'Epic Games': 'epicgames.com', 'Nintendo': 'nintendo.es', 'Goiko': 'goiko.com', "Foster's Hollywood": 'fostershollywood.es',
  'VIPS': 'vips.es', 'Ginos': 'ginos.es', 'La Tagliatella': 'latagliatella.es', '100 Montaditos': 'spain.100montaditos.com', 'KFC': 'kfc.es',
  'Taco Bell': 'tacobell.es', 'Five Guys': 'fiveguys.es', 'Popeyes': 'popeyes.es', 'Subway': 'subway.com', "Papa John's": 'papajohns.es',
  'Pizza Hut': 'pizzahut.es', 'Rodilla': 'rodilla.es', 'Granier': 'panishop.com', 'llaollao': 'llaollao.com', 'Honest Greens': 'honestgreens.com',
  'Tim Hortons': 'timhortons.es', 'Costa Coffee': 'costacoffee.es', 'Lizarran': 'lizarran.es', 'Udon': 'udon.es', 'Sibuya': 'sibuyaurbansushibar.com',
  'Moeve': 'moeveglobal.com', 'Petronor': 'petronor.eus', 'Ballenoil': 'ballenoil.es', 'Plenoil': 'plenoil.es', 'Petroprix': 'petroprix.com',
  'Shell': 'shell.es', 'BP': 'bp.com', 'BlaBlaCar': 'blablacar.es', 'Ouigo': 'ouigo.com', 'Iryo': 'iryo.eu',
  'ALSA': 'alsa.es', 'FlixBus': 'flixbus.es', 'EMT': 'emtmadrid.es', 'TMB': 'tmb.cat', 'Empark': 'empark.com',
  'Saba': 'saba.es', 'Parclick': 'parclick.es', 'ElParking': 'elparking.com', 'McFit': 'mcfit.com', 'Altafit': 'altafitgymclub.com',
  'VivaGym': 'vivagym.es', 'Synergym': 'synergym.es', 'GO fit': 'go-fit.es', 'Dreamfit': 'dreamfit.es', 'Playtomic': 'playtomic.io',
  'Sprinter': 'sprinter.es', 'Mifarma': 'mifarma.es', 'General Óptica': 'generaloptica.es', 'Multiópticas': 'multiopticas.com', 'Afflelou': 'afflelou.es',
  'Vitaldent': 'vitaldent.com', 'Sanitas': 'sanitas.es', 'Adeslas': 'segurcaixaadeslas.es', 'Kiwoko': 'kiwoko.com', 'Tiendanimal': 'tiendanimal.es',
  'Bricomart': 'bricomart.es', 'Action': 'action.com', 'Normal': 'normal.es', 'Flying Tiger': 'flyingtiger.com', 'Miniso': 'miniso.es',
  'Worten': 'worten.es', 'GAME': 'game.es', 'Casa del Libro': 'casadellibro.com', 'Yoigo': 'yoigo.com', 'MásMóvil': 'masmovil.es',
  'Pepephone': 'pepephone.com', 'Lowi': 'lowi.es', 'Simyo': 'simyo.es', 'Finetwork': 'finetwork.com', 'O2': 'o2online.es',
  'Octopus Energy': 'octopusenergy.es', 'Bizum': 'bizum.es', 'PayPal': 'paypal.com', 'Santander': 'bancosantander.es', 'BBVA': 'bbva.es',
  'CaixaBank': 'caixabank.es', 'ING': 'ing.es', 'Robinhood': 'robinhood.com', 'Trade Republic': 'traderepublic.com', 'Binance': 'binance.com',
  'Coinbase': 'coinbase.com', 'Tricount': 'tricount.com',
}

/** Palabras que no son una marca: con ellas no se adivina la web. */
const GENERIC = new Set(['bar', 'cafe', 'cafeteria', 'restaurante', 'tienda', 'gasolinera', 'farmacia', 'supermercado', 'panaderia', 'pago',
  'compra', 'transferencia', 'bizum', 'recibo', 'ingreso', 'gasto', 'comida', 'cena', 'desayuno', 'taxi', 'parking', 'otros', 'efectivo'])

const NOISE = new Set(['es', 'esp', 'spain', 'sl', 'sa', 'slu', 's', 'l', 'a', 'madrid', 'barcelona', 'valencia', 'sevilla', 'www', 'com', 'eu', 'mktp', 'marketplace', 'inc', 'ltd', 'online'])

const isLetter = (c: string) => /\p{L}/u.test(c)
const isDigit = (c: string) => /\p{Nd}/u.test(c)
const isLetterOrDigit = (c: string) => isLetter(c) || isDigit(c)

function trimChars(s: string, chars: string): string {
  let a = 0
  let b = s.length
  while (a < b && chars.includes(s[a])) a++
  while (b > a && chars.includes(s[b - 1])) b--
  return s.slice(a, b)
}

/**
 * Nombre limpio del comercio a partir de lo que pone el banco o la cartera:
 * "MPVinted*" → "Vinted", "PAYPAL *STEAM GAMES" → "Steam", "AMZN Mktp ES*2K4" → "Amazon",
 * "SUMUP *BAR PEPE" → "Bar Pepe", "MERCADONA 2345 MADRID" → "Mercadona".
 */
export const Merchants = {
  /** Logo del comercio (si es conocido), gratis y sin clave. */
  logoUrl(note: string): string | null {
    const d = DOMAINS[Merchants.clean(note)]
    return d ? `https://www.google.com/s2/favicons?domain=${d}&sz=128` : null
  },

  /**
   * Logos a probar, en orden: el de la marca conocida y, si no lo es, su web adivinada por el nombre
   * ("Telpark" → telpark.es / telpark.com). El servicio de iconos devuelve error si la web no existe,
   * y entonces se pone el icono de la categoría.
   */
  logoUrls(note: string): string[] {
    const known = Merchants.logoUrl(note)
    if (known) return [known]
    const name = Classifier.normalize(Merchants.clean(note))
    const words = name.split(' ').filter((w) => w.trim() !== '')
    if (words.length === 0 || words.length > 3 || words.every((w) => GENERIC.has(w)) || GENERIC.has(words[0])) return []
    const slug = words.join('')
    if (slug.length < 3 || [...slug].some((c) => !isLetterOrDigit(c))) return []
    return ['es', 'com'].map((tld) => `https://icons.duckduckgo.com/ip3/${slug}.${tld}.ico`)
  },

  clean(raw: string): string {
    let s = trimChars(raw.trim(), '"\'')
    if (s === '') return s
    s = s.replace(GLUED, '')
    for (let i = 0; i < 2; i++) s = s.replace(PREFIX, '')
    const n = Classifier.normalize(s)
    const known = KNOWN.find(([re]) => re.test(n))
    if (known) return known[1]
    // "VINTED*12345": lo de antes del asterisco; si no hay nada, lo de después.
    s = s.split('*').map((p) => p.trim()).find((p) => [...p].some(isLetter)) ?? s
    const words = s.split(/\s+/).filter((w) => [...w].some(isLetter) && [...w].filter(isDigit).length <= 1)
    while (words.length > 0 && NOISE.has(Classifier.normalize(words[words.length - 1]))) words.pop()
    let out = trimChars(words.join(' ').trim(), ' .,-*')
    if (out.trim() === '') out = s.trim()
    if (out === out.toUpperCase() && [...out].some(isLetter)) {
      return out.toLowerCase().split(' ').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ')
    }
    return out
  },
}

/** Gastos repetidos: mismo importe con menos de 1 minuto de diferencia y alguno leído de un aviso. Se queda el primero. */
export const Duplicates = {
  WINDOW_MS: 60_000,

  extras(list: Expense[]): Expense[] {
    const out: Expense[] = []
    groupBy(list, (e) => Math.round(e.amount * 100)).forEach((same) => {
      if (same.length < 2) return
      const sorted = [...same].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)
      let keep = sorted[0]
      for (const e of sorted.slice(1)) {
        // Solo si alguno llegó por un aviso de pago (banco o cartera): lo que apuntas tú a mano no se toca.
        if (Math.abs(e.createdAt - keep.createdAt) < Duplicates.WINDOW_MS && e.epochDay === keep.epochDay && (e.fromCard || keep.fromCard)) out.push(e)
        else keep = e
      }
    })
    return out
  },
}
