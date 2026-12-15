/* ピッチメーター 分析版2（?improve=1 のときだけ）。音の高さの線は使わない。はっきりした裏声（息漏れ、または AI の裏声らしさ 0.5 以上）だけ 裏声。地声は声の特徴（AI の裏声らしさが低く、倍音が少ない、または芯が強く1倍音が弱い）で判定。それ以外は 裏声orミックス。短い揺れはならす。。本番 iOS 1.3.6 の判定（core.js）は変えず、その後に「声の分析」で決め直す。
   使う声の特徴（どの曲・マイクでも同じ計算）: 高さ / 声の芯(cpp) / 1倍音−2倍音(h1h2: 息っぽさ) / 倍音の多さ(高さ補正) / 芯の強いミックス音色の割合 / AIの裏声らしさ / 本番の判定。
   決め方（RULE）: ①息漏れ→裏声 ②333Hz未満→地声（AIがとてもはっきり裏声なら裏声） ③AIがはっきり裏声→裏声 ④芯の強いミックス音色24%以上→ミックス ⑤20%未満→裏声 ⑥その間→裏声orミックス。値は けんじょうさんの dried flower 区間ラベルで決めた。音源を見分けたり、区間を貼り付けたりはしない。
   息漏れが多い声（cpp が弱く h1h2 が大きい）は どの高さでも 裏声。裏声かミックスか際どい所は 裏声orミックス。 */
(function (root) {
'use strict';
const C = root.PMCore; if (!C || C.__improveAna) return;
const R = C.REG;
const RULE = { chestBelowHz: 333, uraQ: 0.4, mixDense: 0.24, uraDense: 0.20, uraQLow: 0.9 }; // けんじょうさんの dried flower 区間ラベル（21区間）で決めた値
const DUMP = typeof process !== 'undefined' && process.env && process.env.FEAT_OUT;
C.__improveAna = true;
const BR = { cpp: 2.2, h12: 3, minN: 8 };
function med(a) { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }
function medW(a, lo, hi) { const x = []; for (let k = Math.max(0, lo); k <= Math.min(a.length - 1, hi); k++) if (isFinite(a[k])) x.push(a[k]); return med(x); }
function frac(arr, a, b) { let n = 0, d = 0; for (let i = Math.max(0, a); i <= Math.min(arr.length - 1, b); i++) if (arr[i] >= 0) { n++; if (arr[i] > 0) d++; } return n ? d / n : NaN; }
function denseMix(f) { if (!(f.f0 > 0) || !isFinite(f.h1h2) || !isFinite(f.hrichDb)) return -1; return f.h1h2 <= -6 && C.RegisterClassifier.hrichEffective(f) >= 5 ? 1 : 0; }
function breathy(cpp, h12, lo, hi) { const c = [], h = []; lo = Math.max(0, lo); hi = Math.min(cpp.length - 1, hi); for (let i = lo; i <= hi; i++) if (isFinite(cpp[i]) && isFinite(h12[i])) { c.push(cpp[i]); h.push(h12[i]); } return c.length >= BR.minN && med(c) <= BR.cpp && med(h) >= BR.h12; }
const NAMES = ['lhz', 'cpp', 'h12', 'he', 'dn', 'qa', 'r0c', 'r0f', 'r0m', 'r0n'];
function vec(hz, cpp, h12, he, dn, qa, r0) { return [Math.log2(hz / 440), cpp, h12, he, dn, qa, r0 === R.chest ? 1 : 0, r0 === R.falsetto ? 1 : 0, (r0 === R.mix || r0 === R.uraMix || r0 === R.uraOrMix) ? 1 : 0, r0 === R.none ? 1 : 0]; }
const OUTR = [R.chest, R.mix, R.falsetto, R.uraOrMix];
const dump = [];
const CLEARQ = 0.5;   // はっきりした裏声: AI の裏声らしさ 0.5 以上（息漏れの規則も はっきりした裏声）
const CH = { q: 0.15, he: -2, dn: 0.3, h12: -8 }; // 地声: 声の特徴だけ（高さの線なし）
const SMOOTH = 5;     // 5 フレーム（0.1 秒）以下の短い揺れは周りの判定にそろえる
function decide(g, x, br, seq) {
  if (DUMP) { dump.push([g.seconds, g.hz].concat(x, [br ? 1 : 0, g.register])); return; }
  const h12 = x[2], he = x[3], dn = isFinite(x[4]) ? x[4] : 0, qa = x[5];
  const clear = br || qa >= CLEARQ;
  const chest = !br && qa < CH.q && ((isFinite(he) && he < CH.he) || (dn >= CH.dn && isFinite(h12) && h12 <= CH.h12));
  let out;
  if (chest) out = R.chest;
  else if (clear) out = R.falsetto;
  else out = R.uraOrMix;
  g.register = out; g.improved = 40; g.uraSure = out === R.falsetto;
  if (seq) seq.push(g);
}
function setReg(g, r) { if (g.register !== r) { g.register = r; g.uraSure = r === R.falsetto; } else if (r === R.falsetto) g.uraSure = true; }
function runsOf(seq) { const runs = []; for (let i = 0; i < seq.length; i++) { const r = seq[i].register; if (runs.length && runs[runs.length - 1].r === r && i - runs[runs.length - 1].e <= 3 && seq[i].seconds - runs[runs.length - 1].te <= 0.08) { runs[runs.length - 1].e = i; runs[runs.length - 1].te = seq[i].seconds; } else runs.push({ r, s: i, e: i, te: seq[i].seconds }); } return runs; }
function smoothOffline(seq) {
  for (let pass = 0; pass < 3; pass++) {
    const runs = runsOf(seq); let changed = false;
    for (let k = 1; k < runs.length - 1; k++) {
      const R = runs[k]; if (R.e - R.s + 1 > SMOOTH) continue;
      const p = runs[k - 1], n = runs[k + 1];
      const to = p.r === n.r ? p.r : ((p.e - p.s) >= (n.e - n.s) ? p.r : n.r);
      if (to !== R.r) { for (let i = R.s; i <= R.e; i++) setReg(seq[i], to); changed = true; }
    }
    if (!changed) break;
  }
}
if (DUMP) process.on('exit', () => { process.getBuiltinModule('fs').writeFileSync(process.env.FEAT_OUT, JSON.stringify({ names: NAMES, rows: dump })); });
// 曲解析
const attach = C.attachRegister;
C.attachRegister = function (frames, mono, onProgress, personal, sound) {
  const out = attach.apply(this, arguments);
  if (!out.length) return out;
  const cl = new C.RegisterClassifier(44100, personal && personal.yinMinHz ? { yinMinHz: personal.yinMinHz } : null);
  const dense = [], hE = [], bc = [], bh = []; const n = cl.frameLength;
  for (let s = 0; s < mono.length - n; s += cl.hop) { const f = cl.features(mono, s, false); dense.push(denseMix(f)); hE.push(f.f0 > 0 ? C.RegisterClassifier.hrichEffective(f) : NaN); const ok = f.f0 > 0 && f.rmsDb > -50; bc.push(ok ? f.cpp8k : NaN); bh.push(ok ? f.h1h2 : NaN); }
  const seq = [];
  const first = (n / 2) / 44100, hop = cl.hop / 44100, raw = sound && sound.p2 ? { t0: sound.t0, hop: sound.hop, p: sound.p2 } : null, w = Math.round(0.25 / hop);
  for (const g of out) {
    if (!(g.hz > 0)) continue;
    const i = Math.floor((g.seconds - first) / hop + 1e-9);
    const qA = sound && sound.p ? C.soundQ(sound, g.seconds) : NaN, qB = raw ? C.soundQ(raw, g.seconds) : NaN;
    const qa = Math.max(isFinite(qA) ? qA : 0, isFinite(qB) ? qB : 0);
    decide(g, vec(g.hz, medW(bc, i - 4, i + 4), medW(bh, i - 4, i + 4), medW(hE, i - 4, i + 4), frac(dense, i - w, i + w), qa, g.register), breathy(bc, bh, i - w, i + w), seq);
  }
  if (!DUMP) smoothOffline(seq);
  return out;
};
// リアルタイム
const RF = C.RegisterClassifier.prototype.features;
C.RegisterClassifier.prototype.features = function (mono, s, live) {
  const f = RF.apply(this, arguments);
  if (live === true) { const b = this.__ab || (this.__ab = { c: [], h: [], e: [], d: [] }), ok = f.f0 > 0 && f.rmsDb > -50; b.c.push(ok ? f.cpp8k : NaN); b.h.push(ok ? f.h1h2 : NaN); b.e.push(f.f0 > 0 ? C.RegisterClassifier.hrichEffective(f) : NaN); b.d.push(denseMix(f)); }
  return f;
};
const P = C.LivePitchStream.prototype, fin = P.finalize;

function liveSeq(st) { return st.__a2seq || (st.__a2seq = []); }
function smoothLive(st, g) {
  const seq = liveSeq(st); if (seq.length < 2) return;
  const runs = runsOf(seq); if (runs.length < 3) return;
  const last = runs[runs.length - 1], prev = runs[runs.length - 2], pp = runs[runs.length - 3];
  if (prev.e - prev.s + 1 <= SMOOTH && pp.r === last.r) for (let i = prev.s; i <= prev.e; i++) setReg(seq[i], last.r);
}

P.finalize = function (f) {
  const g = fin.call(this, f);
  if (!g || !(g.hz > 0)) return g;
  const bb = this.cl && this.cl.__ab; if (!bb) return g;
  const t = f.seconds, i = Math.min(bb.c.length - 1, Math.floor((t - this.firstCenter) / this.stateHop + 1e-9)), w = Math.round(0.25 / this.stateHop);
  const q = this.sound ? C.soundQ(this.sound, t) : NaN;
  decide(g, vec(g.hz, medW(bb.c, i - 4, i), medW(bb.h, i - 4, i), medW(bb.e, i - 4, i), frac(bb.d, i - w, i + 3), isFinite(q) ? q : 0, g.register), breathy(bb.c, bb.h, i - w, Math.min(i + 10, bb.c.length - 1)), liveSeq(this));
  if (!DUMP) smoothLive(this, g);
  return g;
};
})(typeof self !== 'undefined' ? self : globalThis);
