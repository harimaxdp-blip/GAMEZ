const Pad = ({ x, y, r }) => <g transform={`translate(${x} ${y}) scale(1 .38)`}><path d={`M0 0L${r} ${-r * 0.3}A${r} ${r} 0 1 0 ${r} ${r * 0.3}Z`} fill="#4fa83d" stroke="#2f7a2c" strokeWidth="6" /></g>;
const Lotus = ({ x, y }) => <g transform={`translate(${x} ${y})`}>{[-70, 70, -35, 35, 0].map((a) => <ellipse key={a} cy="-22" rx="11" ry="28" fill="#ff9ccb" stroke="#e0609c" strokeWidth="2" transform={`rotate(${a})`} />)}<circle cy="-8" r="9" fill="#ffd84a" /></g>;
const Reeds = ({ x, flip }) => <g transform={`translate(${x} 800) scale(${flip} 1)`} strokeLinecap="round">{[[0, 330], [35, 420], [75, 270]].map(([dx, h]) => <g key={dx}><path d={`M${dx} 0Q${dx - 15} ${-h / 2} ${dx + 8} ${-h}`} stroke="#3f7d2c" strokeWidth="8" fill="none" /><path d={`M${dx + 7} ${-h + 20}v55`} stroke="#8a4b22" strokeWidth="22" /></g>)}</g>;

export default function Scene() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <svg className="h-full w-full" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#bdeedb" /><stop offset=".45" stopColor="#6fc3b0" /><stop offset="1" stopColor="#1f6f86" /></linearGradient></defs>
        <rect width="800" height="800" fill="url(#sky)" />
        {[80, 260, 440].map((x) => <path key={x} d={`M${x} 0h70l180 420h-130Z`} fill="#fffbd0" opacity=".14" />)}
        {[0, 90, 170, 640, 720, 800].map((x, i) => <circle key={x} cx={x} cy={290 + (i % 3) * 18} r="85" fill={i % 2 ? '#3d8b45' : '#57a452'} />)}
        {[0, 800].map((x) => <circle key={x} cx={x} cy="0" r="150" fill="#2f7a39" />)}
        <Pad x="120" y="520" r="90" /><Pad x="690" y="470" r="75" /><Pad x="90" y="700" r="70" /><Pad x="700" y="660" r="100" />
        <Lotus x="140" y="515" /><Lotus x="665" y="465" />
        <Reeds x="30" flip={1} /><Reeds x="770" flip={-1} />
      </svg>
      {Array.from({ length: 14 }, (_, i) => <i key={i} className="fly" style={{ left: `${(i * 37) % 97}%`, top: `${20 + ((i * 53) % 70)}%`, animationDelay: `${-i * 0.7}s` }} />)}
    </div>
  );
}
