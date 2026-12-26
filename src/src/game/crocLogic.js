// Pure game rules for Snap Bite (crocodile teeth). No React, no Firebase,
// no Three.js — so the same rules run locally, online, and in tests.
//
// State shape (JSON-safe, safe to store in Firestore):
// {
//   players: [{ uid, name, lives }],  // uid null in local pass-and-play
//   teeth, bites,                      // total teeth, fault teeth per round
//   turn,                              // index into players
//   pressed: [toothIndex...],          // safe teeth pressed this round
//   traps: [toothIndex...],            // hidden fault teeth this round
//   round,                             // 1-based, increments after every bite
//   deadline,                          // ms epoch for the turn timer
//   winner: null | playerIndex,
//   evt: { id, type: 'start'|'safe'|'bite', tooth, player,
//          eliminated: bool, winner: null|playerIndex }
// }

export const TURN_MS = 15000;

const rand = (n, rng) => Math.floor(rng() * n);

/** Pick `n` distinct fault teeth. Always leaves at least one safe tooth. */
export function pickTraps(total, n, rng = Math.random) {
  const count = Math.max(1, Math.min(n, total - 1));
  const pool = [...Array(total).keys()];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rand(i + 1, rng);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/** Next player index (after `from`) who still has lives. */
export function nextAlive(players, from) {
  for (let k = 1; k <= players.length; k++) {
    const j = (from + k) % players.length;
    if (players[j].lives > 0) return j;
  }
  return from;
}

export const aliveCount = (players) => players.filter((p) => p.lives > 0).length;

/**
 * Start a game. `roster` = [{ uid?, name }], 2-6 players.
 * lives default 2: first bite loses a life, second bite eliminates.
 */
export function newGame(roster, { teeth = 16, lives = 2, bites = 1 } = {}, rng = Math.random) {
  const players = roster.slice(0, 6).map((p) => ({
    uid: p.uid || null,
    name: p.name || 'Player',
    lives,
  }));
  return {
    players,
    teeth,
    bites,
    turn: 0,
    pressed: [],
    traps: pickTraps(teeth, bites, rng),
    round: 1,
    deadline: Date.now() + TURN_MS,
    winner: null,
    evt: { id: `${Date.now()}-${rand(1e9, rng)}`, type: 'start', tooth: -1, player: 0, eliminated: false, winner: null },
  };
}

/**
 * Press tooth `i`. Returns a NEW state, or null if the press is illegal
 * (game over, tooth already pressed, fewer than 2 players alive).
 *
 * Bite flow: the bitten player loses 1 life. If that was their last life
 * they are eliminated (evt.eliminated) and the REMAINING players keep
 * playing with a fresh set of fault teeth. evt.winner is set only when
 * exactly one player is left alive.
 */
export function pressTooth(state, i, rng = Math.random) {
  if (!state || state.winner !== null) return null;
  if (i < 0 || i >= state.teeth || state.pressed.includes(i)) return null;
  if (aliveCount(state.players) < 2) return null;

  const player = state.turn;
  const bitten = state.traps.includes(i);
  const players = state.players.map((p, k) =>
    bitten && k === player ? { ...p, lives: Math.max(0, p.lives - 1) } : p
  );
  const eliminated = bitten && players[player].lives === 0;
  const alive = aliveCount(players);
  const winner = alive === 1 ? players.findIndex((p) => p.lives > 0) : null;

  return {
    ...state,
    players,
    // After a bite the round resets: pressed teeth come back up and a new
    // fault tooth is hidden. Turn passes to the next living player
    // (eliminated players are skipped forever).
    turn: winner !== null ? winner : nextAlive(players, player),
    pressed: bitten ? [] : [...state.pressed, i],
    traps: bitten ? pickTraps(state.teeth, state.bites, rng) : state.traps,
    round: bitten ? state.round + 1 : state.round,
    deadline: Date.now() + TURN_MS,
    winner,
    evt: {
      id: `${Date.now()}-${rand(1e9, rng)}`,
      type: bitten ? 'bite' : 'safe',
      tooth: i,
      player,
      eliminated,
      winner,
    },
  };
}
