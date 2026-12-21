import { fold } from "../../_kit/kit.js";

// What a search for a kind of place means in OpenStreetMap tags: "boulangeries", "pharmacie de garde", "sushi",
// "hotels" become a filter set the Overpass query is built from. Only text from these tables ever reaches a query.
//
// A filter set is written as clauses separated by "," (any clause matches); a clause is conditions joined by "+":
// "key" (has the key), "key=a|b" (one of these values), "key~a|b" (contains one of these, any case), "key!=a".

export const MAX_Q = 200;

const CATEGORIES = [
  ["townhall", "hotels? de ville|mairies?|town ?halls?|city ?halls?", "amenity=townhall"],
  ["theme_park", "parcs? d attractions?|parcs? de loisirs|theme ?parks?|amusement ?parks?", "tourism=theme_park"],
  ["zoo", "zoos?|parcs? zoologiques?|parcs? animaliers?|animal parks?|safari parks?", "tourism=zoo"],
  ["playground", "aires? de jeux|jeux pour enfants|playgrounds?", "leisure=playground"],
  ["kindergarten", "creches?|maternelles?|ecoles? maternelles?|jardins? d enfants|haltes? garderies?|garderies?|kindergartens?|nurser(?:y|ies)|preschools?|day ?cares?", "amenity=kindergarten|childcare"],
  ["university", "universites?|universit(?:y|ies)|facs?|facultes?|campus|grandes? ecoles?|ecoles? d ingenieurs?|iut", "amenity=university|college"],
  ["school", "ecoles?(?: primaires?| elementaires?)?|colleges?|lycees?|groupes? scolaires?|schools?|high schools?|primary schools?|elementary schools?", "amenity=school|college"],
  ["gym", "salles? de (?:sport|gym|fitness|musculation)|gyms?|fitness(?: cent(?:er|re)s?| clubs?)?|musculation|crossfit", "leisure=fitness_centre"],
  ["sports_centre", "gymnases?|centres? sportifs?|complexes? sportifs?|sports? cent(?:er|re)s?|sports? halls?|sports?", "leisure=sports_centre|fitness_centre|stadium"],
  ["stadium", "stades?|stadiums?|stadia", "leisure=stadium"],
  ["swimming", "piscines?|swimming(?: pools?)?|pools?|centres? aquatiques?|aquatic cent(?:er|re)s?|parcs? aquatiques?|water ?parks?", "leisure=swimming_pool|water_park,leisure=sports_centre+sport~swimming"],
  ["tennis", "tennis|courts? de tennis|tennis courts?", "leisure=pitch|sports_centre+sport~tennis"],
  ["football", "terrains? de foot(?:ball)?|city ?stades?|football (?:pitch|field)s?|soccer (?:pitch|field)s?", "leisure=pitch+sport~soccer"],
  ["golf", "golfs?|golf courses?|terrains? de golf", "leisure=golf_course"],
  ["bowling", "bowlings?|bowling alleys?", "leisure=bowling_alley"],
  ["ice_rink", "patinoires?|ice rinks?|skating rinks?", "leisure=ice_rink"],
  ["climbing", "escalade|salles? d escalade|climbing(?: gyms?| walls?)?|bloc|bouldering", "sport~climbing"],
  ["nightclub", "boites? de nuit|boites?|discotheques?|discos?|night ?clubs?|clubs? de nuit", "amenity=nightclub"],
  ["casino", "casinos?", "amenity=casino"],
  ["fuel", "stations? service|stations? essence|stations? d essence|pompes? a essence|gas stations?|petrol stations?|fuel stations?|filling stations?|carburants?", "amenity=fuel"],
  ["charging", "bornes? de recharge|bornes? electriques?|bornes?|recharges? electriques?|charging stations?|charging points?|ev chargers?|chargers?|superchargers?", "amenity=charging_station"],
  ["bus_station", "gares? routieres?|bus stations?|coach stations?", "amenity=bus_station"],
  ["bus_stop", "arrets? de bus|arrets? d autobus|arrets? de car|arrets? bus|bus stops?", "highway=bus_stop"],
  ["tram", "arrets? de tram(?:way)?|stations? de tram(?:way)?|tram(?:way)? stops?|tram(?:way)?s?", "railway=tram_stop"],
  ["metro", "stations? de metro|metro stations?|subway stations?|underground stations?|tube stations?|metros?|subways?", "railway=station+station=subway"],
  ["train", "gares?(?: sncf| ferroviaires?)?|train stations?|railway stations?|rail stations?|stations? de train", "railway=station|halt+station!=subway"],
  ["airport", "aeroports?|airports?|aerodromes?", "aeroway=aerodrome+iata"],
  ["bicycle_rental", "locations? de velos?|velos? en libre service|velos? partages?|velib|velov|bike rentals?|bike shares?|bike sharing|cycle hire", "amenity=bicycle_rental"],
  ["bicycle_parking", "parkings? (?:a |de )?velos?|bike parkings?|bicycle parkings?|cycle parkings?", "amenity=bicycle_parking"],
  ["bicycle_shop", "magasins? de velos?|velocistes?|bike shops?|bicycle shops?|cycle shops?", "shop=bicycle"],
  ["car_rental", "locations? de voitures?|loueurs? de voitures?|car rentals?|car hire|rent a car", "amenity=car_rental"],
  ["car_wash", "lavages? auto(?:mobiles?)?|stations? de lavage|car ?wash(?:es)?", "amenity=car_wash"],
  ["parking", "parkings?|car ?parks?|parking (?:lots?|garages?)|stationnements?", "amenity=parking"],
  ["car_repair", "garages?(?: automobiles?)?|mecaniciens?|car repairs?|auto repairs?|mechanics?", "shop=car_repair"],
  ["fast_food", "fast foods?|fastfoods?|restauration rapide|snacks?|snack bars?|friteries?|baraques? a frites|takeaways?|take aways?", "amenity=fast_food"],
  ["mcdonalds", "mcdo|macdo|mc do|mcdonald(?: s)?|mcdonalds", "amenity=fast_food+brand~mcdonald"],
  ["food_court", "aires? de restauration|food courts?", "amenity=food_court"],
  ["hostel", "auberges? de jeunesse|hostels?|youth hostels?", "tourism=hostel"],
  ["restaurant", "restaurants?|restos?|restaus?|brasseries?|bistrots?|bistros?|eateries|eatery|places? to eat|ou manger|manger|dining|food|bouffe|cantines?|auberges?|estaminets?|bouchons?|tavernes?|rotisseries?|trattorias?|osterias?", "amenity=restaurant"],
  ["cafe", "cafes?|coffee(?: shops?)?|coffeeshops?|salons? de the|tea ?rooms?|tea ?shops?|cafeterias?|coffee houses?|torrefacteurs?|espresso bars?", "amenity=cafe"],
  ["bar", "bars?(?: a (?:vins?|bieres?|cocktails?|tapas))?|pubs?|biergartens?|beer gardens?|wine bars?|cocktail bars?|brew ?pubs?|bodegas?|guinguettes?|caves? a bieres?|apero", "amenity=bar|pub|biergarten"],
  ["ice_cream", "glaciers?|glaces?|ice ?creams?|gelat(?:o|i|erias?)|sorbets?|frozen yogh?urts?", "amenity=ice_cream,shop=ice_cream"],
  ["bakery", "boulangeries?|bakery|bakeries|bakers?|boulangers?|viennoiseries?|pains?", "shop=bakery"],
  ["pastry", "patisseries?|pastry|pastries|patissiers?|cake shops?|confiseries?|chocolateries?|chocolatiers?", "shop=pastry|bakery|confectionery|chocolate"],
  ["deli", "traiteurs?|delis?|delicatessens?|epiceries? fines?|caterers?", "shop=deli"],
  ["butcher", "boucheries?|bouchers?|butchers?|charcuteries?|charcutiers?", "shop=butcher"],
  ["cheese", "fromageries?|fromagers?|cheese ?shops?|cheese ?mongers?|cheesemongers?", "shop=cheese"],
  ["fishmonger", "poissonneries?|poissonniers?|fishmongers?|fish shops?", "shop=seafood"],
  ["greengrocer", "primeurs?|marchands? de (?:fruits|legumes)|greengrocers?|fruits? et legumes", "shop=greengrocer"],
  ["wine", "cavistes?|caves?(?: a vins?)?|wine (?:shops?|stores?|cellars?)|off licen[cs]es?|liquor stores?|bottle shops?", "shop=wine|alcohol"],
  ["supermarket", "supermarches?|hypermarches?|supermarkets?|hypermarkets?|grocery(?: stores?| shops?)?|groceries|grocers?|epiceries?|superettes?|minimarkets?|mini markets?|convenience stores?|alimentations?", "shop=supermarket|convenience|greengrocer"],
  ["marketplace", "marches?(?: couverts?)?|markets?|farmers? markets?", "amenity=marketplace"],
  ["mall", "centres? commerciaux|centres? commercials?|galeries? marchandes?|malls?|shopping cent(?:er|re)s?|shopping malls?", "shop=mall"],
  ["books", "librairies?|bouquinistes?|book ?shops?|book ?stores?", "shop=books"],
  ["stationery", "papeteries?|stationery|stationers?", "shop=stationery"],
  ["hardware", "quincailleries?|bricolages?|magasins? de bricolage|hardware(?: stores?)?|diy(?: stores?)?", "shop=hardware|doityourself"],
  ["florist", "fleuristes?|florists?|flower shops?", "shop=florist"],
  ["optician", "opticiens?|optiques?|opticians?|optometrists?", "shop=optician"],
  ["hairdresser", "coiffeu(?:rs?|ses?)|salons? de coiffure|coiffures?|barbiers?|barbers?(?: ?shops?)?|hair ?dressers?|hair salons?", "shop=hairdresser"],
  ["beauty", "instituts? de beaute|salons? de beaute|estheticiennes?|beauty (?:salons?|shops?)|nail (?:salons?|bars?)|ongleries?", "shop=beauty"],
  ["laundry", "laveries?(?: automatiques?)?|launderettes?|laundromats?|laundr(?:y|ies)", "shop=laundry"],
  ["dry_cleaning", "pressings?|teintureries?|dry ?cleaners?|dry cleaning", "shop=dry_cleaning"],
  ["tobacco", "tabacs?|bureaux? de tabac|tobacco(?:nists?| shops?)?", "shop=tobacco"],
  ["clothes", "magasins? de vetements|boutiques? de vetements|vetements|clothes(?: shops?)?|clothing(?: stores?)?|fashion|pret a porter", "shop=clothes"],
  ["shoes", "magasins? de chaussures|chaussures|shoe ?shops?|shoe ?stores?|shoes", "shop=shoes"],
  ["newsagent", "maisons? de la presse|kiosques?|marchands? de journaux|newsagents?|news ?stands?|presse", "shop=newsagent|kiosk"],
  ["pharmacy", "pharmacies?|pharmacy|drugstores?|chemists?|parapharmacies?", "amenity=pharmacy"],
  ["hospital", "hopita(?:l|ux)|hospitals?|urgences|emergency(?: rooms?)?|centres? hospitaliers?|chu|chru", "amenity=hospital"],
  ["veterinary", "veterinaires?|vetos?|vets?|veterinar(?:y|ians?)|cliniques? veterinaires?|animal hospitals?", "amenity=veterinary"],
  ["clinic", "cliniques?|clinics?|centres? de sante|centres? medicaux|centre medical|maisons? de sante|medical cent(?:er|re)s?|polycliniques?", "amenity=clinic"],
  ["doctor", "medecins?(?: generalistes?)?|generalistes?|docteurs?|doctors?|physicians?|cabinets? medicaux|cabinet medical", "amenity=doctors"],
  ["dentist", "dentistes?|dentists?|dental (?:clinics?|offices?)|cabinets? dentaires?|orthodontistes?", "amenity=dentist"],
  ["physiotherapist", "kines?|kinesitherapeutes?|kinesitherapie|physiotherap(?:ists?|y)|physios?|osteopathes?|osteopaths?", "healthcare=physiotherapist|osteopath"],
  ["laboratory", "laboratoires?(?: d analyses?(?: medicales)?)?|labos?(?: d analyses?)?|medical (?:labs?|laborator(?:y|ies))|blood tests?|prises? de sang", "healthcare=laboratory"],
  ["nurse", "infirmi(?:ers?|eres?)|cabinets? infirmiers?|nurses?", "healthcare=nurse"],
  ["guest_house", "chambres? d hotes?|gites?(?: ruraux)?|maisons? d hotes?|bed and breakfasts?|b&b|b and bs?|guest ?houses?|bnbs?", "tourism=guest_house|chalet"],
  ["camp_site", "campings?|campsites?|camp sites?|terrains? de camping|aires? de camping cars?|caravan parks?|rv parks?", "tourism=camp_site|caravan_site"],
  ["motel", "motels?", "tourism=motel"],
  ["hotel", "hotels?|hotelleries?|resorts?|palaces?", "tourism=hotel|motel"],
  ["lodging", "hebergements?|logements?|lodgings?|accommodations?|ou dormir|where to stay|places? to stay", "tourism=hotel|motel|hostel|guest_house|apartment"],
  ["museum", "musees?|museums?|ecomusees?", "tourism=museum"],
  ["gallery", "galeries? d art|galeries?|art galler(?:y|ies)|galler(?:y|ies)|expositions?|expos?|exhibitions?", "tourism=gallery,shop=art"],
  ["castle", "chateaux?|castles?|forteresses?|fortresses?|forts?|citadelles?|citadels?|palais", "historic=castle|fort|manor|palace"],
  ["monument", "monuments?(?: historiques?)?|sites? historiques?|historic(?:al)? sites?|landmarks?|memorials?|statues?|ruines?|ruins?|vestiges?|patrimoine|heritage", "historic"],
  ["church", "eglises?|churches|church|chapelles?|chapels?|cathedrales?|cathedrals?|basiliques?|basilicas?|abbayes?|abbeys?|temples? protestants?", "amenity=place_of_worship+religion=christian"],
  ["mosque", "mosquees?|mosques?|salles? de priere", "amenity=place_of_worship+religion=muslim"],
  ["synagogue", "synagogues?", "amenity=place_of_worship+religion=jewish"],
  ["worship", "lieux? de culte|places? of worship|temples?|pagodes?|pagodas?", "amenity=place_of_worship"],
  ["cinema", "cinemas?|cines?|movie theat(?:er|re)s?|movies|multiplexes?|salles? de cinema", "amenity=cinema"],
  ["theatre", "theatres?|theaters?|operas?|salles? de spectacles?|salles? de concerts?|concert halls?|playhouses?", "amenity=theatre|arts_centre"],
  ["library", "bibliotheques?|mediatheques?|librar(?:y|ies)", "amenity=library"],
  ["aquarium", "aquariums?", "tourism=aquarium"],
  ["viewpoint", "points? de vue|belvederes?|panoramas?|viewpoints?|lookouts?|scenic views?|vues? panoramiques?|tables? d orientation", "tourism=viewpoint"],
  ["attraction", "attractions?(?: touristiques?)?|sites? touristiques?|lieux? touristiques?|a voir|a visiter|choses? a (?:voir|faire)|que (?:voir|faire)|things to (?:do|see)|sights?|sightseeing|tourist (?:attractions?|spots?)|incontournables?|visites?", "tourism=attraction"],
  ["park", "parcs?|jardins?(?: publics?| botaniques?)?|squares?|parks?|gardens?|espaces? verts?|botanical gardens?", "leisure=park|garden"],
  ["beach", "plages?|beach(?:es)?", "natural=beach"],
  ["atm", "distributeurs?(?: de billets| automatiques?)?|dab|gab|atms?|cash (?:machines?|points?)|cashpoints?", "amenity=atm"],
  ["bank", "banques?|banks?|agences? bancaires?|bureaux? de change|currency exchanges?", "amenity=bank|bureau_de_change"],
  ["police", "commissariats?(?: de police)?|postes? de police|gendarmeries?|police(?: stations?)?", "amenity=police"],
  ["post", "bureaux? de poste|la poste|postes?|post offices?|relais poste|points? poste", "amenity=post_office"],
  ["fire_station", "casernes? de pompiers|pompiers|sapeurs pompiers|fire stations?|fire departments?", "amenity=fire_station"],
  ["toilets", "toilettes?(?: publiques?)?|wc|sanitaires|toilets?|restrooms?|bathrooms?|public toilets?|loos?|lavator(?:y|ies)", "amenity=toilets"],
  ["notary", "notaires?|etudes? notariales?|notar(?:y|ies)", "office=notary"],
  ["lawyer", "avocats?|cabinets? d avocats?|lawyers?|attorneys?|solicitors?", "office=lawyer"],
  ["cemetery", "cimetieres?|cemeter(?:y|ies)|graveyards?", "landuse=cemetery,amenity=grave_yard"],
  ["coworking", "coworkings?|espaces? de coworking|co working|coworking spaces?", "amenity=coworking_space,office=coworking"],
  ["recycling", "dechett?eries?|recycling cent(?:er|re)s?", "amenity=recycling+recycling_type=centre"],
  ["shop", "magasins?|boutiques?|commerces?|shops?|stores?|shopping", "shop"],
];

const CUISINES = [
  ["pizzerias?|pizzas?|pizze", "pizza"],
  ["sushis?|sushi bars?", "sushi"],
  ["burgers?|hamburgers?|cheeseburgers?", "burger"],
  ["kebabs?|doners?|donner|gyros|shawarmas?|chawarmas?", "kebab"],
  ["french tacos|tacos", "tacos|mexican"],
  ["creperies?|crepes?|galettes?", "crepe"],
  ["italiens?|italiennes?|italian", "italian"],
  ["japonais(?:es?)?|japanese", "japanese"],
  ["chinois(?:es?)?|chinese", "chinese"],
  ["indiens?|indiennes?|indian", "indian"],
  ["thai(?:s|es?)?|thailandais(?:es?)?", "thai"],
  ["vietnamiens?|vietnamiennes?|vietnamese|viet|pho", "vietnamese"],
  ["libanais(?:es?)?|lebanese", "lebanese"],
  ["mexicains?|mexicaines?|mexican|tex mex", "mexican"],
  ["francais(?:es?)?|french", "french"],
  ["asiatiques?|asian", "asian"],
  ["fish and chips|fish chips", "fish_and_chips"],
  ["fruits? de mer|seafood|poissons?|fish|oysters?|huitres?", "seafood|fish"],
  ["vegetariens?|vegetariennes?|vegetarian|veggie", "vegetarian"],
  ["vegans?|veganes?|vegetaliens?|vegetaliennes?", "vegan"],
  ["sandwich(?:e?s)?|sandwicheries?|sandwich shops?", "sandwich"],
  ["brunchs?|brunches", "brunch"],
  ["tapas", "tapas"],
  ["coreens?|coreennes?|korean", "korean"],
  ["grecs?|grecques?|greek", "greek"],
  ["marocains?|marocaines?|moroccan|couscous|tajines?", "moroccan|couscous"],
  ["ramens?", "ramen"],
  ["pokes?|poke bowls?", "poke"],
  ["espagnols?|espagnoles?|spanish", "spanish"],
  ["turcs?|turques?|turkish", "turkish|kebab"],
  ["africains?|africaines?|african", "african"],
  ["portugais(?:es?)?|portuguese", "portuguese"],
  ["americains?|americaines?|american", "american"],
  ["steaks?|grillades?|steak ?houses?|viandes?", "steak_house"],
  ["poulets?(?: frit)?|chicken|fried chicken|wings", "chicken"],
  ["bagels?", "bagel"],
  ["donuts?|doughnuts?", "donut"],
  ["bubble teas?|boba", "bubble_tea"],
];

// Words that qualify a kind of place without naming one: "pharmacie de garde", "bon resto pas cher", "best sushi".
const FILLER = new Set(
  (
    "le la les l un une des du de d au aux a en et ou avec pour sur dans the an some any of in at and or with for on to " +
    "ouvert ouverte ouverts ouvertes open opened now maintenant aujourd hui today tonight ce soir midi nuit garde 24h h24 24 7 " +
    "pas cher chers chere cheres cheap bon bonne bons bonnes good great best meilleur meilleure meilleurs meilleures top " +
    "super petit petite petits petites grand grande grands grandes nearby near me moi pres proche proches local locale " +
    "locaux coin quartier vrai vraie authentique authentic traditionnel traditionnelle traditional gastronomique " +
    "gastronomiques familial familiale family romantique romantic chic sympa nice cool insolite nouveau nouvelle new " +
    "gratuit gratuite gratuits gratuites free bio organic halal casher kasher kosher cuisine cuisines food spot spots " +
    "lundi mardi mercredi jeudi vendredi samedi dimanche monday tuesday wednesday thursday friday saturday sunday " +
    "public publique publics publiques service services proximite alentours autour around close by here ici"
  ).split(" "),
);

const _compile = (pattern) => new RegExp(`(?<= )(?:${pattern})(?= )`, "g");

const _table = (rows, make) => Object.freeze(rows.map((row) => Object.freeze({ ...make(row), re: _compile(row[row.length === 3 ? 1 : 0]) })));

const CATEGORY_TABLE = _table(CATEGORIES, ([id, , spec]) => ({ id, spec }));
const CUISINE_TABLE = _table(CUISINES, ([, values]) => ({ values: values.split("|") }));

const FOOD = new Set(["restaurant", "fast_food", "food_court", "cafe"]);
const COND = /^([a-z_:]{1,40})(?:(!=|=|~)([a-z0-9_]{1,40}(?:\|[a-z0-9_]{1,40}){0,15}))?$/;

// "amenity=restaurant|fast_food+cuisine~pizza" → [[{ k, op, v }]]; null when the text is not a valid filter set.
export const parseSpec = (spec) => {
  const clauses = String(spec || "")
    .split(",")
    .map((clause) =>
      clause.split("+").map((cond) => {
        const m = COND.exec(cond);
        return m && { k: m[1], op: m[2] || "has", v: m[3] ? m[3].split("|") : [] };
      }),
    );
  return clauses.length && clauses.every((c) => c.length && c.every(Boolean)) ? clauses : null;
};

const _condText = ({ k, op, v }) => (op === "has" ? k : `${k}${op}${[...new Set(v)].sort().join("|")}`);

// One spelling per filter set, so the cache key does not depend on the order words came in.
export const canonical = (spec) => {
  const clauses = parseSpec(spec);
  return clauses ? [...new Set(clauses.map((c) => c.map(_condText).join("+")))].sort().join(",") : "";
};

const _norm = (q) => ` ${fold(String(q ?? "")).replace(/[^a-z0-9&]+/g, " ").trim()} `;

const _withCuisine = (spec, cuisine) =>
  spec
    .split(",")
    .map((clause) => {
      const m = /^amenity=([a-z_|]+)/.exec(clause);
      return m && m[1].split("|").some((v) => FOOD.has(v)) ? `${clause}+cuisine~${cuisine.join("|")}` : clause;
    })
    .join(",");

// The filter set's leading tag as written ("railway=station|halt" → ["railway", "station"]), which the fallback
// search asks for first; the value is "" for a bare key ("historic").
const _main = (spec) => {
  const m = /^([a-z_:]+)(?:=([a-z0-9_]+))?/.exec(spec);
  return m ? Object.freeze([m[1], m[2] || ""]) : Object.freeze(["", ""]);
};

// The kind of place a search is for, when the whole search is one ("restaurant", "boulangeries", "pharmacie de
// garde", "sushi", "hotels"): { id, cuisine, key, main }, key being the filter set. null for names ("paris", "chez
// micheline", "tour eiffel", "bar-le-duc"): any word left over that is neither a kind, a cuisine nor a filler.
export const categoryOf = (q) => {
  const raw = String(q ?? "");
  if (raw.length > MAX_Q) return null;
  const text = _norm(raw);
  if (text.trim().length < 2) return null;
  const blank = [...text];
  const cover = (re) => {
    let hit = false;
    for (const m of text.matchAll(re)) {
      hit = true;
      blank.fill(" ", m.index, m.index + m[0].length);
    }
    return hit;
  };
  let category = null;
  for (const entry of CATEGORY_TABLE) if (cover(entry.re)) category ??= entry;
  const cuisine = [];
  for (const entry of CUISINE_TABLE) if (cover(entry.re)) cuisine.push(...entry.values);
  if (!category && !cuisine.length) return null;
  if (blank.join("").split(" ").some((w) => w && !FILLER.has(w))) return null;
  const dishes = [...new Set(cuisine)].sort();
  const base = category ? category.spec : "amenity=restaurant|fast_food";
  const food = !category || FOOD.has(category.id) || category.id === "mcdonalds";
  const spec = dishes.length && food ? _withCuisine(base, dishes) : base;
  return Object.freeze({ id: category ? category.id : "restaurant", cuisine: food ? dishes : [], key: canonical(spec), main: _main(base) });
};

const KIND = /^([a-z_]{2,20}):([a-z0-9_]{1,40})$/;
const KIND_KEYS = new Set(["amenity", "shop", "tourism", "leisure", "historic", "craft", "office", "healthcare"]);
const KIND_SPECIAL = Object.freeze({
  "railway:station": "railway=station|halt",
  "railway:halt": "railway=station|halt",
  "railway:tram_stop": "railway=tram_stop",
  "railway:subway_entrance": "railway=station+station=subway",
  "highway:bus_stop": "highway=bus_stop",
  "public_transport:station": "public_transport=station",
  "aeroway:aerodrome": "aeroway=aerodrome+iata",
  "natural:beach": "natural=beach",
});
const KIND_SKIP = new Set([
  "yes", "no", "bench", "waste_basket", "waste_disposal", "vending_machine", "post_box", "telephone", "grit_bin",
  "parking_space", "parking_entrance", "hunting_stand", "shelter", "drinking_water", "bicycle_parking", "information",
  "recycling", "bbq", "clock", "street_lamp", "vacant",
]);
const SIBLINGS = [
  "amenity=restaurant|fast_food|cafe|food_court",
  "amenity=bar|pub|biergarten",
  "tourism=hotel|motel|hostel|guest_house|apartment",
  "shop=supermarket|convenience|greengrocer",
  "shop=bakery|pastry",
  "amenity=hospital|clinic",
  "amenity=university|college",
  "amenity=theatre|arts_centre",
  "amenity=bank|bureau_de_change",
  "tourism=museum|gallery",
  "leisure=park|garden",
  "leisure=swimming_pool|water_park",
  "leisure=sports_centre|fitness_centre",
  "shop=hairdresser|beauty",
  "shop=laundry|dry_cleaning",
  "shop=clothes|shoes|boutique|fashion",
  "historic=castle|fort|manor|palace",
  "historic=monument|memorial",
];
const SIBLING_OF = Object.freeze(
  Object.fromEntries(
    SIBLINGS.flatMap((spec) => {
      const [key, values] = spec.split("=");
      return values.split("|").map((v) => [`${key}:${v}`, spec]);
    }),
  ),
);

export const validKind = (kind) => KIND.test(String(kind ?? ""));

// The places of a found place's kind ("amenity:restaurant"), with its close siblings: { id, cuisine, key, main } or null.
export const kindFilters = (kind) => {
  const m = KIND.exec(String(kind ?? ""));
  if (!m) return null;
  const [, key, value] = m;
  const pair = `${key}:${value}`;
  if (KIND_SKIP.has(value)) return null;
  const spec = SIBLING_OF[pair] || KIND_SPECIAL[pair] || (KIND_KEYS.has(key) ? `${key}=${value}` : "");
  if (!spec) return null;
  const own = parseSpec(spec)?.some(([first]) => first.k === key && first.v.includes(value));
  return Object.freeze({ id: value, cuisine: [], key: canonical(spec), main: own ? Object.freeze([key, value]) : _main(spec) });
};

// The search's words win over the found place's kind when both say something.
export const filtersFor = ({ q = "", kind = "" } = {}) => {
  const byQ = categoryOf(q);
  if (byQ) return { ...byQ, from: "q" };
  const byKind = kindFilters(kind);
  return byKind ? { ...byKind, from: "kind" } : null;
};
