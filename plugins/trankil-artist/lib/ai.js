import { formatNumber } from "../_kit/kit.js";
import { config, toolContext } from "./config.js";
import { idFromName, lifeSpan, lookupArtist } from "./musicbrainz.js";
import { fetchWiki } from "./wikipedia.js";

const NS = "trankil-artist-slot";
const MB_SITE = "https://musicbrainz.org";
const MAX_NAME = 80;
const MAX_ALIASES = 5;
const TYPE_KEYS = { Person: "types.person", Group: "types.group", Orchestra: "types.orchestra", Choir: "types.choir" };

const _text = (value, max = MAX_NAME) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const _say = (slot, key, vars, locale) => {
  const text = slot.t?.(`${NS}.${key}`, vars, locale);
  return typeof text === "string" && text !== `${NS}.${key}` ? text : "";
};

const _country = (code) => {
  try {
    return code ? new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code : "";
  } catch {
    return code;
  }
};

const _who = (slot, artist) => {
  const what = [artist.type ? artist.type.toLowerCase() : "artist", artist.country ? `from ${_country(artist.country)}` : ""].filter(Boolean).join(" ");
  const span = lifeSpan((key, vars) => _say(slot, key, vars, "en"), artist, "en");
  return `${artist.name}, ${what}${span ? `, ${span}` : ""}${artist.ended && !artist.end ? " (no longer active)" : ""}.`;
};

const _artistText = (slot, artist, wiki) =>
  [
    `${_who(slot, artist)} MusicBrainz id ${artist.id}.`,
    artist.disambiguation ? `MusicBrainz note: ${artist.disambiguation}.` : "",
    artist.aliases.length ? `Also known as: ${artist.aliases.slice(0, MAX_ALIASES).join(", ")}.` : "",
    wiki?.bio ? `Wikipedia (${wiki.lang}): ${wiki.description ? `${wiki.description}. ` : ""}${wiki.bio}` : "",
    artist.albums.length
      ? `Studio albums, oldest first (${artist.albums.length}): ${artist.albums.map((a) => `${a.year || "?"} ${a.title}`).join("; ")}.`
      : "MusicBrainz lists no studio album for this artist.",
    artist.listen.length ? `Listen on: ${artist.listen.map((s) => `${s.name} ${s.url}`).join("; ")}.` : "",
  ]
    .filter(Boolean)
    .join("\n");

const _summary = (slot, artist, locale) => {
  const tr = (key, vars, at) => _say(slot, key, vars, at);
  const plural = new Intl.PluralRules(locale).select(artist.albums.length) === "one" ? "one" : "other";
  return [
    artist.name,
    TYPE_KEYS[artist.type] ? _say(slot, TYPE_KEYS[artist.type], {}, locale) : "",
    lifeSpan(tr, artist, locale),
    artist.albums.length ? _say(slot, `ai.albums.${plural}`, { count: formatNumber(artist.albums.length, locale) }, locale) : "",
  ]
    .filter(Boolean)
    .join(" · ");
};

const _sources = (artist, wiki) => [
  { title: `${artist.name} - MusicBrainz`, url: `${MB_SITE}/artist/${artist.id}`, snippet: artist.disambiguation, name: "MusicBrainz" },
  ...(wiki?.url && wiki.bio ? [{ title: `${wiki.title || artist.name} - Wikipedia`, url: wiki.url, snippet: wiki.bio, name: "Wikipedia" }] : []),
];

const _run = async (slot, args, ctx) => {
  const name = _text(args?.name);
  if (!name) return { text: "Call artist_info with an artist's name.", summary: "" };
  const context = toolContext(ctx?.signal);
  const { cache } = config();
  const mbid = await idFromName(context, cache, name);
  const artist = mbid ? await lookupArtist(context, cache, mbid) : null;
  if (!artist) return { text: `MusicBrainz has no artist called ${name}.`, summary: _say(slot, "ai.noArtist", { name }, ctx?.locale) };
  const wiki = artist.wikidata ? await fetchWiki(context, cache, artist.wikidata, ctx?.locale).catch(() => null) : null;
  return { text: _artistText(slot, artist, wiki), summary: _summary(slot, artist, ctx?.locale), sources: _sources(artist, wiki) };
};

export const toolsFor = (slot) => [
  {
    name: "artist_info",
    group: "music",
    use: "look up a band or musician: who they are, active years, studio albums, where to listen",
    description:
      "A band or musician from MusicBrainz, with a short Wikipedia bio: what kind of artist, country, active years or birth year, every studio album with its year (oldest first) and links to streaming services.",
    parameters: {
      type: "object",
      properties: { name: { type: "string", description: "The band's or musician's name, like Daft Punk or Angèle." } },
      required: ["name"],
    },
    call: (args) => `musicbrainz.artist(${JSON.stringify(_text(args?.name))})`,
    run: (args, ctx) => _run(slot, args, ctx),
  },
];
