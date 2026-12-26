// Every tooth gets one turn as the trap before any repeats.
export function nextTrap(teeth, used) {
  const last = used[used.length - 1];
  const fresh = used.length >= teeth ? [] : used;
  const pool = [...Array(teeth).keys()].filter((i) => !fresh.includes(i) && i !== last);
  const trap = pool[Math.floor(Math.random() * pool.length)];
  return { trap, used: [...fresh, trap] };
}

export const croc = {
    name: 'Snap Bite 3D', max: 6, kind: 'croc',
    init: (n, teeth = 16) => ({ teeth, lives: Array(n).fill(2), pressed: [], ...nextTrap(teeth, []), turn: 0, winner: null, evt: null }),
    move: (s, i) => {
      if (s.pressed.includes(i)) return null;
      const bite = i === s.trap, lives = s.lives.map((l, k) => (bite && k === s.turn ? l - 1 : l));
      let turn = s.turn;
      do turn = (turn + 1) % lives.length; while (!lives[turn]);
      return { teeth: s.teeth, lives, turn, pressed: bite ? [] : [...s.pressed, i], ...(bite ? nextTrap(s.teeth, s.used || [s.trap]) : { trap: s.trap, used: s.used || [s.trap] }),
        winner: lives.filter(Boolean).length === 1 ? lives.findIndex(Boolean) : null, evt: { id: Math.random(), bite, tooth: i } };
    },
  };
