const TOP_RESULTS = 8;
const MAX_WORDS = 6;
const MAX_LENGTH = 60;
const ARTICLES = /^(?:the|a|an|le|la|les|l|un|une|der|die|das|el|los|las|il|lo|gli)\s+/;
const NOT_A_TITLE = /[?=<>@{}[\]\\|]|https?:|www\.|\.[a-z]{2,4}(?:\/|$)/i;
const ARITHMETIC = /^[\d\s.,+\-*/%^()x×÷]+$/i;
const QUESTION =
  /^(?:how|what|why|where|when|who|whom|whose|which|is|are|was|were|can|could|does|do|did|should|will|would|define|definition|meaning|weather|forecast|translate|convert|comment|pourquoi|quand|qui|quel|quelle|quels|quelles|combien|est-ce|météo|meteo|traduire|définition|definition)\b/i;

const NUMBER_WORDS = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12",
  deux: "2", trois: "3", quatre: "4", cinq: "5", sept: "7", huit: "8", neuf: "9", dix: "10",
  ii: "2", iii: "3", iv: "4", vi: "6", vii: "7", viii: "8", ix: "9", xi: "11", xii: "12",
};
const PART_WORDS = new Set(["part", "partie", "chapter", "chapitre", "vol", "volume"]);

const _numbers = (text) => {
  const words = text.split(" ").map((w) => NUMBER_WORDS[w] ?? w);
  return words.filter((w, i) => !(PART_WORDS.has(w) && /^\d+$/.test(words[i + 1] ?? ""))).join(" ");
};

export const norm = (value) =>
  _numbers(
    String(value ?? "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/['\u2018\u2019\u02bc`]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim(),
  );

const _bare = (s) => s.replace(ARTICLES, "");

export const titleMatches = (query, titles) => {
  const q = norm(query);
  if (!q) return false;
  return (Array.isArray(titles) ? titles : [titles]).some((title) => {
    const t = norm(title);
    if (!t) return false;
    if (t === q || _bare(t) === _bare(q)) return true;
    return q.length >= 4 && (t.startsWith(`${q} `) || _bare(t).startsWith(`${_bare(q)} `));
  });
};

export const isBareTitle = (query) => {
  const q = String(query ?? "").trim();
  if (q.length < 2 || q.length > MAX_LENGTH) return false;
  if (NOT_A_TITLE.test(q) || ARITHMETIC.test(q) || QUESTION.test(q)) return false;
  return q.split(/\s+/).length <= MAX_WORDS;
};

export const findEvidence = (results, patterns, limit = TOP_RESULTS) => {
  for (const result of (Array.isArray(results) ? results : []).slice(0, limit)) {
    const url = String(result?.url ?? "");
    for (const [type, pattern] of patterns) {
      const match = url.match(pattern);
      if (match) return { type, id: match[1], url };
    }
  }
  return null;
};
