/* iOS 本番 1.3.6 の 素材分析「波形表示」（GaugeMovieExporter.swift: MaterialOverlayMode / MaterialWaveTrace）を Canvas 2D に移植。
   表示だけ。判定・閾値・歌唱の点数は変えない。 */
(function (root) {
'use strict';
const STEP = 0.04, MODES = { both: '両方とも映す', wave: '波形のみ映す', meter: 'メーターのみ映す' };
const KEYS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",system-ui,sans-serif';
class Trace {
  constructor(frames) {
    const n = Math.floor((frames.length + 1) / 2), raw = new Array(n).fill(null);
    for (let i = 0; i < n; i++) { const a = frames[i * 2], b = frames[Math.min(frames.length - 1, i * 2 + 1)];
      const f = [a.hz, b.hz].find(h => h > 90 && h < 800); raw[i] = f === undefined ? null : 69 + 12 * Math.log2(f / 440); }
    const line = raw.slice(), stairs = raw.map(v => v === null ? null : Math.round(v));
    let prev = null;
    for (let i = 0; i < n; i++) { const p = raw[i]; if (p === null) continue;
      if (prev !== null && i - prev > 1) { const from = raw[prev]; for (let k = prev + 1; k < i; k++) { const x = (k - prev) / (i - prev); line[k] = from + (p - from) * x * x * (3 - 2 * x); } }
      prev = i; }
    let a = 0;
    while (a < n) {
      if (raw[a] === null) { a++; continue; }
      let b = a + 1; while (b < n && raw[b] !== null) b++;
      if (b - a >= 3) {
        const med = []; for (let i = a; i < b; i++) { const w = raw.slice(Math.max(a, i - 1), Math.min(b, i + 2)).filter(v => v !== null).sort((x, y) => x - y); med.push(w[w.length >> 1]); }
        let note = Math.round(med[0]), start = a, cand = null, next = 0;
        const hold = (end) => { if (end - start >= 3) for (let i = start; i < end; i++) stairs[i] = note; };
        for (let i = a + 1; i < b; i++) { const m = med[i - a], target = Math.round(m);
          if (Math.abs(m - note) <= 0.75 || target === note) { cand = null; continue; }
          if (cand !== target) { cand = target; next = i; }
          if (i - next + 1 >= 3) { hold(next); start = next; note = target; cand = null; } }
        hold(b);
      }
      a = b;
    }
    let last = null; for (let i = 0; i < n; i++) { if (stairs[i] !== null) last = stairs[i]; else if (line[i] !== null) stairs[i] = last; }
    this.trace = line; this.steps = stairs;
    const ps = line.filter(v => v !== null).concat(stairs.filter(v => v !== null));
    const l = ps.length ? Math.min(...ps) : 48, h = ps.length ? Math.max(...ps) : 81;
    this.low = l < 48 ? Math.floor(l) - 1 : 48; this.high = h > 81 ? Math.ceil(h) + 1 : 81;
    this.count = n;
  }
  pitch(t) {
    if (!isFinite(t) || t < 0) return null; const fr = t / STEP, i = Math.floor(fr + 1e-9);
    if (i < 0 || i >= this.count || this.trace[i] === null) return null; const a = this.trace[i], f = Math.max(0, fr - i);
    if (f < 1e-9) return a; if (i + 1 >= this.count || this.trace[i + 1] === null) return null; const b = this.trace[i + 1];
    const u = Math.abs(b - a) >= 1 ? f * f * (3 - 2 * f) : f; return a + (b - a) * u;
  }
  static bounds(w, h, both) { const height = 0.75 * Math.min(w * 0.337, h * (both ? 0.26 : 0.56)); return { x: w * 0.029, y: both ? h * 0.027 : (h - height) / 2, w: w * 0.942, h: height }; }
  draw(c, W, H, both, placement, t) {
    const box = Trace.bounds(W, H, both), s = box.w / 373, height = box.h; if (!(s > 0 && height > 0)) return;
    const low = this.low, high = this.high, maxY = box.y + box.h, maxX = box.x + box.w;
    const pad = Math.max(0, Math.min((height - 1) / 2, Math.max(11, Math.min(24, Math.round(height / s * 0.09))) * s)), left = box.x + 8 * s, right = maxX - 8 * s;
    const dw = Math.max(1, right - left), head = left + dw * 0.425, y = (p) => maxY - pad - (p - low) / (high - low) * (height - 2 * pad);
    const col = (r, g, b, a = 1) => 'rgba(' + Math.round(r * 255) + ',' + Math.round(g * 255) + ',' + Math.round(b * 255) + ',' + a + ')';
    const p = placement || {}, sc = isFinite(p.scale) ? Math.min(2.5, Math.max(0.2, p.scale)) : 1;
    const cx = p.x !== null && p.x !== undefined && isFinite(p.x) ? p.x * W : box.x + box.w / 2, cy = p.y !== null && p.y !== undefined && isFinite(p.y) ? p.y * H : box.y + box.h / 2;
    c.save(); c.translate(cx, cy); c.rotate(p.angle || 0); c.scale(sc, sc); c.translate(-(box.x + box.w / 2), -(box.y + box.h / 2));
    const r = Math.min(22 * s, height * 0.2); c.beginPath(); c.moveTo(box.x + r, box.y); c.arcTo(maxX, box.y, maxX, maxY, r); c.arcTo(maxX, maxY, box.x, maxY, r); c.arcTo(box.x, maxY, box.x, box.y, r); c.arcTo(box.x, box.y, maxX, box.y, r); c.closePath(); c.clip();
    c.fillStyle = col(0.141, 0.129, 0.18, 0.88); c.fillRect(box.x, box.y, box.w, box.h);
    c.lineWidth = Math.max(0.5, s);
    const lf = height / s < 150 ? 10 : 11, spacing = (height - 2 * pad) / (s * (high - low)), every = [3, 4, 6, 12, 24].find(e => e * spacing >= lf + 4) || 24;
    for (let pitch = Math.ceil(low); pitch <= Math.floor(high); pitch++) { const py = y(pitch);
      c.strokeStyle = pitch % 12 === 0 ? col(105 / 255, 67 / 255, 98 / 255) : col(1, 1, 1, 12 / 255); c.beginPath(); c.moveTo(box.x, py); c.lineTo(maxX, py); c.stroke();
      if (pitch % every === 0) { c.font = (lf * s) + 'px ' + FONT; c.fillStyle = 'rgb(165,140,170)'; c.textBaseline = 'top'; c.textAlign = 'left'; c.fillText(KEYS[(pitch % 12 + 12) % 12] + (Math.floor(pitch / 12) - 1), maxX - 30 * s, py - (lf / 2 + 3) * s); } }
    const pink = col(1, 0.62, 0.84), teal = col(0.40, 1, 0.90, 0.96), muted = col(0.69, 0.64, 0.74, 0.8);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const g = c.createLinearGradient(head, maxY, head, box.y); g.addColorStop(0, 'rgb(59,196,224)'); g.addColorStop(0.5, 'rgb(166,120,255)'); g.addColorStop(1, 'rgb(242,133,190)');
    c.strokeStyle = g; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(head, box.y + pad); c.lineTo(head, maxY - pad); c.stroke();
    const a0 = Math.max(0, Math.floor((t - 2.55) / STEP)), b0 = Math.min(this.count - 1, Math.ceil((t + 3.45) / STEP)), x = (tt) => head + (tt - t) * dw / 6;
    const stair = new Path2D(), wave = new Path2D(); let prior = null, prevStep = null;
    for (let i = a0; i <= b0; i++) { const time = i * STEP, xx = x(time), st = this.steps[i];
      if (st !== null) { const yy = y(st); if (prevStep !== null) { if (prevStep !== yy) stair.lineTo(xx, yy); } else stair.moveTo(xx, yy); stair.lineTo(x(time + STEP), yy); prevStep = yy; } else prevStep = null;
      const m = this.trace[i];
      if (m !== null) { const px = xx, py = y(m);
        if (prior) { if (Math.abs(prior.m - m) >= 1) { const dx = (px - prior.x) / 3; wave.bezierCurveTo(prior.x + dx, prior.y, px - dx, py, px, py); } else wave.lineTo(px, py); }
        else { wave.moveTo(px, py); wave.lineTo(px, py); }
        prior = { x: px, y: py, m }; } else prior = null; }
    const stroke = (path, color, width) => { c.strokeStyle = color; c.lineWidth = width * s; c.stroke(path); };
    const plotY = box.y + pad, plotH = height - 2 * pad;
    c.save(); c.beginPath(); c.rect(head, plotY, Math.max(0, right - head), plotH); c.clip(); stroke(stair, col(151 / 255, 139 / 255, 166 / 255, 0.25), 4.8); stroke(stair, muted, 2.6); c.restore();
    c.save(); c.beginPath(); c.rect(left, plotY, Math.max(0, head - left), plotH); c.clip();
    for (const [w, a] of [[17, 0.035], [12, 0.065], [8, 0.095]]) stroke(stair, col(67 / 255, 1, 226 / 255, a), w);
    for (const [w, a] of [[14, 0.045], [9, 0.08], [5.5, 0.125]]) stroke(wave, col(1, 77 / 255, 182 / 255, a), w);
    stroke(stair, teal, 5.2); stroke(wave, pink, 2.6); c.restore();
    const pitch = this.pitch(t);
    if (pitch !== null) { const ez = (v) => { const u = Math.min(1, Math.max(0, v)); return u * u * (3 - 2 * u); };
      const pos = Math.min(1, Math.max(0, (pitch - 52) / 22)), red = ez((pos - 1 / 3) * 6) * (1 - ez((pos - 2 / 3) * 6));
      const py = Math.min(maxY - pad, Math.max(plotY, y(pitch))), gg = Math.round(241 - 158 * red), bb = Math.round(250 - 144 * red), tint = (a) => 'rgba(255,' + gg + ',' + bb + ',' + a + ')';
      const halo = c.createRadialGradient(head, py, 3 * s, head, py, 14 * s); halo.addColorStop(0, tint(0.6)); halo.addColorStop(0.23, tint(0.27)); halo.addColorStop(0.55, tint(0.11)); halo.addColorStop(1, tint(0));
      c.fillStyle = halo; c.beginPath(); c.arc(head, py, 14 * s, 0, Math.PI * 2); c.fill();
      c.fillStyle = tint(1); c.beginPath(); c.arc(head, py, 4 * s, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
}
/** MaterialWaveTrace.artwork: mode 'meter' | 'both' | 'wave'. appearance は gauge.js と同じ（analysis/stacked をここで付ける）。 */
function render(ctx, w, h, state, range, appearance, t, mode, trace, wavePlacement) {
  const G = root.PMGauge, a = Object.assign({}, appearance, { analysis: true, stacked: mode === 'both' });
  if (mode !== 'both' && mode !== 'wave') { G.render(ctx, w, h, state, range, a); return; }
  if (mode === 'both') G.render(ctx, w, h, state, range, a); else ctx.clearRect(0, 0, w, h);
  if (trace) trace.draw(ctx, w, h, mode === 'both', wavePlacement, t);
}
const hasWave = (frames) => !!(frames && frames.some(f => f.hz > 90 && f.hz < 800));
root.PMWave = { Trace, render, MODES, hasWave };
})(typeof window !== 'undefined' ? window : globalThis);
