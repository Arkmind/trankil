export const MAX_VERSION = 10;
export const EC_LEVELS = ["L", "M", "Q", "H"];

const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

const BLOCKS = {
  L: [[7, 1, 19], [10, 1, 34], [15, 1, 55], [20, 1, 80], [26, 1, 108], [18, 2, 68], [20, 2, 78], [24, 2, 97], [30, 2, 116], [18, 2, 68, 2, 69]],
  M: [[10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27], [18, 4, 31], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]],
  Q: [[13, 1, 13], [22, 1, 22], [18, 2, 17], [26, 2, 24], [18, 2, 15, 2, 16], [24, 4, 19], [18, 2, 14, 4, 15], [22, 4, 18, 2, 19], [20, 4, 16, 4, 17], [24, 6, 19, 2, 20]],
  H: [[17, 1, 9], [28, 1, 16], [22, 2, 13], [16, 4, 9], [22, 2, 11, 2, 12], [28, 4, 15], [26, 4, 13, 1, 14], [26, 4, 14, 2, 15], [24, 4, 12, 4, 13], [28, 6, 15, 2, 16]],
};

const PENALTY_N1 = 3;
const PENALTY_N2 = 3;
const PENALTY_N3 = 40;
const PENALTY_N4 = 10;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  GF_EXP[i] = x;
  GF_LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

const _gfMul = (a, b) => (a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0);

export const sizeOf = (version) => version * 4 + 17;

export const rawCodewords = (version) => {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const n = Math.floor(version / 7) + 2;
    bits -= (25 * n - 10) * n - 55;
    if (version >= 7) bits -= 36;
  }
  return Math.floor(bits / 8);
};

export const blockLayout = (version, ec) => {
  const [ecPerBlock, n1, d1, n2 = 0, d2 = 0] = BLOCKS[ec][version - 1];
  return { ecPerBlock, blocks: [...Array(n1).fill(d1), ...Array(n2).fill(d2)] };
};

export const dataCodewords = (version, ec) => blockLayout(version, ec).blocks.reduce((a, b) => a + b, 0);

const _countBits = (version) => (version < 10 ? 8 : 16);

export const byteCapacity = (version, ec) => Math.floor((dataCodewords(version, ec) * 8 - 4 - _countBits(version)) / 8);

export const alignmentPositions = (version) => {
  if (version === 1) return [];
  const n = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = sizeOf(version) - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
};

export const rsGenerator = (degree) => {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= _gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
};

export const rsRemainder = (data, degree) => {
  const gen = rsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= _gfMul(gen[i + 1], factor);
  }
  return rem;
};

export const formatBits = (ec, mask) => {
  const data = (EC_FORMAT_BITS[ec] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | (rem & 0x3ff)) ^ 0x5412;
};

export const versionBits = (version) => {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | (rem & 0xfff);
};

const _utf8 = (text) => Array.from(new TextEncoder().encode(String(text)));

const _pickVersion = (length, ecLevels) => {
  for (const ec of ecLevels) {
    for (let v = 1; v <= MAX_VERSION; v++) if (byteCapacity(v, ec) >= length) return { version: v, ec };
  }
  return null;
};

const _dataStream = (bytes, version, ec) => {
  const capacity = dataCodewords(version, ec) * 8;
  const bits = [];
  const push = (value, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, _countBits(version));
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, capacity - bits.length));
  while (bits.length % 8) bits.push(0);
  const out = [];
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; out.length < capacity / 8; pad ^= 0xec ^ 0x11) out.push(pad);
  return out;
};

export const interleave = (data, version, ec) => {
  const { ecPerBlock, blocks } = blockLayout(version, ec);
  const parts = [];
  let offset = 0;
  for (const len of blocks) {
    const chunk = data.slice(offset, offset + len);
    offset += len;
    parts.push({ data: chunk, ec: rsRemainder(chunk, ecPerBlock) });
  }
  const out = [];
  const longest = Math.max(...blocks);
  for (let i = 0; i < longest; i++) for (const p of parts) if (i < p.data.length) out.push(p.data[i]);
  for (let i = 0; i < ecPerBlock; i++) for (const p of parts) out.push(p.ec[i]);
  return out;
};

const _grid = (size, value) => Array.from({ length: size }, () => new Array(size).fill(value));

const _functionPatterns = (version) => {
  const size = sizeOf(version);
  const modules = _grid(size, false);
  const fixed = _grid(size, false);
  const set = (x, y, dark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    modules[y][x] = dark;
    fixed[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
    }
  }
  const align = alignmentPositions(version);
  const last = align.length - 1;
  align.forEach((cy, i) =>
    align.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  for (let i = 0; i < 9; i++) {
    if (i === 6) continue;
    set(8, i, false);
    set(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    set(size - 1 - i, 8, false);
    set(8, size - 1 - i, false);
  }
  set(8, size - 8, true);
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, dark);
      set(b, a, dark);
    }
  }
  return { size, modules, fixed };
};

const _placeData = ({ size, modules, fixed }, codewords) => {
  let i = 0;
  const total = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (fixed[y][x]) continue;
        if (i < total) modules[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }
};

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const _applyMask = ({ size, modules, fixed }, mask) => {
  const out = modules.map((row) => row.slice());
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) out[y][x] = !out[y][x];
  return out;
};

const _drawFormat = (modules, ec, mask) => {
  const size = modules.length;
  const bits = formatBits(ec, mask);
  const bit = (i) => ((bits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) modules[i][8] = bit(i);
  modules[7][8] = bit(6);
  modules[8][8] = bit(7);
  modules[8][7] = bit(8);
  for (let i = 9; i < 15; i++) modules[8][14 - i] = bit(i);
  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = bit(i);
  modules[size - 8][8] = true;
};

const _runPenalty = (line) => {
  let score = 0;
  let run = 0;
  let prev = null;
  for (const v of line) {
    if (v === prev) run++;
    else {
      if (run >= 5) score += PENALTY_N1 + run - 5;
      run = 1;
      prev = v;
    }
  }
  if (run >= 5) score += PENALTY_N1 + run - 5;
  return score;
};

const _isLight = (line, from, to) => {
  for (let i = Math.max(from, 0); i < Math.min(to, line.length); i++) if (line[i]) return false;
  return true;
};

const FINDER_LIKE = [true, false, true, true, true, false, true];

const _finderPenalty = (line) => {
  let count = 0;
  for (let i = 0; i + 6 < line.length; i++) {
    if (FINDER_LIKE.every((v, k) => line[i + k] === v) && (_isLight(line, i - 4, i) || _isLight(line, i + 7, i + 11))) count++;
  }
  return count * PENALTY_N3;
};

export const penalty = (modules) => {
  const size = modules.length;
  const cols = modules.map((_, x) => modules.map((row) => row[x]));
  let score = 0;
  let dark = 0;
  for (let i = 0; i < size; i++) {
    score += _runPenalty(modules[i]) + _runPenalty(cols[i]) + _finderPenalty(modules[i]) + _finderPenalty(cols[i]);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules[y][x]) dark++;
      if (y < size - 1 && x < size - 1) {
        const v = modules[y][x];
        if (v === modules[y][x + 1] && v === modules[y + 1][x] && v === modules[y + 1][x + 1]) score += PENALTY_N2;
      }
    }
  }
  const total = size * size;
  return score + Math.floor((Math.abs(dark * 2 - total) * 10) / total) * PENALTY_N4;
};

export const encodeQr = (text, { ec, mask } = {}) => {
  const bytes = _utf8(text);
  const pick = _pickVersion(bytes.length, ec ? [ec] : ["M", "L"]);
  if (!pick) return null;
  const { version } = pick;
  const level = pick.ec;
  const codewords = interleave(_dataStream(bytes, version, level), version, level);
  const base = _functionPatterns(version);
  _placeData(base, codewords);
  const candidates = Number.isInteger(mask) && mask >= 0 && mask < 8 ? [mask] : [0, 1, 2, 3, 4, 5, 6, 7];
  let best = null;
  for (const m of candidates) {
    const modules = _applyMask(base, m);
    _drawFormat(modules, level, m);
    const score = candidates.length > 1 ? penalty(modules) : 0;
    if (!best || score < best.score) best = { modules, score, mask: m };
  }
  return { version, ec: level, mask: best.mask, size: base.size, modules: best.modules };
};

export const qrPath = (modules) => {
  let d = "";
  modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let run = 1;
      while (row[x + run]) run++;
      d += `M${x} ${y}h${run}v1h-${run}z`;
      x += run - 1;
    }
  });
  return d;
};

export const qrSvg = (modules, { size = 128, label = "", ink = "#1F2B25", paper = "#FFFFFF", quiet = 0 } = {}) => {
  const n = modules.length;
  const view = n + quiet * 2;
  const aria = label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-quiet} ${-quiet} ${view} ${view}" shape-rendering="crispEdges"${aria}><rect x="${-quiet}" y="${-quiet}" width="${view}" height="${view}" fill="${paper}"/><path d="${qrPath(modules)}" fill="${ink}"/></svg>`;
};
