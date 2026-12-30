import type { Piece } from '../engine'
import type { State } from '../state'
export type Step = { h: string; p: string; set?: Piece; go?: boolean; ask?: { q: string; o: string[]; a: number; why: string }; task?: { t: string; ok: (s: State) => boolean } }
export type Lesson = { id: string; t: string; sub: string; mins: number; steps: Step[] }
const T = 6.283185307, W1 = { x0: 0, x1: T, y0: -1.25, y1: 1.25 }
const v = (s: State, k: string) => s.P[k]?.v ?? NaN
export const LESSONS: Lesson[] = [
  { id: 'hear', t: 'Hear a graph', sub: 'Height is pitch', mins: 2, steps: [
    { h: 'Height becomes pitch', p: 'The needle moves left to right. Where the wire is high, the note is high. Look at the keys on the left: they show which note each height plays.', set: { f: '3sin(x)', inst: 'theremin', s: { scale: 'free', dur: 5 } }, go: true },
    { h: 'Play it by hand', p: 'Press anywhere on the wire and drag. You are the needle now.', task: { t: 'Drag along the wire', ok: () => (window as any).gp.player.st.scrub } },
    { h: 'Up or down?', p: 'Listen to this one before you decide.', set: { f: '-x/2', inst: 'violin', s: { scale: 'free', dur: 3 } }, go: true, ask: { q: 'The pitch is falling. What does that say about the graph?', o: ['Its slope is negative', 'It is below zero', 'It is a curve'], a: 0, why: 'Falling pitch means y goes down as x goes up. That is a negative slope, wherever the line sits.' } },
    { h: 'Silence means something', p: 'The square root has no value for negative x, so the instrument is silent there. A gap in the sound is a gap in the graph.', set: { f: 'sqrt(x+2)*1.5', inst: 'theremin', s: { scale: 'free', dur: 4 } }, go: true, ask: { q: 'Where does this graph begin?', o: ['x = 0', 'x = −2', 'x = 2'], a: 1, why: 'The number under the root is x + 2. It reaches zero at x = −2.' } },
  ] },
  { id: 'slope', t: 'Slope you can hear', sub: 'Steep is fast', mins: 3, steps: [
    { h: 'Gentle and steep', p: 'Move m and listen. A steep line sweeps through the notes quickly. A flat one stays put.', set: { f: 'm x', p: { m: [0.4, -2, 2] }, inst: 'violin', s: { scale: 'free', dur: 3 } }, go: true, task: { t: 'Set m to a negative slope', ok: (s) => v(s, 'm') < -0.2 } },
    { h: 'The slope can change', p: 'On a parabola the pitch falls quickly, slows, stops for a moment, then rises. At the bottom the slope is zero.', set: { f: 'x^2/4 - 3', inst: 'theremin', s: { scale: 'free', dur: 5, marks: true } }, go: true, ask: { q: 'You hear a low knock at one place. What is there?', o: ['The lowest point', 'A zero', 'The end'], a: 0, why: 'With marks on, a low knock means a minimum, a high chime means a maximum, and a tick means the graph crosses zero.' } },
    { h: 'The slope is a graph too', p: "The second wire is the slope of the first. When the first one turns around, the second crosses zero.", set: { f: ['f(x) = 3sin(x)', "y = f'(x)"], inst: ['violin', 'flute'], s: { scale: 'free', dur: 7 } }, go: true, ask: { q: 'The slope of sin(x) is…', o: ['−sin(x)', 'cos(x)', 'x'], a: 1, why: 'The derivative of sin(x) is cos(x). Here both are three times as tall.' } },
  ] },
  { id: 'moves', t: 'Stretch and shift', sub: 'a · f(b(x + c)) + d', mins: 4, steps: [
    { h: 'a makes it taller', p: 'A taller wave travels through more notes. Make a large, then small, then negative.', set: { f: 'a sin(x)', p: { a: [1, -4, 4] }, inst: 'harp', s: { dur: 5, steps: 32 } }, go: true, task: { t: 'Turn the wave upside down', ok: (s) => v(s, 'a') < -0.5 } },
    { h: 'b makes it quicker', p: 'A larger b fits more waves into the same space, so you hear more ups and downs.', set: { f: '3sin(b x)', p: { b: [1, 0.25, 5] }, inst: 'harp', s: { dur: 5, steps: 32 } }, go: true, task: { t: 'Set b to 3 or more', ok: (s) => v(s, 'b') >= 3 } },
    { h: 'c slides it sideways', p: 'The tune is the same. It only starts at a different place.', set: { f: '3sin(x + c)', p: { c: [0, -3.14, 3.14] }, inst: 'harp', s: { dur: 5, steps: 32 } }, go: true, ask: { q: 'You raise c. Which way does the graph move?', o: ['Left', 'Right', 'Up'], a: 0, why: 'With +c inside, everything happens c sooner. Sooner is to the left.' } },
    { h: 'd lifts everything', p: 'Adding a number outside moves every note up by the same amount. Musicians call it transposing.', set: { f: 'sin(2x) + d', p: { d: [0, -3, 3] }, inst: 'harp', s: { dur: 5, steps: 32 } }, go: true, task: { t: 'Lift the tune by 2 or more', ok: (s) => v(s, 'd') >= 2 } },
  ] },
  { id: 'octave', t: 'Why pianos are logarithms', sub: 'Doubling, not adding', mins: 3, steps: [
    { h: 'Pitch doubles', p: 'Going up one octave doubles the frequency. A is 220 waves a second, then 440, then 880. Equal steps on the keyboard are equal multiplications.', set: { f: '2^x', w: { x0: 0, x1: 5 }, inst: 'violin', s: { scale: 'free', dur: 5 } }, go: true },
    { h: 'Which one is steady?', p: 'If a graph shows frequency, a steady musical scale is a curve that keeps doubling.', ask: { q: 'A note is 110 Hz. What is it three octaves higher?', o: ['330 Hz', '440 Hz', '880 Hz'], a: 2, why: 'Double three times: 220, 440, 880. That is 110 × 2³.' } },
    { h: 'The logarithm undoes it', p: 'The logarithm turns multiplying back into adding. Your ear does much the same: it hears ratios as distances.', set: { f: 'log2(x)', w: { x0: 0.06, x1: 16 }, inst: 'violin', s: { scale: 'free', dur: 5 } }, go: true, ask: { q: 'log₂(8) is…', o: ['2', '3', '4'], a: 1, why: '2³ = 8, so log₂(8) = 3. Three octaves.' } },
  ] },
  { id: 'tone', t: 'What makes a tone', sub: 'The shape of the wave', mins: 4, steps: [
    { h: 'Now the graph is the wave', p: 'We have switched to Tone. One trip along this wire is repeated 110 times a second. A smooth sine gives a pure, plain note.', set: { f: 'sin(x)', w: W1, s: { mode: 'tone' } }, go: true },
    { h: 'Corners buzz', p: 'The same note, the same height, but the shape has corners. Corners are made of fast wiggles, and your ear hears those as brightness.', set: { f: 'square(x)', w: W1, s: { mode: 'tone' } }, go: true, ask: { q: 'What changed when the sine became a square?', o: ['The pitch', 'The timbre', 'The rhythm'], a: 1, why: 'The wave repeats just as often, so the pitch is the same. The colour of the sound, its timbre, is different.' } },
    { h: 'Build a square from sines', p: 'Every repeating shape is a stack of sine waves. Raise n to add more of them and hear the corners arrive.', set: { f: 'sum(sin((2k-1)x)/(2k-1), k, 1, n)', w: { ...W1, y0: -1.1, y1: 1.1 }, p: { n: [1, 1, 20] }, s: { mode: 'tone' } }, go: true, task: { t: 'Raise n to 8 or more', ok: (s) => v(s, 'n') >= 8 } },
    { h: 'Joseph Fourier', p: 'He showed this in 1807, while studying heat. Today it is inside every music file, photo and phone call.', ask: { q: 'Which harmonics are inside a square wave?', o: ['All of them', 'Only the odd ones', 'Only the even ones'], a: 1, why: '1, 3, 5, 7… with strengths 1, 1/3, 1/5, 1/7.' } },
  ] },
  { id: 'chords', t: 'Ratios and harmony', sub: 'Why 2 : 3 sounds good', mins: 3, steps: [
    { h: 'Two ears, two waves', p: 'Here the left ear hears x and the right ear hears y. Two waves for every three: musicians call it a perfect fifth. Headphones make this better.', set: { f: '(sin(2t), sin(3t))', s: { mode: 'tone', dur: 8 } }, go: true },
    { h: 'Closer numbers, busier picture', p: 'Now 4 to 5, a major third. The curve crosses itself more before it closes.', set: { f: '(sin(4t), sin(5t))', s: { mode: 'tone', root: 33, dur: 8 } }, go: true },
    { h: 'A rough one', p: '15 to 16, two neighbouring piano keys. The waves almost never line up, and the sound is tense.', set: { f: '(sin(15t), sin(16t))', s: { mode: 'tone', root: 24, dur: 8 } }, go: true, ask: { q: 'An octave is the simplest ratio of all. Which is it?', o: ['1 : 2', '2 : 3', '3 : 4'], a: 0, why: 'One wave for every two. The notes blend so well that we give them the same name.' } },
  ] },
  { id: 'beats', t: 'Beats', sub: 'How to tune a guitar', mins: 2, steps: [
    { h: 'Almost the same', p: '220 and 223 waves a second. They slide in and out of step, and the sound throbs.', set: { f: 'sin(2pi*220x)+sin(2pi*223x)', w: { x0: 0, x1: 0.4, y0: -2.3, y1: 2.3 }, s: { mode: 'wave', dur: 4, rate: 1 } }, go: true, ask: { q: 'How many throbs each second?', o: ['3', '220', '443'], a: 0, why: 'You hear the difference: 223 − 220 = 3.' } },
    { h: 'Tune it', p: 'Slide f towards 220. The throbbing slows as you get close, and stops when the notes agree. That is how a guitarist tunes by ear.', set: { f: 'sin(2pi*220x)+sin(2pi*f x)', w: { x0: 0, x1: 0.4, y0: -2.3, y1: 2.3 }, p: { f: [226, 214, 228] }, s: { mode: 'wave', dur: 4, rate: 1 } }, go: true, task: { t: 'Get f within 0.5 of 220', ok: (s) => Math.abs(v(s, 'f') - 220) <= 0.5 } },
  ] },
  { id: 'string', t: 'Pluck a graph', sub: 'Strings and harmonics', mins: 3, steps: [
    { h: 'Your graph is a string', p: 'Hold a string in the shape of this graph and let go. The wire really follows the physics, slowed down so you can see it.', set: { f: '1 - |x|', w: { x0: -1, x1: 1, y0: -1.1, y1: 1.1 }, s: { mode: 'string', dur: 5 } }, go: true },
    { h: 'Near the bridge', p: 'Pull the same string close to its end and it twangs. Guitarists do this to sound brighter.', set: { f: '{x<0.08: x/0.08, (1-x)/0.92}', w: { x0: 0, x1: 1, y0: -1.1, y1: 1.1 }, s: { mode: 'string', dur: 5 } }, go: true, ask: { q: 'Why is it brighter?', o: ['It is louder', 'It has stronger high harmonics', 'It is a higher note'], a: 1, why: 'A sharp corner near the end needs many short waves to build, and those are the high harmonics.' } },
    { h: 'One harmonic alone', p: 'Two humps, one up and one down: the second harmonic. It rings an octave higher.', set: { f: 'sin(2x)', w: { x0: 0, x1: Math.PI, y0: -1.2, y1: 1.2 }, s: { mode: 'string', dur: 5 } }, go: true },
  ] },
  { id: 'polar', t: 'Round and round', sub: 'Polar graphs', mins: 3, steps: [
    { h: 'A compass, not a grid', p: 'In polar form you give an angle and a distance. Here the distance is always 3, so you get a circle.', set: { f: 'r = 3', inst: 'glass', s: { scale: 'free', dur: 5 } }, go: true },
    { h: 'Petals', p: 'Let the distance swing in and out as you turn. Try whole numbers for k.', set: { f: 'r = 4cos(k theta)', p: { k: [2, 1, 7] }, inst: 'marimba', s: { steps: 32, dur: 7 } }, go: true, ask: { q: 'cos(2θ) has 4 petals. How many has cos(3θ)?', o: ['3', '6', '9'], a: 0, why: 'For an odd k the petals are drawn twice in the same place, so you see k. For an even k you see 2k.' } },
    { h: 'Hear it as a tone', p: 'Send x to the left ear and y to the right. The round scope draws what you hear.', set: { f: 'r = 1 + cos(theta)', s: { mode: 'tone', dur: 6 } }, go: true },
  ] },
  { id: 'area', t: 'Adding up area', sub: 'Integrals', mins: 3, steps: [
    { h: 'A running total', p: 'The second wire adds up the area under the first as the needle moves. When the first is above zero, the total climbs.', set: { f: ['f(x) = 2cos(x)', 'y = int(f(t), t, 0, x)'], inst: ['harp', 'choir'], s: { scale: 'free', dur: 8 } }, go: true, ask: { q: 'The first graph goes below zero. The total…', o: ['Falls', 'Rises', 'Stops'], a: 0, why: 'Area below the axis counts as negative, so the total goes down.' } },
    { h: 'There and back', p: 'Take the slope of the total and you are back where you started. That is the fundamental theorem of calculus, and here the two wires lie on top of each other.', set: { f: ['f(x) = 2cos(x)', 'y = d/dx(int(f(t), t, 0, x))'], inst: ['harp', 'flute'], s: { scale: 'free', dur: 8 } }, go: true },
  ] },
  { id: 'chaos', t: 'The sound of chaos', sub: 'One rule, repeated', mins: 3, steps: [
    { h: 'It settles', p: 'Each note is made from the one before it by the same small rule. With r = 2.8 it calms down to a single note.', set: { f: 'p(n) = r p(n-1)(1-p(n-1)), p(0) = 0.2', w: { x0: 0, x1: 47, y0: -0.05, y1: 1.05 }, p: { r: [2.8, 2.5, 4] }, inst: 'marimba', s: { scale: 'free', dur: 7 } }, go: true, task: { t: 'Raise r until it swings between two notes (about 3.2)', ok: (s) => v(s, 'r') >= 3.1 && v(s, 'r') <= 3.44 } },
    { h: 'Two, four, chaos', p: 'Keep going. Near 3.5 there are four notes. Past about 3.57 the pattern never repeats.', task: { t: 'Find chaos: r above 3.7', ok: (s) => v(s, 'r') > 3.7 }, ask: { q: 'Is it random?', o: ['Yes, it is random', 'No, every note follows a fixed rule'], a: 1, why: 'There is no dice roll anywhere. It is fully determined, yet you cannot predict it for long. That is chaos.' } },
  ] },
  { id: 'surface', t: 'Into three dimensions', sub: 'z = f(x, y)', mins: 3, steps: [
    { h: 'A landscape', p: 'Now height depends on two numbers. The needle crosses the sheet in rows. Drag the background to look around.', set: { f: 'z = sin(x)cos(y)', inst: 'harp', s: { steps: 64, dur: 14 } }, go: true },
    { h: 'A saddle', p: 'Walk one way and it is a valley. Walk the other way and it is a hill.', set: { f: 'z = (x^2-y^2)/5', inst: 'violin', s: { scale: 'free', dur: 14 } }, go: true, ask: { q: 'The middle of a saddle is flat. Is it a peak?', o: ['Yes', 'No, it is a saddle point'], a: 1, why: 'The slope is zero there, yet it is a high point one way and a low point the other.' } },
    { h: 'Strike the drum', p: 'In String mode a surface becomes a drum skin. Its overtones do not line up in whole numbers, which is why drums thud instead of sing.', set: { f: 'z = 2e^(-((x-1)^2+(y+1)^2))', s: { mode: 'string', dur: 3, root: 40 } }, go: true },
  ] },
]
