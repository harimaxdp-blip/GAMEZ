import { useEffect, useRef } from "react";

const clamp = (v) => Math.max(-1, Math.min(1, v));

// iPhone needs this to be called from a button tap
export async function askTiltPermission() {
  try {
    await window.DeviceOrientationEvent?.requestPermission?.();
  } catch {
    /* tilt stays off; touch drag still works */
  }
}

export default function ControllerBg() {
  const ref = useRef(null);

  useEffect(() => {
    let tx = 0, ty = 0, x = 0, y = 0, base = null, frame;

    const onPointer = (e) => {
      tx = clamp((e.clientX / window.innerWidth) * 2 - 1);
      ty = clamp((e.clientY / window.innerHeight) * 2 - 1);
    };
    const onTilt = (e) => {
      if (e.gamma == null || e.beta == null) return;
      const angle = window.screen.orientation?.angle || 0;
      let h = e.gamma, v = e.beta;
      if (angle === 90) [h, v] = [e.beta, -e.gamma];
      if (angle === 270) [h, v] = [-e.beta, e.gamma];
      base ??= v; // the way the phone is first held is "centre"
      tx = clamp(h / 30);
      ty = clamp((v - base) / 30);
    };
    const loop = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      ref.current.style.setProperty("--mx", x.toFixed(3));
      ref.current.style.setProperty("--my", y.toFixed(3));
      frame = requestAnimationFrame(loop);
    };

    window.addEventListener("pointermove", onPointer);
    window.addEventListener("deviceorientation", onTilt);
    loop();
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("deviceorientation", onTilt);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className="bg" aria-hidden="true">
      <div className="blob blob-a" />
      <div className="blob blob-b" />
      <div className="controller">
        <svg viewBox="0 0 400 260">
          <defs>
            <linearGradient id="shell" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f4f7ff" />
              <stop offset="1" stopColor="#6c5cff" />
            </linearGradient>
          </defs>
          <path fill="url(#shell)" d="M110 40H290C350 40 385 150 380 210C376 250 340 255 315 220L280 175H120L85 220C60 255 24 250 20 210C15 150 50 40 110 40Z" />
          <rect x="155" y="55" width="90" height="42" rx="21" fill="#0d1030" opacity="0.8" />
          <path fill="#0d1030" d="M82 88h20v18h18v20h-18v18H82v-18H64v-20h18z" />
          {[[308, 90, "#38f5c9"], [283, 115, "#ff5ca8"], [333, 115, "#ffd166"], [308, 140, "#5ab8ff"]].map(([cx, cy, c]) => (
            <circle key={c} cx={cx} cy={cy} r="12" fill={c} />
          ))}
          {[150, 250].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="145" r="28" fill="#0d1030" />
              <circle className="thumb" cx={cx} cy="145" r="18" fill="#8d80ff" />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
