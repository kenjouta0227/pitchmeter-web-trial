/* ピッチメーター 都度分析版（?improve=1 のときだけ）。素材や1つのデータに合わせた固定の線は使わない。
   録音（リアルタイムではその時点までの演奏）ごとに、声の高さで区切った「音（ノート）」ごとに声質と音の繋がりを見て、
   その人のその演奏の中での分布から判定を組み直す。本番 iOS 1.3.6 の判定（core.js）は出発点として使う。
   はっきりした裏声だけ 裏声。あいまいな所は 裏声orミックス。高さの固定線で地声を決めない。 */
(function (root) {
'use strict';
let LIVE = false;
const C = root.PMCore; if (!C || C.__improveAna) return;
const R = C.REG;
C.__improveAna = true;
function fin(v) { return typeof v === 'number' && isFinite(v); }
function med(a) { a = a.filter(fin).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }
function wmed(v, w) { const p = []; for (let i = 0; i < v.length; i++) if (fin(v[i])) p.push([v[i], w[i]]); if (!p.length) return NaN; p.sort((a, b) => a[0] - b[0]); const tot = p.reduce((s, x) => s + x[1], 0); let c = 0; for (const x of p) { c += x[1]; if (c >= tot / 2) return x[0]; } return p[p.length - 1][0]; }
function wq(v, w, q) { const p = []; for (let i = 0; i < v.length; i++) if (fin(v[i])) p.push([v[i], w[i]]); if (!p.length) return NaN; p.sort((a, b) => a[0] - b[0]); const tot = p.reduce((s, x) => s + x[1], 0); let c = 0; for (const x of p) { c += x[1]; if (c >= tot * q) return x[0]; } return p[p.length - 1][0]; }
function pct(v, q) { v = v.filter(fin).sort((a, b) => a - b); if (!v.length) return NaN; const h = (v.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h); return v[lo] + (v[hi] - v[lo]) * (h - lo); }
function pctile(v, p) { // numpy と同じ線形補間
  v = v.slice().sort((a, b) => a - b); const h = (v.length - 1) * p / 100, lo = Math.floor(h); return v[lo] + ((v[Math.min(lo + 1, v.length - 1)]) - v[lo]) * (h - lo); }
function otsu(v) {
  v = v.filter(fin); if (v.length < 6) return [null, 0];
  const u = Array.from(new Set(Array.from({ length: 60 }, (_, k) => pctile(v, 2 + 96 * k / 59)))).sort((a, b) => a - b);
  let best = -1, bt = null;
  for (const t of u) { const a = v.filter(x => x < t), b = v.filter(x => x >= t); if (a.length < 2 || b.length < 2) continue; const w = a.length * b.length / (v.length * v.length), ma = a.reduce((s, x) => s + x, 0) / a.length, mb = b.reduce((s, x) => s + x, 0) / b.length, s = w * (ma - mb) * (ma - mb); if (s > best) { best = s; bt = t; } }
  if (bt === null) return [null, 0];
  const a = v.filter(x => x < bt), b = v.filter(x => x >= bt), m = v.reduce((s, x) => s + x, 0) / v.length, sd = Math.sqrt(v.reduce((s, x) => s + (x - m) * (x - m), 0) / v.length);
  return [bt, (b.reduce((s, x) => s + x, 0) / b.length - a.reduce((s, x) => s + x, 0) / a.length) / (sd + 1e-9)];
}
const P = { sepq: 1.0, qhi: 0.5, qmin: 0.2, qabs: 0.8, qprod: 0.3, qover: 0.5, mixfrac: 0.05, sepp: 1.0, dnmix: 0.5, tol: 0.1, dnchest: 0.35, nearfal: 1.0, pcheat: true, sephe: 1.0, dnpc: 0.3, weakst: 4.5 };
// 音ごとに その演奏全体（リアルタイムでは今まで）の中で判定を組み直す
function classify(F) {
  const n = F.length, out = new Array(n).fill(null);
  // リアルタイム: AI の裏声らしさがまだ確定していない音（出たばかり）は裏声にしない。本番が地声/ミックスと言うならそれ、それ以外は 裏声orミックス
  for (let i = 0; i < n; i++) if (!fin(F[i].qa)) out[i] = F[i].pchest >= 0.5 ? R.chest : (F[i].pmix >= 0.5 ? R.mix : R.uraOrMix);
  const qv = F.map(f => f.qa), [tq, sep] = otsu(qv), hi = pct(qv, 0.9);
  for (let i = 0; i < n; i++) {
    if (out[i] !== null) continue;
    const f = F[i]; let fal = false;
    if (tq !== null && sep >= P.sepq && hi >= P.qhi && f.qa >= tq && f.qa >= P.qmin) fal = true;
    if ((tq === null || sep < P.sepq) && f.qa >= P.qabs) fal = true;
    if (f.pfal >= 0.5 && f.qa >= P.qprod) fal = true;
    if (fal && f.pchest < 0.5) out[i] = R.falsetto;
  }
  const rest = []; for (let i = 0; i < n; i++) if (out[i] === null) rest.push(i);
  const finish = () => {
    // 出たばかりの音（AIの点数がまだ）: この演奏で地声と分かっている音の高さ帯（下から75%）以下で、芯の強いミックス音色でなければ地声
    const yg = [], ch = []; for (let i = 0; i < n; i++) { if (!fin(F[i].qa)) { if (out[i] === R.uraOrMix && F[i].pchest < 0.5 && F[i].pmix < 0.5) yg.push(i); } else if (out[i] === R.chest) ch.push(i); }
    if (yg.length && ch.length >= 2) { const lq = wq(ch.map(i => Math.log2(F[i].hz)), ch.map(i => F[i].n), 0.75); for (const i of yg) if (Math.log2(F[i].hz) <= lq + P.tol && !(fin(F[i].dn) && F[i].dn >= P.dnchest)) out[i] = R.chest; }
    const pc = []; for (let i = 0; i < n; i++) if (F[i].pchest >= 0.5) pc.push(i);
    if (pc.length && P.pcheat) {
      const hv = []; for (const i of pc) if (fin(F[i].he)) for (let k = 0; k < F[i].n; k++) hv.push(F[i].he);
      const [t, s] = otsu(hv);
      if (t !== null && s >= P.sephe) for (const i of pc) if (out[i] === R.chest && fin(F[i].he) && F[i].he >= t && (fin(F[i].dn) ? F[i].dn : 0) >= P.dnpc) out[i] = R.uraOrMix;
    }
    const fl = []; for (let i = 0; i < n; i++) if (out[i] === R.falsetto) fl.push(Math.log2(F[i].hz));
    if (fl.length) for (let i = 0; i < n; i++) if (out[i] === R.chest && F[i].pchest < 0.5) { const d = Math.min(...fl.map(x => Math.abs(Math.log2(F[i].hz) - x))) * 12; if (d <= P.nearfal) out[i] = R.uraOrMix; }
    // 伴奏入りなどで AI の裏声らしさが弱く、はっきりした裏声がほとんど見つからない演奏では、地声と決めた音のうち、この演奏の低い地声（倍音の少ない音）よりかなり高い音は地声と決めつけず 裏声orミックス
    const all = Array.from({length:n},(_,i)=>i), totN = all.reduce((s, i) => s + F[i].n, 0);
    const weak = !LIVE && !(hi >= P.qhi) && all.filter(i => out[i] === R.falsetto).reduce((s, i) => s + F[i].n, 0) < 0.06 * totN;
    if (weak) {
      const low = all.filter(i => out[i] === R.chest && fin(F[i].he) && F[i].he < -6);
      if (low.length >= 2) { const ref = wq(low.map(i => Math.log2(F[i].hz)), low.map(i => F[i].n), 0.75); for (const i of all) if (out[i] === R.chest && F[i].pchest < 0.5 && Math.log2(F[i].hz) > ref + P.weakst / 12) out[i] = R.uraOrMix; }
    }
    return out;
  };
  if (!rest.length) return finish();
  for (const i of rest) { const f = F[i]; if (f.pchest >= 0.5 && !(f.qa >= P.qover)) out[i] = R.chest; else if (f.pmix >= 0.5) out[i] = R.mix; else if (f.pfal >= 0.5) out[i] = R.uraOrMix; }
  const und = rest.filter(i => out[i] === null);
  if (!und.length) return finish();
  const sum = a => a.reduce((s, i) => s + F[i].n, 0);
  const mixev = sum(rest.filter(i => out[i] === R.mix)), tot = sum(rest);
  if (mixev < P.mixfrac * tot && !rest.some(i => F[i].pmix >= 0.3)) { for (const i of und) out[i] = R.chest; return finish(); }
  const chestpr = rest.filter(i => out[i] === R.chest);
  const lh = i => Math.log2(F[i].hz), vals = [];
  for (const i of rest) for (let k = 0; k < F[i].n; k++) vals.push(lh(i));
  const [tp, sepp] = otsu(vals);
  const lowmix = chestpr.length ? wmed(chestpr.map(lh), chestpr.map(i => F[i].n)) : null;
  for (const i of und) {
    const f = F[i], dn = fin(f.dn) ? f.dn : 0;
    if (tp !== null && sepp >= P.sepp && lh(i) < tp && !(dn >= P.dnmix && f.pmix > 0)) out[i] = R.chest;
    else if (chestpr.length && lh(i) <= lowmix + P.tol && dn < P.dnchest) out[i] = R.chest;
    else if (!chestpr.length && mixev < P.mixfrac * tot) out[i] = R.chest;
    else out[i] = R.uraOrMix;
  }
  return finish();
}
function segFeat(s) {
  const cnt = [0, 0, 0, 0]; for (const r of s) { if (r.r0 === R.chest) cnt[0]++; else if (r.r0 === R.falsetto) cnt[1]++; else if (r.r0 === R.mix || r.r0 === R.uraMix || r.r0 === R.uraOrMix) cnt[2]++; }
  const fq = s.filter(r => r.fresh !== false); return { hz: med(s.map(r => r.hz)), he: med(s.map(r => r.he)), dn: med(s.map(r => r.dn)), qa: fq.length >= Math.min(3, s.length) ? med(fq.map(r => r.qa)) : NaN, n: s.length, pchest: cnt[0] / s.length, pfal: cnt[1] / s.length, pmix: cnt[2] / s.length };
}
// 音の区切り: 0.12 秒より長い切れ目、または 1 半音より大きい高さの飛び
function segments(rows) { const segs = []; let cur = []; for (const r of rows) { if (cur.length) { const p = cur[cur.length - 1]; if (r.t - p.t > 0.12 || Math.abs(12 * Math.log2(r.hz / p.hz)) > 1.0) { segs.push(cur); cur = []; } } cur.push(r); } if (cur.length) segs.push(cur); return segs; }
function runAll(rows) { const segs = segments(rows); const out = classify(segs.map(segFeat)); segs.forEach((s, k) => { for (const r of s) { r.g.register = out[k]; r.g.uraSure = out[k] === R.falsetto; r.g.improved = 41; } }); }

// 曲解析
const attach = C.attachRegister;
C.attachRegister = function (frames, mono, onProgress, personal, sound) {
  const out = attach.apply(this, arguments);
  if (!out.length) return out;
  const cl = new C.RegisterClassifier(44100, personal && personal.yinMinHz ? { yinMinHz: personal.yinMinHz } : null);
  const dense = [], hE = []; const n = cl.frameLength;
  const dm = f => (!(f.f0 > 0) || !isFinite(f.h1h2) || !isFinite(f.hrichDb)) ? -1 : (f.h1h2 <= -6 && C.RegisterClassifier.hrichEffective(f) >= 5 ? 1 : 0);
  for (let s = 0; s < mono.length - n; s += cl.hop) { const f = cl.features(mono, s, false); dense.push(dm(f)); hE.push(f.f0 > 0 ? C.RegisterClassifier.hrichEffective(f) : NaN); }
  const mw = (a, lo, hi) => { const x = []; for (let k = Math.max(0, lo); k <= Math.min(a.length - 1, hi); k++) if (isFinite(a[k])) x.push(a[k]); return med(x); };
  const fr = (a, b) => { let k = 0, d = 0; for (let i = Math.max(0, a); i <= Math.min(dense.length - 1, b); i++) if (dense[i] >= 0) { k++; if (dense[i] > 0) d++; } return k ? d / k : NaN; };
  const first = (n / 2) / 44100, hop = cl.hop / 44100, raw = sound && sound.p2 ? { t0: sound.t0, hop: sound.hop, p: sound.p2 } : null, w = Math.round(0.25 / hop);
  const rows = [];
  for (const g of out) {
    if (!(g.hz > 0)) continue;
    const i = Math.floor((g.seconds - first) / hop + 1e-9);
    const qA = sound && sound.p ? C.soundQ(sound, g.seconds) : NaN, qB = raw ? C.soundQ(raw, g.seconds) : NaN;
    rows.push({ fresh: true, t: g.seconds, hz: g.hz, he: mw(hE, i - 4, i + 4), dn: fr(i - w, i + w), qa: Math.max(isFinite(qA) ? qA : 0, isFinite(qB) ? qB : 0), r0: g.register, g });
  }
  if (rows.length) runAll(rows);
  return out;
};
// リアルタイム: 今までに出たフレームで毎回組み直す。表示済みの過去は変えられないので、今の音だけ新しい判定にする（同じ音の中はそろえる）
const RF = C.RegisterClassifier.prototype.features;
C.RegisterClassifier.prototype.features = function (mono, s, live) {
  const f = RF.apply(this, arguments);
  if (live === true) { const b = this.__ab || (this.__ab = { e: [], d: [] }); const dm = (!(f.f0 > 0) || !isFinite(f.h1h2) || !isFinite(f.hrichDb)) ? -1 : (f.h1h2 <= -6 && C.RegisterClassifier.hrichEffective(f) >= 5 ? 1 : 0); b.e.push(f.f0 > 0 ? C.RegisterClassifier.hrichEffective(f) : NaN); b.d.push(dm); }
  return f;
};
const PS = C.LivePitchStream.prototype, fn0 = PS.finalize;
PS.finalize = function (f) { LIVE = true;
  const g = fn0.call(this, f);
  if (!g || !(g.hz > 0)) return g;
  const bb = this.cl && this.cl.__ab; if (!bb) return g;
  const t = f.seconds, i = Math.min(bb.e.length - 1, Math.floor((t - this.firstCenter) / this.stateHop + 1e-9)), w = Math.round(0.25 / this.stateHop);
  const mw = (a, lo, hi) => { const x = []; for (let k = Math.max(0, lo); k <= Math.min(a.length - 1, hi); k++) if (isFinite(a[k])) x.push(a[k]); return med(x); };
  let k = 0, d = 0; for (let j = Math.max(0, i - w); j <= Math.min(bb.d.length - 1, i + 3); j++) if (bb.d[j] >= 0) { k++; if (bb.d[j] > 0) d++; }
  const st = this.__ada || (this.__ada = { rows: [], pend: [], cache: null, since: 0 });
  if (st.rows.length && t < st.rows[st.rows.length - 1].t - 0.5) { st.rows = []; st.pend = []; st.cache = null; }
  // AI の点数は 0.1 秒ごとの窓で少し遅れて届く。まだ窓が無い間は「確定していない」として、届いた後で取り直す
  const q0 = this.sound ? C.soundQ(this.sound, t) : NaN, stale0 = C.soundQ.stale;
  const row = { t: g.seconds, hz: g.hz, he: mw(bb.e, i - 4, i), dn: k ? d / k : NaN, qa: isFinite(q0) ? q0 : 0, fresh: !stale0 && isFinite(q0), r0: g.register, g };
  st.rows.push(row); if (!row.fresh) st.pend.push(row);
  if (st.pend.length) { const keep = []; for (const r of st.pend) { const q = this.sound ? C.soundQ(this.sound, r.t) : NaN; if (!C.soundQ.stale && isFinite(q)) { r.qa = q; r.fresh = true; } else if (t - r.t < 1.0) keep.push(r); else r.fresh = false; } st.pend = keep; }
  if (st.rows.length > 4000) st.rows.splice(0, st.rows.length - 3000);
  const segs = segments(st.rows);
  let lab;
  if (st.cache && st.cache.n === segs.length && st.since < 6) { lab = st.cache.out[segs.length - 1]; st.since++; if (lab === undefined) lab = R.uraOrMix; }
  else { const out = classify(segs.map(segFeat)); st.cache = { n: segs.length, out }; st.since = 0; lab = out[segs.length - 1]; }
  g.register = lab; g.uraSure = lab === R.falsetto; g.improved = 42;
  return g;
};
})(typeof self !== 'undefined' ? self : globalThis);
