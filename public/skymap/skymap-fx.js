/* SkyMap Weather Effects Engine: Animated Wind Streamline Particles, 3D Clouds, Puddles, Rain & Lightning */
'use strict';

const WXFX = (() => {
  const cv = $('#skyWxCanvas');
  const ctx = cv ? cv.getContext('2d') : null;
  let raf = null, running = false, lastTs = 0;
  let drops = [], particles = [], flashAlpha = 0, nextFlashAt = 0;

  function resize() {
    if (!cv) return;
    const dpr = cfg.batterySaver ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const w = cv.clientWidth || window.innerWidth;
    const h = cv.clientHeight || window.innerHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
  }

  function sampleWindVector(x, y, w, h) {
    const cells = getGridSnapshot(cfg.forecastOffsetH || 0);
    if (!cells.length || !map) {
      const ws = Number(S.w?.current?.wind_speed_10m ?? 18);
      const wd = Number(S.w?.current?.wind_direction_10m ?? 255);
      return { ws, wd };
    }
    const ll = map.unproject([x, y]);
    let wSum = 0, wsSum = 0, uSum = 0, vSum = 0;
    const key = cfg.layer === 'gust' ? 'gust' : 'ws';
    for (const c of cells) {
      const d2 = Math.max(1e-4, (c.lat - ll.lat) ** 2 + (c.lon - ll.lng) ** 2);
      const wt = 1 / d2;
      wSum += wt;
      wsSum += (c[key] ?? c.ws ?? 15) * wt;
      const rad = SkyCore.toRad(c.wd ?? 240);
      uSum += Math.sin(rad) * wt;
      vSum += Math.cos(rad) * wt;
    }
    return {
      ws: wsSum / wSum,
      wd: (SkyCore.toDeg(Math.atan2(uSum, vSum)) + 360) % 360
    };
  }

  function windColor(ws) {
    if (cfg.daltonien) {
      if (ws < 20) return 'rgba(86, 180, 233, 0.78)';
      if (ws < 45) return 'rgba(0, 158, 115, 0.85)';
      if (ws < 70) return 'rgba(240, 228, 66, 0.9)';
      return 'rgba(213, 94, 0, 0.95)';
    }
    if (ws < 20) return 'rgba(125, 211, 252, 0.75)';
    if (ws < 45) return 'rgba(52, 211, 153, 0.82)';
    if (ws < 70) return 'rgba(250, 204, 21, 0.88)';
    return 'rgba(244, 63, 94, 0.92)';
  }

  function seedWindParticles(w, h) {
    const count = cfg.batterySaver ? 0 : 120;
    particles = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        age: Math.floor(Math.random() * 65),
        maxAge: 45 + Math.floor(Math.random() * 55)
      });
    }
  }

  function seedPrecipDrops(w, h, count) {
    drops = [];
    for (let i = 0; i < count; i++) {
      drops.push({
        x: Math.random() * w,
        y: Math.random() * h,
        len: 10 + Math.random() * 14,
        vy: 420 + Math.random() * 280
      });
    }
  }

  function tick(ts) {
    if (!running) return;
    if (document.hidden || cfg.batterySaver || isReducedAnim()) {
      ctx?.clearRect(0, 0, cv.width, cv.height);
      raf = null;
      return;
    }

    resize();
    if (!ctx || !cv.width || !cv.height) {
      raf = requestAnimationFrame(tick);
      return;
    }

    const dt = Math.min(0.05, Math.max(0.01, (ts - (lastTs || ts)) / 1000));
    lastTs = ts;
    const dpr = cv.width / Math.max(1, cv.clientWidth || window.innerWidth);
    const w = cv.width / dpr;
    const h = cv.height / dpr;
    const showWind = cfg.layer === 'wind' || cfg.layer === 'gust';

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (showWind) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';

      if (!particles.length) seedWindParticles(w, h);
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const p of particles) {
        const vec = sampleWindVector(p.x, p.y, w, h);
        /* Meteorological wind direction is FROM, flow moves TO (wd + 180) */
        const flowRad = SkyCore.toRad((vec.wd + 180) % 360);
        const speedPx = SkyCore.clamp(vec.ws * 2.1, 18, 165);
        const nx = p.x + Math.sin(flowRad) * speedPx * dt;
        const ny = p.y - Math.cos(flowRad) * speedPx * dt;

        ctx.strokeStyle = windColor(vec.ws);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        p.x = nx;
        p.y = ny;
        p.age++;
        if (p.age > p.maxAge || p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) {
          p.x = Math.random() * w;
          p.y = Math.random() * h;
          p.age = 0;
        }
      }
    } else {
      ctx.clearRect(0, 0, w, h);
      const code = Number(S.w?.current?.weather_code ?? 0);
      const isStorm = code >= 95 || cfg.layer === 'lightning';
      const isSnow = [71, 73, 75, 77, 85, 86].includes(code) || (cfg.layer === 'snow' && (S.w?.current?.snowfall || 0) > 0);
      const isRain = !isSnow && ((code >= 51 && code < 95) || (S.w?.current?.precipitation || 0) >= 0.3 || isStorm);

      if (isRain || isSnow) {
        const want = isStorm ? 85 : isRain ? 55 : 42;
        if (drops.length !== want) seedPrecipDrops(w, h, want);
        ctx.strokeStyle = isSnow ? 'rgba(241, 248, 255, 0.72)' : 'rgba(147, 210, 255, 0.42)';
        ctx.fillStyle = 'rgba(241, 248, 255, 0.78)';
        ctx.lineWidth = 1.25;
        for (const d of drops) {
          if (isSnow) {
            d.y += d.vy * 0.2 * dt;
            d.x += Math.sin(ts * 0.002 + d.y * 0.03) * 18 * dt;
            ctx.beginPath();
            ctx.arc(d.x, d.y, 1.8, 0, Math.PI * 2);
            ctx.fill();
          } else {
            d.y += d.vy * dt;
            d.x -= d.vy * 0.14 * dt;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x - 2.5, d.y + d.len);
            ctx.stroke();
          }
          if (d.y > h + 20) { d.y = -20; d.x = Math.random() * (w + 40); }
        }
      }

      if (isStorm && !cfg.batterySaver) {
        if (ts > nextFlashAt) {
          flashAlpha = 0.24;
          nextFlashAt = ts + 3200 + Math.random() * 4800;
        }
        if (flashAlpha > 0.005) {
          ctx.fillStyle = `rgba(224, 242, 254, ${flashAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
          flashAlpha *= 0.86;
        }
      }
    }

    ctx.restore();
    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (running || document.hidden || cfg.batterySaver || isReducedAnim()) return;
    running = true;
    lastTs = 0;
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
  }

  return {
    start,
    stop,
    onLayerChange() {
      particles = [];
      drops = [];
      if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
      if (cfg.batterySaver || isReducedAnim()) stop();
      else start();
    },
    onGridUpdate() { /* Vector field automatically reads latest GRID.cells */ },
    on3DChange() {},
    onVisibility(hidden) {
      if (hidden) stop();
      else if (!cfg.batterySaver && !isReducedAnim()) start();
    }
  };
})();
