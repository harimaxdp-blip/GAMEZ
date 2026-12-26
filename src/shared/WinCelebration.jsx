import { useEffect } from 'react';
import { audio } from './audio.js';
import './WinCelebration.css';

export default function WinCelebration() {
  useEffect(() => {
    const t = setTimeout(() => audio.winDrums(), 150);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="win-fx" aria-hidden="true">
      {Array.from({ length: 80 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: `hsl(${i * 47} 95% 60%)`, animationDelay: `${(i % 16) * 0.12}s` }} />
      ))}
    </div>
  );
}
