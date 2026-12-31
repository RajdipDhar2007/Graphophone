import { describe, expect, it } from 'vitest'
import { compile, deriv, expand, parse, simplify, tex, vars } from '../math/expr'
import * as S from '../math/special'
import { contour, defs, fit, HOME, read } from '../math/graph'
import { analyze } from '../math/analyze'
import katex from 'katex'

const ev = (s: string, x = 0, P: any = {}) => compile(expand(parse(s), {}), ['x'], P)(x)
describe('reading formulas the way people write them', () => {
  const T: [string, number, number][] = [
    ['2x+1', 3, 7], ['-x^2', 3, -9], ['2^-x', 1, 0.5], ['2^3^2', 0, 512], ['sin x', 1, Math.sin(1)], ['sin 2x', 1, Math.sin(2)], ['sin 2x + 1', 1, Math.sin(2) + 1], ['sin(x)cos(x)', 1, Math.sin(1) * Math.cos(1)], ['sin x cos x', 1, Math.sin(1) * Math.cos(1)],
    ['sin^2 x', 1, Math.sin(1) ** 2], ['sin^2(x)+cos^2(x)', 0.7, 1], ['sin^-1(x)', 0.5, Math.asin(0.5)], ['|x-3|', 1, 2], ['2|x|', -2, 4], ['||x|-1|', -3, 2], ['3!', 0, 6], ['x^(1/3)', -8, -2], ['x^(2/3)', -8, 4], ['x²', 3, 9], ['x⁻¹', 4, 0.25], ['√(x)', 9, 3], ['√x', 9, 3], ['πx', 1, Math.PI], ['2πx', 1, 2 * Math.PI],
    ['e^x', 1, Math.E], ['2e^x', 0, 2], ['2e3', 0, 2000], ['xe^-x', 1, 1 / Math.E], ['log(x)', 100, 2], ['log(2,x)', 8, 3], ['log2(x)', 8, 3], ['ln x', Math.E, 1], ['7 mod 4', 0, 3], ['mod(-1,4)', 0, 3], ['x%3', -1, 2], ['min(1,x,3)', -4, -4], ['if(x>0,1,2)', -1, 2], ['{x<0: 1, x<2: 5, 9}', 1, 5], ['{x<0: 1, x<2: 5, 9}', 3, 9], ['{x<0: 1}', 3, NaN], ['x {0<x<3}', 2, 2], ['x {0<x<3}', 4, NaN],
    ['sum(k, k, 1, 10)', 0, 55], ['sum(sin((2k-1)x)/(2k-1), k, 1, 3)', 1, Math.sin(1) + Math.sin(3) / 3 + Math.sin(5) / 5], ['prod(k,k,1,5)', 0, 120], ['int(t^2, t, 0, x)', 3, 9], ['int(e^(-t^2), t, -inf, inf)', 0, Math.sqrt(Math.PI)], ['diff(x^3)', 2, 12], ['d/dx(x^3)', 2, 12], ['d/dx sin x', 0, 1], ['x/2x', 4, 8], ['1/2x', 4, 2], ['(x+1)(x-1)', 3, 8], ['3(x)', 2, 6], ['arctan(x)', 1, Math.PI / 4], ['x×2÷4', 2, 1], ['xsin(x)', 2, 2 * Math.sin(2)], ['-3', 0, -3], ['2--3', 0, 5], ['e', 0, Math.E], ['exp(x)', 0, 1],
  ]
  for (const [s, x, v] of T) it(s, () => { const r = ev(s, x); Number.isNaN(v) ? expect(r).toBeNaN() : expect(r).toBeCloseTo(v, 6) })
  it('explains mistakes', () => { for (const s of ['sin(', '2+', 'x)', '3 4', 'mod(1)', '(1,2', 'x $ 2']) expect(read(s).error, s).toBeTruthy() })
  it('makes LaTeX that KaTeX accepts', () => { for (const [s] of T) katex.renderToString(tex(parse(s)), { throwOnError: true }) })
  it('cannot run code', () => { for (const s of ['alert(1)', 'constructor', 'P["x"]', 'this', '__proto__']) { const g = read(s); if (!g.error) expect(g.params.every((p) => p.length === 1 || /^[a-z]_\w$/.test(p))).toBe(true) } })
})
describe('derivatives match numbers', () => {
  for (const s of ['x^3-2x', 'sin(x)*e^x', 'ln(x)/x', 'x^x', 'tan(x)', '2^x', 'sqrt(x^2+1)', 'atan(x)', 'erf(x)', 'gamma(x)', 'abs(x)', 'log(3,x)', 'besselj(2,x)', 'cos(x)^3', 'asin(x/4)', 'si(x)', 'int(sin(t^2),t,0,x)', 'sech(x)', '1/(1+x^2)', 'lambertw(x)'])
    it(s, () => { const t = parse(s), d = simplify(deriv(t, 'x')), f = compile(t, ['x'], {}), g = compile(d, ['x'], {}); for (const x of [0.7, 1.3, 2.2]) expect(g(x)).toBeCloseTo(S.nd(f, x), 4); katex.renderToString(tex(d), { throwOnError: true }) })
})
describe('special functions against published values', () => {
  const T: [string, number, number][] = [['gamma', S.gamma(0.5), Math.sqrt(Math.PI)], ['gamma5', S.gamma(5), 24], ['gamma-', S.gamma(-1.5), 2.3632718012073544], ['lgamma', S.lgamma(100), 359.1342053695754], ['digamma', S.digamma(1), -0.5772156649015329], ['erf1', S.erf(1), 0.8427007929497149], ['erf3', S.erf(3), 0.9999779095030014], ['J0', S.besselj(0, 1), 0.7651976865579666], ['J1', S.besselj(1, 10), 0.04347274616886144], ['J5', S.besselj(5, 20), 0.15116976798239498], ['Ai0', S.airy(0), 0.3550280538878172], ['Ai2', S.airy(2), 0.03492413042327438], ['Ai-5', S.airy(-5), 0.3507610090241142], ['Ai-12', S.airy(-12), -0.0665551750543731],
    ['Si', S.si(Math.PI), 1.8519370519824662], ['W', S.lambertw(1), 0.5671432904097838], ['We', S.lambertw(Math.E), 1], ['W-', S.lambertw(-0.2), -0.2591711018190738], ['zeta2', S.zeta(2), Math.PI ** 2 / 6], ['zeta-1', S.zeta(-1), -1 / 12], ['zeta.5', S.zeta(0.5), -1.4603545088095868], ['Z14', S.hardyz(14.134725141734693), 0], ['Z21', S.hardyz(21.022039638771555), 0], ['Z101', S.hardyz(101.31785100573139), 0], ['Z18', S.hardyz(18), 2.33679968991695], ['Z300', S.hardyz(300), -0.772987012992304], ['Z2', S.hardyz(2), -0.539633125646145], ['Z.5', S.hardyz(0.5), -1.06534921249378], ['prime', S.prime(1000), 7919], ['pi(x)', S.primepi(1000), 168], ['totient', S.totient(36), 12], ['fib', S.fib(30), 832040], ['collatz27', S.collatz(27), 111], ['pi763', S.pidigit(763), 9], ['pi768', S.pidigit(768), 9], ['pi1', S.pidigit(1), 3], ['pi1000', S.pidigit(1000), 8], ['nCr', S.nCr(20, 10), 184756], ['cantor', S.cantor(0.25), 1 / 3], ['takagi', S.takagi(1 / 3), 2 / 3], ['P4', S.legendre(4, 0.3), 0.0729375], ['T5', S.chebyshev(5, 0.4), Math.cos(5 * Math.acos(0.4))], ['H4', S.hermite(4, 1), -20], ['L3', S.laguerre(3, 2), -1 / 3]]
  for (const [n, a, b] of T) it(n, () => expect(a).toBeCloseTo(b, 5))
})
describe('kinds of graph', () => {
  const K: [string, string][] = [['sin(x)', 'explicit'], ['y=x^2', 'explicit'], ['f(x)=x^2', 'explicit'], ['y=5', 'explicit'], ['5', 'explicit'], ['y>x^2', 'explicit'], ['x=3', 'inverse'], ['x=y^2', 'inverse'], ['r=1+cos(theta)', 'polar'], ['r = 2sin(3θ)', 'polar'], ['r(θ)=θ', 'polar'], ['sin(5theta)', 'polar'], ['(cos t, sin t)', 'param'], ['(cos t, sin t, t)', 'param3'], ['((3+cos v)cos u,(3+cos v)sin u, sin v)', 'psurf'], ['x^2+y^2=9', 'implicit'], ['x^2+y^2+z^2=9', 'isurf'], ['z=sin(x)cos(y)', 'surface'], ['sin(x)*y', 'surface'], ['g(x,y)=x*y', 'surface'], ['a(n)=n^2', 'seq'], ['a_n=1/n', 'seq'], ['prime(n)', 'seq'], ['a(n)=a(n-1)+a(n-2), a(0)=0, a(1)=1', 'seq'], ["y'=-y", 'ode'], ["y'=x-y, y(0)=2", 'ode'], ['dy/dx = x', 'ode'], ['a=3', 'slider'], ['b = pi/2', 'slider'], ['a sin(bx+c)', 'explicit'], ['', 'empty']]
  for (const [s, k] of K) it(`${s} is ${k}`, () => { const g = read(s); expect(g.error).toBeUndefined(); expect(g.kind).toBe(k); if (k !== 'empty') katex.renderToString(g.tex, { throwOnError: true }); if (!['slider', 'empty'].includes(k)) { const P = Object.fromEntries(g.params.map((p) => [p, 1])), b = g.build(fit(g, P), P); let n = 0; for (let i = 0; i < 200; i++) if (b.at((i + 0.5) / 200).every(isFinite)) n++; expect(n, 'points').toBeGreaterThan(80); if (b.mesh) expect(b.mesh().idx.length).toBeGreaterThan(1000) } })
  it('finds sliders', () => expect(read('a sin(b x + c) + d').params).toEqual(['a', 'b', 'c', 'd']))
  it('uses functions from other lines', () => { const f = defs(['f(x)=x^3', 'g(x)=f(x)+1']); expect(read("y=f'(x)", f).f!({})(2)).toBeCloseTo(12); expect(read('g(2x)', f).f!({})(1)).toBe(9); expect(read("f''(x)", f).f!({})(2)).toBeCloseTo(12) })
  it('refuses loops', () => { const f = defs(['f(x)=g(x)', 'g(x)=f(x)']); expect(read('f(x)', f).error).toBeTruthy() })
  it('fibonacci', () => { const g = read('a(n)=a(n-1)+a(n-2), a(0)=0, a(1)=1'), b = g.build({ ...HOME, x0: 0, x1: 12 }, {}); expect(b.steps).toBe(13); expect(b.at(12.5 / 13)[1]).toBe(144) })
  it('decay', () => { const b = read("y'=-y, y(0)=2").build(HOME, {}); expect(b.at((1 + 8) / 16)[1]).toBeCloseTo(2 / Math.E, 5) })
  it('circle', () => { const l = contour((x, y) => x * x + y * y - 9, HOME); expect(l.length).toBe(1); for (const p of l[0]) expect(Math.hypot(...p)).toBeCloseTo(3, 4) })
  it('no false walls', () => expect(contour((x, y) => y - 1 / x, HOME).every((l) => l.every((p) => Math.abs(p[1] * p[0] - 1) < 0.05))).toBe(true))
  it('rose closes', () => { expect(read('r=cos(2theta)').range!({})[1]).toBeCloseTo(2 * Math.PI); expect(read('r=cos(theta/3)').range!({})[1]).toBeCloseTo(6 * Math.PI) })
})
describe('analysis', () => {
  const at = (s: string) => analyze(read(s).f!({}), HOME), of = (r: any, t: string) => r.spots.filter((s: any) => s.type === t).map((s: any) => s.x)
  it('sin', () => { const r = at('sin x'); expect(of(r, 'zero').length).toBe(5); expect(of(r, 'zero')[3]).toBeCloseTo(Math.PI); expect(of(r, 'max')[1]).toBeCloseTo(-3 * Math.PI / 2 + 2 * Math.PI, 3); expect(r.even).toBe('odd'); expect(r.period).toBeCloseTo(2 * Math.PI) })
  it('cubic', () => { const r = at('x^3-3x'); expect(of(r, 'zero').length).toBe(3); expect(of(r, 'max')[0]).toBeCloseTo(-1, 3); expect(of(r, 'bend')[0]).toBeCloseTo(0, 3) })
  it('double root', () => expect(of(at('x^2'), 'zero')[0]).toBeCloseTo(0, 4))
  it('tan breaks', () => { const r = at('tan x'); expect(of(r, 'break').length).toBe(6); expect(of(r, 'zero').length).toBe(5); expect(r.period).toBeCloseTo(Math.PI) })
  it('line', () => { const r = at('2x+1'); expect(r.spots.length).toBe(1); expect(r.period).toBe(0) })
})
void vars

describe('letters that become sliders', () => {
  it('makes r a slider in a circle, but keeps polar advice elsewhere', () => {
    const g = read('x^2+y^2=r^2', {}); expect(g.error).toBeUndefined(); expect(g.params).toEqual(['r'])
    const b = g.build(HOME, { r: 3 }), R = Array.from({ length: 200 }, (_, i) => b.at((i + 0.5) / 200)).filter((p) => isFinite(p[0])).map(([x, y]) => Math.hypot(x, y))
    expect(R.length).toBeGreaterThan(150); R.forEach((v) => expect(v).toBeCloseTo(3, 1))
    expect(read('r^2 = cos(2theta)', {}).error).toMatch(/polar/)
  })
  it('reads any number of letters', () => { expect(read('a*sin(b*x+c)+d*cos(k*x)+h*x+m+p+q', {}).params).toEqual(['a', 'b', 'c', 'd', 'h', 'k', 'm', 'p', 'q']) })
})
