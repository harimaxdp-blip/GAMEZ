// Online party-room games: logic lives in each game's own folder,
// this file only collects them for party.js / Match.jsx.
import { crocPartyGame } from '../games/croc/partyLogic.js';
import { xoxGame } from '../games/xox/logic.js';
import { fourGame } from '../games/four/logic.js';
import { memoryGame } from '../games/memory/logic.js';
export const GAMES = { croc: crocPartyGame, xox: xoxGame, four: fourGame, memory: memoryGame };
export const PARTY_GAME_IDS = Object.keys(GAMES);
