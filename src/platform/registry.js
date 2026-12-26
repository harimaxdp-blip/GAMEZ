// ============================================================
// GAMEZ game registry — ONE place to add a new game.
// 1) Create src/games/<id>/YourGame.jsx (+ .css)
// 2) Add one entry below (bg image in public/images/games/)
// 3) Wire its component in src/App.jsx ARENA_GAMES / LOCAL_GAMES
// mode: 'online' = real Firestore party gameplay (host + join + sync)
//       'bot'    = bot / same-device gameplay; host lobby + invite link
//                  are real, online gameplay sync is NOT built yet
//       'local'  = same-device only; host lobby + invite link are real
// ============================================================
export const GAME_REGISTRY = [
  { id:'croc',   name:'Snap Bite 3D',  icon:'Grab',        info:'Sharp teeth, fake-out bite', players:'2–6', max:6, mode:'online', badge:'HOT', color:'#2fd46b', bg:'images/games/croc-bg.jpg' },
  { id:'uno',    name:'UNO Arena',     icon:'Layers',      info:'Colour cards • you + 3 bots',               players:'2–4', max:4, mode:'bot',    badge:'NEW', color:'#ff3b4e', bg:'images/games/uno-bg.jpg' },
  { id:'rps',    name:'RPS Arena',     icon:'Hand',        info:'Stone • Paper • Scissors duel',             players:'2',   max:2, mode:'bot',    color:'#ffc414', bg:'images/games/rps-bg.jpg' },
  { id:'runner', name:'Metro Runner',  icon:'TrainFront',  info:'Endless city runner • coins',               players:'1',   max:4, mode:'local',  color:'#ff8a1f', bg:'images/games/runner-bg.jpg' },
  { id:'tug',    name:'Tug of War',    icon:'Anchor',      info:'Blue vs Red • tap fast!',                   players:'2',   max:2, mode:'bot',    color:'#2fb9ff', bg:'images/games/tug-bg.jpg' },
  { id:'math',   name:'Math Duel',     icon:'Calculator',  info:'Fastest correct answer wins',               players:'2',   max:2, mode:'bot',    color:'#b15cff', bg:'images/games/math-bg.jpg' },
  { id:'water',  name:'Water Fill',    icon:'Droplets',    info:'Fill to the brim — don’t overflow!',        players:'2',   max:2, mode:'bot',    color:'#35e0ff', bg:'images/games/water-bg.jpg' },
  { id:'xox',    name:'XOXO',          icon:'X',           info:'2 player duel',                        players:'2',   max:2, mode:'online', color:'#b15cff', bg:'images/games/xox-bg.jpg' },
  { id:'four',   name:'Connect Four',  icon:'CircleDot',   info:'2 player duel',                        players:'2',   max:2, mode:'online', color:'#ff4fd8', bg:'images/games/four-bg.jpg' },
  { id:'memory', name:'Memory Match',  icon:'Brain',       info:'2–6 player memory duel',                      players:'2–6', max:6, mode:'online', color:'#35e0ff', bg:'images/games/memory-bg.jpg' },
  { id:'dino',   name:'Dino Run',      icon:'Footprints',  info:'Jump & duck • 1–2 players',                 players:'1–2', max:2, mode:'local',  color:'#2fd46b', bg:'images/games/dino-bg.jpg' },
  { id:'cards',  name:'Colour Cards',  icon:'Club',        info:'Local cards • 2–4 players',                 players:'2–4', max:4, mode:'local',  color:'#ffc414', bg:'images/games/cards-bg.jpg' },
  { id:'minis',  name:'Mini Games',    icon:'Dices',       info:'Reaction, Snake, Mole & more',              players:'1–2', max:2, mode:'local',  badge:'10+', color:'#2fb9ff', bg:'images/games/minis-bg.jpg' },
];
export const gameById = (id) => GAME_REGISTRY.find((g) => g.id === id);
export const modeLabel = (g) => g.mode === 'online' ? 'Online Multiplayer' : g.mode === 'bot' ? 'Bot / same-device' : 'Same-device';
// Sublabel shown under the single "Local Multiplayer" option everywhere.
export const localSublabel = (g) => g.mode === 'bot' ? 'vs bot / same-device' : 'same-device';
