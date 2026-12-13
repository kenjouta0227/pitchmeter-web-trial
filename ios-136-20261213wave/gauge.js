/* Port of GaugeArtwork.render + GaugePlacement (GaugeMovieExporter.swift / GaugePlacementEditor.swift) to Canvas 2D.
   appearance = { maximumSeconds, vertical, branding, placement:{x,y,scale,angle} } (same rules as GaugeAppearance). */
(function (root) {
'use strict';
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",system-ui,sans-serif';
const DISCLAIMER = '表示は音の高さに基づく目安です。発声や音域には個人差があります';
const BRAND_NAME = '@kenjouwasanoyatsura_';
let brand = null;
function setBrand(img) { brand = img && img.naturalWidth ? img : null; }
function norm(a) {
  if (typeof a === 'boolean' || a === undefined || a === null) return { maximumSeconds: 300, vertical: !!a, branding: false, placement: null };
  return a;
}
const A = {
  fixed: (a) => a.maximumSeconds !== 300,
  isVertical: (a) => a.maximumSeconds === 300 && !!a.vertical,
  showsBrand: (a) => a.maximumSeconds === 40 || !!a.branding,
};
const safeScale = (p) => (p && isFinite(p.scale)) ? Math.min(2.5, Math.max(0.2, p.scale)) : 1;
function bounds(w, h, a) {
  if (A.isVertical(a)) return { x: w * 0.03, y: h * 0.12, w: w * 0.32, h: h * 0.62 };
  // iOS 1.3.6 GaugePlacement.bounds(analysis:stacked:): 素材分析は gw = min(w*0.9, h*(stacked ? 1.20 : 1.65))
  const gw = a.analysis ? Math.min(w * 0.9, h * (a.stacked ? 1.20 : 1.65)) : w * 0.9, ph = gw * ((A.showsBrand(a) ? 0.34 : 0.245) + (A.fixed(a) ? 0.04 : 0));
  return { x: (w - gw) / 2 - gw * 0.02, y: h - ph - h * 0.055 - gw * 0.015, w: gw * 1.04, h: ph };
}
function center(p, w, h, b) {
  return { x: p && p.x !== null && p.x !== undefined && isFinite(p.x) ? p.x * w : b.x + b.w / 2,
           y: p && p.y !== null && p.y !== undefined && isFinite(p.y) ? p.y * h : b.y + b.h / 2 };
}
let BM = null;
function badgeMeasures(C) { // GaugeArtwork.badgeMeasures: 全ラベル・全音名の最大幅（太字100pt基準）
  if (BM) return BM; const cv = document.createElement('canvas').getContext('2d'); cv.font = '700 100px ' + FONT;
  const keys = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], pitches = [];
  for (const p of ['low×2', 'low', 'mid1', 'mid2', 'hi', 'hihi', 'hihihi']) for (const k of keys) pitches.push(p + k);
  const wd = (l) => Math.max.apply(null, l.map((t) => cv.measureText(t).width)) / 100;
  BM = { voice: wd(['—', '地声', 'ミックス', '裏声', '裏声orミックス']), note: wd(pitches) }; return BM;
}
function render(ctx, w, h, state, range, appearance) {
  const C = root.PMCore, a = norm(appearance), p = a.placement || { scale: 1, angle: 0 };
  ctx.clearRect(0, 0, w, h);
  const b = bounds(w, h, a), c = center(p, w, h, b);
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(p.angle || 0); const s = safeScale(p); ctx.scale(s, s); ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
  const text = (str, x, baseline, font, alpha) => {
    ctx.font = `600 ${font}px ${FONT}`; ctx.fillStyle = `rgba(255,255,255,${alpha === undefined ? 1 : alpha})`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(str, x, baseline);
  };
  const rr = (x, y, ww, hh, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + ww, y, x + ww, y + hh, r); ctx.arcTo(x + ww, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + ww, y, r); ctx.closePath(); };
  const an = !!a.analysis;
  const panel = (x, y, ww, hh, r, al) => { ctx.fillStyle = an ? 'rgba(18,16,25,' + (al === undefined ? 0.78 : al) + ')' : 'rgba(14,13,18,0.78)'; rr(x, y, ww, hh, r); ctx.fill(); };
  const bar = (x, y, ww, hh, vert) => { ctx.save(); rr(x, y, ww, hh, Math.min(ww, hh) / 2); ctx.clip();
    const g = vert ? ctx.createLinearGradient(x, y + hh, x, y) : ctx.createLinearGradient(x, y, x + ww, y);
    g.addColorStop(0, 'rgb(59,196,224)'); g.addColorStop(0.5, 'rgb(166,120,255)'); g.addColorStop(1, 'rgb(255,140,107)');
    ctx.fillStyle = g; ctx.fillRect(x, y, ww, hh); ctx.restore(); };
  const icon = (x, y, ww, hh) => { if (!brand) return; ctx.save(); ctx.beginPath();
    ctx.ellipse(x + ww * 0.084 + ww * 0.416, y + hh * 0.032 + hh * 0.468, ww * 0.416, hh * 0.468, 0, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(brand, x, y, ww, hh); ctx.restore(); };
  const fixed = A.fixed(a), vertical = A.isVertical(a);
  const position = Math.min(1, Math.max(0, (state.midi - range.low) / (range.high - range.low))); // iOS 1.3.6 GaugeArtwork.render: 最低〜最高の直線（TL4Display.pointerPosition は役割判定にだけ使う）
  const cen = (range.split1 + range.split2) / 2, half = (range.split2 - range.split1) / 2;
  let near = Math.min(1, Math.max(0, 1 - Math.abs(state.midi - cen) / half)), mix = near * near * (3 - 2 * near);
  if (!fixed && state.midi > cen) {
    const hold = range.low + (range.high - range.low) * Math.max((cen - range.low) / (range.high - range.low), vertical ? 0.73 : 2 / 3);
    near = Math.min(1, Math.max(0, (state.midi - hold) / (range.high - hold))); mix = 1 - near * near * (3 - 2 * near);
  }
  function pointer(x, y, radius, unit, vert) {
    if (!(state.opacity > 0.002)) return;
    ctx.save(); ctx.globalAlpha = state.opacity;
    const fill = `rgb(${255 * (1 - 0.14 * mix)},${255 * (1 - 0.76 * mix)},${255 * (1 - 0.70 * mix)})`;
    ctx.shadowBlur = unit * 0.018; ctx.shadowColor = `rgba(${255 * (1 - 0.03 * mix)},${255 * (1 - 0.78 * mix)},${255 * (1 - 0.67 * mix)},${0.16 + 0.49 * mix})`;
    ctx.strokeStyle = fill; ctx.lineWidth = unit * 0.004;
    ctx.beginPath(); if (vert) { ctx.moveTo(x - radius * 1.7, y); ctx.lineTo(x + radius * 1.7, y); } else { ctx.moveTo(x, y - radius * 1.7); ctx.lineTo(x, y + radius * 1.7); } ctx.stroke();
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgb(255,245,242)'; ctx.stroke(); ctx.restore();
  }
  const note = (hz) => C.noteLabel(hz);
  // ---- iOS 1.3.6 素材分析の表示（GaugeArtwork.render analysis:true） ----
  const BADGE_COLOR = { '地声': [59, 196, 224], 'ミックス': [166, 120, 255], '裏声': [255, 140, 107], '裏声orミックス': [219, 133, 191] };
  const measures = badgeMeasures(C);
  function badge(x, y, font, maxWidth, ceiling) {
    const pitch = state.hz > 0 && state.readoutAlpha > 0 ? note(state.hz) : '';
    const name = (state.readoutAlpha > 0.01 && label) ? label : '—';
    const rgb = (BADGE_COLOR[name] || [72, 67, 78]).join(',');
    const voice = font * measures.voice, noteW = font * measures.note;
    const dot = font * 0.25, inset = font * 0.73, gap = font * 0.46, padding = 2 * dot + gap + 2 * inset, total = voice + padding + gap + noteW;
    const k = Math.min(1, maxWidth / Math.max(1, total)), r = font * 0.96, start = -total / 2, l = start + noteW + gap;
    ctx.font = '700 ' + font + 'px ' + FONT; const width = ctx.measureText(name).width + padding;
    ctx.save(); ctx.globalAlpha = pitch ? state.readoutAlpha : 1;
    ctx.translate(x, ceiling === undefined ? y : Math.min(y, ceiling - font * k)); ctx.scale(k, k);
    rr(l, -r, width, 2 * r, r); ctx.fillStyle = 'rgba(' + rgb + ',0.22)'; ctx.fill(); ctx.strokeStyle = 'rgba(' + rgb + ',0.70)'; ctx.lineWidth = font * 0.075; ctx.stroke();
    ctx.save(); ctx.shadowBlur = font * 0.33; ctx.shadowColor = 'rgb(' + rgb + ')'; ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.beginPath(); ctx.arc(l + inset + dot, 0, dot, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(name, l + inset + 2 * dot + gap, 0); ctx.fillText(pitch, start, 0);
    ctx.restore();
  }
  function analysisGuides(pos, lab) {
    const g = ['地声', 'ミックス', '裏声']; if (!lab) return g;
    const fal = lab === '裏声' || lab === '裏声orミックス', l = 1 / 3, r = 2 / 3;
    const slot = Math.abs(pos - l) < 1e-12 ? (fal ? 1 : -1) : Math.abs(pos - r) < 1e-12 ? (lab === '地声' ? 1 : -1) : pos < l ? 0 : pos < r ? 1 : 2;
    if (slot >= 0) g[slot] = lab;
    if ((slot === 0 && fal && pos > 1 / 6) || (slot === 2 && lab === '地声' && pos < 5 / 6)) g[1] = lab;
    return g;
  }
  function analysisDisclaimer(x, y, font, limit) {
    const str = '音の高さ表示は目安です。発声や音域には個人差があります。';
    ctx.font = '600 ' + font + 'px ' + FONT; const actual = ctx.measureText(str).width;
    text(str, x, y, font * Math.min(1, limit / Math.max(1, actual)), 0.82);
  }
  const label = C.REG_LABEL[state.register];
  const showRegister = root.PMMeterLabels.active(label, state.readoutAlpha);
  if (vertical) {
    const x = w * 0.15, y = h * 0.18, length = h * 0.5, bw = w * 0.032, py = h * 0.68 - position * h * 0.5;
    panel(w * 0.03, h * 0.12, w * 0.32, h * 0.62, w * 0.025, an ? 0.72 : 0.78);
    bar(x - bw / 2, y, bw, length, true);
    if (an || !showRegister) for (const [str, yy] of [['裏声', h * 0.195], ['ミックス', h * 0.405], ['地声', h * 0.64]]) Array.from(str).forEach((ch, i) => text(ch, w * 0.095, yy + i * w * 0.034, w * 0.027));
    pointer(x, py, w * 0.022, w, true);
    if (state.readoutAlpha > 0) { text(state.hz.toFixed(1) + ' Hz', w * 0.255, py - w * 0.006, w * 0.027, state.readoutAlpha); if (!an) text(note(state.hz), w * 0.255, py + w * 0.030, w * 0.030, state.readoutAlpha);
      if (!an && showRegister) text(label, w * 0.255, py + w * 0.064, label.length > 4 ? w * 0.019 : w * 0.027, state.readoutAlpha); }
    if (an) badge(w * 0.19, h * 0.101, Math.min(w * 0.034, h * 0.038), w * 0.30, h * 0.12 - Math.max(2, w * 0.004));
    text('最高音', w * 0.255, h * 0.145 + w * 0.03, w * 0.022); text(note(range.acceptedHigh), w * 0.255, h * 0.145, w * 0.024);
    text('最低音', w * 0.255, h * 0.71 + w * 0.03, w * 0.022); text(note(range.acceptedLow), w * 0.255, h * 0.71, w * 0.024);
    if (A.showsBrand(a) && brand) { const ih = w * 0.055, iw = ih * brand.naturalWidth / brand.naturalHeight; icon(w * 0.15 - iw / 2, h * 0.716 - ih / 2, iw, ih); }
    ctx.restore();
    if (an) analysisDisclaimer(w / 2, h * 0.93, Math.min(w * 0.032, h * 0.034), w * 0.91);
    else { text('表示は音の高さに基づく目安です。', w / 2, h * 0.93, w * 0.024); text('発声や音域には個人差があります', w / 2, h * 0.95, w * 0.024); }
    return;
  }
  const gw = b.w / 1.04, ph = b.h, left = (w - gw) / 2, top = h - ph - h * 0.055;
  let hdrTop = 0, hdrBottom = 0;
  if (an) { // GaugePlacement.outerFrame + 縁取り
    const rx = b.x - gw * 0.013, ry = b.y - gw * 0.100, rw = gw * 1.066, rh = b.h + gw * 0.117, seam = (b.y - ry) / rh; hdrTop = ry; hdrBottom = b.y;
    ctx.save(); rr(rx, ry, rw, rh, gw * 0.039); ctx.clip();
    const bg = ctx.createLinearGradient(0, ry, 0, ry + rh); bg.addColorStop(0, 'rgba(18,16,25,0.66)'); bg.addColorStop(seam, 'rgba(18,16,25,0.66)'); bg.addColorStop(seam, 'rgba(18,16,25,0.72)'); bg.addColorStop(1, 'rgba(18,16,25,0.72)');
    ctx.fillStyle = bg; ctx.fillRect(rx, ry, rw, rh); ctx.restore();
    const bd = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh); bd.addColorStop(0, 'rgba(187,124,232,0.72)'); bd.addColorStop(1, 'rgba(242,133,190,0.72)');
    rr(rx, ry, rw, rh, gw * 0.039); ctx.strokeStyle = bd; ctx.lineWidth = gw * 0.008; ctx.stroke();
  } else panel(left - gw * 0.02, top - gw * 0.015, gw * 1.04, ph, gw * 0.025);
  if (state.readoutAlpha > 0) {
    const str = state.hz.toFixed(1) + ' Hz' + (an || a.maximumSeconds === 40 ? '' : '  ·  ' + note(state.hz)) + (an ? '' : (showRegister ? '  ·  ' + label : ''));
    ctx.font = `600 ${gw * 0.032}px ${FONT}`; const rw = ctx.measureText(str).width;
    text(str, Math.max(left + rw / 2 + gw * 0.01, Math.min(left + gw - rw / 2 - gw * 0.01, left + position * gw)), top + gw * 0.038, gw * 0.032, state.readoutAlpha);
  }
  if (an) badge(w / 2, (hdrTop + hdrBottom) / 2, gw * 0.041, gw * 0.88);
  if (an || !showRegister) { const gl = analysisGuides(position, an && state.hz > 0 && state.opacity > 0.002 && showRegister ? label : null); [left + gw / 6, w / 2, left + gw * 5 / 6].forEach((x, i) => text(gl[i], x, top + gw * 0.092, gw * 0.026)); }
  const gy = top + gw * 0.123, gh = gw * 0.028;
  bar(left, gy, gw, gh, false);
  pointer(left + position * gw, gy + gh / 2, gw * 0.019, gw, false);
  if (fixed) { text('最低音 ' + note(range.acceptedLow), left + gw * 0.16, top + gw * 0.202, gw * 0.022); text('最高音 ' + note(range.acceptedHigh), left + gw * 0.84, top + gw * 0.202, gw * 0.022); }
  else { text('最低音 ' + note(range.acceptedLow), left + gw * 0.14, top + gw * 0.18, gw * 0.022); text('最高音 ' + note(range.acceptedHigh), left + gw * 0.86, top + gw * 0.18, gw * 0.022); }
  if (an) analysisDisclaimer(w / 2, top + gw * (0.219 + (fixed ? 0.04 : 0)), gw * 0.029, gw * 0.94);
  else text(DISCLAIMER, w / 2, top + gw * (0.207 + (fixed ? 0.04 : 0)), gw * 0.018);
  if (A.showsBrand(a) && brand) {
    const ih = gw * 0.065, iw = ih * brand.naturalWidth / brand.naturalHeight;
    icon(left + gw * 0.02, top + gw * (0.25 + (fixed ? 0.04 : 0)), iw, ih);
    ctx.font = `600 ${gw * 0.024}px ${FONT}`; const raw = ctx.measureText(BRAND_NAME).width, fs = gw * 0.024 * Math.min(1, gw * 0.72 / raw);
    text(BRAND_NAME, left + gw * 0.115 + Math.min(raw, gw * 0.72) / 2, top + gw * (0.294 + (fixed ? 0.04 : 0)), fs);
  }
  ctx.restore();
}
root.PMGauge = { render, bounds, center, safeScale, setBrand, A, DISCLAIMER, BRAND_NAME,
  emptyState: () => ({ midi: 66, opacity: 0, hz: 0, readoutAlpha: 0, register: 0, mixBandAlpha: 1, uraBandAlpha: 1, chestBandAlpha: 1 }) };
})(typeof self !== 'undefined' ? self : this);
