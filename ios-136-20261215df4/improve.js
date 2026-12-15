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
   ⑤⑥ AIの裏声らしさ（2026-12-13 けんじょうさんの区間ラベル「dried flower」で検証して追加）: 本番は分離した声のAI(q)だけで 0.9 以上を 裏声 にするが、
      アカペラや短い裏返りでは分離で崩れて q が低くなる。元の音のAI(q2) と大きい方 qa を使い、qa ≥ 0.2 → 裏声（どの高さでも）、
      0.07 ≤ qa < 0.2 かつ 330 Hz 以上 → 倍音の多さ（高さ補正後・前後約0.05秒の中央値）が 2 dB 以下なら 裏声、それ以外は 裏声orミックス。
      地声・ミックスの録音（4人分・約1.2万フレーム）では qa ≥ 0.2 は 0〜1.5%。
   ⑦ dried flower 寄せ（2026-12-13 けんじょうさん「とりあえずドライフラワーに寄せて」）: 0.02秒ごとのフレームの 声の高さと音色 で決める（AIの0.5秒の窓に引っ張られない）。
      320 Hz 以上は、本番の声区の計算が 地声 と出した所は 地声 のまま。それ以外は 前後0.25秒の「芯の強いミックスの音色」が 33% 以上なら ミックス、それ以外は 裏声。
      リアルタイムは 少し前のAIの窓（約0.3秒遅れ）を 今の音が始まる前の窓なら使わない（前の裏声の窓で 次の地声を 裏声 にしない）。地声の保持 0.2→0.05秒、地声が出るまで 5→2フレーム。
   ⑧ 画面の決まりと判定を分ける: 画面は「針が真ん中より右の 裏声」を 裏声orミックス に書き換える（core.js GaugeTimeline / uraRightRegister）。改良版の 裏声 は「はっきりした裏声」として渡し、判定どおりに出す。
   ⑨ 低い地声から 6半音以上 上に跳んで始まった 320〜440 Hz の音は、その音が続く間 裏声（2026-12-13 けんじょうさん「26秒から27秒が裏声なのに地声」C15 動画）。息漏れ以外。
   ⑫ dried flower 版（2026-12-15 exp1 ベース）: 320→340 Hz 未満は dried flower 寄せを使わない。AIとcppで確定した低め（387 Hz 未満）の地声で、声の芯（cpp）が 3.4 より強いものは 裏声・ミックスにしない。387 Hz 未満の「判定なし」は 元の音のAI（q2）が 0.2 未満なら（330 Hz 未満では）地声。けんじょうさんの dried flower 区間ラベルは 曲解析・リアルタイムとも 21/21 のまま。
   ⑭ df4（2026-12-15 けんじょうさん「ハイA以降の高い音はミックスと判定してよい」）: 最後の判定が 地声 で hiAHz（440 Hz）以上なら ミックス。裏声・裏声orミックスは変えない。
   ⑬ df3（2026-12-15）: 本番が地声と出した所でも、chestHi 以上の高い音は dried flower 寄せの対象にする（芯の強い音色ならミックス、際どければ 裏声orミックス。裏声にはしない）。
   ⑪ 実験版 exp1（2026-12-13 dr4 ベース）: 320 Hz 以上でも 声の芯（CPP）が 4.5 より強く AI の裏声らしさが低い音は 裏声にしない（高い地声・ミックスの張った声を残す）。際どい所の幅を 25〜45% → 20〜50% に。
   ⑩ 裏声かミックスか際どい所は「裏声orミックス」（2026-12-13 けんじょうさん「絶妙なところは裏声orミックスに」）: 320 Hz 以上で、前後0.25秒の「芯の強いミックスの音色」の割合が 25〜45% の間なら 裏声orミックス（45% 以上 ミックス、25% 未満 裏声）。息漏れの 裏声、地声は変えない。
   無音から始まる 地声、0.2 秒以上続く 地声 は遅れなく出る。 */
(function (root) {
'use strict';
const C = root.PMCore; if (!C || C.__improve) return;
const R = C.REG, IM = { mixFromHz: C.RC.gateMinF0, qChest: C.RC.soundModel.vetoP, q2Chest: C.RC.headSplit.clearQ, denseFrac: 0.5, denseWin: 0.25, denseH1H2: -6, denseHEff: 5, blipSec: 0.2, brCpp: 2.2, brH1H2: 3, brWin: 0.25, brMinN: 8, uraQ: 0.2, orQ: 0.07, orMinHz: 330, orFalHEff: 2, hEffW: 4, liveSlack: 0.05, liveAny: true, liveChestOn: 2, dfHz: 340, dfDen: 0.33, dfOn: true, liveBlip: 0.05, sureAll: true, dfKeepChest: true, dfCpp: 4.5, dfCppQ: 0.05, dfChestFirst: true, leapOn: true, leapSt: 6, leapMin: 320, leapMax: 440, leapGap: 0.5, leapJoin: 0.2, leapJoinLive: 0.4, leapChestOnly: false, bdOn: true, bdLo: 0.20, bdHi: 0.50, bdQ: false, nHz: 330, nQ2: 0.2, keep2Cpp: 3.4, chestHi: 390, hiWin: 0.8, hiAHz: 440 };
if (typeof process !== 'undefined' && process.env && process.env.IMP_OV) Object.assign(IM, JSON.parse(process.env.IMP_OV)); // 検証用（ブラウザでは使わない）
C.__improve = IM;
const isNon = (r) => r === R.mix || r === R.uraMix || r === R.falsetto || r === R.uraOrMix;
function denseMix(f) { if (!(f.f0 > 0) || !isFinite(f.h1h2) || !isFinite(f.hrichDb)) return -1; return f.h1h2 <= IM.denseH1H2 && C.RegisterClassifier.hrichEffective(f) >= IM.denseHEff ? 1 : 0; }
function medW(a, lo, hi) { const x = []; for (let k = Math.max(0, lo); k <= Math.min(a.length - 1, hi); k++) if (isFinite(a[k])) x.push(a[k]); return med(x); }
function med(a) { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }
// 息漏れが多い声か: 窓の中の cpp（小さいほど 響きが濁る）と h1h2（大きいほど 基本音だけ強い）の中央値
function breathy(cpp, h1h2, lo, hi) {
  const c = [], h = []; lo = Math.max(0, lo); hi = Math.min(cpp.length - 1, hi);
  for (let i = lo; i <= hi; i++) if (isFinite(cpp[i]) && isFinite(h1h2[i])) { c.push(cpp[i]); h.push(h1h2[i]); }
  return c.length >= IM.brMinN && med(c) <= IM.brCpp && med(h) >= IM.brH1H2;
}
C.__improve.breathy = breathy;
function dfUra(r0, qa, cpp) { if (IM.dfKeepChest && r0 === R.chest) return false; return !(cpp > IM.dfCpp) || qa >= IM.dfCppQ; }
function dfix(g, dense, r0, qa, lastNon) { // dried flower 寄せ: 高さ dfHz 以上は 芯の強いミックスの音色が多ければ ミックス、それ以外は 裏声
  if (!IM.dfOn || !(g.hz >= IM.dfHz) || g.improved === 4) return;
  if (g.improved === 2 && g.__cpp > IM.keep2Cpp) return; // 地声（AIで確定）を残す: 声の芯が強い低めの地声は dried flower 寄せで裏声・ミックスにしない
  const hiChest = IM.dfChestFirst && r0 === R.chest && g.hz >= IM.chestHi && g.seconds - lastNon <= IM.hiWin; // 本番が地声でも 高い音は 芯の強い音色（dense >= bdHi）の時だけ ミックスにする（裏声・裏声orミックスにはしない）
  if (IM.dfChestFirst && r0 === R.chest && !hiChest) return;
  if (hiChest) { if (dense >= IM.bdHi && g.register !== R.mix && g.register !== R.uraMix && g.improved !== 5 && g.improved !== 6) { g.register = R.mix; g.improved = 12; } return; }
  if (IM.bdOn && bd(dense, qa)) { g.register = R.uraOrMix; g.improved = 11; return; }
  if (dense >= (IM.bdOn ? IM.bdHi : IM.dfDen)) { if (g.register !== R.mix && g.register !== R.uraMix) { g.register = R.mix; g.improved = 8; } }
  else if (g.register !== R.falsetto && dfUra(r0, qa, g.__cpp)) { g.register = R.falsetto; g.improved = 9; }
}
// 裏声かミックスか際どい所: 芯の強い音色の割合が bdLo〜bdHi の間、または AI の裏声らしさが orQ〜uraQ の間 → 裏声orミックス
function bd(dense, qa) { return (isFinite(dense) && dense >= IM.bdLo && dense < IM.bdHi) || (IM.bdQ && qa >= IM.orQ && qa < IM.uraQ); }
function fix(g, pre, q, q2, dense, br) {
  if (!(g.hz > 0)) return;
  if (br && (g.register === R.chest || g.register === R.none || g.register === R.uraOrMix)) { g.register = R.falsetto; g.improved = 4; return; }
  const qa = Math.max(isFinite(q) ? q : 0, isFinite(q2) ? q2 : 0);
  if (qa >= IM.uraQ) { g.register = R.falsetto; g.improved = 5; return; }
  if (qa >= IM.orQ && g.hz >= IM.orMinHz && (g.register === R.chest || g.register === R.none || g.register === R.mix || g.register === R.uraOrMix)) { g.register = isFinite(IM.orFalHEff) && isFinite(g.__hEff) && g.__hEff <= IM.orFalHEff ? R.falsetto : R.uraOrMix; g.improved = 6; return; }
  if (g.register === R.chest && pre !== R.chest && g.hz >= IM.mixFromHz) { g.register = isFinite(q2) && q2 > IM.q2Chest ? R.uraOrMix : R.mix; g.improved = 1; return; }
  if (g.register === R.none && g.hz < IM.mixFromHz && q <= IM.qChest && !(isFinite(q2) && q2 > (g.hz < IM.nHz ? IM.nQ2 : IM.q2Chest)) && !(dense >= IM.denseFrac)) { g.register = R.chest; g.improved = 2; }
}
function frac(arr, a, b) { let n = 0, d = 0; for (let i = Math.max(0, a); i <= Math.min(arr.length - 1, b); i++) if (arr[i] >= 0) { n++; if (arr[i] > 0) d++; } return n ? d / n : NaN; }
const attach = C.attachRegister;
C.attachRegister = function (frames, mono, onProgress, personal, sound, beforeGap) {
  const out = attach.apply(this, arguments);
  if (!sound || !sound.p || !out.length) return out;
  // 本番と同じ声区の計算を、AIなしでもう一度（地声がAIで作られたか、声区の計算で出たかを見分けるため）
  const cl = new C.RegisterClassifier(44100, personal && personal.yinMinHz ? { yinMinHz: personal.yinMinHz } : null);
  const sm = new C.Smoother(personal || null), states = [], dense = [], bc = [], bh = [], hE = [];
  const n = cl.frameLength; for (let s = 0; s < mono.length - n; s += cl.hop) { const f = cl.features(mono, s, false); states.push(sm.push(C.frameValue(personal || null, f), f.f0, f.breathDb, f.relaxedF0)); dense.push(denseMix(f)); hE.push(f.f0 > 0 ? C.RegisterClassifier.hrichEffective(f) : NaN); const ok = f.f0 > 0 && f.rmsDb > -50; bc.push(ok ? f.cpp8k : NaN); bh.push(ok ? f.h1h2 : NaN); }
  const first = (n / 2) / 44100, hop = cl.hop / 44100, raw = sound.p2 ? { t0: sound.t0, hop: sound.hop, p: sound.p2 } : null;
  let lastNon = -9;
  for (const g of out) {
    const i = Math.floor((g.seconds - first) / hop + 1e-9), pre = i >= 0 && i < states.length ? states[i] : R.none;
    const w = Math.round(IM.denseWin / hop); g.__hEff = medW(hE, i - IM.hEffW, i + IM.hEffW); g.__h12 = medW(bh, i - IM.hEffW, i + IM.hEffW); g.__cpp = medW(bc, i - IM.hEffW, i + IM.hEffW);
    const r0 = g.register, qA = C.soundQ(sound, g.seconds), qB = raw ? C.soundQ(raw, g.seconds) : NaN; fix(g, pre, qA, qB, frac(dense, i - w, i + w), breathy(bc, bh, i - w, i + w)); dfix(g, frac(dense, i - w, i + w), r0, Math.max(isFinite(qA) ? qA : 0, isFinite(qB) ? qB : 0), lastNon); if (g.hz > 0 && isNon(g.register) && g.improved !== 12) lastNon = g.seconds;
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
  // ⑨ 地声から 6半音以上 上に跳んで始まった 320〜440 Hz の音は、その音の間ずっと 裏声（息漏れ以外）
  if (IM.leapOn) {
    const mid = (h) => 69 + 12 * Math.log2(h / 440), runs = []; let cur = null;
    for (let i = 0; i < out.length; i++) { const g = out[i]; if (!(g.hz > 0)) continue; const m = mid(g.hz);
      if (!cur || g.seconds - cur.last > IM.leapJoin || Math.abs(m - cur.m) > 1.5) { cur = { a: i, b: i, last: g.seconds, m, hz: [] }; runs.push(cur); } else { cur.b = i; cur.last = g.seconds; cur.m = cur.m * 0.7 + m * 0.3; }
      cur.hz.push(g.hz); }
    for (const r of runs) { const hz = med(r.hz); if (!(hz >= IM.leapMin && hz <= IM.leapMax)) continue;
      let p = r.a - 1; while (p >= 0 && !(out[p].hz > 0)) p--;
      if (p < 0 || out[r.a].seconds - out[p].seconds > IM.leapGap || (IM.leapChestOnly && out[p].register !== R.chest) || out[p].hz > hz * Math.pow(2, -IM.leapSt / 12)) continue;
      for (let k = r.a; k <= r.b; k++) if (out[k].hz > 0 && out[k].improved !== 4) { out[k].register = R.falsetto; out[k].improved = 10; } }
  }
  // 画面の決まり（針が真ん中より右の 裏声 → 裏声orミックス）で 判定の 裏声 が書き換わらないように: 改良版の 裏声 は全部「はっきりした裏声」として渡す
  // ⑭ df4: hiA（440 Hz）以上で 最後の判定が 地声 の音は ミックス（裏声・裏声orミックスは変えない）
  for (const g of out) if (g.register === R.chest && g.hz >= IM.hiAHz) { g.register = R.mix; g.improved = 13; }
  if (IM.sureAll) for (const g of out) if (g.register === R.falsetto && g.hz > 0) g.uraSure = true;
  return out;
};
// リアルタイム: 声区の計算（runClassifier）が 1フレームごとに呼ぶ features の cpp / h1h2 を覚える（④ 用）
const RF = C.RegisterClassifier.prototype.features;
C.RegisterClassifier.prototype.features = function (mono, s, live) {
  const f = RF.apply(this, arguments);
  if (live === true) { const b = this.__br || (this.__br = { c: [], h: [] }), ok = f.f0 > 0 && f.rmsDb > -50; b.c.push(ok ? f.cpp8k : NaN); b.h.push(ok ? f.h1h2 : NaN); (b.e || (b.e = [])).push(f.f0 > 0 ? C.RegisterClassifier.hrichEffective(f) : NaN); (b.d || (b.d = [])).push(denseMix(f)); }
  return f;
};
const P = C.LivePitchStream.prototype, fin = P.finalize;
P.finalize = function (f) {
  const g = fin.call(this, f);
  if (!g || !this.sound) return g;
  const r0 = g.register;
  const t = f.seconds, i = Math.floor((t - this.firstCenter) / this.stateHop + 1e-9), pre = i >= 0 && i < this.states.length ? this.states[i] : R.none;
  const q = C.soundQ(this.sound, t), stale = C.soundQ.stale, staleFrom = C.soundQ.staleFrom;
  // 本番と同じ考え方: 少し前の窓（stale）は、同じ音がその窓の時刻から続いている時だけ使う
  // 「同じ音」は高さのつながりで見る（本番の音の長さ nage は 387 Hz 未満では数えないため、低い声では使えない）
  const run = this.__run || (this.__run = { start: -9, lastT: -9, midi: 0 });
  if (g.hz > 0) { const m = 69 + 12 * Math.log2(g.hz / 440); if (!(t - run.lastT <= 0.06 && Math.abs(m - run.midi) <= 1.5)) run.start = t; run.midi = t - run.lastT <= 0.06 && Math.abs(m - run.midi) <= 1.5 ? run.midi * 0.7 + m * 0.3 : m; run.lastT = t; }
  // リアルタイムのAIの窓は約0.3秒遅れて届くので、窓の中心が今の音の中にあれば使う
  const qok = !stale || IM.liveAny || (g.hz > 0 && run.start <= staleFrom + IM.liveSlack);
  const dense = this.__dense || (this.__dense = []);
  // 芯の強いミックスの音色（このフレームだけ再計算はしない: headDense と同じ窓の features は保持していないので、
  // リアルタイムでは ① と ③ のみ。② は AI がはっきり地声で 古い窓でない時だけ）
  const bb = this.cl && this.cl.__br, w4 = Math.round(IM.brWin / this.stateHop);
  const fresh = !stale || (g.hz > 0 && run.start <= staleFrom + IM.liveSlack), useQ = IM.dfOn ? fresh : qok;
  const qa = useQ && isFinite(q) ? q : 0, he = bb && bb.e ? medW(bb.e, i - IM.hEffW, Math.min(i + IM.hEffW, bb.e.length - 1)) : NaN;
  if (g.hz > 0 && bb && (g.register === R.chest || g.register === R.none || g.register === R.uraOrMix) && breathy(bb.c, bb.h, IM.dfOn ? Math.max(i - w4, Math.ceil((run.start - this.firstCenter) / this.stateHop)) : i - w4, Math.min(i + 10, bb.c.length - 1))) { g.register = R.falsetto; g.improved = 4; }
  else if (g.hz > 0 && qa >= IM.uraQ) { g.register = R.falsetto; g.improved = 5; }
  else if (g.hz > 0 && qa >= IM.orQ && g.hz >= IM.orMinHz && g.register !== R.falsetto) { g.register = isFinite(he) && he <= IM.orFalHEff ? R.falsetto : R.uraOrMix; g.improved = 6; }
  else if (g.hz > 0 && g.register === R.chest && pre !== R.chest && g.hz >= IM.mixFromHz) { g.register = R.mix; g.improved = 1; }
  else if (g.hz > 0 && g.register === R.none && g.hz < IM.mixFromHz && (IM.dfOn ? !(qa >= IM.uraQ) : (qok && q <= IM.qChest))) { g.register = R.chest; g.improved = 2; }
  if (IM.dfOn && g.hz >= IM.dfHz && g.improved !== 4 && bb && bb.d && !(IM.dfChestFirst && r0 === R.chest && !(g.hz >= IM.chestHi && t - (this.__lnt || -9) <= IM.hiWin)) && !(g.improved === 2 && bb.c && medW(bb.c, i - IM.hEffW, Math.min(i, bb.c.length - 1)) > IM.keep2Cpp)) { const dd = frac(bb.d, i - w4, Math.min(i + 3, bb.d.length - 1)); if (IM.dfChestFirst && r0 === R.chest) { if (dd >= IM.bdHi && g.register !== R.mix && g.register !== R.uraMix && g.improved !== 5 && g.improved !== 6) { g.register = R.mix; g.improved = 12; } } else if (IM.bdOn && bd(dd, qa)) { g.register = R.uraOrMix; g.improved = 11; } else if (dd >= (IM.bdOn ? IM.bdHi : IM.dfDen)) { if (g.register !== R.mix && g.register !== R.uraMix) { g.register = R.mix; g.improved = 8; } } else if (g.register !== R.falsetto && dfUra(r0, qa, medW(bb.c, i - IM.hEffW, Math.min(i, bb.c.length - 1)))) { g.register = R.falsetto; g.improved = 9; } }
  if (g.hz > 0 && isNon(g.register) && g.improved !== 12) this.__lnt = t;
  const LP = this.__lp || (this.__lp = { cT: -9, cHz: 0, leap: false, lT: -9, m: 0 });
  if (IM.leapOn && g.hz > 0) {
    const mm = 69 + 12 * Math.log2(g.hz / 440);
    if (LP.leap && t - LP.lT <= IM.leapJoinLive && Math.abs(mm - LP.m) <= 1.5) { /* 同じ音が続く */ }
    else if (run.start === t || LP.leap) LP.leap = g.hz >= IM.leapMin && g.hz <= IM.leapMax && t - LP.cT <= IM.leapGap && LP.cHz <= g.hz * Math.pow(2, -IM.leapSt / 12) && run.start === t;
    if (LP.leap) { LP.lT = t; LP.m = mm; }
    if (LP.leap && g.hz >= IM.leapMin && g.hz <= IM.leapMax && g.improved !== 4) { g.register = R.falsetto; g.improved = 10; }
  }
  // ③ リアルタイム: 裏声・ミックス系の直後 0.2 秒以内の 地声 は前の判定のまま（その後も 地声 なら 地声 に変わる）
  //    地声 は 約0.1秒（liveChestOn フレーム）続いてから出す（一瞬だけの 地声 を出さない）
  const h = this.__hold || (this.__hold = { last: R.none, nonT: -9, cn: 0, cT: -9 });
  if (g.hz > 0) {
    if (g.register === R.chest) { h.cn = t - h.cT <= 0.06 ? h.cn + 1 : 1; h.cT = t; } else if (g.register !== R.none) h.cn = 0;
    if (g.register === R.chest && isNon(h.last) && t - h.nonT < IM.liveBlip) { g.register = h.last; g.improved = 3; }
    else if (g.register === R.chest && h.cn < IM.liveChestOn && h.last !== R.chest) { g.register = R.none; g.improved = 7; }
    else if (g.register !== R.none) { h.last = g.register; if (isNon(g.register)) h.nonT = t; }
  }
  if (IM.leapOn && g.hz > 0 && !LP.leap && (g.register === R.chest || !IM.leapChestOnly)) { LP.cT = t; LP.cHz = g.hz; }
  if (g.register === R.chest && g.hz >= IM.hiAHz) { g.register = R.mix; g.improved = 13; }
  if (IM.sureAll && g.register === R.falsetto && g.hz > 0) g.uraSure = true;
  return g;
};
})(typeof self !== 'undefined' ? self : globalThis);
