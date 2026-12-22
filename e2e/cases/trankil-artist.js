const covers = async (page, { expect }, wanted) => {
  const count = `[...document.querySelectorAll('.tk-w[data-tk="artist"] .tk-art-album img')].filter((img) => img.complete && img.naturalWidth > 0).length`;
  await page.waitFor(`${count} >= ${wanted}`, { timeout: 15000 });
  const loaded = await page.eval(count);
  expect(loaded >= wanted, `${loaded} album covers loaded, ${wanted} wanted`);
};

const CASES = [
  {
    name: "a bare name backed by its Wikipedia page, with album covers",
    q: "daft punk",
    kind: "artist",
    has: ["Daft Punk", "1993", "2021", "Homework", "Discovery"],
    timeout: 20000,
    act: (page, tools) => covers(page, tools, 1),
  },
  { q: "daft punk discographie", kind: "artist", has: ["Daft Punk", "de 1993 à 2021", "Albums", "Discographie"], not: ["Listen", "Discography"] },
  { q: "stromae chansons", kind: "artist", has: ["Stromae", "Écouter"] },
  { q: "le groupe indochine", kind: "artist", has: ["Indochine", "depuis 1981"] },
  { q: "angèle chanteuse", kind: "artist", has: ["Angèle", "née en 1995"] },
  { q: "dernier album de taylor swift", kind: "artist", has: ["Taylor Swift", "Derniers albums"] },
  { q: "the beatles albums", kind: "artist", has: ["The Beatles", "1960", "Albums", "Listen"] },
  { q: "radiohead", kind: "artist", has: ["Radiohead", "OK Computer"], timeout: 20000 },
  { q: "orelsan", kind: "artist", has: ["Orelsan"], timeout: 20000 },
  { q: "paris", none: "artist" },
  { q: "tour eiffel", none: "artist" },
  { q: "discographie de johnny hallyday", kind: "artist", has: ["Johnny Hallyday", "1943", "2017"] },
  { q: "chansons de noël", none: "artist" },
  { q: "musique de relaxation", none: "artist" },
  { q: "chansons d'amour", none: "artist" },
  { q: "musique classique", none: "artist" },
  { q: "rap français", none: "artist" },
  { q: "meilleures chansons 2025", none: "artist" },
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
