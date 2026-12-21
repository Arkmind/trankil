export const ELEMENTS = [
  ["H", "Hydrogen", "Hydrogène"], ["He", "Helium", "Hélium"], ["Li", "Lithium", "Lithium"],
  ["Be", "Beryllium", "Béryllium"], ["B", "Boron", "Bore"], ["C", "Carbon", "Carbone"],
  ["N", "Nitrogen", "Azote"], ["O", "Oxygen", "Oxygène"], ["F", "Fluorine", "Fluor"],
  ["Ne", "Neon", "Néon"], ["Na", "Sodium", "Sodium"], ["Mg", "Magnesium", "Magnésium"],
  ["Al", "Aluminum", "Aluminium"], ["Si", "Silicon", "Silicium"], ["P", "Phosphorus", "Phosphore"],
  ["S", "Sulfur", "Soufre"], ["Cl", "Chlorine", "Chlore"], ["Ar", "Argon", "Argon"],
  ["K", "Potassium", "Potassium"], ["Ca", "Calcium", "Calcium"], ["Sc", "Scandium", "Scandium"],
  ["Ti", "Titanium", "Titane"], ["V", "Vanadium", "Vanadium"], ["Cr", "Chromium", "Chrome"],
  ["Mn", "Manganese", "Manganèse"], ["Fe", "Iron", "Fer"], ["Co", "Cobalt", "Cobalt"],
  ["Ni", "Nickel", "Nickel"], ["Cu", "Copper", "Cuivre"], ["Zn", "Zinc", "Zinc"],
  ["Ga", "Gallium", "Gallium"], ["Ge", "Germanium", "Germanium"], ["As", "Arsenic", "Arsenic"],
  ["Se", "Selenium", "Sélénium"], ["Br", "Bromine", "Brome"], ["Kr", "Krypton", "Krypton"],
  ["Rb", "Rubidium", "Rubidium"], ["Sr", "Strontium", "Strontium"], ["Y", "Yttrium", "Yttrium"],
  ["Zr", "Zirconium", "Zirconium"], ["Nb", "Niobium", "Niobium"], ["Mo", "Molybdenum", "Molybdène"],
  ["Tc", "Technetium", "Technétium"], ["Ru", "Ruthenium", "Ruthénium"], ["Rh", "Rhodium", "Rhodium"],
  ["Pd", "Palladium", "Palladium"], ["Ag", "Silver", "Argent"], ["Cd", "Cadmium", "Cadmium"],
  ["In", "Indium", "Indium"], ["Sn", "Tin", "Étain"], ["Sb", "Antimony", "Antimoine"],
  ["Te", "Tellurium", "Tellure"], ["I", "Iodine", "Iode"], ["Xe", "Xenon", "Xénon"],
  ["Cs", "Cesium", "Césium"], ["Ba", "Barium", "Baryum"], ["La", "Lanthanum", "Lanthane"],
  ["Ce", "Cerium", "Cérium"], ["Pr", "Praseodymium", "Praséodyme"], ["Nd", "Neodymium", "Néodyme"],
  ["Pm", "Promethium", "Prométhium"], ["Sm", "Samarium", "Samarium"], ["Eu", "Europium", "Europium"],
  ["Gd", "Gadolinium", "Gadolinium"], ["Tb", "Terbium", "Terbium"], ["Dy", "Dysprosium", "Dysprosium"],
  ["Ho", "Holmium", "Holmium"], ["Er", "Erbium", "Erbium"], ["Tm", "Thulium", "Thulium"],
  ["Yb", "Ytterbium", "Ytterbium"], ["Lu", "Lutetium", "Lutécium"], ["Hf", "Hafnium", "Hafnium"],
  ["Ta", "Tantalum", "Tantale"], ["W", "Tungsten", "Tungstène"], ["Re", "Rhenium", "Rhénium"],
  ["Os", "Osmium", "Osmium"], ["Ir", "Iridium", "Iridium"], ["Pt", "Platinum", "Platine"],
  ["Au", "Gold", "Or"], ["Hg", "Mercury", "Mercure"], ["Tl", "Thallium", "Thallium"],
  ["Pb", "Lead", "Plomb"], ["Bi", "Bismuth", "Bismuth"], ["Po", "Polonium", "Polonium"],
  ["At", "Astatine", "Astate"], ["Rn", "Radon", "Radon"], ["Fr", "Francium", "Francium"],
  ["Ra", "Radium", "Radium"], ["Ac", "Actinium", "Actinium"], ["Th", "Thorium", "Thorium"],
  ["Pa", "Protactinium", "Protactinium"], ["U", "Uranium", "Uranium"], ["Np", "Neptunium", "Neptunium"],
  ["Pu", "Plutonium", "Plutonium"], ["Am", "Americium", "Américium"], ["Cm", "Curium", "Curium"],
  ["Bk", "Berkelium", "Berkélium"], ["Cf", "Californium", "Californium"], ["Es", "Einsteinium", "Einsteinium"],
  ["Fm", "Fermium", "Fermium"], ["Md", "Mendelevium", "Mendélévium"], ["No", "Nobelium", "Nobélium"],
  ["Lr", "Lawrencium", "Lawrencium"], ["Rf", "Rutherfordium", "Rutherfordium"], ["Db", "Dubnium", "Dubnium"],
  ["Sg", "Seaborgium", "Seaborgium"], ["Bh", "Bohrium", "Bohrium"], ["Hs", "Hassium", "Hassium"],
  ["Mt", "Meitnerium", "Meitnérium"], ["Ds", "Darmstadtium", "Darmstadtium"], ["Rg", "Roentgenium", "Roentgenium"],
  ["Cn", "Copernicium", "Copernicium"], ["Nh", "Nihonium", "Nihonium"], ["Fl", "Flerovium", "Flérovium"],
  ["Mc", "Moscovium", "Moscovium"], ["Lv", "Livermorium", "Livermorium"], ["Ts", "Tennessine", "Tennesse"],
  ["Og", "Oganesson", "Oganesson"],
].map(([symbol, en, fr], i) => ({ z: i + 1, symbol, en, fr }));

export const EXTRA_NAMES = { aluminium: 13, sulphur: 16, caesium: 55, wolfram: 74 };

export const AMBIGUOUS = new Set([
  "iron", "lead", "gold", "silver", "copper", "tin", "mercury", "nickel", "platinum", "cobalt",
  "chromium", "neon", "carbon", "titanium", "krypton", "oxygen", "zinc", "palladium", "iridium",
  "fer", "plomb", "or", "argent", "cuivre", "etain", "mercure", "platine", "chrome", "carbone",
  "titane", "oxygene", "bore", "tantale", "fluor",
]);

export const WIKI_TITLES = {
  en: { 80: "Mercury (element)" },
  fr: { 80: "Mercure (chimie)" },
};

const _period = (z) => (z <= 2 ? 1 : z <= 10 ? 2 : z <= 18 ? 3 : z <= 36 ? 4 : z <= 54 ? 5 : z <= 86 ? 6 : 7);

const PERIOD_START = [0, 1, 3, 11, 19, 37, 55, 87];

export const position = (z) => {
  const period = _period(z);
  const i = z - PERIOD_START[period];
  if (period === 1) return { period, group: z === 1 ? 1 : 18 };
  if (period <= 3) return { period, group: i < 2 ? i + 1 : i + 11 };
  if (period <= 5) return { period, group: i + 1 };
  if (i < 2) return { period, group: i + 1 };
  if (i < 17) return { period, group: i === 2 ? 3 : null };
  return { period, group: i - 13 };
};
