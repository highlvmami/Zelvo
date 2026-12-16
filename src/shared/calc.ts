// Address bar calculator and unit converter (C5). Hand-written parser: no eval, no network.

type Tok = { t: 'num'; v: number } | { t: 'op'; v: string } | { t: 'id'; v: string } | { t: 'lp' } | { t: 'rp' } | { t: 'comma' };

const FUNCS: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  sin: x => Math.sin(x), cos: x => Math.cos(x), tan: x => Math.tan(x), asin: Math.asin, acos: Math.acos, atan: Math.atan,
  ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, min: Math.min, max: Math.max,
  karekök: Math.sqrt, kok: Math.sqrt,
};
const CONSTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E, tau: Math.PI * 2 };

function tokenize(src: string): Tok[] | null {
  const out: Tok[] = [];
  let i = 0;
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+(?:[.,]\d+)?|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m) return null;
      out.push({ t: 'num', v: Number(m[0].replace(',', '.')) });
      i += m[0].length;
      continue;
    }
    if ('+-*/^%!'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    if (c === '(') { out.push({ t: 'lp' }); i++; continue; }
    if (c === ')') { out.push({ t: 'rp' }); i++; continue; }
    if (c === ';') { out.push({ t: 'comma' }); i++; continue; }
    const id = /^[\p{L}π][\p{L}\d]*/u.exec(s.slice(i));
    if (id) { out.push({ t: 'id', v: id[0].toLowerCase() }); i += id[0].length; continue; }
    return null;
  }
  return out;
}

/** Recursive-descent evaluator. Returns null for anything that is not a pure arithmetic expression. */
export function evaluate(expr: string): number | null {
  const toksOrNull = tokenize(expr);
  if (!toksOrNull || !toksOrNull.length) return null;
  const toks = toksOrNull;
  let p = 0;
  const peek = () => toks[p];
  const fail = (): never => { throw new Error('syntax'); };

  function primary(): number {
    const tk = toks[p++];
    if (!tk) return fail();
    if (tk.t === 'num') return tk.v;
    if (tk.t === 'lp') {
      const v = expression();
      if (toks[p++]?.t !== 'rp') fail();
      return v;
    }
    if (tk.t === 'op' && tk.v === '-') return -power();
    if (tk.t === 'op' && tk.v === '+') return power();
    if (tk.t === 'id') {
      if (tk.v in CONSTS) return CONSTS[tk.v];
      const fn = FUNCS[tk.v];
      if (!fn) return fail();
      if (peek()?.t !== 'lp') return fn(power());
      p++;
      const args = [expression()];
      while (peek()?.t === 'comma') { p++; args.push(expression()); }
      if (toks[p++]?.t !== 'rp') fail();
      return fn(...args);
    }
    return fail();
  }
  function postfix(): number {
    let v = primary();
    for (;;) {
      const tk = peek();
      if (tk?.t === 'op' && tk.v === '!') {
        p++;
        if (v < 0 || v > 170 || !Number.isInteger(v)) fail();
        let f = 1;
        for (let k = 2; k <= v; k++) f *= k;
        v = f;
      } else if (tk?.t === 'op' && tk.v === '%' && (toks[p + 1] === undefined || toks[p + 1].t === 'rp' || toks[p + 1].t === 'op')) {
        p++;
        v = v / 100;
      } else return v;
    }
  }
  function power(): number {
    const base = postfix();
    if (peek()?.t === 'op' && (peek() as { v: string }).v === '^') {
      p++;
      return Math.pow(base, power());
    }
    return base;
  }
  function term(): number {
    let v = power();
    for (;;) {
      const tk = peek();
      if (tk?.t === 'op' && (tk.v === '*' || tk.v === '/')) {
        p++;
        const r = power();
        v = tk.v === '*' ? v * r : v / r;
      } else if (tk && (tk.t === 'lp' || tk.t === 'id')) {
        v *= power(); // implicit multiplication: 2pi, 3(4+1)
      } else return v;
    }
  }
  function expression(): number {
    let v = term();
    for (;;) {
      const tk = peek();
      if (tk?.t === 'op' && (tk.v === '+' || tk.v === '-')) {
        p++;
        const r = term();
        v = tk.v === '+' ? v + r : v - r;
      } else return v;
    }
  }
  try {
    const v = expression();
    if (p !== toks.length || !Number.isFinite(v)) return null;
    // Must contain an operator or function: a bare number is not a calculation.
    if (!toks.some(t => t.t === 'op' || t.t === 'id')) return null;
    return v;
  } catch {
    return null;
  }
}

// ---- units ------------------------------------------------------------------------

interface Unit { dim: string; factor: number; offset?: number; label: string }
const U: Record<string, Unit> = {};
function def(dim: string, factor: number, names: string[], label = names[0], offset = 0): void {
  for (const n of names) U[n.toLowerCase()] = { dim, factor, offset, label };
}
// length (m)
def('length', 1, ['m', 'metre', 'meter', 'metres', 'meters']);
def('length', 1000, ['km', 'kilometre', 'kilometer', 'kilometers', 'kilometre']);
def('length', 0.01, ['cm', 'santimetre', 'centimeter', 'centimetre']);
def('length', 0.001, ['mm', 'milimetre', 'millimeter']);
def('length', 1609.344, ['mi', 'mile', 'miles', 'mil']);
def('length', 0.3048, ['ft', 'foot', 'feet', 'fit']);
def('length', 0.0254, ['in', 'inch', 'inches', 'inç', '"']);
def('length', 0.9144, ['yd', 'yard', 'yards']);
def('length', 1852, ['nmi', 'deniz mili', 'nautical mile']);
// mass (kg)
def('mass', 1, ['kg', 'kilogram', 'kilo', 'kilograms']);
def('mass', 0.001, ['g', 'gram', 'grams', 'gr']);
def('mass', 1e-6, ['mg', 'miligram', 'milligram']);
def('mass', 1000, ['t', 'ton', 'tonne', 'tons']);
def('mass', 0.45359237, ['lb', 'lbs', 'pound', 'pounds', 'libre']);
def('mass', 0.028349523125, ['oz', 'ounce', 'ounces', 'ons']);
// volume (l)
def('volume', 1, ['l', 'litre', 'liter', 'litres', 'liters', 'lt']);
def('volume', 0.001, ['ml', 'mililitre', 'milliliter']);
def('volume', 3.785411784, ['gal', 'gallon', 'gallons', 'galon']);
def('volume', 0.2365882365, ['cup', 'cups', 'su bardağı']);
def('volume', 1000, ['m3', 'm³', 'metreküp']);
// temperature (K, with offset)
def('temp', 1, ['c', '°c', 'celsius', 'santigrat', 'derece'], '°C', 273.15);
def('temp', 5 / 9, ['f', '°f', 'fahrenheit'], '°F', 459.67);
def('temp', 1, ['k', 'kelvin'], 'K', 0);
// speed (m/s)
def('speed', 1, ['m/s', 'mps']);
def('speed', 1000 / 3600, ['km/h', 'kmh', 'kph', 'km/sa']);
def('speed', 1609.344 / 3600, ['mph']);
def('speed', 1852 / 3600, ['kn', 'knot', 'knots', 'knot']);
// data (byte)
def('data', 1, ['b', 'byte', 'bytes', 'bayt']);
def('data', 1024, ['kb', 'kib', 'kilobyte']);
def('data', 1024 ** 2, ['mb', 'mib', 'megabyte']);
def('data', 1024 ** 3, ['gb', 'gib', 'gigabyte']);
def('data', 1024 ** 4, ['tb', 'tib', 'terabyte']);
def('data', 1 / 8, ['bit', 'bits']);
// time (s)
def('time', 1, ['s', 'sec', 'second', 'seconds', 'sn', 'saniye']);
def('time', 60, ['min', 'minute', 'minutes', 'dk', 'dakika']);
def('time', 3600, ['h', 'hr', 'hour', 'hours', 'sa', 'saat']);
def('time', 86400, ['d', 'day', 'days', 'gün']);
def('time', 604800, ['week', 'weeks', 'hafta']);
def('time', 31557600, ['year', 'years', 'yr', 'yıl']);
// area (m²)
def('area', 1, ['m2', 'm²', 'metrekare']);
def('area', 1e6, ['km2', 'km²']);
def('area', 10000, ['ha', 'hectare', 'hektar']);
def('area', 1000, ['dönüm', 'donum']);
def('area', 4046.8564224, ['acre', 'acres', 'akre']);
def('area', 0.09290304, ['ft2', 'ft²', 'sqft']);

function toBase(v: number, u: Unit): number {
  return u.dim === 'temp' ? (v + (u.offset ?? 0)) * u.factor : v * u.factor;
}
function fromBase(v: number, u: Unit): number {
  return u.dim === 'temp' ? v / u.factor - (u.offset ?? 0) : v / u.factor;
}

export function formatNumber(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return n.toLocaleString('en-US').replace(/,/g, ' ');
  const abs = Math.abs(n);
  if (abs !== 0 && (abs < 1e-6 || abs >= 1e15)) return n.toExponential(6).replace(/\.?0+e/, 'e');
  return String(Number(n.toPrecision(12)));
}

export function convert(input: string): { value: number; from: string; to: string; text: string } | null {
  const m = /^\s*(-?[\d.,]+(?:e[+-]?\d+)?)\s*([^\d\s][^\s]*)\s+(?:to|in|=|->|→|kaç|için|olarak|>)?\s*([^\s].*?)\s*\??\s*$/i.exec(input);
  if (!m) return null;
  const value = Number(m[1].replace(',', '.'));
  const from = U[m[2].toLowerCase()];
  const to = U[m[3].toLowerCase()];
  if (!Number.isFinite(value) || !from || !to || from.dim !== to.dim || from === to) return null;
  const out = fromBase(toBase(value, from), to);
  const text = `${formatNumber(value)} ${from.dim === 'temp' ? from.label : m[2]} = ${formatNumber(out)} ${to.dim === 'temp' ? to.label : m[3]}`;
  return { value: out, from: m[2], to: m[3], text };
}

/** One answer for the address bar, or null. */
export function quickAnswer(input: string): string | null {
  const q = input.trim().replace(/^=\s*/, '');
  if (!q || q.length > 200) return null;
  const c = convert(q);
  if (c) return c.text;
  const v = evaluate(q);
  if (v !== null) return `${q} = ${formatNumber(v)}`;
  return null;
}
