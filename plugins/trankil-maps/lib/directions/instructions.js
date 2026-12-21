const MODIFIERS = new Set(["left", "right", "slight left", "slight right", "sharp left", "sharp right", "straight", "uturn"]);
const ROUNDABOUTS = new Set(["roundabout", "rotary", "roundabout turn", "exit roundabout", "exit rotary"]);
const CONTINUES = new Set(["new name", "continue", "notification", "use lane"]);
const COMPASS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

const _mod = (modifier) => (MODIFIERS.has(modifier) ? modifier.replace(" ", "-") : "");

const _side = (mod) => (mod.endsWith("left") ? "left" : mod.endsWith("right") ? "right" : "straight");

export const maneuverOf = (step) => {
  if (step.type === "depart" || step.type === "arrive") return step.type;
  if (ROUNDABOUTS.has(step.type)) return "roundabout";
  const mod = _mod(step.modifier);
  if (mod === "uturn") return "uturn";
  if (step.type === "merge") return "merge";
  if (!mod || mod === "straight") return "straight";
  if (step.type === "fork") return `fork-${_side(mod)}`;
  if (step.type === "on ramp" || step.type === "off ramp") return `ramp-${_side(mod)}`;
  return `turn-${mod}`;
};

const _road = (step) => (step.name && step.ref ? `${step.name} (${step.ref})` : step.name || step.ref || "");

const _towards = (step) => step.destinations || _road(step);

const _lower = (text) => (text ? text[0].toLocaleLowerCase() + text.slice(1) : text);

const _compass = (bearing) => COMPASS[Math.round(((((Number(bearing) || 0) % 360) + 360) % 360) / 45) % 8];

const _ordinal = (n, tr, lang) => {
  let category = "other";
  try {
    category = new Intl.PluralRules(lang, { type: "ordinal" }).select(n);
  } catch {}
  return tr(`directions.ordinal.${category}`, { n });
};

const _onto = (tr, action, name) => (name ? tr("directions.onto", { action, name }) : action);

const _turn = (tr, mod, name) => _onto(tr, tr(`directions.turn.${mod || "straight"}`), name);

const _keep = (tr, mod, name) => _onto(tr, tr(`directions.keep.${_side(mod)}`), name);

const _continue = (tr, mod, name) => {
  if (mod.startsWith("slight")) return _keep(tr, mod, name);
  if (mod && mod !== "straight") return _turn(tr, mod, name);
  return name ? tr("directions.continueOn", { name }) : tr("directions.continue");
};

const _arrive = (tr, mod) => (mod === "left" ? tr("directions.arriveLeft") : mod === "right" ? tr("directions.arriveRight") : tr("directions.arrive"));

const _roundabout = (tr, step, name, lang) => {
  if (!step.exit) return name ? tr("directions.roundaboutOnto", { name }) : tr("directions.roundabout");
  const nth = _ordinal(step.exit, tr, lang);
  return name ? tr("directions.roundaboutExitOnto", { nth, name }) : tr("directions.roundaboutExit", { nth });
};

const _byType = {
  depart: (tr, step, name) => {
    const dir = tr(`directions.dir.${_compass(step.bearing)}`);
    return name ? tr("directions.departOn", { dir, name }) : tr("directions.depart", { dir });
  },
  arrive: (tr, step, name, mod) => _arrive(tr, mod),
  roundabout: (tr, step, name, mod, lang) => _roundabout(tr, step, name, lang),
  rotary: (tr, step, name, mod, lang) => _roundabout(tr, step, name, lang),
  "roundabout turn": (tr, step, name, mod) => tr("directions.roundaboutTurn", { action: _lower(_turn(tr, mod, name)) }),
  "exit roundabout": (tr, step, name) => (name ? tr("directions.leaveRoundaboutOnto", { name }) : tr("directions.leaveRoundabout")),
  "exit rotary": (tr, step, name) => (name ? tr("directions.leaveRoundaboutOnto", { name }) : tr("directions.leaveRoundabout")),
  "end of road": (tr, step, name, mod) => tr("directions.endOfRoad", { action: _lower(_turn(tr, mod, name)) }),
  fork: (tr, step, name, mod) => tr("directions.fork", { action: _lower(_keep(tr, mod, _towards(step))) }),
  merge: (tr, step, name) => (name ? tr("directions.mergeOnto", { name }) : tr("directions.merge")),
  "on ramp": (tr, step) => (_towards(step) ? tr("directions.rampTowards", { name: _towards(step) }) : tr("directions.ramp")),
  "off ramp": (tr, step) => (_towards(step) ? tr("directions.exitTowards", { name: _towards(step) }) : tr("directions.exit")),
};

// tr(key, vars) gives the raw (unescaped) text for this plugin's namespace in the answer's language.
export const stepText = (step, tr, lang = "en") => {
  const name = _road(step);
  const mod = _mod(step.modifier);
  if (step.mode === "ferry" && step.type !== "arrive") return name ? tr("directions.ferryOn", { name }) : tr("directions.ferry");
  if (_byType[step.type]) return _byType[step.type](tr, step, name, mod, lang);
  if (CONTINUES.has(step.type)) return _continue(tr, mod, name);
  return _turn(tr, mod, name);
};
