/* 改良版（比較用・?improve=1 のときだけ worker.js が読み込む）。iOS 本番 1.3.6 の core.js（閾値・4つのラベル）は1文字も変えず、結果の後に3つだけ直す。
   原因（本番）: 音で聞き分けるAI（register-mn10）は「裏声か、裏声でないか」の2択。ミックスも「裏声でない」＝地声側に聞こえる。
   本番は「今までの判定が裏声」＋「AIがはっきり裏声でない（q ≤ 0.02）」→ 地声 にするので、高い所のミックス・弱い裏声が 地声 になる（一瞬だけの所は 地声 のチラつき）。
   一方、387 Hz 未満は 裏声らしさの計算（isValid）が無く、地声の基準（chestRef）も 300 Hz 以上の声で作られているため、話し声くらいの低い地声は 判定なし になる。
   直し方:
   ① 387 Hz 以上で、本番の声区の計算（Smoother）が 地声 と出していないのに AI だけで 地声 にされた所 → ミックス（元の音のAIが迷っている所は 裏声orミックス）。
      声区の計算が自分で 地声（地声の音色の票が多い）と出した所は 地声 のまま。
   ② 387 Hz 未満で 判定なし の所 → AI がはっきり地声（q ≤ 0.02、元の音でも ≤ 0.04）で、前後0.25秒の声の半分以上が「芯の強いミックスの音色」
      （1倍音−2倍音 ≤ −6 dB かつ 倍音の多さ（高さ補正後）≥ 5 dB）でなければ 地声。
   ③ 地声のチラつき: 裏声・ミックス・裏声orミックスの途中に 0.2 秒未満だけ出る 地声 は、前の判定のまま（リアルタイムは 地声 へ移るのに 0.2 秒続くことが必要）。
   ④ 息漏れが多い声（2026-12-12 追加）: 前後0.25秒の声の「響きのはっきりさ(cpp)」の中央値が 2.2 以下で、かつ「1倍音−2倍音(h1h2)」の中央値が +3 dB 以上
      （息の音が多くて、基本音だけが強い声）なら、どの高さでも 地声 にはせず 裏声 にする（地声・判定なし・裏声orミックス → 裏声）。
   無音から始まる 地声、0.2 秒以上続く 地声 は遅れなく出る。 */
(function (root) {
'use strict';
const C = root.PMCore; if (!C || C.__improve) return;
const R = C.REG, IM = { mixFromHz: C.RC.gateMinF0, qChest: C.RC.soundModel.vetoP, q2Chest: C.RC.headSplit.clearQ, denseFrac: 0.5, denseWin: 0.25, denseH1H2: -6, denseHEff: 5, blipSec: 0.2, brCpp: 2.2, brH1H2: 3, brWin: 0.25, brMinN: 8 };
C.__improve = IM;
const isNon = (r) => r === R.mix || r === R.uraMix || r === R.falsetto || r === R.uraOrMix;
function denseMix(f) { if (!(f.f0 > 0) || !isFinite(f.h1h2) || !isFinite(f.hrichDb)) return -1; return f.h1h2 <= IM.denseH1H2 && C.RegisterClassifier.hrichEffective(f) >= IM.denseHEff ? 1 : 0; }
function med(a) { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }
// 息漏れが多い声か: 窓の中の cpp（小さいほど 響きが濁る）と h1h2（大きいほど 基本音だけ強い）の中央値
function breathy(cpp, h1h2, lo, hi) {
  const c = [], h = []; lo = Math.max(0, lo); hi = Math.min(cpp.length - 1, hi);
  for (let i = lo; i <= hi; i++) if (isFinite(cpp[i]) && isFinite(h1h2[i])) { c.push(cpp[i]); h.push(h1h2[i]); }
  return c.length >= IM.brMinN && med(c) <= IM.brCpp && med(h) >= IM.brH1H2;
}
C.__improve.breathy = breathy;
function fix(g, pre, q, q2, dense, br) {
  if (!(g.hz > 0)) return;
  if (br && (g.register === R.chest || g.register === R.none || g.register === R.uraOrMix)) { g.register = R.falsetto; g.improved = 4; return; }
  if (g.register === R.chest && pre !== R.chest && g.hz >= IM.mixFromHz) { g.register = isFinite(q2) && q2 > IM.q2Chest ? R.uraOrMix : R.mix; g.improved = 1; return; }
  if (g.register === R.none && g.hz < IM.mixFromHz && q <= IM.qChest && !(isFinite(q2) && q2 > IM.q2Chest) && !(dense >= IM.denseFrac)) { g.register = R.chest; g.improved = 2; }
}
function frac(arr, a, b) { let n = 0, d = 0; for (let i = Math.max(0, a); i <= Math.min(arr.length - 1, b); i++) if (arr[i] >= 0) { n++; if (arr[i] > 0) d++; } return n ? d / n : NaN; }
const attach = C.attachRegister;
C.attachRegister = function (frames, mono, onProgress, personal, sound, beforeGap) {
  const out = attach.apply(this, arguments);
  if (!sound || !sound.p || !out.length) return out;
  // 本番と同じ声区の計算を、AIなしでもう一度（地声がAIで作られたか、声区の計算で出たかを見分けるため）
  const cl = new C.RegisterClassifier(44100, personal && personal.yinMinHz ? { yinMinHz: personal.yinMinHz } : null);
  const sm = new C.Smoother(personal || null), states = [], dense = [], bc = [], bh = [];
  const n = cl.frameLength; for (let s = 0; s < mono.length - n; s += cl.hop) { const f = cl.features(mono, s, false); states.push(sm.push(C.frameValue(personal || null, f), f.f0, f.breathDb, f.relaxedF0)); dense.push(denseMix(f)); const ok = f.f0 > 0 && f.rmsDb > -50; bc.push(ok ? f.cpp8k : NaN); bh.push(ok ? f.h1h2 : NaN); }
  const first = (n / 2) / 44100, hop = cl.hop / 44100, raw = sound.p2 ? { t0: sound.t0, hop: sound.hop, p: sound.p2 } : null;
  for (const g of out) {
    const i = Math.floor((g.seconds - first) / hop + 1e-9), pre = i >= 0 && i < states.length ? states[i] : R.none;
    const w = Math.round(IM.denseWin / hop);
    fix(g, pre, C.soundQ(sound, g.seconds), raw ? C.soundQ(raw, g.seconds) : NaN, frac(dense, i - w, i + w), breathy(bc, bh, i - w, i + w));
  }
  // ③ 地声のチラつき（0.2秒未満、前後が 裏声・ミックス系）
  const maxN = Math.round(IM.blipSec / 0.02);
  for (let i = 0; i < out.length; i++) {
    if (out[i].register !== R.chest || !(out[i].hz > 0)) continue;
    let j = i; while (j < out.length && out[j].register === R.chest && out[j].hz > 0) j++;
    let p = i - 1; while (p >= 0 && i - p <= 5 && !(out[p].hz > 0)) p--;
    let q = j; while (q < out.length && q - j < 5 && !(out[q].hz > 0)) q++;
    const before = p >= 0 && i - p <= 5 ? out[p].register : R.none, after = q < out.length && q - j < 5 ? out[q].register : R.none;
    if (j - i < maxN && (isNon(before) || isNon(after))) { const r = isNon(before) ? before : after; for (let k = i; k < j; k++) { out[k].register = r; out[k].improved = 3; } }
    i = j - 1;
  }
  return out;
};
// リアルタイム: 声区の計算（runClassifier）が 1フレームごとに呼ぶ features の cpp / h1h2 を覚える（④ 用）
const RF = C.RegisterClassifier.prototype.features;
C.RegisterClassifier.prototype.features = function (mono, s, live) {
  const f = RF.apply(this, arguments);
  if (live === true) { const b = this.__br || (this.__br = { c: [], h: [] }), ok = f.f0 > 0 && f.rmsDb > -50; b.c.push(ok ? f.cpp8k : NaN); b.h.push(ok ? f.h1h2 : NaN); }
  return f;
};
const P = C.LivePitchStream.prototype, fin = P.finalize;
P.finalize = function (f) {
  const g = fin.call(this, f);
  if (!g || !this.sound) return g;
  const t = f.seconds, i = Math.floor((t - this.firstCenter) / this.stateHop + 1e-9), pre = i >= 0 && i < this.states.length ? this.states[i] : R.none;
  const q = C.soundQ(this.sound, t), stale = C.soundQ.stale;
  const dense = this.__dense || (this.__dense = []);
  // 芯の強いミックスの音色（このフレームだけ再計算はしない: headDense と同じ窓の features は保持していないので、
  // リアルタイムでは ① と ③ のみ。② は AI がはっきり地声で 古い窓でない時だけ）
  const bb = this.cl && this.cl.__br, w4 = Math.round(IM.brWin / this.stateHop);
  if (g.hz > 0 && bb && (g.register === R.chest || g.register === R.none || g.register === R.uraOrMix) && breathy(bb.c, bb.h, i - w4, Math.min(i + 10, bb.c.length - 1))) { g.register = R.falsetto; g.improved = 4; }
  else if (g.hz > 0 && g.register === R.chest && pre !== R.chest && g.hz >= IM.mixFromHz) { g.register = R.mix; g.improved = 1; }
  else if (g.hz > 0 && g.register === R.none && g.hz < IM.mixFromHz && !stale && q <= IM.qChest) { g.register = R.chest; g.improved = 2; }
  const h = this.__hold || (this.__hold = { last: R.none, n: 0, lastT: -9 });
  if (g.hz > 0) {
    if (g.register === R.chest && isNon(h.last) && t - h.lastT < 0.1) { h.n++; if (h.n < Math.round(IM.blipSec / 0.02)) { g.register = h.last; g.improved = 3; } else h.last = R.chest; }
    else { h.n = 0; if (g.register !== R.none) h.last = g.register; }
    h.lastT = t;
  }
  return g;
};
})(typeof self !== 'undefined' ? self : globalThis);
