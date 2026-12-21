// The category icon and colour group of a place, from its OpenStreetMap tags or the geocoder's class/type. Pure: the
// client draws one glyph per key in ICONS (render.js builds the sprite) and colours it by group.

export const ICONS = Object.freeze([
  "restaurant",
  "fastfood",
  "cafe",
  "bar",
  "bakery",
  "icecream",
  "hotel",
  "shop",
  "supermarket",
  "clothes",
  "books",
  "pharmacy",
  "hospital",
  "doctor",
  "dentist",
  "parking",
  "fuel",
  "charging",
  "bus",
  "tram",
  "metro",
  "train",
  "bicycle",
  "car",
  "museum",
  "attraction",
  "viewpoint",
  "monument",
  "park",
  "playground",
  "school",
  "university",
  "library",
  "bank",
  "atm",
  "post",
  "police",
  "townhall",
  "worship",
  "cinema",
  "theatre",
  "nightclub",
  "sport",
  "swimming",
  "gym",
  "toilets",
  "hairdresser",
  "laundry",
  "place",
]);

export const GROUPS = Object.freeze([
  "food",
  "drink",
  "lodging",
  "shopping",
  "health",
  "transport",
  "culture",
  "nature",
  "education",
  "services",
  "sport",
  "nightlife",
  "generic",
]);

const ICON_GROUP = Object.freeze({
  restaurant: "food",
  fastfood: "food",
  cafe: "drink",
  bar: "drink",
  bakery: "food",
  icecream: "food",
  hotel: "lodging",
  shop: "shopping",
  supermarket: "shopping",
  clothes: "shopping",
  books: "shopping",
  pharmacy: "health",
  hospital: "health",
  doctor: "health",
  dentist: "health",
  parking: "transport",
  fuel: "transport",
  charging: "transport",
  bus: "transport",
  tram: "transport",
  metro: "transport",
  train: "transport",
  bicycle: "transport",
  car: "transport",
  museum: "culture",
  attraction: "culture",
  viewpoint: "nature",
  monument: "culture",
  park: "nature",
  playground: "nature",
  school: "education",
  university: "education",
  library: "education",
  bank: "services",
  atm: "services",
  post: "services",
  police: "services",
  townhall: "services",
  worship: "culture",
  cinema: "culture",
  theatre: "culture",
  nightclub: "nightlife",
  sport: "sport",
  swimming: "sport",
  gym: "sport",
  toilets: "services",
  hairdresser: "shopping",
  laundry: "services",
  place: "generic",
});

const _table = (spec) => {
  const out = {};
  for (const [icon, values] of Object.entries(spec)) for (const value of values.split(" ")) out[value] = icon;
  return Object.freeze(out);
};

const BY_KEY = Object.freeze({
  amenity: _table({
    restaurant: "restaurant food_court",
    fastfood: "fast_food",
    cafe: "cafe",
    bar: "bar pub biergarten",
    icecream: "ice_cream",
    pharmacy: "pharmacy",
    hospital: "hospital clinic",
    doctor: "doctors",
    dentist: "dentist",
    parking: "parking parking_entrance motorcycle_parking",
    fuel: "fuel",
    charging: "charging_station",
    bus: "bus_station",
    bicycle: "bicycle_rental bicycle_parking bicycle_repair_station",
    car: "car_rental car_sharing car_wash",
    school: "school kindergarten",
    university: "university college",
    library: "library",
    bank: "bank bureau_de_change",
    atm: "atm",
    post: "post_office",
    police: "police",
    townhall: "townhall courthouse",
    worship: "place_of_worship",
    cinema: "cinema",
    theatre: "theatre arts_centre",
    nightclub: "nightclub casino",
    toilets: "toilets",
  }),
  shop: _table({
    bakery: "bakery pastry",
    supermarket: "supermarket convenience greengrocer",
    clothes: "clothes shoes boutique fashion",
    books: "books",
    pharmacy: "chemist",
    hairdresser: "hairdresser beauty",
    laundry: "laundry dry_cleaning",
    bicycle: "bicycle",
    car: "car car_repair car_parts tyres",
    icecream: "ice_cream",
  }),
  tourism: _table({
    hotel: "hotel hostel guest_house motel apartment chalet alpine_hut camp_site caravan_site",
    museum: "museum gallery",
    attraction: "attraction zoo aquarium theme_park artwork",
    viewpoint: "viewpoint",
  }),
  leisure: _table({
    park: "park garden nature_reserve",
    playground: "playground",
    sport: "sports_centre pitch stadium track sports_hall",
    swimming: "swimming_pool water_park",
    gym: "fitness_centre",
    nightclub: "dance",
  }),
  railway: _table({
    tram: "tram_stop",
    metro: "subway_entrance",
    train: "station halt",
  }),
  highway: _table({ bus: "bus_stop" }),
  healthcare: _table({
    pharmacy: "pharmacy",
    hospital: "hospital clinic",
    doctor: "doctor",
    dentist: "dentist",
  }),
  office: _table({ townhall: "government", post: "post" }),
  craft: _table({ bakery: "bakery confectionery", hairdresser: "hairdresser" }),
  natural: _table({ viewpoint: "peak volcano", park: "wood beach" }),
});

const WILDCARD = Object.freeze({ shop: "shop", historic: "monument" });

const TAG_ORDER = Object.freeze(["amenity", "shop", "tourism", "leisure", "railway", "public_transport", "highway", "historic", "office", "craft", "healthcare"]);

const GENERIC = Object.freeze({ icon: "place", group: "generic" });

const _result = (icon) => (icon && ICON_GROUP[icon] ? { icon, group: ICON_GROUP[icon] } : null);

const _str = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");

const _transport = (tags) => {
  if (tags.station === "subway" || tags.subway === "yes") return "metro";
  if (tags.tram === "yes") return "tram";
  if (tags.train === "yes" || tags.railway === "station" || tags.railway === "halt") return "train";
  if (tags.bus === "yes" || tags.highway === "bus_stop") return "bus";
  return "";
};

const _pair = (key, value, tags) => {
  if (!key || !value || value === "no") return "";
  if (key === "railway" && (value === "station" || value === "halt") && tags.station === "subway") return "metro";
  if (key === "public_transport") return _transport({ ...tags, public_transport: value });
  return BY_KEY[key]?.[value] || WILDCARD[key] || "";
};

const _fromTags = (tags) => {
  const clean = {};
  for (const [k, v] of Object.entries(tags)) if (typeof v === "string") clean[k] = v.split(";")[0].trim().toLowerCase();
  for (const key of TAG_ORDER) {
    const icon = _pair(key, clean[key], clean);
    if (icon) return icon;
  }
  return "";
};

export const placeIcon = ({ cat, type, tags } = {}) => {
  const fromTags = tags && typeof tags === "object" ? _result(_fromTags(tags)) : null;
  if (fromTags) return fromTags;
  const key = _str(cat);
  return _result(_pair(key, _str(type), { [key]: _str(type) })) || { ...GENERIC };
};

export const iconGroup = (icon) => ICON_GROUP[icon] || "generic";
