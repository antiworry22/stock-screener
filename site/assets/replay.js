/* 차트 리플레이 — 종목을 고르고 5분/10분/30분/1시간/일/주/월 단위로 차트가 실제처럼 한 봉씩 만들어지며 움직임
   · 막대(캔들)·선 차트 · 거래량(급증 표시·직전 대비 변화) · 매물대(가격대별 거래량, 최대 매물대·위 저항·아래 지지)
   · 시간대별 패턴: 분 단위 = 시간대별 평균 등락·상승 확률·거래량 비중 + 날짜×시간대 열지도
                    일·주 단위 = 요일별 · 월 단위 = 1~12월별
   자료: /api/bars(1분봉 여러 날 · 일봉 최대 약 10년) → 실패하면 /api/board(오늘 분봉 · 일봉 1년) → 사이트 일봉 120개 */
'use strict';

const RPL = { code: null, name: '', base: { min: null, day: null }, src: {}, tf: '30', type: 'candle', cur: 0, i0: 0, i1: 0, play: false, timer: null, speed: 2, win: 80, vpMode: 'win', ma: true, loading: false };
const RPL_TF = [['5', '5분'], ['10', '10분'], ['30', '30분'], ['60', '1시간'], ['D', '일'], ['W', '주'], ['M', '월']];
const rplIsMin = tf => /^\d+$/.test(tf);
const rplP = v => v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${fmt(v, Math.abs(v) < 10 ? 2 : 1)}%`;
const rplVol = v => v >= 1e8 ? fmt(v / 1e8, 2) + '억주' : v >= 1e4 ? fmt(v / 1e4, v >= 1e6 ? 0 : 1) + '만주' : fmt(v) + '주';
const RPL_WD = ['일', '월', '화', '수', '목', '금', '토'];

/* 자료 */
function rplNorm(rows) {   // [ts,o,h,l,c,v] → {t,d,m,o,h,l,c,v}
  return rows.map(r => { const t = String(r[0]); return { t, d: t.slice(0, 8), m: t.length >= 12 ? (+t.slice(8, 10)) * 60 + (+t.slice(10, 12)) : null, o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] || 0 }; })
    .filter(x => x.c > 0).sort((a, b) => a.t < b.t ? -1 : 1);
}
function rplFixFlat(B) {   // 분봉이 종가만 올 때: 직전 분 종가를 시가로
  const flat = B.filter(x => x.o === x.c && x.h === x.c && x.l === x.c).length;
  if (B.length > 10 && flat / B.length > 0.8) B.forEach((x, i) => { if (i && B[i - 1].d === x.d) { const o = B[i - 1].c; x.o = o; x.h = Math.max(o, x.c); x.l = Math.min(o, x.c); } });
  return B;
}
async function rplFetch(code, kind) {
  try {
    const r = await fetch(`/api/bars?c=${code}&tf=${kind}`, { cache: 'no-store' });
    if (r.ok) { const j = await r.json(); if (j.ok && j.rows && j.rows.length) { RPL.src[kind] = kind === 'min' ? `1분봉 ${(j.days || []).length}거래일` : `일봉 ${j.rows.length}개`; return kind === 'min' ? rplFixFlat(rplNorm(j.rows)) : rplNorm(j.rows); } }
  } catch (e) { }
  try {   // 예비: 현황판 자료
    const r = await fetch(`/api/board?c=${code}`, { cache: 'no-store' });
    if (r.ok) { const j = await r.json();
      if (kind === 'min' && j.min && j.min.length) { const d = j.minDay || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); let rows = j.min.map(x => [d + String(x[0]).replace(':', ''), x[1], x[2], x[3], x[4], x[5]]); if (typeof bdMinFix === 'function') rows = bdMinFix(j.min).map(x => [d + String(x[0]).replace(':', ''), x[1], x[2], x[3], x[4], x[5]]); RPL.src.min = `오늘 분봉만(예비 자료)`; return rplFixFlat(rplNorm(rows)); }
      if (kind === 'day' && j.day && j.day.length) { RPL.src.day = `일봉 ${j.day.length}개(예비 자료)`; return rplNorm(j.day); } }
  } catch (e) { }
  if (kind === 'day') {   // 마지막 예비: 사이트 일봉 120개(날짜는 평일로 거꾸로 셈)
    const s = S.data.stocks.find(x => x.code === code); if (s && s.spark) {
      const n = s.spark.length, ds = []; const d = new Date(S.data.meta.asof + 'T00:00:00Z'); while (ds.length < n) { const wd = d.getUTCDay(); if (wd >= 1 && wd <= 5) ds.unshift(d.toISOString().slice(0, 10).replace(/-/g, '')); d.setUTCDate(d.getUTCDate() - 1); }
      RPL.src.day = `일봉 ${n}개(사이트 자료 · 휴장일 날짜는 근사)`; return s.spark.map((c, i) => ({ t: ds[i], d: ds[i], m: null, o: s.spark_o[i], h: s.spark_h[i], l: s.spark_l[i], c, v: s.spark_vol[i] || 0 }));
    }
  }
  RPL.src[kind] = '자료 없음'; return [];
}

/* 봉 묶기 */
function rplKey(x, tf) {
  if (rplIsMin(tf)) { const iv = +tf, m = Math.max(540, x.m), s = 540 + Math.floor((m - 540) / iv) * iv; return x.d + String(Math.floor(s / 60)).padStart(2, '0') + String(s % 60).padStart(2, '0'); }
  if (tf === 'D') return x.d;
  if (tf === 'M') return x.d.slice(0, 6);
  const dt = new Date(`${x.d.slice(0, 4)}-${x.d.slice(4, 6)}-${x.d.slice(6, 8)}T00:00:00Z`), wd = (dt.getUTCDay() + 6) % 7; dt.setUTCDate(dt.getUTCDate() - wd); return dt.toISOString().slice(0, 10).replace(/-/g, '');
}
function rplAgg(B, i0, i1, tf) {
  const out = []; let cur = null;
  for (let i = i0; i <= i1; i++) { const x = B[i], k = rplKey(x, tf);
    if (!cur || cur.k !== k) { cur = { k, d: x.d, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v, i0: i, i1: i }; out.push(cur); }
    else { cur.h = Math.max(cur.h, x.h); cur.l = Math.min(cur.l, x.l); cur.c = x.c; cur.v += x.v; cur.i1 = i; } }
  return out;
}
function rplLabel(k, tf) {
  if (rplIsMin(tf)) return `${+k.slice(4, 6)}/${+k.slice(6, 8)} ${k.slice(8, 10)}:${k.slice(10, 12)}`;
  if (tf === 'M') return `${k.slice(0, 4)}-${k.slice(4, 6)}`;
  return `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}${tf === 'W' ? ' 주' : ''}`;
}

/* 매물대: 봉마다 저가~고가에 거래량을 고르게 나눠 가격 구간별로 합산 */
function rplProfile(bars, lo, hi, nb = 28) {
  const bin = (hi - lo) / nb || 1, up = new Array(nb).fill(0), dn = new Array(nb).fill(0);
  bars.forEach(b => { const a = Math.max(0, Math.floor((b.l - lo) / bin)), z = Math.min(nb - 1, Math.floor((b.h - lo) / bin)), per = b.v / (z - a + 1), U = b.c >= b.o;
    for (let k = a; k <= z; k++) (U ? up : dn)[k] += per; });
  const tot = up.map((u, k) => u + dn[k]), mx = Math.max(...tot, 1), poc = tot.indexOf(mx), all = tot.reduce((p, q) => p + q, 0);
  return { nb, bin, lo, up, dn, tot, mx, poc, all, price: k => lo + (k + 0.5) * bin };
}

/* 입체 막대(매물대): 앞면 그라데이션 + 윗면·옆면(빛 받는 면/그늘진 면)으로 깊이감 */
function rplShade(col, f) {   // f>0 밝게, f<0 어둡게
  let r, g, b; const m = String(col).trim().match(/^#([0-9a-f]{6})$/i), m3 = String(col).trim().match(/^#([0-9a-f]{3})$/i), mr = String(col).match(/rgba?\(([^)]+)\)/);
  if (m) { r = parseInt(m[1].slice(0, 2), 16); g = parseInt(m[1].slice(2, 4), 16); b = parseInt(m[1].slice(4, 6), 16); }
  else if (m3) { r = parseInt(m3[1][0] + m3[1][0], 16); g = parseInt(m3[1][1] + m3[1][1], 16); b = parseInt(m3[1][2] + m3[1][2], 16); }
  else if (mr) { [r, g, b] = mr[1].split(',').map(v => parseFloat(v)); } else return col;
  const t = f > 0 ? 255 : 0, a = Math.abs(f); return `rgb(${Math.round(r + (t - r) * a)},${Math.round(g + (t - g) * a)},${Math.round(b + (t - b) * a)})`;
}
function rplBar3d(x, X0, y0, segs, hgt, alpha) {   // segs: [[너비, 색], ...] 왼쪽부터 이어 붙임
  const tot = segs.reduce((p, z) => p + z[0], 0); if (tot < 0.5 || hgt < 1) return;
  const d = Math.max(1.5, Math.min(5, hgt * 0.45)); let cx = X0;
  x.globalAlpha = alpha;
  segs.forEach(([w, col]) => { if (w < 0.3) return;
    const gr = x.createLinearGradient(0, y0, 0, y0 + hgt); gr.addColorStop(0, rplShade(col, 0.35)); gr.addColorStop(0.45, col); gr.addColorStop(1, rplShade(col, -0.25));
    x.fillStyle = gr; x.fillRect(cx, y0, w, hgt);
    x.fillStyle = rplShade(col, 0.5); x.beginPath(); x.moveTo(cx, y0); x.lineTo(cx + d, y0 - d); x.lineTo(cx + w + d, y0 - d); x.lineTo(cx + w, y0); x.closePath(); x.fill();   // 윗면
    cx += w; });
  const last = segs.filter(z => z[0] >= 0.3).slice(-1)[0]; if (last) { x.fillStyle = rplShade(last[1], -0.4); x.beginPath(); x.moveTo(cx, y0); x.lineTo(cx + d, y0 - d); x.lineTo(cx + d, y0 + hgt - d); x.lineTo(cx, y0 + hgt); x.closePath(); x.fill(); }   // 옆면
  x.globalAlpha = 1;
}
/* 공매도 거래량(일 단위 · 거래소가 장 마감 뒤 공개 · 최근 20거래일) */
function rplShortMap() {
  const s = S.data.stocks.find(z => z.code === RPL.code), x = s && s._short; if (!x || !x.d_h || !x.sv_h) return null;
  const m = new Map(); x.d_h.forEach((d, i) => { if (x.sv_h[i] != null) m.set(String(d), x.sv_h[i]); }); return m.size ? m : null;
}
function rplShortOf(b, B, SM) { if (!SM) return null; let t = 0, hit = 0; const seen = new Set();
  for (let j = b.i0; j <= b.i1; j++) { const d = B[j].d; if (seen.has(d)) continue; seen.add(d); if (SM.has(d)) { t += SM.get(d); hit++; } }
  return hit ? { v: t, full: hit === seen.size } : null; }

/* 그리기 */
function rplColors() { const cs = getComputedStyle(document.documentElement), g = (n, f) => (cs.getPropertyValue(n) || '').trim() || f;
  return { up: g('--up', '#e11d48'), dn: g('--down', '#2563eb'), line: g('--line', 'rgba(127,127,127,.25)'), mut: g('--muted', '#6b7280'), txt: g('--text', g('--fg', '#111')), warn: g('--warn', '#d97706'), bg: g('--panel', g('--bg', '#fff')) }; }
function rplDraw() {
  const cv = $('#rplCv'); if (!cv) return; const B = RPL.tf && rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day; const box = cv.parentElement;
  const W = box.clientWidth, H = window.innerWidth < 700 ? 360 : 460, dpr = window.devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  const C = rplColors(); x.font = '11px system-ui, sans-serif';
  if (!B || !B.length) { x.fillStyle = C.mut; x.fillText(RPL.loading ? '자료를 불러오는 중…' : '종목을 검색해 주세요', 16, 30); return; }
  const all = rplAgg(B, RPL.i0, RPL.cur, RPL.tf), n = all.length, win = RPL.win === 'all' ? n : Math.min(+RPL.win, n), V = all.slice(n - win);
  const vpW = W < 520 ? 56 : 92, axW = 62, pL = 6, pR = vpW + axW, priceH = Math.round(H * 0.68), volT = priceH + 18, volH = H - volT - 18;
  const cw = (W - pL - pR) / Math.max(win, 20), bw = Math.max(1, Math.min(14, cw * 0.7));
  let lo = Math.min(...V.map(b => b.l)), hi = Math.max(...V.map(b => b.h)); const pad = (hi - lo) * 0.06 || hi * 0.01; lo -= pad; hi += pad;
  const Y = p => 8 + (hi - p) / (hi - lo) * (priceH - 16), X = i => pL + cw * (i + 0.5);
  // 격자·가격축
  x.strokeStyle = C.line; x.lineWidth = 1; x.fillStyle = C.mut; x.textAlign = 'left';
  for (let k = 0; k <= 4; k++) { const p = lo + (hi - lo) * k / 4, y = Y(p); x.beginPath(); x.moveTo(pL, y); x.lineTo(W - pR, y); x.stroke(); x.fillText(fmt(Math.round(p)), W - pR + 4, y + 4); }
  // 매물대
  const vpBars = RPL.vpMode === 'all' ? all : V, P = rplProfile(vpBars, lo, hi);
  const vx0 = W - vpW + 2, vmax = vpW - 6;
  for (let k = 0; k < P.nb; k++) { const y0 = Y(P.lo + (k + 1) * P.bin), y1 = Y(P.lo + k * P.bin), hgt = Math.max(1, y1 - y0 - 1), wu = P.up[k] / P.mx * vmax, wd = P.dn[k] / P.mx * vmax;
    rplBar3d(x, vx0, y0, [[wu * 0.92, C.up], [wd * 0.92, C.dn]], hgt, k === P.poc ? 1 : 0.7); }
  // 선 차트(또는 「겹쳐 보기」): 매물대를 차트 안에 가로 막대로 겹쳐 그림 — 왼쪽에서 오른쪽으로, 가장 두꺼운 곳이 화면 폭의 40%
  if (RPL.type === 'line' || RPL.vpOver) {
    const ow = (W - pL - pR) * 0.4, avg = P.all / P.nb, top4 = P.tot.map((t, k) => [t, k]).sort((a, b) => b[0] - a[0]).slice(0, 4).map(z => z[1]);
    for (let k = 0; k < P.nb; k++) { const y0 = Y(P.lo + (k + 1) * P.bin), y1 = Y(P.lo + k * P.bin), hgt = Math.max(1, y1 - y0 - 1), wu = P.up[k] / P.mx * ow, wd = P.dn[k] / P.mx * ow, thick = P.tot[k] >= avg * 1.3;
      rplBar3d(x, pL, y0, [[wu, C.up], [wd, C.dn]], hgt, k === P.poc ? 0.42 : thick ? 0.3 : 0.16);
      if (top4.includes(k) && k !== P.poc && hgt >= 8) { x.globalAlpha = 0.8; x.fillStyle = C.mut; x.fillText(`${fmt(Math.round(P.price(k)))} · ${fmt(P.tot[k] / P.all * 100, 0)}%`, pL + wu + wd + 4, y0 + hgt / 2 + 4); } }
  }
  x.globalAlpha = 1; const pocY = Y(P.price(P.poc));
  x.setLineDash([4, 3]); x.strokeStyle = C.warn; x.beginPath(); x.moveTo(pL, pocY); x.lineTo(W - vpW, pocY); x.stroke(); x.setLineDash([]);
  x.fillStyle = C.warn; x.fillText(`최대 매물대 ${fmt(Math.round(P.price(P.poc)))}원`, pL + 4, pocY - 4);
  // 이동평균
  const ma = (k, p) => { const g = all.indexOf(V[k]); if (g - p + 1 < 0) return null; let t = 0; for (let j = g - p + 1; j <= g; j++) t += all[j].c; return t / p; };
  // 봉
  if (RPL.type === 'line') {
    x.beginPath(); V.forEach((b, i) => { const px = X(i), py = Y(b.c); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.strokeStyle = C.txt; x.lineWidth = 1.6; x.stroke();
    x.lineTo(X(V.length - 1), priceH); x.lineTo(X(0), priceH); x.closePath(); x.globalAlpha = 0.07; x.fillStyle = C.txt; x.fill(); x.globalAlpha = 1;
  } else V.forEach((b, i) => { const up = b.c >= b.o, col = up ? C.up : C.dn, px = X(i); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 1;
    x.beginPath(); x.moveTo(px, Y(b.h)); x.lineTo(px, Y(b.l)); x.stroke(); const y0 = Y(Math.max(b.o, b.c)), y1 = Y(Math.min(b.o, b.c)); x.fillRect(px - bw / 2, y0, bw, Math.max(1, y1 - y0)); });
  if (RPL.ma) [[5, '#f59e0b'], [20, '#10b981']].forEach(([p, col]) => { x.beginPath(); let st = false; V.forEach((b, i) => { const m = ma(i, p); if (m == null) return; const px = X(i), py = Y(m); st ? x.lineTo(px, py) : (x.moveTo(px, py), st = true); }); x.strokeStyle = col; x.lineWidth = 1.2; x.stroke(); });
  // 지금 만들어지는 봉 표시
  const L = V[V.length - 1], lx = X(V.length - 1);
  x.globalAlpha = 0.12; x.fillStyle = C.txt; x.fillRect(lx - cw / 2, 0, cw, H - 16); x.globalAlpha = 1;
  x.fillStyle = L.c >= L.o ? C.up : C.dn; x.fillRect(W - pR + 1, Y(L.c) - 8, axW - 2, 16); x.fillStyle = '#fff'; x.fillText(fmt(L.c), W - pR + 4, Y(L.c) + 4);
  // 거래량
  const vmx = Math.max(...V.map(b => b.v), 1), vavg = k => { const g = all.indexOf(V[k]); const a = all.slice(Math.max(0, g - 20), g); return a.length ? a.reduce((p, q) => p + q.v, 0) / a.length : null; };
  x.fillStyle = C.mut; x.fillText('거래량', pL + 2, volT - 4);
  const SM = rplIsMin(RPL.tf) ? null : rplShortMap(), Bb = rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day;
  if (rplIsMin(RPL.tf)) { x.fillStyle = C.mut; x.fillText('· 공매도는 하루 단위로만 공개돼 분봉에는 표시하지 않아요 (일·주·월에서 보기)', pL + 46, volT - 4); }
  else if (SM) { x.fillStyle = '#4c1d95'; x.fillRect(pL + 48, volT - 12, 9, 9); x.fillStyle = C.mut; x.fillText('공매도 거래량(최근 20거래일 · 진한 보라)', pL + 61, volT - 4); }
  V.forEach((b, i) => { const hgt = b.v / vmx * volH, px = X(i), av = vavg(i), surge = av && b.v >= av * 2;
    x.globalAlpha = surge ? 0.95 : 0.55; x.fillStyle = b.c >= b.o ? C.up : C.dn; x.fillRect(px - bw / 2, volT + volH - hgt, bw, hgt);
    const sh = SM ? rplShortOf(b, Bb, SM) : null;
    if (sh && sh.v > 0) { const sh_h = Math.min(hgt, sh.v / vmx * volH); x.globalAlpha = 0.95; x.fillStyle = '#4c1d95'; x.fillRect(px - bw * 0.32, volT + volH - sh_h, bw * 0.64, sh_h); }
    if (surge && cw >= 5) { x.globalAlpha = 1; x.fillStyle = C.warn; x.beginPath(); x.moveTo(px, volT + volH - hgt - 7); x.lineTo(px - 4, volT + volH - hgt - 1); x.lineTo(px + 4, volT + volH - hgt - 1); x.fill(); } });
  x.globalAlpha = 1;
  // 시간축
  x.fillStyle = C.mut; const step = Math.max(1, Math.ceil(win / (W / 110)));
  V.forEach((b, i) => { if (i % step === 0) { const t = rplLabel(b.k, RPL.tf); x.fillText(rplIsMin(RPL.tf) ? t.split(' ')[1] === '09:00' ? t.split(' ')[0] : t.split(' ')[1] : t.slice(RPL.tf === 'M' ? 0 : 2, RPL.tf === 'M' ? 7 : 10), X(i) - 16, H - 4); } });
  rplInfo(all, P, L);
}
function rplInfo(all, P, L) {
  const n = all.length, prev = n > 1 ? all[n - 2] : null, chg = prev ? (L.c / prev.c - 1) * 100 : null, vchg = prev && prev.v ? (L.v / prev.v - 1) * 100 : null;
  const av = all.slice(Math.max(0, n - 21), n - 1), vavg = av.length ? av.reduce((p, q) => p + q.v, 0) / av.length : null;
  const px = L.c, above = [], below = [];
  for (let k = 0; k < P.nb; k++) { const p = P.price(k), sh = P.tot[k] / P.all * 100; if (sh < 100 / P.nb * 1.3) continue; if (p > px * 1.01) above.push({ p, sh }); else if (p < px * 0.99) below.push({ p, sh }); }
  above.sort((a, b) => a.p - b.p); below.sort((a, b) => b.p - a.p);
  const B = rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day, pct = RPL.i1 > RPL.i0 ? (RPL.cur - RPL.i0) / (RPL.i1 - RPL.i0) * 100 : 100;
  const SMi = rplIsMin(RPL.tf) ? null : rplShortMap(), shL = SMi ? rplShortOf(L, B, SMi) : null;
  $('#rplInfo').innerHTML = `<div class="rpl-now"><b>${esc(rplLabel(L.k, RPL.tf))}</b>${RPL.cur < RPL.i1 ? '<span class="rpl-forming">봉 만드는 중</span>' : ''}
      <span>시 ${fmt(L.o)} · 고 ${fmt(L.h)} · 저 ${fmt(L.l)} · 종 <b class="${cls(L.c - L.o)}">${fmt(L.c)}</b></span>
      <span>직전 봉 대비 <b class="${cls(chg)}">${rplP(chg)}</b></span>
      <span>거래량 ${rplVol(L.v)} <small>(직전 대비 <b class="${cls(vchg)}">${rplP(vchg)}</b>${vavg ? ` · 최근 20봉 평균의 <b class="${L.v >= vavg * 2 ? 'up' : ''}">${fmt(L.v / vavg, 1)}배</b>` : ''})</small></span>${shL ? `<span>공매도 <b style="color:#6d28d9">${rplVol(shL.v)}</b> <small>(거래량의 ${L.v ? fmt(shL.v / L.v * 100, 1) : '–'}%${shL.full ? '' : ' · 일부 날짜만'})</small></span>` : rplIsMin(RPL.tf) ? '' : '<span class="muted"><small>공매도: 이 봉은 공개 자료(최근 20거래일) 밖</small></span>'}</div>
    <div class="rpl-vp"><span>최대 매물대 <b>${fmt(Math.round(P.price(P.poc)))}원</b> (거래 ${fmt(P.tot[P.poc] / P.all * 100, 0)}%) — 지금가 ${px >= P.price(P.poc) ? '<b class="up">위</b>: 지지로 작용하기 쉬움' : '<b class="down">아래</b>: 돌파 전까지 저항'}</span>
      <span>위쪽 매물(저항) ${above.slice(0, 2).map(z => `<b>${fmt(Math.round(z.p))}</b>(${fmt(z.sh, 0)}%)`).join(' · ') || '두꺼운 매물 없음 — 가볍게 오를 수 있는 구간'}</span>
      <span>아래쪽 매물(지지) ${below.slice(0, 2).map(z => `<b>${fmt(Math.round(z.p))}</b>(${fmt(z.sh, 0)}%)`).join(' · ') || '두꺼운 매물 없음 — 밀리면 빠르게 빠질 수 있음'}</span>
      <small>매물대 기준: ${RPL.vpMode === 'all' ? '처음부터 지금까지' : '화면에 보이는 봉'} · 빨강 = 오른 봉 거래, 파랑 = 내린 봉 거래</small></div>`;
  const sl = $('#rplPos'); if (sl && document.activeElement !== sl) { sl.min = RPL.i0; sl.max = RPL.i1; sl.value = RPL.cur; }
  $('#rplProg').textContent = `${fmt(pct, 0)}% · ${n}봉 · ${esc((rplIsMin(RPL.tf) ? RPL.src.min : RPL.src.day) || '')}`;
}

/* 시간대별 패턴 (선택한 기간 전체) */
function rplPattern() {
  const box = $('#rplPat'); if (!box) return; const B = rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day; if (!B || !B.length) { box.innerHTML = ''; return; }
  const bars = rplAgg(B, RPL.i0, RPL.i1, RPL.tf);
  let groups = new Map(), title, note, heat = '';
  const add = (g, r, v, vs) => { if (!groups.has(g)) groups.set(g, { n: 0, up: 0, sum: 0, v: 0, vs: 0 }); const o = groups.get(g); o.n++; o.up += r > 0; o.sum += r; o.v += v; o.vs += vs || 0; };
  if (rplIsMin(RPL.tf)) {
    const byDay = new Map(); bars.forEach(b => { if (!byDay.has(b.d)) byDay.set(b.d, []); byDay.get(b.d).push(b); });
    const dayList = [...byDay.keys()]; let prevC = null; const grid = [];
    dayList.forEach(d => { const a = byDay.get(d), dv = a.reduce((p, q) => p + q.v, 0) || 1, row = { d, cells: {} };
      a.forEach((b, i) => { const ref = i ? a[i - 1].c : (prevC || b.o), r = (b.c / ref - 1) * 100, slot = b.k.slice(8); add(slot, r, b.v, b.v / dv * 100); row.cells[slot] = r; });
      prevC = a[a.length - 1].c; grid.push(row); });
    title = `${RPL_TF.find(t => t[0] === RPL.tf)[1]} 단위 시간대별 패턴 — ${dayList.length}거래일`; note = '09:00 칸은 전날 종가 대비(시초 갭 포함), 나머지는 직전 시간대 종가 대비 등락이에요.';
    const slots = [...groups.keys()].sort(), mx = Math.max(...grid.flatMap(r => Object.values(r.cells).map(Math.abs)), 0.5);
    if (slots.length <= 80) heat = `<h4 class="mt">날짜 × 시간대 열지도 <small class="muted">빨강 = 오름 · 파랑 = 내림 · 진할수록 크게 움직임</small></h4><div class="table-wrap"><table class="rpl-heat"><thead><tr><th></th>${slots.map(s => `<th>${s.slice(0, 2)}:${s.slice(2)}</th>`).join('')}</tr></thead><tbody>${grid.map(r => `<tr><th>${+r.d.slice(4, 6)}/${+r.d.slice(6, 8)}(${RPL_WD[new Date(`${r.d.slice(0, 4)}-${r.d.slice(4, 6)}-${r.d.slice(6, 8)}T00:00:00Z`).getUTCDay()]})</th>${slots.map(s => { const v = r.cells[s]; if (v == null) return '<td></td>'; const a = Math.min(1, Math.abs(v) / mx); return `<td style="background:${v >= 0 ? `rgba(225,29,72,${0.12 + a * 0.75})` : `rgba(37,99,235,${0.12 + a * 0.75})`}" title="${rplP(v)}">${Math.abs(v) >= mx * 0.5 ? fmt(v, 1) : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else if (RPL.tf === 'M') {
    bars.forEach((b, i) => { if (!i) return; add(b.k.slice(4, 6), (b.c / bars[i - 1].c - 1) * 100, b.v); });
    title = `월별 패턴(1~12월) — ${bars.length}개월`; note = '각 달의 전월 종가 대비 등락이에요.';
  } else {
    const D = rplAgg(B, RPL.i0, RPL.i1, 'D');
    D.forEach((b, i) => { if (!i) return; const wd = new Date(`${b.d.slice(0, 4)}-${b.d.slice(4, 6)}-${b.d.slice(6, 8)}T00:00:00Z`).getUTCDay(); add(String(wd), (b.c / D[i - 1].c - 1) * 100, b.v); });
    title = `요일별 패턴 — ${D.length}거래일`; note = '각 날의 전날 종가 대비 등락이에요. 주 단위로 봐도 요일별로 나눠 보여 줘요.';
  }
  const G = [...groups.entries()].map(([k, o]) => ({ k, n: o.n, up: o.up / o.n * 100, avg: o.sum / o.n, v: o.v / o.n, vs: o.vs / o.n })).sort((a, b) => a.k < b.k ? -1 : 1);
  if (!G.length) { box.innerHTML = '<p class="hint">패턴을 계산할 봉이 부족해요.</p>'; return; }
  const lab = g => rplIsMin(RPL.tf) ? `${g.k.slice(0, 2)}:${g.k.slice(2)}` : RPL.tf === 'M' ? `${+g.k}월` : RPL_WD[+g.k] + '요일';
  const best = G.slice().sort((a, b) => b.avg - a.avg)[0], worst = G.slice().sort((a, b) => a.avg - b.avg)[0], hiUp = G.slice().sort((a, b) => b.up - a.up)[0], vTop = G.slice().sort((a, b) => b.v - a.v)[0];
  const mx = Math.max(...G.map(g => Math.abs(g.avg)), 0.01), vmx = Math.max(...G.map(g => g.v), 1), few = G[0].n < 5;
  box.innerHTML = `<h3 class="mt">${esc(title)}</h3>
    <div class="kj-ns"><div><small>가장 많이 오른</small><b class="up">${lab(best)}</b><span>${rplP(best.avg)} 평균</span></div><div><small>가장 많이 내린</small><b class="down">${lab(worst)}</b><span>${rplP(worst.avg)} 평균</span></div><div><small>오를 확률이 가장 높은</small><b>${lab(hiUp)}</b><span>${fmt(hiUp.up, 0)}% (${hiUp.n}번 중)</span></div><div><small>거래량이 가장 몰리는</small><b>${lab(vTop)}</b><span>${rplIsMin(RPL.tf) ? `하루 거래량의 ${fmt(vTop.vs, 0)}%` : rplVol(vTop.v)}</span></div></div>
    <div class="rpl-bars">${G.map(g => `<div class="rpl-bar"><span class="rpl-bl">${lab(g)}</span><span class="rpl-bt"><i class="${g.avg >= 0 ? 'u' : 'd'}" style="width:${Math.abs(g.avg) / mx * 50}%;${g.avg >= 0 ? 'left:50%' : `right:50%`}"></i></span><b class="${cls(g.avg)}">${rplP(g.avg)}</b><small>상승 ${fmt(g.up, 0)}% · ${g.n}번</small><span class="rpl-vv"><i style="width:${g.v / vmx * 100}%"></i></span></div>`).join('')}</div>
    <p class="hint">${esc(note)} 가운데 선 기준 오른쪽 빨강 = 평균 상승, 왼쪽 파랑 = 평균 하락 · 회색 막대 = 평균 거래량.${few ? ' 표본이 적어(5번 미만) 참고만 하세요 — 기간을 늘리면 더 믿을 만해져요.' : ''}</p>${heat}`;
}

/* 재생 */
function rplStepUnits() { return rplIsMin(RPL.tf) ? [1, 3, 10, 30][RPL.speed - 1] : RPL.tf === 'M' ? [5, 10, 21, 63][RPL.speed - 1] : [1, 2, 5, 15][RPL.speed - 1]; }
function rplTick() { if (RPL.cur >= RPL.i1) { rplPause(); return; } RPL.cur = Math.min(RPL.i1, RPL.cur + rplStepUnits()); rplDraw(); }
function rplPlay() { if (RPL.cur >= RPL.i1) RPL.cur = RPL.i0; RPL.play = true; clearInterval(RPL.timer); RPL.timer = setInterval(rplTick, rplIsMin(RPL.tf) ? 70 : 110); $('#rplPlay').textContent = '⏸ 일시정지'; }
function rplPause() { RPL.play = false; clearInterval(RPL.timer); const b = $('#rplPlay'); if (b) b.textContent = '▶ 재생'; }
function rplJumpBar(dir) {   // 한 봉 앞/뒤: 지금 봉의 끝으로
  const B = rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day, A = rplAgg(B, RPL.i0, RPL.i1, RPL.tf); let j = A.findIndex(b => RPL.cur >= b.i0 && RPL.cur <= b.i1);
  j = Math.max(0, Math.min(A.length - 1, j + dir)); RPL.cur = A[j].i1; rplDraw();
}
const rplD2i = d => d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '';   // 20261130 → 2026-11-30
const rplI2d = v => String(v || '').replace(/-/g, '');
function rplRange() {
  const B = rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day; if (!B || !B.length) return;
  const sel = $('#rplRange'), v = sel ? sel.value : 'all', first = B[0].d, last = B[B.length - 1].d;
  let from = first, to = last;
  if (v === 'custom') { from = rplI2d($('#rplFrom').value) || first; to = rplI2d($('#rplTo').value) || last; if (from > to) [from, to] = [to, from]; }
  else if (rplIsMin(RPL.tf)) { const ds = [...new Set(B.map(x => x.d))]; if (v !== 'all') from = ds[Math.max(0, ds.length - +v)]; }
  else if (v !== 'all') { const dt = new Date(`${rplD2i(last)}T00:00:00Z`); dt.setUTCMonth(dt.getUTCMonth() - +v); from = dt.toISOString().slice(0, 10).replace(/-/g, ''); }
  let i0 = B.findIndex(x => x.d >= from), i1 = -1; for (let k = B.length - 1; k >= 0; k--) if (B[k].d <= to) { i1 = k; break; }
  if (i0 < 0 || i1 < 0 || i1 < i0) { i0 = 0; i1 = B.length - 1; const h = $('#rplRangeHint'); if (h) h.textContent = '그 기간에는 자료가 없어 전체를 보여 줘요'; }
  else { const h = $('#rplRangeHint'); if (h) h.textContent = `${rplD2i(B[i0].d)} ~ ${rplD2i(B[i1].d)}`; }
  RPL.i0 = i0; RPL.i1 = i1;
  const f = $('#rplFrom'), t = $('#rplTo');
  if (f && t) { f.min = t.min = rplD2i(first); f.max = t.max = rplD2i(last); if (v !== 'custom') { f.value = rplD2i(B[i0].d); t.value = rplD2i(B[i1].d); } }
}
function rplRangeOpts() {
  const sel = $('#rplRange'); if (!sel) return; const B = rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day;
  if (rplIsMin(RPL.tf)) { const nd = B ? new Set(B.map(x => x.d)).size : 0; sel.innerHTML = [1, 2, 3, 5, 10].filter(k => k < nd).map(k => `<option value="${k}">최근 ${k}거래일</option>`).join('') + `<option value="all" selected>받은 전체(${nd}거래일)</option><option value="custom">직접 설정(시작~끝 날짜)</option>`; }
  else sel.innerHTML = [[3, '최근 3개월'], [6, '최근 6개월'], [12, '최근 1년'], [36, '최근 3년'], [60, '최근 5년'], ['all', '받은 전체'], ['custom', '직접 설정(시작~끝 날짜)']].map(([k, t]) => `<option value="${k}" ${String(k) === (RPL.tf === 'D' ? '6' : RPL.tf === 'W' ? '36' : 'all') ? 'selected' : ''}>${t}</option>`).join('');
}
async function rplEnsure() {
  const kind = rplIsMin(RPL.tf) ? 'min' : 'day'; if (RPL.base[kind] || !RPL.code) return;
  RPL.loading = true; rplDraw(); RPL.base[kind] = await rplFetch(RPL.code, kind); RPL.loading = false;
}
async function rplApply(reset) {
  rplPause(); await rplEnsure(); if (reset) rplRangeOpts(); rplRange(); RPL.cur = RPL.i1;
  $$('#rplTfs [data-rptf]').forEach(b => b.classList.toggle('on', b.dataset.rptf === RPL.tf));
  rplDraw(); rplPattern();
}
async function rplOpen(q) {
  q = String(q || '').trim(); if (!q) return;
  const s = S.data.stocks.find(x => x.code === q || x.name === q) || (typeof findStocks === 'function' ? findStocks(q)[0] : S.data.stocks.find(x => x.name.includes(q))) || (/^\d{6}$/.test(q) ? { code: q, name: q } : null);
  if (!s) { $('#rplInfo').innerHTML = `<p class="hint">「${esc(q)}」 종목을 찾지 못했어요. 이름이나 6자리 코드를 넣어 주세요.</p>`; return; }
  RPL.code = s.code; RPL.name = s.name; RPL.base = { min: null, day: null }; RPL.src = {};
  $('#rplQ').value = s.name; $('#rplTitle').textContent = `${s.name} (${s.code})`;
  try { store.set('rplLast', s.code); } catch (e) { }
  await rplApply(true);
}
function initReplay() {
  const dl = $('#rplList'); if (dl) dl.innerHTML = S.data.stocks.map(s => `<option value="${esc(s.name)}">${esc(s.code)}</option>`).join('');
  $('#rplTfs').innerHTML = RPL_TF.map(([k, t]) => `<button class="chip ${k === RPL.tf ? 'on' : ''}" data-rptf="${k}">${t}</button>`).join('');
  $$('#rplTfs [data-rptf]').forEach(b => b.onclick = () => { RPL.tf = b.dataset.rptf; rplApply(true); });
  $('#rplGo').onclick = () => rplOpen($('#rplQ').value);
  $('#rplQ').onkeydown = e => { if (e.key === 'Enter') rplOpen($('#rplQ').value); };
  $('#rplQ').onchange = () => { if (S.data.stocks.some(x => x.name === $('#rplQ').value)) rplOpen($('#rplQ').value); };
  $('#rplPlay').onclick = () => RPL.play ? rplPause() : rplPlay();
  $('#rplStart').onclick = () => { rplPause(); RPL.cur = RPL.i0; rplDraw(); };
  $('#rplEnd').onclick = () => { rplPause(); RPL.cur = RPL.i1; rplDraw(); };
  $('#rplPrev').onclick = () => { rplPause(); rplJumpBar(-1); };
  $('#rplNext').onclick = () => { rplPause(); rplJumpBar(1); };
  $('#rplSpeed').onchange = e => { RPL.speed = +e.target.value; };
  $('#rplType').onchange = e => { RPL.type = e.target.value; rplDraw(); };
  $('#rplWin').onchange = e => { RPL.win = e.target.value; rplDraw(); };
  $('#rplVpm').onchange = e => { RPL.vpMode = e.target.value; rplDraw(); };
  $('#rplMa').onchange = e => { RPL.ma = e.target.checked; rplDraw(); };
  const ov = $('#rplVpo'); if (ov) ov.onchange = e => { RPL.vpOver = e.target.checked; rplDraw(); };
  $('#rplRange').onchange = () => { rplPause(); rplRange(); RPL.cur = RPL.i1; rplDraw(); rplPattern(); };
  ['rplFrom', 'rplTo'].forEach(id => { const el = $('#' + id); if (el) el.onchange = () => { const sel = $('#rplRange'); if (sel) sel.value = 'custom'; rplPause(); rplRange(); RPL.cur = RPL.i1; rplDraw(); rplPattern(); }; });
  $$('[data-rplq]').forEach(b => b.onclick = () => { const B = rplIsMin(RPL.tf) ? RPL.base.min : RPL.base.day; if (!B || !B.length) return; const last = B[B.length - 1].d, dt = new Date(`${rplD2i(last)}T00:00:00Z`), q = b.dataset.rplq;
    if (q === 'ytd') dt.setUTCMonth(0, 1); else if (q.endsWith('d')) { const ds = [...new Set(B.map(x => x.d))]; const k = Math.max(0, ds.length - +q.slice(0, -1)); $('#rplFrom').value = rplD2i(ds[k]); $('#rplTo').value = rplD2i(last); $('#rplRange').value = 'custom'; rplPause(); rplRange(); RPL.cur = RPL.i1; rplDraw(); rplPattern(); return; } else dt.setUTCMonth(dt.getUTCMonth() - +q);
    $('#rplFrom').value = dt.toISOString().slice(0, 10); $('#rplTo').value = rplD2i(last); $('#rplRange').value = 'custom'; rplPause(); rplRange(); RPL.cur = RPL.i1; rplDraw(); rplPattern(); });
  $('#rplPos').oninput = e => { rplPause(); RPL.cur = +e.target.value; rplDraw(); };
  window.addEventListener('resize', () => { if ($('#tab-replay') && $('#tab-replay').classList.contains('on')) rplDraw(); });
  const tb = $('button[data-tab="replay"]'); if (tb) tb.addEventListener('click', () => { setTimeout(() => { if (!RPL.code) { let c = null; try { c = store.get('rplLast', null); } catch (e) { } rplOpen(c || '005930'); } else rplDraw(); }, 30); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) rplPause(); });
  $$('#tabs button').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab !== 'replay') rplPause(); }));
}
function openReplay(code) { if (typeof switchTab === 'function') switchTab('replay'); setTimeout(() => rplOpen(code), 50); }
(function waitBootRp() {
  if (typeof S !== 'undefined' && S.data && S.data.stocks && S.data.stocks.length) setTimeout(initReplay, 500);
  else setTimeout(waitBootRp, 800);
})();
