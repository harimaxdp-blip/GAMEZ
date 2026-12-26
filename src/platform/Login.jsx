import { useEffect, useRef, useState } from "react";
import "./Login.css";

function useParticles(canvasRef) {
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dots = [], w = 0, h = 0, frame;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = Array.from({ length: w < 640 ? 30 : 65 }, (_, i) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        color: i % 2 ? "#1b9cff" : "#00e676",
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      dots.forEach((a, i) => {
        a.x += a.vx;
        a.y += a.vy;
        if (a.x < 0 || a.x > w) a.vx *= -1;
        if (a.y < 0 || a.y > h) a.vy *= -1;

        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > 130) continue;
          ctx.strokeStyle = `rgba(60, 190, 210, ${(1 - d / 130) * 0.22})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.fillStyle = a.color;
        ctx.fillRect(a.x - 1.5, a.y - 1.5, 3, 3);
      });
      if (!still) frame = requestAnimationFrame(draw);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      resize();
      draw();
    };
    const observer = new ResizeObserver(restart);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [canvasRef]);
}

export default function Login({ onLogin, loading: externalLoading = false }) {
  const canvasRef = useRef(null);
  const cardRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isLoading = busy || externalLoading;
  useParticles(canvasRef);

  const tilt = (e) => {
    if (e.pointerType !== "mouse") return;
    const x = e.clientX / window.innerWidth - 0.5;
    const y = e.clientY / window.innerHeight - 0.5;
    cardRef.current.style.setProperty("--ry", `${x * 10}deg`);
    cardRef.current.style.setProperty("--rx", `${y * -8}deg`);
  };
  const reset = () => cardRef.current.removeAttribute("style");

  const handleClick = async () => {
    if (isLoading || !onLogin) return;
    setBusy(true);
    setError("");
    try {
      await onLogin();
    } catch {
      setError("Sign-in failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="irah-login-page" onPointerMove={tilt} onPointerLeave={reset}>
      <div className="irah-floor" />
      <canvas ref={canvasRef} className="irah-canvas" />
      {["b1", "g1", "b2", "g2"].map((id) => <div key={id} className={`beam ${id}`} />)}
      {[1, 2, 3, 4, 5].map((n) => <div key={n} className={`crystal c${n}`} />)}

      <main ref={cardRef} className="irah-card">
        <div className="irah-logo">
          <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="irahGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#1b9cff" />
                <stop offset="1" stopColor="#00e676" />
              </linearGradient>
            </defs>
            <path d="M50 8 85 26 76 74 50 92 24 74 15 26Z" stroke="url(#irahGrad)" strokeWidth="4" />
            <path d="M32 38 50 28 68 38 60 66 50 74 40 66Z" fill="url(#irahGrad)" />
            <path d="M50 28v46" stroke="#07101f" strokeWidth="3" />
          </svg>
        </div>

        <h1 className="irah-title">IRAH GAMING</h1>
        <p className="irah-sub">Sign in to jump back into the game</p>

        <button type="button" className="irah-google-btn" onClick={handleClick}
          disabled={isLoading} aria-busy={isLoading}>
          {isLoading ? (
            <span className="irah-spinner" />
          ) : (
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
          )}
          {isLoading ? "Signing in..." : "Continue with Google"}
        </button>
        {error && <p className="irah-error" role="alert">{error}</p>}
      </main>
    </div>
  );
}