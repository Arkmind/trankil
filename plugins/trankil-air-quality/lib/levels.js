const POLLEN_SHOWN = 2;

export const SCALES = {
  european: {
    field: "european_aqi",
    about: "https://airindex.eea.europa.eu/AQI/index.html",
    bands: [
      ["good", 0, 20],
      ["fair", 20, 40],
      ["moderate", 40, 60],
      ["poor", 60, 80],
      ["veryPoor", 80, 100],
      ["extremelyPoor", 100, 150],
    ],
  },
  us: {
    field: "us_aqi",
    about: "https://www.airnow.gov/aqi/aqi-basics/",
    inclusive: true,
    bands: [
      ["good", 0, 50],
      ["moderate", 50, 100],
      ["sensitive", 100, 150],
      ["unhealthy", 150, 200],
      ["veryUnhealthy", 200, 300],
      ["hazardous", 300, 500],
    ],
  },
};

export const POLLENS = [
  ["grass", 10, 50],
  ["birch", 10, 50],
  ["alder", 10, 50],
  ["olive", 10, 50],
  ["ragweed", 5, 20],
  ["mugwort", 5, 20],
];

export const band = (scale, value) => {
  const { bands, inclusive } = SCALES[scale];
  const index = Math.max(0, bands.findIndex(([, , hi], i) => value < hi || (inclusive && value === hi) || i === bands.length - 1));
  const [key, lo, hi] = bands[index];
  const within = Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  return { key, index, position: Math.round(((index + within) / bands.length) * 1000) / 10 };
};

export const pollenLevels = (current) => {
  const levels = POLLENS.map(([name, moderate, high]) => {
    const value = current?.[`${name}_pollen`];
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
    const v = Number(value);
    const level = v >= high ? "high" : v >= moderate ? "moderate" : v >= 1 ? "low" : "";
    return { name, level, ratio: v / high };
  });
  if (levels.every((l) => l === null)) return null;
  return levels.filter((l) => l?.level).sort((a, b) => b.ratio - a.ratio).slice(0, POLLEN_SHOWN);
};
