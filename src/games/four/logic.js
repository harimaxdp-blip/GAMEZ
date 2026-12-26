import { gridGame } from '../../shared/gridGame.js';
export const fourGame = { name: 'Connect Four', kind: 'grid', ...gridGame(7, 6, 4, true) };
