/** A small computer algebra core: text -> tree -> { fast JavaScript, LaTeX, derivative }. Nothing the user types is ever run as code; only trees are. */
import * as S from './special'

export type Node =
  | { k: 'num'; v: number }
  | { k: 'var'; n: string }
  | { k: 'bin'; o: '+' | '-' | '*' | '/' | '^' | '%'; a: Node; b: Node }
  | { k: 'neg'; a: Node }
  | { k: 'call'; n: string; a: Node[]; d?: number }
  | { k: 'cmp'; ops: string[]; a: Node[] }
  | { k: 'log'; o: 'and' | 'or'; a: Node; b: Node }
  | { k: 'piece'; c: [Node | null, Node][] }
  | { k: 'tuple'; a: Node[] }

export class MathError extends Error { at?: number; constructor(m: string, at?: number) { super(m); this.at = at } }

/** name -> [least arguments, most arguments, JavaScript, LaTeX name] */
type Fn = [number, number, string, string?]
export const FN: Record<string, Fn> = {
  sin: [1, 1, 'Math.sin', '\\sin'], cos: [1, 1, 'Math.cos', '\\cos'], tan: [1, 1, 'Math.tan', '\\tan'], sec: [1, 1, 'S.sec', '\\sec'], csc: [1, 1, 'S.csc', '\\csc'], cot: [1, 1, 'S.cot', '\\cot'],
  asin: [1, 1, 'Math.asin', '\\arcsin'], acos: [1, 1, 'Math.acos', '\\arccos'], atan: [1, 1, 'Math.atan', '\\arctan'], atan2: [2, 2, 'Math.atan2'], asec: [1, 1, 'S.asec'], acsc: [1, 1, 'S.acsc'], acot: [1, 1, 'S.acot'],
  sinh: [1, 1, 'Math.sinh', '\\sinh'], cosh: [1, 1, 'Math.cosh', '\\cosh'], tanh: [1, 1, 'Math.tanh', '\\tanh'], sech: [1, 1, 'S.sech'], csch: [1, 1, 'S.csch'], coth: [1, 1, 'S.coth', '\\coth'],
  asinh: [1, 1, 'Math.asinh'], acosh: [1, 1, 'Math.acosh'], atanh: [1, 1, 'Math.atanh'],
  exp: [1, 1, 'Math.exp', '\\exp'], ln: [1, 1, 'Math.log', '\\ln'], log: [1, 2, 'Math.log10', '\\log'], log2: [1, 1, 'Math.log2', '\\log_2'], log10: [1, 1, 'Math.log10', '\\log_{10}'],
  sqrt: [1, 1, 'Math.sqrt'], cbrt: [1, 1, 'Math.cbrt'], root: [2, 2, 'S.root'], abs: [1, 1, 'Math.abs'], sign: [1, 1, 'Math.sign'], floor: [1, 1, 'Math.floor'], ceil: [1, 1, 'Math.ceil'], round: [1, 1, 'S.round'], frac: [1, 1, 'S.frac'], trunc: [1, 1, 'Math.trunc'],
  mod: [2, 2, 'S.mod'], min: [1, 9, 'Math.min', '\\min'], max: [1, 9, 'Math.max', '\\max'], clamp: [3, 3, 'S.clamp'], hypot: [2, 3, 'Math.hypot'],
  gamma: [1, 1, 'S.gamma', '\\Gamma'], lgamma: [1, 1, 'S.lgamma'], digamma: [1, 1, 'S.digamma', '\\psi'], fact: [1, 1, 'S.fact'], beta: [2, 2, 'S.beta', '\\mathrm{B}'], ncr: [2, 2, 'S.nCr'], npr: [2, 2, 'S.nPr'],
  erf: [1, 1, 'S.erf'], erfc: [1, 1, '1-S.erf'], normal: [1, 3, 'S.normal'], besselj: [2, 2, 'S.besselj'], airy: [1, 1, 'S.airy', '\\mathrm{Ai}'], si: [1, 1, 'S.si', '\\mathrm{Si}'], sinc: [1, 1, 'S.sinc'], lambertw: [1, 1, 'S.lambertw', 'W'], zeta: [1, 1, 'S.zeta', '\\zeta'], hardyz: [1, 1, 'S.hardyz', 'Z'],
  legendre: [2, 2, 'S.legendre'], chebyshev: [2, 2, 'S.chebyshev'], hermite: [2, 2, 'S.hermite'], laguerre: [2, 2, 'S.laguerre'],
  saw: [1, 1, 'S.saw'], square: [1, 1, 'S.square'], tri: [1, 1, 'S.tri'], step: [1, 1, 'S.step'], rect: [1, 1, 'S.rect'], noise: [1, 1, 'S.noise'], rand: [1, 1, 'S.rand'],
  weierstrass: [1, 3, 'S.weierstrass'], takagi: [1, 1, 'S.takagi'], cantor: [1, 1, 'S.cantor'],
  gcd: [2, 2, 'S.gcd', '\\gcd'], lcm: [2, 2, 'S.lcm'], prime: [1, 1, 'S.prime'], isprime: [1, 1, 'S.isprime'], primepi: [1, 1, 'S.primepi', '\\pi'], totient: [1, 1, 'S.totient', '\\varphi'], divisors: [1, 1, 'S.divisors'], fib: [1, 1, 'S.fib'], collatz: [1, 1, 'S.collatz'], pidigit: [1, 1, 'S.pidigit'],
  sum: [4, 4, ''], prod: [4, 4, ''], int: [4, 4, ''], diff: [1, 2, ''], if: [3, 3, ''],
}
const ALIAS: Record<string, string> = { arcsin: 'asin', arccos: 'acos', arctan: 'atan', arcsinh: 'asinh', arccosh: 'acosh', arctanh: 'atanh', integral: 'int', sgn: 'sign', heaviside: 'step', factorial: 'fact', triangle: 'tri', sawtooth: 'saw', cosec: 'csc', product: 'prod', bessel: 'besselj', choose: 'ncr', piecewise: 'if', derivative: 'diff' }
const CONST: Record<string, number> = { pi: Math.PI, tau: 2 * Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, inf: Infinity, infinity: Infinity }
const GREEK = ['theta', 'alpha', 'omega', 'sigma', 'lambda', 'delta', 'epsilon', 'mu', 'rho']
const WORDS = [...Object.keys(FN), ...Object.keys(ALIAS), ...Object.keys(CONST), ...GREEK, 'and', 'or'].sort((a, b) => b.length - a.length)
export const isConst = (n: string) => n in CONST

/** the same test without narrowing the type */
const is = (n: Node, v: number): boolean => n.k === 'num' && n.v === v
type NumNode = { k: 'num'; v: number }
const num = (v: number): Node => ({ k: 'num', v })
const bin = (o: any, a: Node, b: Node): Node => ({ k: 'bin', o, a, b })
const call = (n: string, ...a: Node[]): Node => ({ k: 'call', n, a })
const isN = (n: Node, v?: number): n is NumNode => n.k === 'num' && (v === undefined || n.v === v)

/* ------------------------------------------------------------------ text -> tokens */
type Tok = { t: 'num' | 'id' | 'op'; v: string; at: number }
const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ˣ': 'x', 'ⁿ': 'n' }
export function tokens(src: string, fns: Record<string, unknown> = {}): Tok[] {
  let s = src.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ˣⁿ]+/g, (m) => '^(' + [...m].map((c) => SUP[c]).join('') + ')')
  s = s.replace(/−|–/g, '-').replace(/[×·⋅∙]/g, '*').replace(/÷/g, '/').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/π/g, ' pi ').replace(/θ/g, ' theta ').replace(/φ/g, ' phi ').replace(/τ/g, ' tau ').replace(/∞/g, ' inf ').replace(/√/g, ' sqrt ').replace(/∛/g, ' cbrt ').replace(/Γ/g, ' gamma ').replace(/ζ/g, ' zeta ').replace(/[′’]/g, "'").replace(/\*\*/g, '^').replace(/\\/g, ' ')
  const out: Tok[] = []
  let i = 0
  while (i < s.length) {
    const c = s[i], at = i
    if (/\s/.test(c)) { i++; continue }
    let m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(?![\d.])/i.exec(s.slice(i)) || /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i))
    if (m) {
      // 2e3 is a number, but 2e^x and 2ex are not
      out.push({ t: 'num', v: m[0], at }); i += m[0].length; continue
    }
    if (/^d\s*\/\s*d[a-z](?![a-z])/i.test(s.slice(i)) && !/[a-z]/i.test(s[i - 1] ?? '')) {
      m = /^d\s*\/\s*d([a-z])/i.exec(s.slice(i))!
      out.push({ t: 'id', v: 'd/d' + m[1].toLowerCase(), at }); i += m[0].length; continue
    }
    if (/[a-z]/i.test(c)) {
      const run = /^[a-z]+(\d+(?=\())?/i.exec(s.slice(i))![0], low = run.toLowerCase()
      let w = WORDS.find((w) => low.startsWith(w))
      // "log2" and "atan2" carry a digit; single letters fall through
      const dig = /^(log2|log10|atan2)/i.exec(s.slice(i))
      if (dig) w = dig[0].toLowerCase()
      if (w && w.length === 1 && w !== 'e') w = undefined
      if (!w) w = c.toLowerCase() === 'e' ? 'e' : c
      i += w.length
      const sub = /^_(\w|\{\w+\})/.exec(s.slice(i))
      if (sub && !(w in FN)) { w += '_' + sub[1].replace(/[{}]/g, ''); i += sub[0].length }
      if (w === 'E') w = 'e'
      if (/^[XYZTNR]$/.test(w) && !(w in fns)) w = w.toLowerCase()
      out.push({ t: 'id', v: ALIAS[w] ?? w, at }); continue
    }
    const two = s.slice(i, i + 2)
    if (['<=', '>=', '==', '!=', '&&', '||'].includes(two) && two !== '||') { out.push({ t: 'op', v: two === '==' ? '=' : two, at }); i += 2; continue }
    if ("+-*/^%()[]{},:;|=<>!'".includes(c)) { out.push({ t: 'op', v: c === ';' ? ',' : c, at }); i++; continue }
    throw new MathError(`I can't read "${c}"`, at)
  }
  return out
}

/* ------------------------------------------------------------------ tokens -> tree */
export type Fns = Record<string, { params: string[]; body: Node }>
class Parser {
  i = 0; abs = 0
  constructor(public t: Tok[], public fns: Record<string, unknown>) {}
  get cur() { return this.t[this.i] }
  is(v: string) { return this.cur?.t === 'op' && this.cur.v === v }
  eat(v: string) { if (this.is(v)) { this.i++; return true } return false }
  need(v: string) { if (!this.eat(v)) throw new MathError(this.cur ? `Expected "${v}" before "${this.cur.v}"` : `Missing "${v}" at the end`, this.cur?.at) }
  all(): Node { const e = this.or(); if (this.cur) throw new MathError(`Unexpected "${this.cur.v}"`, this.cur.at); return e }
  or(): Node { let a = this.and(); while (this.cur?.v === 'or' || this.is('||')) { this.i++; a = { k: 'log', o: 'or', a, b: this.and() } } return a }
  and(): Node { let a = this.cmp(); while (this.cur?.v === 'and' || this.is('&&')) { this.i++; a = { k: 'log', o: 'and', a, b: this.cmp() } } return a }
  cmp(): Node {
    const a = [this.sum()], ops: string[] = []
    while (this.cur?.t === 'op' && ['<', '>', '<=', '>=', '=', '!='].includes(this.cur.v)) { ops.push(this.cur.v); this.i++; a.push(this.sum()) }
    let r: Node = ops.length ? { k: 'cmp', ops, a } : a[0]
    while (this.is('{')) { this.i++; const c = this.or(); this.need('}'); r = ops.length ? { k: 'cmp', ops, a: [...a.slice(0, -1), { k: 'piece', c: [[c, a[a.length - 1]]] }] } : { k: 'piece', c: [[c, r]] } }
    return r
  }
  sum(): Node {
    let a = this.product()
    for (;;) { if (this.eat('+')) a = bin('+', a, this.product()); else if (this.eat('-')) a = bin('-', a, this.product()); else return a }
  }
  starts() {
    const c = this.cur
    if (!c) return false
    if (c.t === 'num') return true
    if (c.t === 'id') return c.v !== 'and' && c.v !== 'or'
    return c.v === '(' || (c.v === '|' && !this.abs)
  }
  product(): Node {
    let a = this.unary()
    for (;;) {
      if (this.eat('*')) a = bin('*', a, this.unary())
      else if (this.eat('/')) a = bin('/', a, this.unary())
      else if (this.is('%')) { this.i++; a = bin('%', a, this.unary()) }
      else if (this.cur?.v === 'mod' && this.t[this.i + 1]?.v !== '(') { this.i++; a = bin('%', a, this.unary()) }
      else if (this.starts()) { if (this.cur.t === 'num' && this.t[this.i - 1]?.t === 'num') throw new MathError('Two numbers in a row', this.cur.at); a = bin('*', a, this.power()) }
      else return a
    }
  }
  unary(): Node { if (this.eat('-')) { const a = this.unary(); return isN(a) ? num(-a.v) : { k: 'neg', a } } if (this.eat('+')) return this.unary(); return this.power() }
  power(): Node {
    const a = this.postfix()
    if (this.eat('^')) return bin('^', a, this.expo())
    return a
  }
  expo(): Node { if (this.eat('-')) { const a = this.expo(); return isN(a) ? num(-a.v) : { k: 'neg', a } } this.eat('+'); return this.power() }
  postfix(): Node { let a = this.primary(); while (this.is('!') ) { this.i++; a = call('fact', a) } return a }
  args(): Node[] { this.need('('); const save = this.abs; this.abs = 0; const a: Node[] = []; if (!this.is(')')) do a.push(this.or()); while (this.eat(',')); this.need(')'); this.abs = save; return a }
  /** the argument of "sin 2x": factors joined without a sign */
  bare(): Node { if (this.is('-')) { this.i++; return { k: 'neg', a: this.bare() } } if (!this.starts()) throw new MathError('A function needs something to work on', this.cur?.at); let a = this.power(); while (this.starts() && !(this.cur.t === 'id' && (this.cur.v in FN || this.cur.v in this.fns))) a = bin('*', a, this.power()); return a }
  primary(): Node {
    const c = this.cur
    if (!c) throw new MathError('The formula stops too early')
    if (c.t === 'num') { this.i++; return num(parseFloat(c.v)) }
    if (c.v === '(' || c.v === '[') {
      const close = c.v === '(' ? ')' : ']'
      this.i++; const save = this.abs; this.abs = 0
      const a = [this.or()]; while (this.eat(',')) a.push(this.or())
      this.need(close); this.abs = save
      return a.length > 1 ? { k: 'tuple', a } : a[0]
    }
    if (c.v === '|') { this.i++; this.abs++; const a = this.sum(); this.abs--; this.need('|'); return call('abs', a) }
    if (c.v === '{') return this.piece()
    if (c.t === 'op') throw new MathError(`Unexpected "${c.v}"`, c.at)
    this.i++
    if (c.v.startsWith('d/d')) { const v = c.v[3]; return call('diff', this.is('(') ? this.args()[0] : this.bare(), { k: 'var', n: v }) }
    if (c.v in this.fns) {
      let d = 0; while (this.eat("'")) d++
      if (this.is('(')) return { k: 'call', n: c.v, a: this.args(), d }
      if (d) return { k: 'call', n: c.v, a: [{ k: 'var', n: 'x' }], d }
    }
    if (c.v in FN) {
      let p: Node | null = null
      if (this.eat('^')) p = this.is('-') ? this.expo() : this.postfix()
      let a = this.is('(') ? this.args() : [this.bare()]
      const [lo, hi] = FN[c.v]
      if (a.length === 1 && a[0].k === 'tuple') a = a[0].a
      if (a.length < lo || a.length > hi) throw new MathError(`${c.v} needs ${lo === hi ? lo : `${lo} to ${hi}`} value${hi > 1 ? 's' : ''}, not ${a.length}`, c.at)
      let n = c.v
      if (p && isN(p, -1) && ['sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh'].includes(n)) { n = 'a' + n; p = null }
      const r: Node = { k: 'call', n, a }
      return p ? bin('^', r, p) : r
    }
    if (this.is("'") ) throw new MathError(`Define ${c.v}(x) first, then use ${c.v}'(x)`, c.at)
    return { k: 'var', n: c.v }
  }
  piece(): Node {
    this.need('{'); const c: [Node | null, Node][] = []
    do { const a = this.or(); if (this.eat(':')) c.push([a, this.or()]); else c.push([null, a]) } while (this.eat(','))
    this.need('}')
    if (c.some(([q], i) => !q && i < c.length - 1)) throw new MathError('Write pieces as {condition: value, condition: value, otherwise}')
    return { k: 'piece', c }
  }
}
export function parse(src: string, fns: Record<string, unknown> = {}): Node {
  if (!src.trim()) throw new MathError('Type a formula')
  return new Parser(tokens(src, fns), fns).all()
}

/* ------------------------------------------------------------------ questions about a tree */
export function vars(n: Node, fns: Fns = {}, out = new Set<string>(), bound: string[] = [], seen: string[] = []): Set<string> {
  switch (n.k) {
    case 'num': break
    case 'var': if (!(n.n in CONST) && !bound.includes(n.n)) out.add(n.n); break
    case 'bin': case 'log': vars(n.a, fns, out, bound, seen); vars(n.b, fns, out, bound, seen); break
    case 'neg': vars(n.a, fns, out, bound, seen); break
    case 'cmp': case 'tuple': n.a.forEach((a) => vars(a, fns, out, bound, seen)); break
    case 'piece': n.c.forEach(([c, v]) => { if (c) vars(c, fns, out, bound, seen); vars(v, fns, out, bound, seen) }); break
    case 'call':
      if (['sum', 'prod', 'int'].includes(n.n) && n.a.length === 4) {
        const v = n.a[1]; if (v.k !== 'var') throw new MathError(`Write ${n.n}(expression, variable, from, to)`)
        vars(n.a[0], fns, out, [...bound, v.n], seen); vars(n.a[2], fns, out, bound, seen); vars(n.a[3], fns, out, bound, seen); break
      }
      n.a.forEach((a) => vars(a, fns, out, bound, seen))
      if (n.n in fns) {
        if (seen.includes(n.n)) throw new MathError(`${n.n} is defined in terms of itself`)
        vars(fns[n.n].body, fns, out, fns[n.n].params, [...seen, n.n])
      }
  }
  return out
}
/** Replace a variable by a tree. */
export function subst(n: Node, v: string, by: Node): Node {
  switch (n.k) {
    case 'num': return n
    case 'var': return n.n === v ? by : n
    case 'bin': case 'log': return { ...n, a: subst(n.a, v, by), b: subst(n.b, v, by) } as Node
    case 'neg': return { k: 'neg', a: subst(n.a, v, by) }
    case 'cmp': case 'tuple': return { ...n, a: n.a.map((a) => subst(a, v, by)) } as Node
    case 'piece': return { k: 'piece', c: n.c.map(([c, x]) => [c && subst(c, v, by), subst(x, v, by)]) }
    case 'call': {
      const b = ['sum', 'prod', 'int'].includes(n.n) && n.a[1]?.k === 'var' && (n.a[1] as any).n === v
      return { ...n, a: n.a.map((a, i) => (b && i < 2 ? a : subst(a, v, by))) }
    }
  }
}
/** Put user functions, and every derivative, into plain form. */
export function expand(n: Node, fns: Fns, depth = 0): Node {
  if (depth > 40) throw new MathError('Functions refer to each other in a loop')
  const go = (x: Node) => expand(x, fns, depth)
  switch (n.k) {
    case 'num': case 'var': return n
    case 'bin': case 'log': return { ...n, a: go(n.a), b: go(n.b) } as Node
    case 'neg': return { k: 'neg', a: go(n.a) }
    case 'cmp': case 'tuple': return { ...n, a: n.a.map(go) } as Node
    case 'piece': return { k: 'piece', c: n.c.map(([c, x]) => [c && go(c), go(x)]) }
    case 'call': {
      if (n.n === 'diff') { const v = n.a[1]?.k === 'var' ? n.a[1].n : 'x'; return simplify(deriv(go(n.a[0]), v)) }
      const f = fns[n.n]
      if (!f) return { ...n, a: n.a.map(go) }
      if (f.params.length !== n.a.length) throw new MathError(`${n.n} needs ${f.params.length} value${f.params.length > 1 ? 's' : ''}`)
      let b = expand(f.body, fns, depth + 1)
      for (let i = 0; i < (n.d ?? 0); i++) b = simplify(deriv(b, f.params[0]))
      const args = n.a.map(go)
      f.params.forEach((p, i) => (b = subst(b, p, { k: 'var', n: '#' + i })))
      f.params.forEach((_, i) => (b = subst(b, '#' + i, args[i])))
      return b
    }
  }
}

/* ------------------------------------------------------------------ tree -> JavaScript */
function rational(n: Node): [number, number] | null {
  if (n.k === 'bin' && n.o === '/' && isN(n.b) && Number.isInteger(n.b.v) && n.b.v > 0) {
    const neg = n.a.k === 'neg', a = neg ? (n.a as any).a : n.a
    if (isN(a) && Number.isInteger(a.v)) { const g = S.gcd(a.v, n.b.v) || 1; return [((neg ? -1 : 1) * a.v) / g, n.b.v / g] }
  }
  if (n.k === 'neg') { const r = rational(n.a); return r && [-r[0], r[1]] }
  return null
}
function js(n: Node, scope: Record<string, string>): string {
  const g = (x: Node) => js(x, scope)
  switch (n.k) {
    case 'num': return n.v < 0 ? `(${n.v})` : isFinite(n.v) ? String(n.v) : 'Infinity'
    case 'var': return scope[n.n] ?? (n.n in CONST ? (isFinite(CONST[n.n]) ? String(CONST[n.n]) : 'Infinity') : `P[${JSON.stringify(n.n)}]`)
    case 'neg': return `(-${g(n.a)})`
    case 'bin': {
      if (n.o === '%') return `S.mod(${g(n.a)},${g(n.b)})`
      if (n.o === '^') {
        if (n.a.k === 'var' && n.a.n === 'e') return `Math.exp(${g(n.b)})`
        if (isN(n.b, 2) && n.a.k === 'var') return `(${g(n.a)}*${g(n.a)})`
        const r = rational(n.b); if (r && r[1] % 2) return `S.rpow(${g(n.a)},${r[0]},${r[1]})`
        return `Math.pow(${g(n.a)},${g(n.b)})`
      }
      return `(${g(n.a)}${n.o}${g(n.b)})`
    }
    case 'cmp': return `(${n.ops.map((o, i) => `${g(n.a[i])}${o === '=' ? '===' : o === '!=' ? '!==' : o}${g(n.a[i + 1])}`).join('&&')}?1:0)`
    case 'log': return `(${g(n.a)}${n.o === 'and' ? '&&' : '||'}${g(n.b)}?1:0)`
    case 'piece': return '(' + n.c.map(([c, v]) => (c ? `${g(c)}?${g(v)}:` : g(v))).join('') + (n.c[n.c.length - 1][0] ? 'NaN' : '') + ')'
    case 'tuple': return `[${n.a.map(g).join(',')}]`
    case 'call': {
      if (['sum', 'prod', 'int'].includes(n.n)) {
        const v = n.a[1]; if (v.k !== 'var') throw new MathError(`Write ${n.n}(expression, variable, from, to)`)
        const id = 'v' + Object.keys(scope).length
        return `S.${n.n === 'int' ? 'integral' : n.n}((${id})=>${js(n.a[0], { ...scope, [v.n]: id })},${g(n.a[2])},${g(n.a[3])})`
      }
      if (n.n === '_nd') { const v = (n.a[1] as any).n, id = 'v' + Object.keys(scope).length; return `S.nd((${id})=>${js(n.a[0], { ...scope, [v]: id })},${g(n.a[1])})` }
      if (n.n === 'if') return `(${g(n.a[0])}?${g(n.a[1])}:${g(n.a[2])})`
      if (n.n === 'log' && n.a.length === 2) return `S.logb(${g(n.a[0])},${g(n.a[1])})`
      const f = FN[n.n]
      if (!f || !f[2]) throw new MathError(`I don't know the function "${n.n}"`)
      return `(${f[2]}(${n.a.map(g).join(',')}))`
    }
  }
}
/** Compile an expanded tree. `P` holds slider values and may change after compiling. */
export function compile<T = number>(n: Node, args: string[], P: Record<string, number>): (...a: number[]) => T {
  const scope: Record<string, string> = {}
  args.forEach((a, i) => (scope[a] = 'v' + i))
  const code = js(n, scope)
  return new Function('S', 'P', `return (${args.map((_, i) => 'v' + i).join(',')})=>${code}`)(S, P)
}

/* ------------------------------------------------------------------ calculus */
const has = (n: Node, v: string) => vars(n).has(v)
export function deriv(n: Node, v: string): Node {
  if (!has(n, v)) return num(0)
  const D = (x: Node) => deriv(x, v)
  switch (n.k) {
    case 'num': return num(0)
    case 'var': return num(n.n === v ? 1 : 0)
    case 'neg': return { k: 'neg', a: D(n.a) }
    case 'piece': return { k: 'piece', c: n.c.map(([c, x]) => [c, D(x)]) }
    case 'cmp': case 'log': return num(0)
    case 'tuple': return { k: 'tuple', a: n.a.map(D) }
    case 'bin': {
      const { a, b } = n
      if (n.o === '+' || n.o === '-') return bin(n.o, D(a), D(b))
      if (n.o === '*') return bin('+', bin('*', D(a), b), bin('*', a, D(b)))
      if (n.o === '/') return has(b, v) ? bin('/', bin('-', bin('*', D(a), b), bin('*', a, D(b))), bin('^', b, num(2))) : bin('/', D(a), b)
      if (n.o === '%') return D(a)
      if (!has(b, v)) return bin('*', bin('*', b, bin('^', a, simplify(bin('-', b, num(1))))), D(a))
      if (!has(a, v)) return bin('*', a.k === 'var' && a.n === 'e' ? n : bin('*', n, call('ln', a)), D(b))
      return bin('*', n, bin('+', bin('*', D(b), call('ln', a)), bin('/', bin('*', b, D(a)), a)))
    }
    case 'call': {
      const u = n.a[0], w = (g: Node) => bin('*', g, D(u)), sq = (x: Node) => bin('^', x, num(2)), one = num(1)
      switch (n.n) {
        case 'sin': return w(call('cos', u)); case 'cos': return w({ k: 'neg', a: call('sin', u) }); case 'tan': return w(sq(call('sec', u)))
        case 'sec': return w(bin('*', n, call('tan', u))); case 'csc': return w({ k: 'neg', a: bin('*', n, call('cot', u)) }); case 'cot': return w({ k: 'neg', a: sq(call('csc', u)) })
        case 'asin': return w(bin('/', one, call('sqrt', bin('-', one, sq(u))))); case 'acos': return w(bin('/', num(-1), call('sqrt', bin('-', one, sq(u))))); case 'atan': return w(bin('/', one, bin('+', one, sq(u))))
        case 'sinh': return w(call('cosh', u)); case 'cosh': return w(call('sinh', u)); case 'tanh': return w(sq(call('sech', u)))
        case 'asinh': return w(bin('/', one, call('sqrt', bin('+', sq(u), one)))); case 'acosh': return w(bin('/', one, call('sqrt', bin('-', sq(u), one)))); case 'atanh': return w(bin('/', one, bin('-', one, sq(u))))
        case 'exp': return w(n); case 'ln': return w(bin('/', one, u)); case 'log2': return w(bin('/', one, bin('*', u, call('ln', num(2))))); case 'log10': return w(bin('/', one, bin('*', u, call('ln', num(10)))))
        case 'log': if (n.a.length === 1) return w(bin('/', one, bin('*', u, call('ln', num(10))))); if (!has(n.a[0], v)) return bin('/', D(n.a[1]), bin('*', n.a[1], call('ln', n.a[0]))); break
        case 'sqrt': return bin('/', D(u), bin('*', num(2), n)); case 'cbrt': return bin('/', D(u), bin('*', num(3), sq(n)))
        case 'abs': return w(call('sign', u)); case 'sign': case 'floor': case 'ceil': case 'round': case 'trunc': case 'step': case 'square': return num(0); case 'frac': return D(u)
        case 'erf': return w(bin('*', bin('/', num(2), call('sqrt', { k: 'var', n: 'pi' })), bin('^', { k: 'var', n: 'e' }, { k: 'neg', a: sq(u) })))
        case 'gamma': return w(bin('*', n, call('digamma', u))); case 'lgamma': return w(call('digamma', u)); case 'fact': return w(bin('*', n, call('digamma', bin('+', u, one))))
        case 'si': return w(call('sinc', u)); case 'if': return { k: 'call', n: 'if', a: [n.a[0], D(n.a[1]), D(n.a[2])] }
        case 'sum': if (!has(n.a[2], v) && !has(n.a[3], v)) return { ...n, a: [D(n.a[0]), ...n.a.slice(1)] }; break
        case 'int': if (!has(n.a[2], v)) { const s = subst(n.a[0], (n.a[1] as any).n, n.a[3]); if (!has(n.a[0], v)) return bin('*', s, D(n.a[3])) } break
      }
      return call('_nd', n, { k: 'var', n: v })
    }
  }
}
export function simplify(n: Node): Node {
  switch (n.k) {
    case 'num': case 'var': return n
    case 'neg': { const a = simplify(n.a); return isN(a) ? num(-a.v) : a.k === 'neg' ? a.a : { k: 'neg', a } }
    case 'call': return { ...n, a: n.a.map(simplify) }
    case 'cmp': case 'tuple': return { ...n, a: n.a.map(simplify) } as Node
    case 'log': return { ...n, a: simplify(n.a), b: simplify(n.b) }
    case 'piece': return { k: 'piece', c: n.c.map(([c, x]) => [c && simplify(c), simplify(x)]) }
    case 'bin': {
      const a = simplify(n.a), b = simplify(n.b)
      if (isN(a) && isN(b)) { const v = n.o === '+' ? a.v + b.v : n.o === '-' ? a.v - b.v : n.o === '*' ? a.v * b.v : n.o === '^' ? a.v ** b.v : n.o === '/' ? a.v / b.v : NaN; if (Number.isInteger(v) || (n.o !== '/' && isFinite(v) && Math.abs(v) < 1e6 && String(v).length < 8)) return num(v) }
      switch (n.o) {
        case '+': if (is(a, 0)) return b; if (is(b, 0)) return a; if (b.k === 'neg') return simplify(bin('-', a, b.a)); if (isN(b) && b.v < 0) return bin('-', a, num(-b.v)); if (a.k === 'neg') return simplify(bin('-', b, a.a)); break
        case '-': if (is(b, 0)) return a; if (is(a, 0)) return simplify({ k: 'neg', a: b }); if (b.k === 'neg') return simplify(bin('+', a, b.a)); if (isN(b) && b.v < 0) return bin('+', a, num(-b.v)); break
        case '*':
          if (is(a, 0) || is(b, 0)) return num(0)
          if (is(a, 1)) return b; if (is(b, 1)) return a
          if (is(a, -1)) return simplify({ k: 'neg', a: b }); if (is(b, -1)) return simplify({ k: 'neg', a })
          if (a.k === 'neg') return simplify({ k: 'neg', a: bin('*', a.a, b) }); if (b.k === 'neg') return simplify({ k: 'neg', a: bin('*', a, b.a) })
          if (isN(b)) return simplify(bin('*', b, a))
          if (b.k === 'bin' && b.o === '*' && isN(b.a)) return simplify(bin('*', bin('*', b.a, a), b.b))
          if (isN(a) && b.k === 'bin' && b.o === '/' && isN(b.a, 1)) return bin('/', a, b.b)
          if (a.k === 'bin' && a.o === '/' && isN(a.a, 1)) return simplify(bin('/', b, a.b))
          if (b.k === 'bin' && b.o === '/' && isN(b.a, 1)) return simplify(bin('/', a, b.b))
          break
        case '/': if (is(a, 0) && !is(b, 0)) return num(0); if (is(b, 1)) return a; if (a.k === 'neg') return simplify({ k: 'neg', a: bin('/', a.a, b) }); if (isN(a) && a.v < 0) return { k: 'neg', a: bin('/', num(-a.v), b) }; break
        case '^': if (is(b, 1)) return a; if (is(b, 0)) return num(1); break
      }
      return bin(n.o, a, b)
    }
  }
}

/* ------------------------------------------------------------------ tree -> LaTeX */
const TEXV: Record<string, string> = { pi: '\\pi', tau: '\\tau', phi: '\\varphi', inf: '\\infty', infinity: '\\infty', theta: '\\theta', alpha: '\\alpha', omega: '\\omega', sigma: '\\sigma', lambda: '\\lambda', delta: '\\delta', epsilon: '\\epsilon', mu: '\\mu', rho: '\\rho' }
const fmt = (v: number) => { if (!isFinite(v)) return v > 0 ? '\\infty' : '-\\infty'; const s = String(+v.toPrecision(6)); const m = /^(.*)e([+-]?\d+)$/.exec(s); return m ? `${m[1]}\\cdot 10^{${+m[2]}}` : s }
export function tex(n: Node, p = 0): string {
  const w = (s: string, q: number) => (q < p ? `\\left(${s}\\right)` : s)
  switch (n.k) {
    case 'num': return n.v < 0 && p > 1 ? `\\left(${fmt(n.v)}\\right)` : fmt(n.v)
    case 'var': { const [a, b] = n.n.split('_'); return (TEXV[a] ?? a) + (b ? `_{${b}}` : '') }
    case 'neg': return w('-' + tex(n.a, 2), 1)
    case 'tuple': return `\\left(${n.a.map((a) => tex(a)).join(',\\;')}\\right)`
    case 'cmp': return n.a.map((a, i) => (i ? ({ '<=': '\\le ', '>=': '\\ge ', '!=': '\\ne ' }[n.ops[i - 1]] ?? n.ops[i - 1]) : '') + tex(a)).join(' ')
    case 'log': return `${tex(n.a)}\\text{ ${n.o} }${tex(n.b)}`
    case 'piece': return n.c.length === 1 && n.c[0][0] ? `${tex(n.c[0][1], 1)}\\;\\left\\{${tex(n.c[0][0])}\\right\\}` : `\\begin{cases}${n.c.map(([c, v]) => `${tex(v)} & ${c ? tex(c) : '\\text{otherwise}'}`).join('\\\\')}\\end{cases}`
    case 'bin': {
      const { a, b } = n
      if (n.o === '+' || n.o === '-') return w(`${tex(a, 1)}${n.o}${tex(b, n.o === '-' ? 2 : 1.5)}`, 1)
      if (n.o === '/') return `\\frac{${tex(a)}}{${tex(b)}}`
      if (n.o === '%') return w(`${tex(a, 2)}\\bmod ${tex(b, 3)}`, 2)
      if (n.o === '^') { if (a.k === 'call' && FN[a.n]?.[3]?.startsWith('\\') && a.a.length === 1 && isN(b)) return `${FN[a.n][3]}^{${tex(b)}}${arg(a.a)}`; return `${a.k === 'bin' || a.k === 'neg' || a.k === 'call' && !['abs', 'gamma'].includes(a.n) || isN(a) && a.v < 0 || a.k === 'piece' ? `\\left(${tex(a)}\\right)` : tex(a)}^{${tex(b)}}` }
      const L = tex(a, 2), R = tex(b, 2)
      return w(L + (/^[\d.]/.test(R) || (isN(a) && isN(b)) ? '\\cdot ' : /[a-z]$/i.test(L) && /^[a-z]/i.test(R) ? '\\,' : '') + R, 2)
    }
    case 'call': {
      const [a, b, c, d] = n.a
      if (n.n === 'sqrt') return `\\sqrt{${tex(a)}}`; if (n.n === 'cbrt') return `\\sqrt[3]{${tex(a)}}`; if (n.n === 'root') return `\\sqrt[${tex(a)}]{${tex(b)}}`
      if (n.n === 'abs') return `\\left|${tex(a)}\\right|`; if (n.n === 'floor') return `\\left\\lfloor ${tex(a)}\\right\\rfloor`; if (n.n === 'ceil') return `\\left\\lceil ${tex(a)}\\right\\rceil`
      if (n.n === 'fact') return `${tex(a, 5)}!`; if (n.n === 'ncr') return `\\binom{${tex(a)}}{${tex(b)}}`; if (n.n === 'besselj') return `J_{${tex(a)}}\\left(${tex(b)}\\right)`
      if (n.n === 'sum' || n.n === 'prod') return w(`\\${n.n}_{${tex(b)}=${tex(c)}}^{${tex(d)}}${tex(a, 2)}`, 1.4); if (n.n === 'int') return w(`\\int_{${tex(c)}}^{${tex(d)}}${tex(a, 1)}\\,d${tex(b)}`, 1.4)
      if (n.n === 'diff' || n.n === '_nd') return `\\frac{d}{d${b ? tex(b) : 'x'}}\\left[${tex(a)}\\right]`
      if (n.n === 'log' && b) return `\\log_{${tex(a)}}${arg([b])}`; if (n.n === 'exp') return `e^{${tex(a)}}`; if (n.n === 'if') return `\\begin{cases}${tex(b)} & ${tex(a)}\\\\${tex(c)} & \\text{otherwise}\\end{cases}`
      return (FN[n.n]?.[3] ?? (n.n.length > 1 ? `\\operatorname{${n.n}}` : n.n)) + "'".repeat(n.d ?? 0) + arg(n.a)
    }
  }
}
const arg = (a: Node[]) => `\\left(${a.map((x) => tex(x)).join(',')}\\right)`
