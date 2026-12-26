import { useRef, useState } from 'react';

export const toothPos = (i, n) => {
  const a = ((-35 + (i * 250) / (n - 1)) * Math.PI) / 180;
  return [300 + 155 * Math.cos(a), 455 + 92 * Math.sin(a)];
};
const G = '#6cc33f', D = '#3b8a28';

export default function Frog({ total, pressed, shut, bitten, onPress, locked }) {
  const svg = useRef(null);
  const [look, setLook] = useState([300, 450]);
  const [hover, setHover] = useState(-1);
  const locate = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    let best = -1, min = 48;
    for (let i = 0; i < total; i++) {
      const [x, y] = toothPos(i, total), d = Math.hypot(p.x - x, p.y - 8 - y);
      if (d < min && !pressed.includes(i)) { min = d; best = i; }
    }
    return [p, locked ? -1 : best];
  };
  const track = (e) => { const [p, i] = locate(e); setLook([p.x, p.y]); setHover(i); };

  return (
    <svg ref={svg} viewBox="0 0 600 620" className="h-full w-full touch-none" style={{ cursor: hover >= 0 ? 'pointer' : 'default' }}
      onPointerMove={track} onPointerDown={track} onPointerLeave={() => setHover(-1)}
      onPointerUp={(e) => { const [, i] = locate(e); if (i >= 0) onPress(i); }}>
      <ellipse cx="300" cy="545" rx="285" ry="70" fill="#459a36" stroke="#2c6e28" strokeWidth="6" />
      {[90, 510].map((x) => <g key={x} fill={G} stroke={D} strokeWidth="4"><ellipse cx={x} cy="495" rx="45" ry="60" />{[-28, 0, 28].map((d) => <circle key={d} cx={x + d} cy="555" r="15" />)}</g>)}
      <rect x="145" y="295" width="310" height="80" rx="30" fill={G} stroke={D} strokeWidth="5" />
      <g className="move" style={{ transformOrigin: '300px 340px', transform: `scaleY(${shut ? -0.92 : 1})`, pointerEvents: 'none' }}>
        <path d="M125 340V225C125 25 475 25 475 225V340Z" fill={G} stroke={D} strokeWidth="6" />
        <g opacity={shut ? 0 : 1}>
          <path d="M157 320V228C157 68 443 68 443 228V320Z" fill="#a82f45" />
          <ellipse cx="300" cy="260" rx="80" ry="55" fill="#5a1224" />
          {[...Array(9)].map((_, i) => { const a = Math.PI * (1 + i / 8); return <path key={i} d="M-14 0H14L0 30Z" fill="#fffdf2" stroke="#fffdf2" strokeWidth="6" strokeLinejoin="round" transform={`translate(${300 + 128 * Math.cos(a)} ${225 + 135 * Math.sin(a)}) rotate(${(a * 180) / Math.PI - 270})`} />; })}
        </g>
      </g>
      <ellipse cx="300" cy="470" rx="205" ry="128" fill={D} />
      <ellipse cx="300" cy="455" rx="205" ry="128" fill={G} stroke={D} strokeWidth="5" />
      <ellipse cx="300" cy="450" rx="178" ry="108" fill="#ee6f86" />
      <ellipse cx="300" cy="440" rx="100" ry="64" fill="#ff9fae" />
      <path d="M300 395v70" stroke="#e57d92" strokeWidth="5" strokeLinecap="round" />
      {[...Array(total).keys()].sort((a, b) => toothPos(a, total)[1] - toothPos(b, total)[1]).map((i) => {
        const [x, y] = toothPos(i, total), down = pressed.includes(i), w = total > 13 ? 30 : 38;
        return (
          <g key={i} role="button" tabIndex={down || locked ? -1 : 0} aria-label={`Tooth ${i + 1}`} className="move outline-none"
            onFocus={() => setHover(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPress(i); } }}
            style={{ transform: `translate(${x}px, ${y + (down ? 16 : hover === i ? -7 : 0)}px)` }}>
            <rect x={-w / 2} y="-26" width={w} height={down ? 28 : 48} rx="13" fill={down ? '#b9b3ad' : '#fffdf4'} stroke={hover === i ? '#ffc400' : '#c9bfae'} strokeWidth={hover === i ? 6 : 3} />
          </g>
        );
      })}
      <g className="move" style={{ transform: `translateY(${shut ? 270 : 0}px)`, pointerEvents: 'none' }}>
        {[190, 410].map((x, k) => {
          const dx = look[0] - x, dy = look[1] - 90, len = Math.hypot(dx, dy) || 1, r = hover >= 0 ? 56 : 52;
          return (
            <g key={x}>
              <circle cx={x} cy="90" r="68" fill={G} stroke={D} strokeWidth="5" />
              <circle cx={x} cy="90" r={r} fill={bitten ? '#ffe14a' : '#fff'} />
              <circle cx={x + (dx / len) * 18} cy={90 + (dy / len) * 18} r={bitten ? 9 : 26} fill={bitten ? '#d4001a' : '#10301a'} />
              {!bitten && <circle cx={x + (dx / len) * 18 - 8} cy={82 + (dy / len) * 18} r="8" fill="#fff" />}
              {bitten && <path d={k ? `M${x - 60} 75L${x + 55} 30` : `M${x - 55} 30L${x + 60} 75`} stroke="#1d4d17" strokeWidth="20" strokeLinecap="round" />}
            </g>
          );
        })}
      </g>
      {bitten && [...Array(18)].map((_, i) => <circle key={i} className="spark" cx="300" cy="420" r="9" fill={i % 2 ? '#ffd83d' : '#ff6a2b'} style={{ '--x': `${Math.cos(i * 0.35) * 280}px`, '--y': `${Math.sin(i * 0.35) * 220}px` }} />)}
    </svg>
  );
}
