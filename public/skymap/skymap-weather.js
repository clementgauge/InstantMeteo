/* SkyMap Weather Data, Multi-Model Ensemble, Charts, Marine/Mountain, Comparison & Community Reports */
'use strict';

let _chartMetric = 'temp';
let _timelineTimer = null;

async function fetchOpenMeteoForecast(lat, lon, extraParams = '') {
  const baseQuery = `latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m,visibility,uv_index,cape,freezing_level_height&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,cloud_cover,uv_index,visibility,is_day,freezing_level_height,cape&minutely_15=precipitation,weather_code,temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max&forecast_days=10&timezone=auto${extraParams}`;
  const urls = [
    `/api/open-meteo/forecast?${baseQuery}`,
    `https://api.open-meteo.com/v1/forecast?${baseQuery}`
  ];
  for (const url of urls) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const d = await r.json();
      if (d && d.current) return d;
    } catch {}
  }
  throw new Error('Open-Meteo unavailable');
}

async function fetchWeatherRaw(lat, lon) {
  const d = await fetchOpenMeteoForecast(lat, lon);
  const m15 = d.minutely_15 || null;
  let now = { rain: false, mins: 0, mm: 0, dur: 0 };
  if (m15 && Array.isArray(m15.precipitation)) {
    const pArr = m15.precipitation.slice(0, 8);
    const firstIdx = pArr.findIndex((v) => v >= 0.08);
    if (firstIdx >= 0) {
      now = {
        rain: true,
        mins: firstIdx * 15,
        mm: pArr[firstIdx] || 0,
        dur: pArr.filter((v) => v >= 0.08).length * 15
      };
    }
  }
  return { ...d, now };
}

/* Multi-Model Ensemble: AROME + ICON + ECMWF reliability & spread */
async function fetchWeatherEnsemble(lat, lon) {
  try {
    const q = `latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=temperature_2m,precipitation,wind_speed_10m&forecast_days=2&timezone=auto&models=meteofrance_seamless,icon_seamless,ecmwf_ifs025`;
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!r.ok) return null;
    const d = await r.json();
    const h = d?.hourly || {};
    const nowHour = Math.min(new Date().getHours(), (h.time?.length || 1) - 1);
    const aromeT = h.temperature_2m_meteofrance_seamless?.[nowHour];
    const iconT = h.temperature_2m_icon_seamless?.[nowHour];
    const ecmwfT = h.temperature_2m_ecmwf_ifs025?.[nowHour];
    const { reliability, spread } = SkyCore.computeEnsembleReliability(aromeT, iconT, ecmwfT);
    return { aromeT, iconT, ecmwfT, reliability, spread };
  } catch {
    return null;
  }
}

/* Marine + Mountain + Webcams enrichment */
async function loadMarineAndMountain(lat, lon, w) {
  const out = { marine: null, webcams: [], ski: null };
  try {
    const [mRes, camRes] = await Promise.all([
      fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=wave_height,wave_direction,wave_period,swell_wave_height&hourly=wave_height&forecast_days=1&timezone=auto`).catch(() => null),
      fetch(`/api/webcams?city=${encodeURIComponent(S.name || 'France')}&lat=${lat}&lon=${lon}`).catch(() => null)
    ]);
    if (mRes && mRes.ok) {
      const mData = await mRes.json();
      if (mData?.current && mData.current.wave_height != null) out.marine = mData.current;
    }
    if (camRes && camRes.ok) {
      const cData = await camRes.json();
      out.webcams = (cData.webcams || []).slice(0, 2);
    }
    const freezeM = w?.current?.freezing_level_height ?? 2400;
    if (freezeM < 2500 || (w?.elevation || 0) > 600) {
      const skiRes = await fetch('/api/ski-status').catch(() => null);
      if (skiRes && skiRes.ok) out.ski = await skiRes.json();
    }
  } catch {}
  S.marine = out.marine;
  S.mountain = { webcams: out.webcams, ski: out.ski };
  if (S.w && S.curTab === 'today') renderToday(S.w);
}

function buildAutoSummary(w) {
  const c = w.current || {};
  const h = w.hourly || {};
  const [, desc] = wmo(c.weather_code, c.is_day);
  const probs = (h.precipitation_probability || []).slice(0, 8);
  const maxP = Math.max(0, ...probs);
  let rainHint = '';
  if (maxP >= 45) {
    const idx = probs.findIndex((p) => p >= 45);
    const hrTxt = h.time?.[idx] ? h24(h.time[idx]) : 'dans les prochaines heures';
    rainHint = `, risque d’averses vers ${hrTxt}`;
  } else if ((c.wind_gusts_10m || 0) >= 50) {
    rainHint = `, rafales jusqu’à ${fmtW(c.wind_gusts_10m)}`;
  }
  return `${desc}${rainHint}, ${fmtT(c.temperature_2m)}.`;
}

function computeAlerts(w) {
  const al = [];
  const c = w.current || {};
  const d = w.daily || {};
  const tMin = d.temperature_2m_min?.[0];
  const tMax = d.temperature_2m_max?.[0];
  const gust = Math.max(c.wind_gusts_10m || 0, d.wind_gusts_10m_max?.[0] || 0);
  const rain = d.precipitation_sum?.[0] || 0;
  const code = c.weather_code ?? 0;

  if (code >= 95) al.push({ lvl: 3, ic: 'storm', t: 'Activité orageuse', s: 'Orages signalés à proximité : évitez les hauteurs et zones boisées.' });
  if (gust >= 75) al.push({ lvl: 3, ic: 'wind', t: `Rafales tempétueuses (${fmtW(gust)})`, s: 'Soyez vigilants face aux chutes de branches et déports sur route.' });
  else if (gust >= 50) al.push({ lvl: 2, ic: 'wind', t: `Vent fort (${fmtW(gust)})`, s: 'Rafales sensibles en terrain exposé et sur viaducs.' });
  if (rain >= 25) al.push({ lvl: 2, ic: 'rain', t: `Fort cumul de pluie (${rain.toFixed(0)} mm)`, s: 'Risque de ruissellement et d’aquaplaning.' });
  if (tMin != null && tMin <= 0) al.push({ lvl: 2, ic: 'snow', t: `Risque de gel (${fmtT(tMin)})`, s: 'Chaussées potentiellement glissantes tôt le matin.' });
  if (tMax != null && tMax >= 33) al.push({ lvl: 2, ic: 'thermo', t: `Forte chaleur (${fmtT(tMax)})`, s: 'Hydratez-vous régulièrement et limitez les efforts aux heures chaudes.' });
  if ((c.uv_index || 0) >= 7) al.push({ lvl: 1, ic: 'sun', t: `Indice UV élevé (${Math.round(c.uv_index)})`, s: 'Protection solaire recommandée entre 12 h et 16 h.' });
  if (!al.length) al.push({ lvl: 0, ic: 'check', t: 'Aucune alerte météo', s: 'Conditions calmes et favorables sur ce secteur.' });
  return al;
}

function sunCard(w) {
  const sr = w.daily?.sunrise?.[0], ss = w.daily?.sunset?.[0];
  if (!sr || !ss) return '';
  const pt = SkyCore.sunCurvePoint(sr, ss, w.current.time);
  const ex = SkyCore.sunExtras(sr, ss);
  const moon = SkyCore.moonInfo();
  const star = SkyCore.stargazingIndex(w.current.cloud_cover, w.current.relative_humidity_2m, moon.illum);
  return `
  <div class="ephem-grid">
    <div class="card">
      <div class="k">${icon('sun')} Soleil & Heure dorée</div>
      <div class="sun" style="margin-top:6px">
        <svg viewBox="0 0 160 88" style="width:92px" aria-hidden="true">
          <path d="M16 76 Q80 -10 144 76" fill="none" stroke="rgba(255,214,120,.45)" stroke-width="2" stroke-dasharray="4 4"/>
          <line x1="8" y1="76" x2="152" y2="76" stroke="var(--line)" stroke-width="1"/>
          <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="6.5" fill="${pt.isDaylight ? '#fbbf24' : '#94a3b8'}"/>
        </svg>
        <div style="font-size:11px;line-height:1.45">
          <div><b>Lever :</b> ${h24(sr)}</div>
          <div><b>Coucher :</b> ${h24(ss)}</div>
          ${ex ? `<div style="color:var(--muted)">Durée : ${ex.daylightStr}</div>` : ''}
        </div>
      </div>
      ${ex ? `<div class="s" style="margin-top:4px">Heure dorée : ${ex.goldenEvening}</div>` : ''}
    </div>
    <div class="card">
      <div class="k">${icon('compass')} Lune & Astronomie</div>
      <div class="moon-row" style="margin-top:6px">
        ${moonSvg(moon.frac)}
        <div style="font-size:11px;line-height:1.4">
          <b>${moon.name}</b>
          <div style="color:var(--muted)">Illumination : ${moon.illum}%</div>
          <div>Ciel nocturne : <b>${star.score}/10</b> (${star.label})</div>
        </div>
      </div>
    </div>
  </div>`;
}

function renderToday(w) {
  const c = w.current || {};
  const d = w.daily || {};
  const al = computeAlerts(w);
  const topA = al[0];
  const card = (icName, k, v, s = '') => `<div class="card"><div class="k">${icon(icName)} ${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;

  const feels = SkyCore.feelsLikeDetailed(c.temperature_2m, c.wind_speed_10m, c.relative_humidity_2m);
  const feelsSub = feels.windChillC !== null ? `Windchill ${fmtT(feels.windChillC)}`
    : feels.heatIndexC !== null ? `Heat Index ${fmtT(feels.heatIndexC)}`
    : feels.modeLabel;

  const normalC = SkyCore.seasonalNormalC(S.lat);
  const deltaC = Math.round(((c.temperature_2m ?? normalC) - normalC) * 10) / 10;
  const anomalySign = deltaC >= 0 ? '+' : '';
  const anomalyCls = deltaC < -1 ? 'anomaly-banner cool' : 'anomaly-banner';

  const summaryHtml = `<div class="auto-summary-banner">${esc(buildAutoSummary(w))}</div>`;
  const anomalyHtml = `<div class="${anomalyCls}"><span>Anomalie saisonnière</span><b>${anomalySign}${deltaC.toFixed(1)} °C vs normale (${fmtT(normalC)})</b></div>`;

  let ensHtml = '';
  if (S.ensemble) {
    const e = S.ensemble;
    const relCls = e.reliability >= 80 ? '' : e.reliability >= 60 ? ' med' : ' low';
    ensHtml = `
    <div class="card wide" style="margin-bottom:8px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span class="k">${icon('layers')} Consensus Multi-Modèles</span>
        <span class="rel-badge${relCls}">Fiabilité ${e.reliability}% (±${e.spread}°C)</span>
      </div>
      <div class="multi-model-grid">
        <div class="mm-item"><span>AROME FR</span><b>${e.aromeT != null ? fmtT(e.aromeT) : '—'}</b></div>
        <div class="mm-item"><span>ICON EU</span><b>${e.iconT != null ? fmtT(e.iconT) : '—'}</b></div>
        <div class="mm-item"><span>ECMWF IFS</span><b>${e.ecmwfT != null ? fmtT(e.ecmwfT) : '—'}</b></div>
      </div>
    </div>`;
  }

  const freezeM = c.freezing_level_height ?? 2400;
  const snowLimitM = Math.max(0, Math.round(freezeM - 300));
  const avyRisk = (c.snowfall > 2 || (c.wind_gusts_10m > 55 && freezeM < 2200)) ? '3/5 Marqué' : (freezeM < 1800 ? '2/5 Limité' : '1/5 Faible');
  const marineCard = S.marine
    ? card('wave', 'Houle & Vagues', `${(S.marine.wave_height ?? 0).toFixed(1)} m`, `Période ${Math.round(S.marine.wave_period || 8)} s · Houle ${(S.marine.swell_wave_height ?? 0).toFixed(1)} m`)
    : card('mountain', 'Limite pluie-neige', `${snowLimitM} m`, `Isotherme 0° à ${Math.round(freezeM)} m`);
  const mountainCard = card('mountain', 'Risque avalanche', avyRisk, S.mountain?.ski ? `${Object.keys(S.mountain.ski.liftradar || {}).length} domaines suivis` : 'Estimation nivologique');

  let camHtml = '';
  if (S.mountain?.webcams?.length) {
    const cam = S.mountain.webcams[0];
    const thumb = cam.previewUrl || cam.previewImg;
    camHtml = `<div class="webcam-mini-card">
      ${thumb ? `<img src="${esc(thumb)}" alt="${esc(cam.title || 'Webcam')}" referrerpolicy="no-referrer">` : ''}
      <div style="min-width:0;flex:1">
        <div style="font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(cam.title || 'Webcam secteur')}</div>
        <div style="font-size:10px;color:var(--muted)">${esc(cam.direction || cam.updatedAt || 'Observation directe')}</div>
      </div>
    </div>`;
  }

  $('#p-today').innerHTML = `
    ${summaryHtml}
    ${anomalyHtml}
    <div class="alert lvl${topA.lvl || ''} ${topA.lvl === 0 ? 'ok' : ''}" role="status">
      <div class="ai">${icon(topA.ic)}</div>
      <div><b>${esc(topA.t)}</b><span>${esc(topA.s)}</span></div>
    </div>
    ${ensHtml}
    <div class="grid2">
      ${card('thermo', 'Ressenti détaillé', fmtT(c.apparent_temperature), feelsSub)}
      ${card('wind', 'Vent & Rafales', fmtW(c.wind_speed_10m), `Secteur ${dir(c.wind_direction_10m)} · Raf. ${fmtW(c.wind_gusts_10m)}`)}
      ${card('drop', 'Humidité & Rosée', `${Math.round(c.relative_humidity_2m ?? 0)}%`, `Rosée ${fmtT(c.dew_point_2m)}`)}
      ${card('gauge', 'Pression MSL', fmtP(c.pressure_msl), c.pressure_msl >= 1018 ? 'Champ anticyclonique' : c.pressure_msl <= 1008 ? 'Zone dépressionnaire' : 'Pression normale')}
      ${card('eye', 'Visibilité', fmtV(c.visibility), `CAPE ${Math.round(c.cape || 0)} J/kg`)}
      ${card('sun', 'UV & Pluie 24h', `UV ${Math.round(c.uv_index || 0)}`, `Cumul ${(d.precipitation_sum?.[0] || 0).toFixed(1)} mm`)}
      ${marineCard}
      ${mountainCard}
    </div>
    ${sunCard(w)}
    ${camHtml}`;
}

function buildInteractiveChartSvg(h, metric) {
  const hrs = (h.time || []).slice(0, 24);
  if (!hrs.length) return '';
  const W = 340, H = 128, padL = 24, padR = 10, padT = 14, padB = 22;
  const vals = hrs.map((_, i) => metric === 'rain' ? (h.precipitation_probability?.[i] ?? 0) : metric === 'wind' ? uW(h.wind_speed_10m?.[i] ?? 0) : uT(h.temperature_2m?.[i] ?? 10));
  const minV = metric === 'rain' ? 0 : Math.min(...vals) - 2;
  const maxV = metric === 'rain' ? 100 : Math.max(minV + 4, Math.max(...vals) + 2);
  const xAt = (i) => padL + (i / Math.max(1, hrs.length - 1)) * (W - padL - padR);
  const yAt = (v) => padT + (1 - (v - minV) / Math.max(1, maxV - minV)) * (H - padT - padB);

  const pts = vals.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
  const area = `${xAt(0).toFixed(1)},${H - padB} ${pts} ${xAt(vals.length - 1).toFixed(1)},${H - padB}`;
  const stroke = metric === 'rain' ? '#38bdf8' : metric === 'wind' ? '#34d399' : '#fbbf24';
  const fill = metric === 'rain' ? 'rgba(56,189,248,0.18)' : metric === 'wind' ? 'rgba(52,211,153,0.16)' : 'rgba(251,191,36,0.16)';

  const labels = [0, 6, 12, 18, 23].filter((idx) => idx < hrs.length).map((idx) => `<text x="${xAt(idx).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="var(--muted)" font-size="9">${new Date(hrs[idx]).getHours()}h</text>`).join('');

  return `<svg viewBox="0 0 ${W} ${H}" id="hourlyChartSvg">
    <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--line)" stroke-width="1"/>
    <polygon points="${area}" fill="${fill}"/>
    <polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    ${labels}
    <line id="chartHoverLine" x1="-10" y1="${padT}" x2="-10" y2="${H - padB}" stroke="#f8fafc" stroke-width="1" stroke-dasharray="3 2" visibility="hidden"/>
    <circle id="chartHoverDot" cx="-10" cy="-10" r="4" fill="${stroke}" stroke="#0f172a" stroke-width="1.5" visibility="hidden"/>
  </svg>`;
}

function renderHours(w) {
  const h = w.hourly || {};
  const m15 = w.minutely_15 || null;
  const nowH = Math.max(0, (h.time || []).findIndex((t) => new Date(t) >= new Date()));
  const sliceH = {
    time: (h.time || []).slice(nowH, nowH + 24),
    temperature_2m: (h.temperature_2m || []).slice(nowH, nowH + 24),
    precipitation_probability: (h.precipitation_probability || []).slice(nowH, nowH + 24),
    wind_speed_10m: (h.wind_speed_10m || []).slice(nowH, nowH + 24),
    weather_code: (h.weather_code || []).slice(nowH, nowH + 24),
    is_day: (h.is_day || []).slice(nowH, nowH + 24)
  };

  let min15Html = '';
  if (m15 && Array.isArray(m15.time) && m15.time.length) {
    const cells = m15.time.slice(0, 8).map((tm, i) => {
      const mm = Number(m15.precipitation?.[i] || 0);
      const ht = Math.min(24, Math.max(2, Math.round(mm * 12)));
      return `<div class="min15-cell"><span>${h24(tm)}</span><div class="min15-bar"><i style="height:${mm > 0.05 ? ht : 2}px;opacity:${mm > 0.05 ? 0.95 : 0.2}"></i></div><b>${mm.toFixed(1)}</b></div>`;
    }).join('');
    min15Html = `<div class="h3">Précipitations 15 min (2 prochaines heures · mm)</div><div class="min15-strip">${cells}</div>`;
  }

  const cols = sliceH.time.map((tm, i) => {
    const p = sliceH.precipitation_probability[i] || 0;
    const hr = new Date(tm).getHours();
    return `<div class="hcol">
      <div class="hh">${i === 0 ? 'Maint.' : `${hr}h`}</div>
      <div class="hi">${wmoSvg(sliceH.weather_code[i], sliceH.is_day[i])}</div>
      <b>${fmtT(sliceH.temperature_2m[i])}</b>
      <div class="pbar"><u style="height:${Math.max(3, Math.round(p * 0.3))}px;opacity:${p > 10 ? 0.9 : 0.2}"></u></div>
      <div class="hp">${p > 10 ? `${p}%` : ''}</div>
    </div>`;
  }).join('');

  $('#p-hours').innerHTML = `
    <div class="svg-chart-card">
      <div class="svg-chart-head">
        <span class="k">${icon('clock')} Courbe 24 heures</span>
        <div class="svg-chart-tabs" role="tablist">
          <button type="button" data-cm="temp" class="${_chartMetric === 'temp' ? 'on' : ''}">Temp.</button>
          <button type="button" data-cm="rain" class="${_chartMetric === 'rain' ? 'on' : ''}">Pluie %</button>
          <button type="button" data-cm="wind" class="${_chartMetric === 'wind' ? 'on' : ''}">Vent</button>
        </div>
      </div>
      <div class="svg-chart-wrap" id="svgChartWrap">
        ${buildInteractiveChartSvg(sliceH, _chartMetric)}
        <div class="svg-chart-tip" id="svgChartTip" hidden></div>
      </div>
    </div>
    ${min15Html}
    <div class="h3">Détail heure par heure</div>
    <div class="hscroll"><div class="hrow">${cols}</div></div>`;

  $$('.svg-chart-tabs button', $('#p-hours')).forEach((btn) => {
    btn.addEventListener('click', () => { _chartMetric = btn.dataset.cm; renderHours(w); });
  });

  const wrap = $('#svgChartWrap');
  const tip = $('#svgChartTip');
  const hoverLine = $('#chartHoverLine');
  const hoverDot = $('#chartHoverDot');
  if (wrap && tip && sliceH.time.length) {
    const vals = sliceH.time.map((_, i) => _chartMetric === 'rain' ? (sliceH.precipitation_probability?.[i] ?? 0) : _chartMetric === 'wind' ? uW(sliceH.wind_speed_10m?.[i] ?? 0) : uT(sliceH.temperature_2m?.[i] ?? 10));
    const minV = _chartMetric === 'rain' ? 0 : Math.min(...vals) - 2;
    const maxV = _chartMetric === 'rain' ? 100 : Math.max(minV + 4, Math.max(...vals) + 2);
    const onMove = (clientX) => {
      const r = wrap.getBoundingClientRect();
      const frac = SkyCore.clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
      const idx = Math.round(frac * (sliceH.time.length - 1));
      const v = vals[idx];
      const x = 24 + (idx / Math.max(1, sliceH.time.length - 1)) * (340 - 34);
      const y = 14 + (1 - (v - minV) / Math.max(1, maxV - minV)) * (128 - 36);
      hoverLine?.setAttribute('x1', x.toFixed(1));
      hoverLine?.setAttribute('x2', x.toFixed(1));
      hoverLine?.setAttribute('visibility', 'visible');
      hoverDot?.setAttribute('cx', x.toFixed(1));
      hoverDot?.setAttribute('cy', y.toFixed(1));
      hoverDot?.setAttribute('visibility', 'visible');
      const unit = _chartMetric === 'rain' ? '%' : _chartMetric === 'wind' ? ` ${uWLabel()}` : '°';
      tip.hidden = false;
      tip.textContent = `${h24(sliceH.time[idx])} · ${v}${unit}`;
    };
    wrap.addEventListener('pointermove', (e) => onMove(e.clientX));
    wrap.addEventListener('pointerleave', () => {
      tip.hidden = true;
      hoverLine?.setAttribute('visibility', 'hidden');
      hoverDot?.setAttribute('visibility', 'hidden');
    });
  }
}

function renderDays(w) {
  const d = w.daily || {};
  const tMinAll = Math.min(...(d.temperature_2m_min || [0]));
  const tMaxAll = Math.max(...(d.temperature_2m_max || [20]));
  const span = Math.max(1, tMaxAll - tMinAll);
  const rows = (d.time || []).map((iso, i) => {
    const lo = d.temperature_2m_min[i], hi = d.temperature_2m_max[i];
    const p = d.precipitation_probability_max?.[i] || 0;
    const left = ((lo - tMinAll) / span * 100).toFixed(1);
    const width = Math.max(6, (hi - lo) / span * 100).toFixed(1);
    return `<div class="dayrow">
      <div class="dn">${dayN(iso, i)}</div>
      <div class="di">${wmoSvg(d.weather_code[i], 1)}</div>
      <div class="dp">${p > 15 ? `${p}%` : ''}</div>
      <div class="dmin">${fmtT(lo)}</div>
      <div class="rng"><i style="left:${left}%;width:${width}%"></i></div>
      <div class="dmax">${fmtT(hi)}</div>
    </div>`;
  }).join('');
  $('#p-days').innerHTML = `<div class="card">${rows}</div>`;
}

async function loadAir(lat, lon) {
  try {
    const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&timezone=auto`);
    if (!r.ok) return;
    const d = await r.json();
    S.air = d.current || null;
    renderAir(S.air);
  } catch {}
}

function renderAir(a) {
  const el = $('#p-air');
  if (!el) return;
  if (!a) { el.innerHTML = `<p class="note">Données qualité de l’air indisponibles ici.</p>`; return; }
  const aqi = Math.round(a.european_aqi ?? 20);
  const [cat, col] = SkyCore.airQualityCategory(aqi);
  const pos = SkyCore.airQualityPosition(aqi);
  const pollens = [
    ['Bouleau', a.birch_pollen],
    ['Graminées', a.grass_pollen],
    ['Aulne', a.alder_pollen],
    ['Ambroisie', a.ragweed_pollen],
    ['Armoise', a.mugwort_pollen],
    ['Olivier', a.olive_pollen]
  ].map(([k, v]) => `<div class="card"><div class="k">${icon('leaf')} ${k}</div><div class="v">${v != null ? `${Math.round(v)} gr/m³` : '—'}</div></div>`).join('');

  el.innerHTML = `
    <div class="aqi-top">
      <div class="aqi-num" style="background:${col}">${aqi}</div>
      <div>
        <div class="aqi-lbl">${cat}</div>
        <div class="note" style="padding:2px 0">Indice européen de qualité de l’air (IQA)</div>
      </div>
    </div>
    <div class="aqi-bar"><i style="left:${pos}%"></i></div>
    <div class="h3">Polluants atmosphériques (µg/m³)</div>
    <div class="grid2">
      <div class="card"><div class="k">PM 2.5</div><div class="v">${(a.pm2_5 ?? 0).toFixed(1)}</div></div>
      <div class="card"><div class="k">PM 10</div><div class="v">${(a.pm10 ?? 0).toFixed(1)}</div></div>
      <div class="card"><div class="k">Dioxyde d’azote NO₂</div><div class="v">${(a.nitrogen_dioxide ?? 0).toFixed(1)}</div></div>
      <div class="card"><div class="k">Ozone O₃</div><div class="v">${(a.ozone ?? 0).toFixed(1)}</div></div>
    </div>
    <div class="h3">Pollens détaillés</div>
    <div class="grid2">${pollens}</div>`;
}

function renderWeather(w) {
  S.w = w;
  const c = w.current || {};
  const d = w.daily || {};
  const [svgId, desc] = wmo(c.weather_code, c.is_day);
  $('#sheet')?.setAttribute('data-fx', sIcon(c.weather_code, c.is_day));
  $('#wIco').innerHTML = weatherIcon(svgId, desc);
  $('#wPlace').textContent = S.name;
  $('#wSub').textContent = S.sub || fmtCoord(S.lat, S.lon);
  $('#wDesc').textContent = desc;
  $('#wTemp').innerHTML = `${uT(c.temperature_2m)}<span class="degree-unit">°${cfg.tu.toUpperCase()}</span>`;
  $('#wFeel').textContent = `Ressenti ${fmtT(c.apparent_temperature)}`;
  $('#wMinMax').textContent = `Min ${fmtT(d.temperature_2m_min?.[0])} · Max ${fmtT(d.temperature_2m_max?.[0])}`;
  $('#wStamp').textContent = `Actualisé à ${h24(c.time)}`;
  $('#qWind').textContent = fmtW(c.wind_speed_10m);
  $('#qHum').textContent = `${Math.round(c.relative_humidity_2m ?? 0)}%`;
  $('#qUv').textContent = `${Math.round(c.uv_index || 0)} · ${(c.uv_index || 0) >= 6 ? 'Élevé' : 'Modéré'}`;
  $('#qPres').textContent = fmtP(c.pressure_msl);

  const n = w.now;
  const nc = $('#nowcast');
  const adv = nc?.closest('.weather-advisory');
  if (nc && adv) {
    if (n?.rain) {
      adv.classList.add('risk');
      nc.textContent = n.mins === 0 ? `Pluie en cours (${n.mm.toFixed(1)} mm/h)` : `Pluie prévue dans ${n.mins} min (durée ~${n.dur} min)`;
    } else {
      adv.classList.remove('risk');
      nc.textContent = `${desc} · Aucune précipitation attendue dans l’heure.`;
    }
  }
  updateRainCountdownChip(w);

  const al = computeAlerts(w);
  const badge = $('#alertBadge');
  if (badge) {
    const high = al.filter((x) => x.lvl >= 2).length;
    badge.textContent = high ? String(high) : '';
    badge.classList.toggle('on', high > 0);
  }
  const favBtn = $('#favBtn');
  if (favBtn) {
    const saved = cfg.places.some((p) => dist(p.lat, p.lon, S.lat, S.lon) < 5);
    favBtn.setAttribute('aria-pressed', saved ? 'true' : 'false');
  }

  renderToday(w);
  renderHours(w);
  renderDays(w);
}

async function loadWeather(lat, lon, name, sub, cc, pushHash = true) {
  S.lat = lat; S.lon = lon; S.name = name || 'Lieu'; S.sub = sub || ''; S.cc = cc || '';
  if (pushHash && typeof syncUrlHash === 'function') syncUrlHash();
  try {
    const w = await fetchWeatherRaw(lat, lon);
    renderWeather(w);
    fetchWeatherEnsemble(lat, lon).then((ens) => {
      S.ensemble = ens;
      if (S.w && S.curTab === 'today') renderToday(S.w);
    });
    loadMarineAndMountain(lat, lon, w);
    loadAir(lat, lon);
    checkFavoriteAlerts();
  } catch {
    if (typeof toast === 'function') toast('Impossible de récupérer la météo pour ce point.');
  }
}

/* Compare 2–4 Places Side-by-Side Modal */
async function openComparePlaces() {
  const list = (cfg.places || []).slice(0, 4);
  if (list.length < 2) {
    if (typeof toast === 'function') toast('Ajoutez au moins 2 lieux favoris pour comparer.');
    return;
  }
  $('#mTitle').textContent = `Comparateur (${list.length} lieux)`;
  $('#mBody').innerHTML = `<div class="note">Chargement des prévisions comparatives…</div>`;
  $('#modal')?.classList.add('on');
  try {
    const results = await Promise.all(list.map((p) => fetchWeatherRaw(p.lat, p.lon).then((w) => ({ p, w })).catch(() => ({ p, w: null }))));
    const cards = results.map(({ p, w }) => {
      if (!w) return `<div class="cp-card"><h4>${esc(p.name)}</h4><div class="note">Indisponible</div></div>`;
      const c = w.current;
      const [id, desc] = wmo(c.weather_code, c.is_day);
      return `<div class="cp-card">
        <h4>${esc(p.name)}</h4>
        <div style="display:flex;align-items:center;gap:6px">${weatherIcon(id, desc)}<span style="font-size:11px;color:var(--muted)">${esc(desc)}</span></div>
        <div class="cp-temp">${fmtT(c.temperature_2m)}</div>
        <div class="cp-row"><span>Ressenti</span><b>${fmtT(c.apparent_temperature)}</b></div>
        <div class="cp-row"><span>Vent</span><b>${fmtW(c.wind_speed_10m)}</b></div>
        <div class="cp-row"><span>Pluie 24h</span><b>${(w.daily?.precipitation_sum?.[0] || 0).toFixed(1)} mm</b></div>
        <div class="cp-row"><span>UV</span><b>${Math.round(c.uv_index || 0)}</b></div>
      </div>`;
    }).join('');
    $('#mBody').innerHTML = `<div class="compare-places-grid">${cards}</div>`;
  } catch {}
}

/* Community Weather Reports (/api/reports + /api/reports/:id/confirm) */
const OBS_MARKERS = [];

function clearObsMarkers() {
  while (OBS_MARKERS.length) {
    try { OBS_MARKERS.pop().remove(); } catch {}
  }
}

async function loadWeatherReports() {
  if (!map) return;
  try {
    const r = await fetch('/api/reports');
    if (!r.ok) return;
    const d = await r.json();
    TRAFFIC_STATE.obsReports = d.reports || [];
    renderObsMarkers();
  } catch {}
}

function renderObsMarkers() {
  clearObsMarkers();
  if (!map || !TRAFFIC_STATE.obsReports.length || cfg.minimalUi) return;
  for (const rep of TRAFFIC_STATE.obsReports.slice(0, 30)) {
    if (!Number.isFinite(rep.latitude) || !Number.isFinite(rep.longitude)) continue;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'obs-pin';
    const icName = rep.weatherCode === 'storm' ? 'storm' : rep.weatherCode === 'snow' || rep.weatherCode === 'ice' ? 'snow' : rep.weatherCode === 'wind' ? 'wind' : 'rain';
    const conf = Number(rep.confirmations || 1);
    el.innerHTML = `${icon(icName)}<span>${esc(rep.weatherLabel || 'Obs')}</span><span class="trust-badge">${icon('check')}${conf}</span>`;
    el.addEventListener('click', async () => {
      try {
        const cr = await fetch(`/api/reports/${encodeURIComponent(rep.id)}/confirm`, { method: 'POST' });
        if (cr.ok) {
          const cd = await cr.json();
          rep.confirmations = cd.confirmations;
          renderObsMarkers();
          if (typeof toast === 'function') toast(`Signalement "${rep.weatherLabel}" confirmé (${rep.confirmations} avis).`);
        }
      } catch {}
    });
    const m = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([rep.longitude, rep.latitude]).addTo(map);
    OBS_MARKERS.push(m);
  }
}

function openReportWeatherModal() {
  $('#mTitle').textContent = 'Signaler la météo observée';
  let chosen = { code: 'rain', label: 'Pluie forte' };
  const opts = [
    { code: 'rain', label: 'Pluie forte', ic: 'rain' },
    { code: 'hail', label: 'Grêle', ic: 'snow' },
    { code: 'ice', label: 'Verglas', ic: 'snow' },
    { code: 'wind', label: 'Vent violent', ic: 'wind' },
    { code: 'storm', label: 'Orage', ic: 'storm' },
    { code: 'fog', label: 'Brouillard dense', ic: 'cloud' }
  ];
  $('#mBody').innerHTML = `
    <p class="note">Votre observation sera affichée sur la carte pour ${esc(S.name)} avec un badge de confirmation citoyenne.</p>
    <div class="obs-modal-grid">
      ${opts.map((o, i) => `<button type="button" class="obs-type-btn${i === 0 ? ' on' : ''}" data-code="${o.code}" data-label="${esc(o.label)}">${icon(o.ic)}<span>${esc(o.label)}</span></button>`).join('')}
    </div>
    <button type="button" class="btn" id="obsSubmitBtn" style="width:100%;margin-top:8px">Publier l’observation à ${esc(S.name)}</button>`;
  $('#modal')?.classList.add('on');
  $$('.obs-type-btn', $('#mBody')).forEach((b) => {
    b.addEventListener('click', () => {
      $$('.obs-type-btn', $('#mBody')).forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      chosen = { code: b.dataset.code, label: b.dataset.label };
    });
  });
  $('#obsSubmitBtn')?.addEventListener('click', async () => {
    const pos = GPS.pos || { lat: S.lat, lon: S.lon };
    try {
      const r = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: S.name,
          latitude: pos.lat,
          longitude: pos.lon,
          weatherCode: chosen.code,
          weatherLabel: chosen.label,
          emoji: '',
          temperature: S.w?.current?.temperature_2m ?? 12,
          intensity: 'OBSERVÉE',
          reporterPseudo: 'Observateur SkyMap'
        })
      });
      if (r.ok) {
        $('#modal')?.classList.remove('on');
        await loadWeatherReports();
        if (typeof toast === 'function') toast(`Observation "${chosen.label}" publiée.`);
      }
    } catch {
      if (typeof toast === 'function') toast('Envoi du signalement impossible.');
    }
  });
}

/* Favorite Places Custom Alert Rules */
async function checkFavoriteAlerts() {
  const entries = Object.entries(cfg.favAlerts || {});
  if (!entries.length) return;
  for (const [key, rule] of entries) {
    if (!rule || (!rule.freezeAlert && !rule.stormAlert)) continue;
    const p = cfg.places.find((x) => `${x.lat.toFixed(2)},${x.lon.toFixed(2)}` === key);
    if (!p) continue;
    try {
      const w = await fetchWeatherRaw(p.lat, p.lon);
      const tMin = w.daily?.temperature_2m_min?.[0];
      const code = w.current?.weather_code ?? 0;
      if (rule.freezeAlert && tMin != null && tMin <= 0) {
        if (typeof toast === 'function') toast(`Alerte favori ${p.name} : gel prévu (${fmtT(tMin)}).`);
        break;
      }
      if (rule.stormAlert && code >= 95) {
        if (typeof toast === 'function') toast(`Alerte favori ${p.name} : orages actifs.`);
        break;
      }
    } catch {}
  }
}
