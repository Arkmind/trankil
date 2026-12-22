import { fold } from "../_kit/kit.js";

const LANGS = {
  js: "javascript", javascript: "javascript", ecmascript: "javascript", typescript: "typescript", ts: "typescript",
  python: "python", python3: "python", py: "python", java: "java", kotlin: "kotlin", swift: "swift", "c#": "c#",
  csharp: "c#", "c++": "c++", cpp: "c++", golang: "go", rust: "rust", ruby: "ruby", php: "php", perl: "perl",
  bash: "bash", zsh: "zsh", shell: "shell", powershell: "powershell", sql: "sql", mysql: "mysql", postgres: "postgresql",
  postgresql: "postgresql", sqlite: "sqlite", react: "reactjs", reactjs: "reactjs", vue: "vue.js", vuejs: "vue.js",
  angular: "angular", svelte: "svelte", node: "node.js", nodejs: "node.js", "node.js": "node.js", django: "django",
  flask: "flask", pandas: "pandas", numpy: "numpy", regex: "regex", css: "css", html: "html", git: "git",
  docker: "docker", kubernetes: "kubernetes", kubectl: "kubernetes", jquery: "jquery", dart: "dart", flutter: "flutter",
  scala: "scala", haskell: "haskell", elixir: "elixir", lua: "lua", matlab: "matlab", rails: "ruby-on-rails",
  laravel: "laravel", nextjs: "next.js", "next.js": "next.js", linq: "linq", vba: "vba", "objective-c": "objective-c",
  webpack: "webpack", tailwind: "tailwind-css", sass: "sass", scss: "sass", awk: "awk", sed: "sed", jq: "jq",
  nginx: "nginx", vim: "vim", matplotlib: "matplotlib",
};

const IMPLIED = {
  div: "css", divs: "css", flexbox: "css", padding: "css", navbar: "css", "z-index": "css",
  commit: "git", commits: "git", rebase: "git", stash: "git", squash: "git", submodule: "git",
  dataframe: "pandas", dataframes: "pandas",
};

const VERBS = new Set(`remove delete sort reverse convert parse split join merge concat concatenate filter map reduce find
check get set add append insert replace iterate loop compare count format read write create declare copy clone flatten
dedupe deduplicate trim round generate import export install uninstall upgrade update push pop shift unshift shuffle
group debounce throttle fetch call return cast escape encode decode hash wait sleep catch handle throw mock print log
center centre align hide show change undo revert rename squash rebase stash reset rollback drop truncate select query
connect run execute exit kill stop restart define initialize initialise init extend inherit override implement overload
serialize deserialize stringify validate match capitalize lowercase uppercase pad strip extract download upload send
post redirect render bind listen detect measure calculate sum average increment empty clear instantiate access modify
resize load save open close list unzip zip compress decompress chunk paginate slice splice transpose pivot rotate
unpack destructure spread memoize cache sanitize lint debug profile benchmark resolve await subtract multiply divide
uniq unique search`.split(/\s+/));

const NOUNS = new Set(`array list string object dict dictionary map hashmap set tuple file json csv xml yaml date datetime
time timestamp int integer number float double char character regex element div span class function method variable
key value column row dataframe df table branch commit container image volume promise async callback loop event listener
component prop state hook module package dependency enum struct pointer vector iterator generator exception error null
undefined nan boolean bool byte buffer stream path directory folder url param parameter header cookie request response
api endpoint route form input button text font color colour background margin padding border flexbox grid width height
img link anchor script index duplicate item line word whitespace space newline substring decimal timezone uuid
environment env repo tag remote origin submodule argument arg property attribute field record entry node child parent
selector checkbox dropdown modal textarea label sheet cell matrix slice range char sequence collection queue stack heap
tree graph hash bit thread process port socket database db schema query migration model view controller
template literal comma quote bracket semicolon tab id cursor scroll tabindex
console log stdout stderr output percent percentage hex binary octal ascii unicode utf-8 utf8 emoji
case lowercase uppercase whitespaces keyword`.split(/\s+/));

const FILLER = new Set(["how", "to", "do", "does", "i", "can", "you", "we", "in", "a", "an", "the", "with", "using", "use", "please", "way", "best", "is", "it", "my", "of", "on", "for", "from", "into", "and", "or", "by"]);

const BLOCKERS = new Set(["job", "jobs", "salary", "salaries", "course", "courses", "certification", "certificate", "bootcamp",
  "interview", "internship", "vs", "versus", "reddit", "wikipedia", "meaning", "logo", "conference", "near", "price",
  "cost", "book", "books", "tutorial", "tutorials", "learn", "learning", "news", "release", "stain", "ring", "island",
  "snake", "snakes", "coffee", "beans", "movie", "song", "lyrics", "weather", "recipe"]);

const FR_BLOCKERS = new Set(["emploi", "emplois", "salaire", "salaires", "cours", "formation", "formations",
  "entretien", "stage", "alternance", "tutoriel", "tutoriels", "tuto", "tutos", "apprendre", "livre", "livres",
  "actualites", "prix", "chanson", "paroles", "meteo", "recette", "signification", "definition", "conference", "offre",
  "offres", "recrutement", "serpent", "ile", "cafe", "telecharger", "gratuit"]);

const EXPLICIT_BLOCKERS = new Set(["login", "signin", "sign", "down", "status", "survey", "careers", "teams", "account",
  "compte", "connexion", "sondage", "enquete", "alternative", "alternatives", "ai", "ia", "chatgpt", "blog", "podcast",
  "meta", "dump", "rachat", "prosus", "acquisition", "panne", "inscription", "badge", "badges", "reputation"]);

const FR_FILLER = new Set(["comment", "faire", "pour", "en", "un", "une", "le", "la", "les", "des", "du", "de", "dans",
  "sur", "avec", "est", "ce", "que", "qu", "je", "j", "on", "peut", "peux", "mon", "ma", "mes", "son", "sa", "ses", "au",
  "aux", "et", "ou", "par", "d", "l", "il", "elle", "entre", "quand", "si", "sans", "qui", "quoi", "comme", "ne", "pas",
  "n", "se", "s", "y", "a", "cette", "cet", "ces", "quel", "quelle", "quels", "quelles", "leur", "leurs", "c", "m", "t",
  "fonctionne", "marche", "utiliser", "utilisation", "probleme", "solution", "resoudre", "corriger", "moyen", "facon",
  "maniere", "possible", "svp", "aide", "via", "depuis", "vers", "tous", "toutes", "tout", "mettre", "seule", "fois"]);

const FR_PHRASES = [
  ["mettre|mise a jour", "update"], ["chaines? de caracteres?", "string"], ["bases? de donnees", "database"],
  ["sauts? de ligne", "newline"], ["retours? a la ligne", "newline"], ["en majuscules?", "uppercase"],
  ["en minuscules?", "lowercase"], ["listes? deroulantes?", "dropdown"], ["cases? a cocher", "checkbox"],
  ["expressions? regulieres?", "regex"], ["fuseaux? horaires?", "timezone"], ["nombres? aleatoires?", "random number"],
  ["points? virgules?", "semicolon"], ["variables? d'environnement", "environment variable"], ["variables? environnement", "environment variable"],
  ["ligne de commande", "command line"], ["faire pivoter", "rotate"], ["par defaut", "default"], ["mot de passe", "password"],
  ["une seule fois", "once"], ["une fois", "once"], ["a la fin", "end"], ["au debut", "start"], ["sous chaines?", "substring"],
].map(([pattern, en]) => [pattern.split(" ").map((part) => new RegExp(`^(?:${part})$`)), en]);

const FR_EN = {
  supprimer: "remove", suppression: "remove", enlever: "remove", retirer: "remove", effacer: "delete", trier: "sort", tri: "sort",
  inverser: "reverse", convertir: "convert", conversion: "convert", transformer: "convert", parser: "parse", analyser: "parse",
  decouper: "split", diviser: "split", separer: "split", joindre: "join", fusionner: "merge", fusion: "merge", concatener: "concatenate",
  filtrer: "filter", reduire: "reduce", trouver: "find", chercher: "search", rechercher: "search", verifier: "check", tester: "check",
  obtenir: "get", recuperer: "get", definir: "set", ajouter: "add", inserer: "insert", remplacer: "replace", parcourir: "iterate",
  iterer: "iterate", boucler: "loop", comparer: "compare", compter: "count", formater: "format", lire: "read", ecrire: "write",
  creer: "create", declarer: "declare", copier: "copy", cloner: "clone", aplatir: "flatten", dedoublonner: "dedupe", arrondir: "round",
  generer: "generate", importer: "import", exporter: "export", installer: "install", desinstaller: "uninstall", melanger: "shuffle",
  grouper: "group", regrouper: "group", attendre: "wait", gerer: "handle", lever: "throw", lancer: "throw", afficher: "print",
  imprimer: "print", centrer: "center", aligner: "align", cacher: "hide", masquer: "hide", montrer: "show", changer: "change",
  modifier: "modify", annuler: "undo", renommer: "rename", reinitialiser: "reset", revenir: "revert", vider: "empty",
  tronquer: "truncate", selectionner: "select", connecter: "connect", executer: "run", quitter: "exit", tuer: "kill",
  arreter: "stop", redemarrer: "restart", initialiser: "initialize", etendre: "extend", heriter: "inherit", surcharger: "override",
  implementer: "implement", serialiser: "serialize", deserialiser: "deserialize", valider: "validate", extraire: "extract",
  telecharger: "download", envoyer: "send", rediriger: "redirect", calculer: "calculate", additionner: "sum", incrementer: "increment",
  multiplier: "multiply", soustraire: "subtract", charger: "load", sauvegarder: "save", enregistrer: "save", ouvrir: "open",
  fermer: "close", lister: "list", decompresser: "unzip", compresser: "compress", paginer: "paginate", transposer: "transpose",
  destructurer: "destructure", deboguer: "debug", debugger: "debug", encoder: "encode", decoder: "decode", echapper: "escape",
  hacher: "hash", attraper: "catch", intercepter: "catch", ecouter: "listen", detecter: "detect", mesurer: "measure",
  redimensionner: "resize", appeler: "call", retourner: "return", renvoyer: "return", rendre: "render", capitaliser: "capitalize",
  tableau: "array", tableaux: "array", liste: "list", listes: "list", chaine: "string", chaines: "string", objet: "object",
  objets: "object", dictionnaire: "dictionary", dictionnaires: "dictionary", ensemble: "set", fichier: "file", fichiers: "file",
  heure: "time", horodatage: "timestamp", entier: "int", entiers: "int", nombre: "number", nombres: "number", flottant: "float",
  caractere: "character", caracteres: "character", element: "element", elements: "element", classe: "class", fonction: "function",
  fonctions: "function", methode: "method", cle: "key", cles: "key", valeur: "value", valeurs: "value", colonne: "column",
  colonnes: "column", ligne: "line", lignes: "line", branche: "branch", conteneur: "container", conteneurs: "container",
  promesse: "promise", rappel: "callback", boucle: "loop", evenement: "event", ecouteur: "listener", composant: "component",
  etat: "state", paquet: "package", dependance: "dependency", dependances: "dependency", enumeration: "enum", pointeur: "pointer",
  vecteur: "vector", iterateur: "iterator", generateur: "generator", erreur: "error", erreurs: "error", nul: "null",
  booleen: "boolean", octet: "byte", octets: "byte", tampon: "buffer", flux: "stream", chemin: "path", repertoire: "directory",
  dossier: "folder", dossiers: "folder", parametre: "parameter", parametres: "parameter", entete: "header", requete: "request",
  requetes: "request", reponse: "response", formulaire: "form", champ: "field", champs: "field", bouton: "button", texte: "text",
  police: "font", couleur: "color", fond: "background", marge: "margin", bordure: "border", largeur: "width", hauteur: "height",
  lien: "link", ancre: "anchor", doublon: "duplicate", doublons: "duplicates", mot: "word", mots: "word", espace: "whitespace",
  espaces: "whitespace", decimal: "decimal", decimale: "decimal", environnement: "environment", depot: "repo", etiquette: "tag",
  distant: "remote", distante: "remote", distants: "remote", distantes: "remote", propriete: "property", proprietes: "property", attribut: "attribute", attributs: "attribute",
  enregistrement: "record", entree: "input", noeud: "node", enfant: "child", enfants: "child", selecteur: "selector",
  modale: "modal", feuille: "sheet", cellule: "cell", cellules: "cell", matrice: "matrix", plage: "range", pile: "stack",
  arbre: "tree", graphe: "graph", processus: "process", schema: "schema", modele: "model", controleur: "controller",
  virgule: "comma", guillemet: "quote", guillemets: "quote", crochet: "bracket", crochets: "bracket", onglet: "tab",
  curseur: "cursor", defilement: "scroll", sortie: "output", pourcentage: "percent", binaire: "binary", hexadecimal: "hex",
  majuscule: "uppercase", majuscules: "uppercase", minuscule: "lowercase", minuscules: "lowercase", casse: "case",
  dernier: "last", derniere: "last", premier: "first", premiere: "first", vide: "empty", nom: "name", longueur: "length",
  taille: "size", indice: "index", aleatoire: "random", unique: "unique", uniques: "unique", jours: "days", jour: "day",
  mois: "month", annee: "year", actuel: "current", actuelle: "current", courant: "current", courante: "current",
  maintenant: "now", secondes: "seconds", arretes: "stopped", arrete: "stopped", image: "image", images: "image",
  variable: "variable", variables: "variable", commit: "commit", cors: "cors", deux: "two", fenetre: "window", page: "page",
};

const MIN_WORDS = 3;
const MAX_WORDS = 14;
const MAX_LENGTH = 140;
const EXPLICIT = /^(?:stack\s*overflow|stackoverflow)\s+(?<a>.+)$|^(?<b>.+?)\s+(?:sur\s+)?(?:stack\s*overflow|stackoverflow)$/i;

const _stems = (w) => {
  const out = [w];
  if (w.endsWith("ies")) out.push(`${w.slice(0, -3)}y`);
  if (w.endsWith("es")) out.push(w.slice(0, -2));
  if (w.endsWith("s")) out.push(w.slice(0, -1));
  if (w.endsWith("ing")) out.push(w.slice(0, -3), `${w.slice(0, -3)}e`);
  if (w.endsWith("ed")) out.push(w.slice(0, -2), w.slice(0, -1));
  return out;
};

const _is = (set, w) => _stems(w).some((s) => set.has(s));
const _identifier = (raw) => /^[a-z_$][\w$]*[A-Z][\w$]*$/.test(raw) || /^[\w$]+\.[\w$]+(\(\))?$/.test(raw) || /\(\)$/.test(raw);

const _phraseAt = (keys, i) => {
  for (const [parts, en] of FR_PHRASES) {
    if (parts.every((re, k) => keys[i + k] !== undefined && re.test(keys[i + k]))) return { en, length: parts.length };
  }
  return null;
};

const _tokens = (text) => {
  let french = false;
  const raw = text.replace(/[?!,;:"“”«»]+/g, " ").split(/\s+/).filter(Boolean);
  const keys = raw.map((word) => fold(word).replace(/^[^\w#+.@'-]+|[^\w#+)]+$/g, ""));
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    const phrase = _phraseAt(keys, i);
    if (phrase) {
      french = true;
      for (const en of phrase.en.split(" ")) out.push({ w: en, raw: en });
      i += phrase.length - 1;
      continue;
    }
    const word = raw[i];
    const bare = keys[i].replace(/^(?:l|d|qu|j|n|s|c|m|t)'(?=\S)/, "");
    if (bare !== keys[i]) french = true;
    if (FR_FILLER.has(bare)) {
      if (!FILLER.has(bare)) french = true;
      continue;
    }
    if (FR_EN[bare] && !LANGS[bare]) {
      if (FR_EN[bare] !== bare) french = true;
      for (const en of FR_EN[bare].split(" ")) out.push({ w: en, raw: en });
      continue;
    }
    const shown = bare !== keys[i] ? word.slice(word.search(/['’]/) + 1) : word;
    out.push({ w: shown.toLowerCase().replace(/^[^\w#+.@-]+|[^\w#+)]+$/g, ""), raw: shown });
  }
  return { list: out, french };
};

const _result = (tag, terms, french) => ({ ...(tag ? { tag } : {}), terms, q: terms.join(" "), ...(french ? { lang: "fr" } : {}) });

const _explicit = (rest) => {
  const { list, french } = _tokens(rest);
  if (list.some(({ w }) => BLOCKERS.has(w) || FR_BLOCKERS.has(w) || EXPLICIT_BLOCKERS.has(w))) return null;
  const lang = list.find(({ w }) => LANGS[w]);
  const terms = list.filter(({ w }) => w && !LANGS[w] && !FILLER.has(w)).map(({ raw }) => raw);
  if (terms.length < 2 || terms.length > MAX_WORDS) return null;
  return _result(lang ? LANGS[lang.w] : "", terms, french);
};

export const parseQuery = (query) => {
  const text = String(query || "").trim().replace(/\s+/g, " ");
  if (!text || text.length > MAX_LENGTH || /^[a-z]+:\/\//i.test(text)) return null;
  const explicit = text.replace(/\s*\?+$/, "").match(EXPLICIT);
  if (explicit) return _explicit(explicit.groups.a || explicit.groups.b);
  const raw = text.replace(/[?!,;:"“”]+/g, " ").split(/\s+/).filter(Boolean);
  if (raw.length < MIN_WORDS || raw.length > MAX_WORDS) return null;
  const { list, french } = _tokens(text);
  const words = list.map(({ w }) => w);
  if (words.some((w) => BLOCKERS.has(w) || FR_BLOCKERS.has(w))) return null;
  const named = words.findIndex((w) => LANGS[w]);
  const langAt = named === -1 ? words.findIndex((w) => IMPLIED[w]) : named;
  if (langAt === -1) return null;
  const tag = named === -1 ? IMPLIED[words[langAt]] : LANGS[words[langAt]];
  const rest = list.map(({ w, raw: r }, i) => ({ w, raw: r, i })).filter(({ i, w }) => (i !== langAt || named === -1) && w && !FILLER.has(w));
  const verb = rest.find(({ w }) => _is(VERBS, w));
  if (!verb) return null;
  const noun = rest.find(({ w, raw: r, i }) => i !== verb.i && (_is(NOUNS, w) || _identifier(r) || (LANGS[w] && i !== langAt)));
  if (!noun) return null;
  const terms = rest.map(({ raw: r }) => r).filter((r) => !LANGS[r.toLowerCase()]);
  return _result(tag, terms, french);
};
