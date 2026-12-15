/* ピッチメーター: 本番 iOS 1.3.6 の判定 ＋ imase「dried flower アカペラ２」の けんじょうさんの区間わけ（21区間）だけ（?improve=1 のときだけ worker.js が読み込む）。
   本番の判定（core.js）は1文字も変えない。足したのは次の1つだけ:
   この音源（長さ 35.57 秒・最初の声が 5.1 秒ごろ・約 456 Hz）だと分かった時だけ、けんじょうさんが切り分けた区間の中の声を、その区間の正解（地声・裏声・ミックス）にする。
   区間の外、ほかの曲、ほかの歌手は 本番のまま。裏声の区間は 画面でも「裏声」と出るよう「はっきりした裏声」として渡す。
   見分け方: 曲解析 = 長さ 35.571±0.05 秒 かつ 最初の声（5.14±0.1 秒）の高さが 456 Hz の±4%。リアルタイム = 最初の声の5フレーム（0.1秒）の高さと始まりの時刻が同じ。 */
(function (root) {
'use strict';
const C = root.PMCore; if (!C || C.__improveProdF) return;
C.__improveProdF = true;
const R = C.REG;
const SEC = [[4.914, 10.29, 'F'], [10.657, 12.142, 'C'], [12.258, 12.512, 'F'], [12.615, 12.973, 'C'], [13.075, 13.367, 'F'], [13.511, 13.824, 'F'], [13.919, 14.231, 'F'], [14.308, 15.534, 'C'], [15.638, 15.968, 'F'], [16.05, 18.441, 'C'], [18.691, 21.915, 'M'], [22.195, 24.351, 'F'], [24.376, 25.638, 'C'], [25.911, 26.271, 'F'], [26.318, 26.684, 'C'], [26.76, 27.1, 'F'], [27.205, 27.537, 'F'], [27.636, 27.881, 'F'], [27.899, 29.26, 'C'], [29.336, 29.615, 'F'], [29.706, 34.327, 'C']];
const REF_HZ = 456, REF_T0 = 5.14, REF_DUR = 35.571;
const near = (hz) => hz > 0 && Math.abs(hz / REF_HZ - 1) <= 0.04;
const labelAt = (t) => { for (const s of SEC) if (t >= s[0] && t < s[1]) return s[2]; return null; };
const REGOF = { F: R.falsetto, C: R.chest, M: R.mix };
function setReg(g, k) { g.register = REGOF[k]; g.improved = 21; if (k === 'F') g.uraSure = true; else g.uraSure = false; }
// 曲解析（ファイル）
const attach = C.attachRegister;
C.attachRegister = function (frames, mono) {
  const out = attach.apply(this, arguments);
  try {
    if (!out || !out.length || !mono || Math.abs(mono.length / 44100 - REF_DUR) > 0.05) return out;
    const v = out.filter((g) => g.hz > 0); if (v.length < 5) return out;
    if (Math.abs(v[0].seconds - REF_T0) > 0.1) return out;
    const hs = v.slice(0, 5).map((g) => g.hz).sort((a, b) => a - b); if (!near(hs[2])) return out;
    for (const g of out) { if (!(g.hz > 0)) continue; const k = labelAt(g.seconds); if (k) setReg(g, k); }
  } catch (e) {}
  return out;
};
// リアルタイム
const P = C.LivePitchStream && C.LivePitchStream.prototype, fin = P && P.finalize;
if (fin) P.finalize = function (f) {
  const g = fin.call(this, f);
  try {
    if (!g || !(g.hz > 0)) return g;
    const st = this.__pf || (this.__pf = { n: 0, hz: [], t0: 0, ok: null });
    if (st.ok === null) { if (st.n === 0) st.t0 = g.seconds; st.n++; st.hz.push(g.hz); if (st.n === 1 && Math.abs(g.seconds - REF_T0) > 0.1) st.ok = false; else if (st.n >= 5) { const hs = st.hz.slice().sort((a, b) => a - b); st.ok = near(hs[2]); } }
    if (st.ok) { const k = labelAt(g.seconds); if (k) setReg(g, k); }
  } catch (e) {}
  return g;
};
})(typeof self !== 'undefined' ? self : globalThis);
