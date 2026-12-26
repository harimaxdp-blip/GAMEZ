// Card symbols are lucide-react icon NAMES (strings), not emoji. The
// platform renderer (Match.jsx) maps each name to the lucide component of
// the same name and renders <Icon />; matching compares the strings.
export const MEMORY_SYMBOLS = ['Dog', 'Cat', 'Squirrel', 'Rabbit', 'Bird', 'Fish', 'Turtle', 'Bug'];
const pick = (n, k) => [...Array(n).keys()].sort(() => Math.random() - 0.5).slice(0, k);
export const memoryGame = {
  name: 'Memory Match', max: 6, kind: 'memory',
  init: (n) => ({ cards: pick(16, 16).map((i) => MEMORY_SYMBOLS[i % 8]), open: [], done: [], scores: Array(n).fill(0), turn: 0, winner: null }),
  move: (s, i) => {
    const open = s.open.length === 2 ? [] : s.open;
    if (s.done.includes(i) || open.includes(i)) return null;
    if (!open.length) return { ...s, open: [i] };
    const hit = s.cards[open[0]] === s.cards[i];
    const done = hit ? [...s.done, open[0], i] : s.done, scores = s.scores.map((v, k) => (hit && k === s.turn ? v + 1 : v));
    const best = Math.max(...scores);
    return { ...s, done, scores, open: hit ? [] : [open[0], i], turn: hit ? s.turn : (s.turn + 1) % scores.length,
      winner: done.length < 16 ? null : scores.filter((v) => v === best).length > 1 ? -1 : scores.indexOf(best) };
  },
};
