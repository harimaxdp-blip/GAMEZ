const pick = (n, k) => [...Array(n).keys()].sort(() => Math.random() - 0.5).slice(0, k);
const lines = (w, h, len) => [...Array(w * h).keys()].flatMap((i) => [[1, 0], [0, 1], [1, 1], [-1, 1]].map(([dx, dy]) =>
  [...Array(len)].map((_, k) => { const x = (i % w) + dx * k, y = Math.floor(i / w) + dy * k; return x >= 0 && x < w && y < h ? y * w + x : -1; })).filter((l) => !l.includes(-1)));
const grid = (w, h, len, drop) => {
  const L = lines(w, h, len);
  return {
    max: 2, w,
    init: () => ({ board: Array(w * h).fill(0), turn: 0, winner: null }),
    move: (s, i) => {
      if (drop) i = [...Array(h).keys()].reverse().map((y) => y * w + (i % w)).find((k) => !s.board[k]);
      if (i === undefined || s.board[i]) return null;
      const board = s.board.map((v, k) => (k === i ? s.turn + 1 : v));
      const won = L.some((l) => l.every((k) => board[k] === s.turn + 1));
      return { board, turn: 1 - s.turn, winner: won ? s.turn : board.every(Boolean) ? -1 : null };
    },
  };
};
const memory = {
  name: 'Memory Match', max: 6, kind: 'memory',
  init: (n) => ({ cards: pick(16, 16).map((i) => '🐶🐱🦊🐼🐸🦁🐵🐙'.match(/./gu)[i % 8]), open: [], done: [], scores: Array(n).fill(0), turn: 0, winner: null }),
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
const rps = {
  name: 'Rock Paper Scissors', max: 2, kind: 'rps',
  init: () => ({ picks: [], turn: 0, winner: null }),
  move: (s, i) => {
    const picks = [...s.picks, i];
    const d = (picks[0] - picks[1] + 3) % 3;
    return picks.length < 2 ? { picks, turn: 1, winner: null } : { picks, turn: 1, winner: d === 0 ? -1 : d === 1 ? 0 : 1 };
  },
};
export const GAMES = {
  croc: {
    name: 'Snap Bite 3D', max: 6, kind: 'croc',
    init: (n, teeth = 16) => ({ teeth, lives: Array(n).fill(2), pressed: [], trap: pick(teeth, 1)[0], turn: 0, winner: null, evt: null }),
    move: (s, i) => {
      if (s.pressed.includes(i)) return null;
      const bite = i === s.trap, lives = s.lives.map((l, k) => (bite && k === s.turn ? l - 1 : l));
      let turn = s.turn;
      do turn = (turn + 1) % lives.length; while (!lives[turn]);
      return { teeth: s.teeth, lives, turn, pressed: bite ? [] : [...s.pressed, i], trap: bite ? pick(s.teeth, 1)[0] : s.trap,
        winner: lives.filter(Boolean).length === 1 ? lives.findIndex(Boolean) : null, evt: { id: Math.random(), bite, tooth: i } };
    },
  },
  xox: { name: 'XOXO', kind: 'grid', ...grid(3, 3, 3) },
  four: { name: 'Connect Four', kind: 'grid', ...grid(7, 6, 4, true) },
  memory, rps,
};
