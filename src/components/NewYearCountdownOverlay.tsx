import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Sparkles, X } from 'lucide-react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  decay: number;
  size: number;
  gravity: number;
  trail: Array<{ x: number; y: number }>;
}

interface Rocket {
  x: number;
  y: number;
  vy: number;
  targetY: number;
  color: string;
}

const FIREWORK_COLORS = [
  '#38bdf8',
  '#facc15',
  '#f43f5e',
  '#a78bfa',
  '#34d399',
  '#fb923c',
  '#f8fafc',
  '#f472b6',
];

type Phase = 'idle' | 'countdown' | 'celebration';

export const NewYearCountdownOverlay: React.FC = () => {
  const [phase, setPhase] = useState<Phase>('idle');
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const [celebrationYear, setCelebrationYear] = useState<number>(() => new Date().getFullYear());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dismissedForYearRef = useRef<number | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const testIntervalRef = useRef<number | null>(null);

  const stopAllTimers = useCallback(() => {
    if (celebrationTimerRef.current !== null) {
      window.clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = null;
    }
    if (testIntervalRef.current !== null) {
      window.clearInterval(testIntervalRef.current);
      testIntervalRef.current = null;
    }
  }, []);

  const triggerCelebration = useCallback((year: number) => {
    setCelebrationYear(year);
    setPhase('celebration');
    if (celebrationTimerRef.current !== null) {
      window.clearTimeout(celebrationTimerRef.current);
    }
    celebrationTimerRef.current = window.setTimeout(() => {
      setPhase('idle');
    }, 30000);
  }, []);

  const handleClose = useCallback(() => {
    stopAllTimers();
    if (phase === 'celebration' || phase === 'countdown') {
      dismissedForYearRef.current = celebrationYear;
    }
    setPhase('idle');
  }, [phase, celebrationYear, stopAllTimers]);

  // Listen for real local clock (Dec 31 23:59:50 -> Jan 1 00:00:00)
  useEffect(() => {
    const checkClock = () => {
      // Do not interrupt manual preview countdown
      if (testIntervalRef.current !== null) return;

      const now = new Date();
      const month = now.getMonth(); // 11 = Dec, 0 = Jan
      const date = now.getDate();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const seconds = now.getSeconds();

      const nextYear = month === 11 ? now.getFullYear() + 1 : now.getFullYear();

      // Dec 31 between 23:59:50 and 23:59:59 => 10..1 countdown
      if (month === 11 && date === 31 && hours === 23 && minutes === 59 && seconds >= 50) {
        if (dismissedForYearRef.current === nextYear) return;
        const left = Math.max(1, 60 - seconds);
        setCelebrationYear(nextYear);
        setSecondsLeft(left);
        setPhase((prev) => (prev === 'celebration' ? prev : 'countdown'));
        return;
      }

      // Jan 1 between 00:00:00 and 00:00:25 => automatically launch fireworks celebration
      if (month === 0 && date === 1 && hours === 0 && minutes === 0 && seconds <= 25) {
        if (dismissedForYearRef.current === now.getFullYear()) return;
        setPhase((prev) => {
          if (prev !== 'celebration') {
            triggerCelebration(now.getFullYear());
            return 'celebration';
          }
          return prev;
        });
      }
    };

    checkClock();
    const interval = window.setInterval(checkClock, 250);
    return () => window.clearInterval(interval);
  }, [triggerCelebration]);

  // Optional custom event listener so users can test/preview the 10s countdown & fireworks anytime
  useEffect(() => {
    const handleTestTrigger = () => {
      stopAllTimers();
      dismissedForYearRef.current = null;
      const now = new Date();
      const targetYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
      setCelebrationYear(targetYear);
      let count = 10;
      setSecondsLeft(count);
      setPhase('countdown');

      testIntervalRef.current = window.setInterval(() => {
        count -= 1;
        if (count <= 0) {
          if (testIntervalRef.current !== null) {
            window.clearInterval(testIntervalRef.current);
            testIntervalRef.current = null;
          }
          triggerCelebration(targetYear);
        } else {
          setSecondsLeft(count);
        }
      }, 1000);
    };

    window.addEventListener('instant_meteo_test_nye', handleTestTrigger);
    return () => {
      window.removeEventListener('instant_meteo_test_nye', handleTestTrigger);
      stopAllTimers();
    };
  }, [stopAllTimers, triggerCelebration]);

  // Fireworks HTML5 Canvas animation
  useEffect(() => {
    if (phase !== 'celebration') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const particles: Particle[] = [];
    const rockets: Rocket[] = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const explode = (x: number, y: number, baseColor: string) => {
      const count = 58 + Math.floor(Math.random() * 34);
      const secondaryColor = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = 2.0 + Math.random() * 5.8;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: Math.random() > 0.3 ? baseColor : secondaryColor,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.013,
          size: 1.8 + Math.random() * 2.4,
          gravity: 0.065,
          trail: [],
        });
      }
    };

    const launchRocket = () => {
      const x = canvas.width * (0.12 + Math.random() * 0.76);
      const targetY = canvas.height * (0.14 + Math.random() * 0.42);
      const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      rockets.push({
        x,
        y: canvas.height + 10,
        vy: -(8.5 + Math.random() * 4.5),
        targetY,
        color,
      });
    };

    // Immediate opening salvo
    for (let i = 0; i < 4; i++) {
      explode(
        canvas.width * (0.18 + i * 0.21),
        canvas.height * (0.22 + (i % 2) * 0.16),
        FIREWORK_COLORS[i % FIREWORK_COLORS.length]
      );
    }

    let launchTick = 0;
    const loop = () => {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.22)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      launchTick++;
      if (launchTick % 18 === 0 || (Math.random() < 0.05 && rockets.length < 5)) {
        launchRocket();
      }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy;
        r.vy += 0.05;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.6) {
          explode(r.x, r.y, r.color);
          rockets.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 5) p.trail.shift();

        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + p.gravity;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        if (p.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.45;
          ctx.lineWidth = p.size * 0.85;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [phase]);

  if (phase === 'idle') return null;

  return (
    <div
      role="dialog"
      aria-live="assertive"
      aria-label={phase === 'countdown' ? `Décompte du Nouvel An ${celebrationYear}` : `Bonne Année ${celebrationYear}`}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-sm overflow-hidden select-none"
    >
      {phase === 'celebration' && (
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      )}

      <button
        type="button"
        onClick={handleClose}
        aria-label="Fermer"
        className="fixed top-5 right-5 z-[130] inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200 transition cursor-pointer backdrop-blur"
      >
        <X className="h-4 w-4" />
        <span>Fermer</span>
      </button>

      {phase === 'countdown' ? (
        <div className="relative z-10 text-center px-6 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 border border-amber-400/50 px-4 py-1.5 text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-300">
            <Sparkles className="h-4 w-4" />
            <span>Réveillon · Cap sur {celebrationYear}</span>
          </div>

          <div
            key={secondsLeft}
            className="text-[120px] sm:text-[190px] font-black leading-none tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white via-amber-200 to-amber-500 drop-shadow-[0_0_55px_rgba(251,191,36,0.55)] animate-pulse"
          >
            {secondsLeft}
          </div>

          <p className="text-base sm:text-xl font-bold text-slate-200">
            {secondsLeft === 1
              ? 'Prêt pour le feu d’artifice…'
              : `Plus que ${secondsLeft} secondes avant minuit !`}
          </p>
        </div>
      ) : (
        <div className="relative z-10 text-center px-6 space-y-4 pointer-events-none">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-4 py-1.5 text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-emerald-200 backdrop-blur">
            <Sparkles className="h-4 w-4 text-amber-300" />
            <span>Minuit pile</span>
          </div>

          <h2 className="text-5xl sm:text-7xl md:text-8xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-white to-sky-300 drop-shadow-[0_0_40px_rgba(250,204,21,0.5)]">
            Bonne Année !
          </h2>

          <div className="text-6xl sm:text-8xl font-black tracking-widest text-amber-300 drop-shadow-[0_0_35px_rgba(251,191,36,0.65)]">
            {celebrationYear}
          </div>

          <p className="text-sm sm:text-lg font-semibold text-slate-100 max-w-xl mx-auto drop-shadow">
            Toute l’équipe d’Instant Météo vous souhaite une merveilleuse année {celebrationYear}, pleine de ciel bleu et de beaux moments.
          </p>
        </div>
      )}
    </div>
  );
};
