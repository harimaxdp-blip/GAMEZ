// Shared grid helper for turn-based board games.
const lines = (w, h, len) => [...Array(w * h).keys()].flatMap((i) => [[1, 0], [0, 1], [1, 1], [-1, 1]].map(([dx, dy]) =>
  [...Array(len)].map((_, k) => { const x = (i % w) + dx * k, y = Math.floor(i / w) + dy * k; return x >= 0 && x < w && y < h ? y * w + x : -1; })).filter((l) => !l.includes(-1)));
export const gridGame = (w, h, len, drop) => {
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
