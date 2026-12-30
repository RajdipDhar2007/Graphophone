/** Numerical functions that JavaScript's Math does not have. All take and return plain numbers; undefined values are NaN. */
const PI = Math.PI, TAU = 2 * PI

const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
export function gamma(x: number): number {
  if (Number.isInteger(x)) {
    if (x <= 0) return NaN
    if (x < 171) { let r = 1; for (let i = 2; i < x; i++) r *= i; return r }
  }
  if (x < 0.5) return PI / (Math.sin(PI * x) * gamma(1 - x))
  if (x > 171.7) return Infinity
  x -= 1
  let a = LG[0]
  const t = x + 7.5
  for (let i = 1; i < 9; i++) a += LG[i] / (x + i)
  return Math.sqrt(TAU) * Math.pow(t, (x + 0.5) / 2) * Math.exp(-t) * Math.pow(t, (x + 0.5) / 2) * a
}
export function lgamma(x: number): number {
  if (x <= 0 && Number.isInteger(x)) return Infinity
  if (x < 0.5) return Math.log(PI / Math.abs(Math.sin(PI * x))) - lgamma(1 - x)
  x -= 1
  let a = LG[0]
  const t = x + 7.5
  for (let i = 1; i < 9; i++) a += LG[i] / (x + i)
  return 0.5 * Math.log(TAU) + (x + 0.5) * Math.log(t) - t + Math.log(a)
}
export function digamma(x: number): number {
  if (x <= 0 && Number.isInteger(x)) return NaN
  if (x < 0) return digamma(1 - x) - PI / Math.tan(PI * x)
  let r = 0
  while (x < 8) { r -= 1 / x; x++ }
  const f = 1 / (x * x)
  return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f * (1 / 252 - f * (1 / 240 - f / 132))))
}
export const fact = (x: number) => gamma(x + 1)
export const beta = (a: number, b: number) => (a > 0 && b > 0 ? Math.exp(lgamma(a) + lgamma(b) - lgamma(a + b)) : (gamma(a) * gamma(b)) / gamma(a + b))
export function nCr(n: number, k: number): number {
  if (Number.isInteger(n) && Number.isInteger(k) && n >= 0) {
    if (k < 0 || k > n) return 0
    k = Math.min(k, n - k)
    let r = 1
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i
    return Math.round(r)
  }
  return gamma(n + 1) / (gamma(k + 1) * gamma(n - k + 1))
}
export const nPr = (n: number, k: number) => gamma(n + 1) / gamma(n - k + 1)

export function erf(x: number): number {
  const a = Math.abs(x)
  if (a > 6) return Math.sign(x)
  if (a < 2.5) {
    let t = x, s = x
    for (let n = 1; n < 80; n++) { t *= (-x * x) / n; const d = t / (2 * n + 1); s += d; if (Math.abs(d) < 1e-17) break }
    return (2 / Math.sqrt(PI)) * s
  }
  let f = 0
  for (let k = 60; k > 0; k--) f = (k / 2) / (a + f)
  return Math.sign(x) * (1 - Math.exp(-a * a) / Math.sqrt(PI) / (a + f))
}
/** Bessel function of the first kind, whole order. The trapezoid rule converges exponentially on this periodic integrand. */
export function besselj(n: number, x: number): number {
  n = Math.round(n)
  const N = Math.ceil(Math.abs(x) + Math.abs(n) + 24)
  let s = 0
  for (let k = 0; k < N; k++) { const a = (PI * (k + 0.5)) / N; s += Math.cos(n * a - x * Math.sin(a)) }
  return s / N
}
export function airy(x: number): number {
  if (x > 6) { const z = (2 / 3) * x ** 1.5; return (Math.exp(-z) / (2 * Math.sqrt(PI) * x ** 0.25)) * (1 - 5 / (72 * z) + 385 / (10368 * z * z)) }
  if (x < -9) { const a = -x, z = (2 / 3) * a ** 1.5; return (Math.sin(z + PI / 4) * (1 - 385 / (10368 * z * z)) - (5 / (72 * z)) * Math.cos(z + PI / 4)) / (Math.sqrt(PI) * a ** 0.25) }
  let f = 1, g = x, a = 1, b = x
  const c = x * x * x
  for (let k = 1; k < 120; k++) { a *= c / ((3 * k - 1) * 3 * k); b *= c / (3 * k * (3 * k + 1)); f += a; g += b; if (Math.abs(a) + Math.abs(b) < 1e-18) break }
  return 0.355028053887817239 * f - 0.258819403792806798 * g
}
export function si(x: number): number {
  const a = Math.abs(x)
  if (a < 1e-12) return x
  const n = Math.max(2, Math.ceil(a / 2)), h = a / n
  let s = 0
  for (let i = 0; i < n; i++) s += gauss((t) => (t === 0 ? 1 : Math.sin(t) / t), i * h, (i + 1) * h)
  return Math.sign(x) * s
}
export const sinc = (x: number) => (x === 0 ? 1 : Math.sin(x) / x)
export function lambertw(x: number): number {
  if (x < -1 / Math.E - 1e-12) return NaN
  let w = x < 1 ? (x < -0.3 ? -1 + Math.sqrt(Math.max(0, 2 * (Math.E * x + 1))) : x * (1 - x + 1.5 * x * x) / (1 + x * x)) : Math.log(x) - Math.log(Math.max(1, Math.log(x)))
  if (x >= 1 && x < 3) w = 0.6
  for (let i = 0; i < 40; i++) {
    const e = Math.exp(w), f = w * e - x, d = e * (w + 1) - ((w + 2) * f) / (2 * w + 2 || 1e-12)
    if (!d) break
    const s = f / d; w -= s
    if (Math.abs(s) < 1e-14 * (1 + Math.abs(w))) break
  }
  return w
}

/* ---- zeta: Borwein's method, which also works on the critical line ---- */
const BD = new Map<number, Float64Array>()
function borwein(n: number) {
  let d = BD.get(n)
  if (!d) {
    d = new Float64Array(n + 1)
    let s = 0, t = 1 / n
    for (let i = 0; i <= n; i++) { s += t; d[i] = n * s; t *= (4 * (n + i) * (n - i)) / ((2 * i + 1) * (2 * i + 2)) }
    BD.set(n, d)
  }
  return d
}
export function zeta(s: number): number {
  if (s === 1) return NaN
  if (s < 0) return 2 ** s * PI ** (s - 1) * Math.sin((PI * s) / 2) * gamma(1 - s) * zeta(1 - s)
  const n = 40, d = borwein(n)
  let r = 0
  for (let k = 0; k < n; k++) r += ((k & 1 ? -1 : 1) * (d[k] - d[n])) / (k + 1) ** s
  return -r / (d[n] * (1 - 2 ** (1 - s)))
}
/** Im ln Gamma(a + ib) by Stirling's series after shifting the real part up. */
function argGamma(a: number, b: number): number {
  let r = 0
  while (a < 9) { r -= Math.atan2(b, a); a++ }
  const m = Math.hypot(a, b), th = Math.atan2(b, a), i2 = 1 / (m * m)
  return r + b * Math.log(m) + (a - 0.5) * th - b - (b * i2) / 12 + (Math.sin(3 * th) * i2) / (360 * m) - (Math.sin(5 * th) * i2 * i2) / (1260 * m)
}
/** Hardy's Z function: real, with |Z(t)| = |zeta(1/2 + it)|, so its zeros are the zeros of the zeta function on the critical line. */
export function hardyz(t: number): number {
  t = Math.abs(t)
  if (t > 400) return NaN
  const n = Math.min(320, Math.ceil(26 + t * 0.95)), d = borwein(n)
  let a = 0, b = 0
  for (let k = 0; k < n; k++) { const l = Math.log(k + 1), c = ((k & 1 ? -1 : 1) * (d[k] - d[n])) / Math.sqrt(k + 1); a += c * Math.cos(t * l); b -= c * Math.sin(t * l) }
  a = -a / d[n]; b = -b / d[n]
  const q = Math.SQRT2, p = 1 - q * Math.cos(t * Math.LN2), r = q * Math.sin(t * Math.LN2), m = p * p + r * r
  const zr = (a * p + b * r) / m, zi = (b * p - a * r) / m
  const th = argGamma(0.25, t / 2) - (t / 2) * Math.log(PI)
  return zr * Math.cos(th) - zi * Math.sin(th)
}

/* ---- whole numbers ---- */
export function gcd(a: number, b: number): number { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a }
export const lcm = (a: number, b: number) => { const g = gcd(a, b); return g ? Math.abs(Math.round(a) * Math.round(b)) / g : 0 }
export function isprime(n: number): number {
  n = Math.round(n)
  if (n < 2) return 0
  if (n < 4) return 1
  if (n % 2 === 0) return 0
  for (let i = 3; i * i <= n; i += 2) if (n % i === 0) return 0
  return 1
}
let PR: number[] = []
function primes() {
  if (PR.length) return PR
  const N = 224738, s = new Uint8Array(N)
  for (let i = 2; i < N; i++) if (!s[i]) { PR.push(i); for (let j = i * i; j < N; j += i) s[j] = 1 }
  return PR
}
export const prime = (n: number) => primes()[Math.round(n) - 1] ?? NaN
export function primepi(x: number): number {
  const p = primes(); let a = 0, b = p.length
  while (a < b) { const m = (a + b) >> 1; if (p[m] <= x) a = m + 1; else b = m }
  return a
}
export function totient(n: number): number { n = Math.round(n); if (n < 1) return NaN; let r = n; for (let p = 2; p * p <= n; p++) if (n % p === 0) { while (n % p === 0) n /= p; r -= r / p } return n > 1 ? r - r / n : r }
export function divisors(n: number): number { n = Math.round(n); if (n < 1) return NaN; let c = 0; for (let i = 1; i * i <= n; i++) if (n % i === 0) c += i * i === n ? 1 : 2; return c }
export function fib(n: number): number { n = Math.round(n); const s = n < 0 && n % 2 === 0 ? -1 : 1; n = Math.abs(n); let a = 0, b = 1; for (let i = 0; i < Math.min(n, 1476); i++) [a, b] = [b, a + b]; return s * a }
export function collatz(n: number): number { n = Math.round(n); if (n < 1) return NaN; let c = 0; while (n !== 1 && c < 2000) { n = n % 2 ? 3 * n + 1 : n / 2; c++ } return c }
let PID = ''
export function pidigit(n: number): number {
  if (!PID) {
    const D = 1020n, one = 10n ** D
    const at = (k: bigint) => { let t = one / k, s = t, i = 1n; const q = k * k; while (t) { t /= q; i += 2n; s += (i & 2n ? -1n : 1n) * (t / i) } return s }
    PID = (4n * (4n * at(5n) - at(239n))).toString()
  }
  n = Math.round(n)
  return n >= 1 && n <= 1000 ? +PID[n - 1] : NaN
}

/* ---- waves, noise and strange curves ---- */
const fr = (x: number) => x - Math.floor(x)
export const saw = (x: number) => 2 * fr(x / TAU + 0.5) - 1
export const square = (x: number) => (fr(x / TAU) < 0.5 ? 1 : -1)
export const tri = (x: number) => 1 - 4 * Math.abs(fr(x / TAU + 0.25) - 0.5)
export const step = (x: number) => (x >= 0 ? 1 : 0)
export const rect = (x: number) => (Math.abs(x) <= 0.5 ? 1 : 0)
export function rand(n: number): number { let h = Math.imul(Math.round(n * 1000) ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296 }
export function noise(x: number): number { const i = Math.floor(x), f = x - i, a = rand(i) * 2 - 1, b = rand(i + 1) * 2 - 1; return 2.4 * (a * f * (1 - f) ** 3 * (1 + 3 * f) - b * (1 - f) * f ** 3 * (4 - 3 * f)) }
export const normal = (x: number, m = 0, s = 1) => Math.exp((-0.5 * (x - m) ** 2) / (s * s)) / (Math.abs(s) * Math.sqrt(TAU))
export function weierstrass(x: number, a = 0.5, b = 7): number { let s = 0, p = 1, q = PI; for (let k = 0; k < 14; k++) { s += p * Math.cos(q * x); p *= a; q *= b; if (Math.abs(p) < 1e-5) break } return s }
export function takagi(x: number): number { let s = 0, p = 1; for (let k = 0; k < 24; k++) { const f = fr(x * p); s += Math.min(f, 1 - f) / p; p *= 2 } return s }
export function cantor(x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  let y = 0, p = 0.5
  for (let i = 0; i < 40; i++) { x *= 3; const d = Math.floor(x); if (d === 1) return y + p; if (d >= 2) y += p; x -= d; p /= 2 }
  return y
}
export function legendre(n: number, x: number): number { n = Math.round(n); let a = 1, b = x; if (n <= 0) return 1; for (let k = 1; k < n; k++) [a, b] = [b, ((2 * k + 1) * x * b - k * a) / (k + 1)]; return b }
export function chebyshev(n: number, x: number): number { n = Math.round(n); let a = 1, b = x; if (n <= 0) return 1; for (let k = 1; k < n; k++) [a, b] = [b, 2 * x * b - a]; return b }
export function hermite(n: number, x: number): number { n = Math.round(n); let a = 1, b = 2 * x; if (n <= 0) return 1; for (let k = 1; k < n; k++) [a, b] = [b, 2 * x * b - 2 * k * a]; return b }
export function laguerre(n: number, x: number): number { n = Math.round(n); let a = 1, b = 1 - x; if (n <= 0) return 1; for (let k = 1; k < n; k++) [a, b] = [b, ((2 * k + 1 - x) * b - k * a) / (k + 1)]; return b }

/* ---- operators ---- */
const GX = [0.1488743389816312, 0.4333953941292472, 0.6794095682990244, 0.8650633666889845, 0.9739065285171717], GW = [0.2955242247147529, 0.2692667193099963, 0.219086362515982, 0.1494513491505806, 0.0666713443086881]
export function gauss(f: (t: number) => number, a: number, b: number): number { const m = (a + b) / 2, h = (b - a) / 2; let s = 0; for (let i = 0; i < 5; i++) s += GW[i] * (f(m + h * GX[i]) + f(m - h * GX[i])); return s * h }
export function integral(f: (t: number) => number, a: number, b: number): number {
  if (!isFinite(a) || !isFinite(b)) {
    const g = (s: number) => { const c = 1 - s * s; return (f(s / c) * (1 + s * s)) / (c * c) }
    const map = (v: number) => (v === Infinity ? 1 : v === -Infinity ? -1 : v === 0 ? 0 : (Math.sqrt(1 + 4 * v * v) - 1) / (2 * v))
    const p = map(a), q = map(b), n = 24
    let s = 0
    for (let i = 0; i < n; i++) s += gauss(g, p + ((q - p) * i) / n, p + ((q - p) * (i + 1)) / n)
    return s
  }
  const n = Math.min(60, Math.max(2, Math.ceil(Math.abs(b - a)))), h = (b - a) / n
  let s = 0
  for (let i = 0; i < n; i++) s += gauss(f, a + i * h, a + (i + 1) * h)
  return s
}
export function sum(f: (n: number) => number, a: number, b: number): number { a = Math.round(a); b = Math.min(Math.round(b), a + 4000); let s = 0; for (let i = a; i <= b; i++) s += f(i); return s }
export function prod(f: (n: number) => number, a: number, b: number): number { a = Math.round(a); b = Math.min(Math.round(b), a + 4000); let s = 1; for (let i = a; i <= b; i++) s *= f(i); return s }
export function nd(f: (t: number) => number, x: number): number { const h = 1e-4 * Math.max(1, Math.abs(x)); return (8 * (f(x + h) - f(x - h)) - (f(x + 2 * h) - f(x - 2 * h))) / (12 * h) }

/* ---- small helpers used by compiled code ---- */
export const mod = (a: number, b: number) => a - b * Math.floor(a / b)
export const root = (n: number, x: number) => (x < 0 && Math.abs(Math.round(n) % 2) === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n))
export function rpow(x: number, p: number, q: number): number { return x >= 0 || q % 2 === 0 ? Math.pow(x, p / q) : (Math.abs(p) % 2 ? -1 : 1) * Math.pow(-x, p / q) }
export const logb = (b: number, x: number) => Math.log(x) / Math.log(b)
export const sec = (x: number) => 1 / Math.cos(x), csc = (x: number) => 1 / Math.sin(x), cot = (x: number) => Math.cos(x) / Math.sin(x)
export const asec = (x: number) => Math.acos(1 / x), acsc = (x: number) => Math.asin(1 / x), acot = (x: number) => PI / 2 - Math.atan(x)
export const sech = (x: number) => 1 / Math.cosh(x), csch = (x: number) => 1 / Math.sinh(x), coth = (x: number) => 1 / Math.tanh(x)
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const round = (x: number) => Math.floor(x + 0.5)
export const frac = fr
