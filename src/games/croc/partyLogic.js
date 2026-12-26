const pick = (n, k) => [...Array(n).keys()].sort(() => Math.random() - 0.5).slice(0, k);
export const crocPartyGame = {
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
};
