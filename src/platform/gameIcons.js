// Explicit Lucide icon map for registry `icon` names. (A namespace import
// of lucide-react would defeat tree-shaking and bloat the main chunk.)
import {
  Grab, Layers, Hand, TrainFront, Anchor, Calculator, Droplets, X,
  CircleDot, Brain, Footprints, Club, Dices, Gamepad2,
} from 'lucide-react';

export const GAME_ICONS = {
  Grab, Layers, Hand, TrainFront, Anchor, Calculator, Droplets, X,
  CircleDot, Brain, Footprints, Club, Dices,
};
export const gameIcon = (game) => GAME_ICONS[game?.icon] || Gamepad2;
