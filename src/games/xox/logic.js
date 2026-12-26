import { gridGame } from '../../shared/gridGame.js';
export const xoxGame = { name: 'XOXO', kind: 'grid', ...gridGame(3, 3, 3) };
