/** Catch the notes: write a graph that passes through every gold note and misses the red ones. */
export type Level = { id: number; name: string; hint: string; start: string; sol: string; at: number[]; bad?: [number, number][]; par: number; p?: Record<string, [number, number, number]>; pts?: [number, number][] }
const L = (name: string, start: string, sol: string, at: number[], par: number, hint: string, o: Partial<Level> = {}) => ({ name, start, sol, at, par, hint, ...o })
export const LEVELS: Level[] = [
  L('On the level', 'y = 0', '2', [-6, -3, 0, 3, 6], 1, 'All the notes are at the same height. What number is it?'),
  L('Diagonal', 'y = 0', 'x', [-4, -2, 0, 2, 4], 1, 'Each note is as high as it is far right.'),
  L('Half as steep', 'y = m x', 'x/2', [-6, -2, 2, 6], 3, 'Two steps right, one step up. Move m, or type it.', { p: { m: [1, -3, 3] } }),
  L('Lift it', 'y = x/2 + b', 'x/2+2', [-8, -5, -2, 1, 4], 5, 'The slope is right. It only needs to move up.', { p: { b: [0, -4, 4] } }),
  L('Downhill', 'y = ', '1-x', [-3, -1, 1, 3, 5], 3, 'Down one for each step right, and it passes through (1, 0).'),
  L('Mind the red', 'y = ', '-x/2', [-6, -3, 3, 6], 4, 'Go down gently, and stay off the red notes.', { bad: [[-3, 3], [3, -3]] }),
  L('First curve', 'y = ', 'x^2', [-2, -1, 0, 1, 2], 3, 'Square the number: 1 gives 1, 2 gives 4.'),
  L('Hill', 'y = ', '4-x^2', [-2.8, -2, -1, 0, 1, 2, 2.8], 5, 'Turn the parabola over, then lift it to 4.'),
  L('Wide bowl', 'y = ', 'x^2/8-3', [-7, -4, 0, 4, 7], 7, 'At x = 4 it has climbed by 2. What do you divide 16 by?'),
  L('Vee', 'y = ', '|x|-2', [-6, -4, 0, 4, 6], 5, 'Straight down, a sharp corner, straight up. Bars | | make numbers positive.'),
  L('Tent', 'y = ', '3-|x-2|', [-4, -1, 2, 5, 8], 7, 'A vee, turned over, with its tip at (2, 3).'),
  L('First wave', 'y = ', 'sin(x)', [-6.28, -4.71, -1.57, 0, 1.57, 4.71, 6.28], 4, 'It crosses zero at every multiple of π. Try sin x.'),
  L('Tall wave', 'y = a sin(b x)', '3sin(2x)', [-3.93, -2.36, -0.785, 0.785, 2.36, 3.93], 5, 'Peaks at 3. How many waves fit where one used to?', { p: { a: [1, 0, 4], b: [1, 0.25, 4] } }),
  L('Shifted', 'y = ', '2cos(x)+1', [-6.28, -3.14, 0, 3.14, 6.28], 7, 'It is at its highest at zero. Which wave starts at the top?'),
  L('Growing', 'y = ', '2^x', [-4, -1, 0, 1, 2], 3, 'It doubles with every step.'),
  L('Half-life', 'y = ', '4*2^-x', [0, 1, 2, 3, 6], 6, 'It starts at 4 and halves with every step.'),
  L('Slow climber', 'y = ', 'log2(x)', [0.125, 1, 2, 4, 8], 6, 'The opposite of doubling.'),
  L('Between the walls', 'y = ', '1/x', [-4, -1, -0.5, 0.5, 1, 4], 3, 'Large x, tiny y. Tiny x, large y. Multiply them and you always get 1.', { bad: [[2, 2], [-2, -2]] }),
  L('Cubic slide', 'y = ', 'x^3/4-2x', [-3.2, -2, -1, 0, 1, 2, 3.2], 8, 'It crosses zero three times. Try x³/4 minus something.'),
  L('Fading', 'y = ', '4sin(2x)e^(-x/4)', [0.785, 2.356, 3.927, 5.498, 7.069], 15, 'A quick wave that dies away. Multiply by e^(−x/4).'),
  L('Wave on a slope', 'y = ', 'x/2+sin(3x)', [-6.81, -3.67, -0.524, 0.524, 2.618, 4.71], 10, 'Add a straight line and a wave.'),
  L('Round trip', '', 'x^2+y^2=9', [], 9, 'All the notes are 3 away from the middle. An equation with x and y will do it.', { pts: [[3, 0], [0, 3], [-3, 0], [0, -3], [2.12, 2.12], [-2.12, -2.12]] }),
  L('Four petals', '', 'r=4cos(2theta)', [], 13, 'Turn, and let the distance swing: r = ? cos(? θ)', { pts: [[4, 0], [0, 4], [-4, 0], [0, -4]], bad: [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]] }),
  L('Ribbon', '', '(6sin(t),3sin(2t))', [], 17, 'One swing across for every two swings up and down: (? sin t, ? sin 2t)', { pts: [[4.243, 3], [-4.243, -3], [4.243, -3], [-4.243, 3], [0, 0], [6, 0]] }),
].map((l, i) => ({ ...l, par: Math.max(l.par, l.sol.replace(/\s/g, '').length), id: i + 1 })) as Level[]

/** Ear training: families of shapes that are easier or harder to tell apart. */
export const EARS: { lv: number; f: string[] }[] = [
  { lv: 1, f: ['x/2', '-x/2', 'x^2/5-3', '3-x^2/5', '0'] }, { lv: 1, f: ['3sin(x)', 'x/2', '-x/2', 'x^2/5-3', '3sin(3x)'] }, { lv: 1, f: ['2', '-3', 'x/2', 'floor(x)/2', '3sin(2x)'] },
  { lv: 2, f: ['3sin(x)', '3sin(2x)', '3sin(4x)', '1.2sin(x)', '3cos(x)'] }, { lv: 2, f: ['|x|-3', 'x^2/5-3', '3-|x|', '3-x^2/5', 'x/2'] }, { lv: 2, f: ['floor(x)/2', '-floor(x)/2', 'x/2', '3sin(x)', 'saw(x)*3'] }, { lv: 2, f: ['2^x/8-3', '3-2^x/8', 'x/2', '2^(-x)/8-3', 'x^2/5-3'] },
  { lv: 3, f: ['3sin(x)', '3sin(x)e^(-x^2/12)', 'x/4+1.5sin(2x)', '-x/4+1.5sin(2x)', '3sin(x)cos(4x)'] }, { lv: 3, f: ['square(x)*2.5', 'saw(x)*2.5', 'tri(x)*2.5', '2.5sin(x)', '-saw(x)*2.5'] }, { lv: 3, f: ['tan(x/2)', '4/x', '-4/x', 'x^3/50', '4atan(x)/1.6'] }, { lv: 3, f: ['sqrt(x+8)-2', 'ln(x+8.01)', '4atan(x)/1.6', 'x/2', 'x^3/120'] },
  { lv: 4, f: ['3sin(x^2/5)', '3sin(x)', '3sin(2x)', '3sin(20/(|x|+1))', '3sin(x)sin(x/4)'] }, { lv: 4, f: ['2sin(x)+sin(2x)', '2sin(x)+sin(3x)', '2sin(x)-sin(2x)', '3sin(x)', '2sin(x)+sin(5x)'] }, { lv: 4, f: ['x^3/40-x', '-x^3/40+x', 'x^4/200-x^2/5+1', 'x^2/5-3', 'x/2'] }, { lv: 4, f: ['3cos(x)', '3sin(x)', '-3cos(x)', '-3sin(x)', '3|sin(x)|'] },
]
/** Tune it: hidden formulas with sliders to set by ear. */
export const TUNES: { f: string; lv: number; r: Record<string, [number, number, number]> }[] = [
  { lv: 1, f: 'm x', r: { m: [-1.5, 1.5, 0.25] } }, { lv: 1, f: 'a sin(x)', r: { a: [0, 4, 0.5] } }, { lv: 1, f: 'x/3 + d', r: { d: [-3, 3, 0.5] } }, { lv: 1, f: '3sin(b x)', r: { b: [0.5, 4, 0.5] } },
  { lv: 2, f: 'a sin(b x)', r: { a: [1, 4, 0.5], b: [0.5, 4, 0.5] } }, { lv: 2, f: 'a x^2 + d', r: { a: [-0.3, 0.3, 0.05], d: [-3, 3, 0.5] } }, { lv: 2, f: 'm x + sin(b x)', r: { m: [-0.5, 0.5, 0.1], b: [1, 6, 0.5] } }, { lv: 2, f: '3sin(x + c)', r: { c: [-3, 3, 0.5] } },
  { lv: 3, f: 'a sin(b x) + d', r: { a: [0.5, 3, 0.5], b: [0.5, 4, 0.5], d: [-1.5, 1.5, 0.5] } }, { lv: 3, f: 'a sin(b x)e^(-x^2/c)', r: { a: [1, 4, 0.5], b: [1, 5, 0.5], c: [5, 60, 5] } }, { lv: 3, f: 'a sin(x) + b sin(3x)', r: { a: [0, 3, 0.5], b: [0, 1.5, 0.25] } },
]
/** Mix it: waves to rebuild from their first eight harmonics. */
export const MIXES: { t: string; h: number[]; say: string }[] = [
  { t: 'Pure', h: [1], say: 'One harmonic alone. A flute gets close to this.' }, { t: 'Octave', h: [1, 1], say: 'A note and its octave, equally strong.' }, { t: 'Hollow', h: [1, 0, 0.35, 0, 0.2, 0, 0.15], say: 'Only odd harmonics. A clarinet has this hollow sound in its low notes.' }, { t: 'Buzzy', h: [1, 0.5, 0.35, 0.25, 0.2, 0.15, 0.15, 0.1], say: 'Every harmonic, each weaker than the last. Violins and brass start from something like this.' },
  { t: 'Church', h: [1, 0.8, 0, 0.6, 0, 0, 0, 0.5], say: 'Octaves stacked on octaves, like the pipes of an organ.' }, { t: 'Missing root', h: [0, 0.8, 0.8, 0.8, 0.5], say: 'The first harmonic is gone, yet you still hear its pitch. Small speakers rely on this trick of the ear.' }, { t: 'Nasal', h: [0.2, 0.3, 1, 0.8, 0.3, 0.1], say: 'Strong in the middle. That sounds like a voice through the nose.' }, { t: 'Glass', h: [1, 0, 0, 0.35, 0, 0, 0.3, 0], say: 'A strong root with a few thin, high partials.' },
]
