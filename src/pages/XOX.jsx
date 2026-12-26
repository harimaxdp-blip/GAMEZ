import { useState } from 'react';
const LINES = ['012', '345', '678', '036', '147', '258', '048', '246'];
export default function XOX({ onHome }) {
  const [b, setB] = useState(Array(9).fill(''));
  const turn = b.filter(Boolean).length % 2 ? 'O' : 'X';
  const win = LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]);
  return (
    <div className="page center">
      <h2>{win ? `${b[win[0]]} wins!` : b.every(Boolean) ? 'Draw!' : `${turn} turn`}</h2>
      <div className="board">
        {b.map((v, i) => <button key={i} aria-label={`Cell ${i + 1}`} className={win?.includes(String(i)) ? 'won' : ''} onClick={() => !v && !win && setB(b.map((c, k) => (k === i ? turn : c)))}>{v}</button>)}
      </div>
      <div><button onClick={() => setB(Array(9).fill(''))}>New game</button> <button onClick={onHome}>Home</button></div>
    </div>
  );
}
