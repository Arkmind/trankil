const SPECIAL = Object.freeze({
  belveth: "Bel'Veth",
  chogath: "Cho'Gath",
  drmundo: "Dr. Mundo",
  fiddlesticks: "Fiddlesticks",
  jarvaniv: "Jarvan IV",
  kaisa: "Kai'Sa",
  khazix: "Kha'Zix",
  kogmaw: "Kog'Maw",
  ksante: "K'Sante",
  leblanc: "LeBlanc",
  monkeyking: "Wukong",
  nunu: "Nunu & Willump",
  reksai: "Rek'Sai",
  renata: "Renata Glasc",
  velkoz: "Vel'Koz",
});

export const championName = (id) => {
  const raw = String(id ?? "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (SPECIAL[key]) return SPECIAL[key];
  return raw.replace(/([a-z])([A-Z])/g, "$1 $2");
};
