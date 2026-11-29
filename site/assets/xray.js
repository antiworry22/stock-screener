/* 세력 추종(호가창 X-Ray 매매법) — 유튜브 「호가창 매매법 3가지」 영상(19분)의 핵심을 화면으로 옮김
   영상 핵심: ① 주가는 큰손·기관·세력이 올린다 → 세력이 사는 종목을 따라간다
             ② 키움 [1400] X-Ray 잔량분석의 「세력강도」 100% 종목만
             ③ 세력강도만으로는 승률이 낮다 → 3개월 동안 거래량이 없다가 갑자기 터지며 거래대금 2,000억↑ 나온 종목
             ④ 이미 앞에서 거래량이 터진 종목, 세력강도가 낮은 종목은 제외
             ⑤ 당일 단타가 가장 수익이 크고(예: 엑시콘 +19%에 진입 → +28%) 중기도 가능 · 현실 목표는 보수적으로 +5%
   이 사이트의 계산: 키움 고유 지표인 세력강도는 그대로 받을 수 없어서
             「기관+외국인 순매수 ÷ 거래대금 · 최근 3일 연속성 · 가격의 힘(양봉·고가 근처 마감)」으로 추정(0~100)하고,
             키움 1400 화면에서 본 값을 직접 넣으면 그 값을 우선 사용. 손절·목표가는 영상에 없는 사이트 기본값. */
'use strict';

const XR = { busy: false, last: null, lt: 0, open: new Set(), n: 40, bt: null };
const xrC = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const xrP = v => v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${fmt(v, Math.abs(v) < 10 ? 1 : 0)}%`;
const xrEok = v => v == null || !isFinite(v) ? '–' : `${v < 0 ? '−' : ''}${Math.abs(v) >= 10000 ? fmt(Math.abs(v) / 10000, 2) + '조' : fmt(Math.abs(v), Math.abs(v) < 10 ? 1 : 0) + '억'}`;
const xrToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const xrMed = a => { const b = a.filter(x => x > 0).sort((p, q) => p - q); return b.length ? b[Math.floor(b.length / 2)] : 0; };
const XR_RULES = [
  ['세력이 사는 종목을 따라간다', '주가는 큰손 집단·기관·세력이 올린다. 개인이 아무리 사도 일정 수준 이상은 못 올린다. 그래서 세력이 들어온 종목에 같이 들어가는 것이 이 매매법의 핵심이다.'],
  ['세력강도 100% 종목만', '키움증권 [1400] X-Ray 잔량분석 화면의 「세력강도」가 100% 이상인 종목만 본다. 세력강도는 기관·큰손이 얼마나 개입했는지를 수치로 만든 지표로, 100%면 지금 거래가 거의 세력의 매수로 움직인다는 뜻이다(예: 세력강도 37% 종목보다 100% 종목을 고른다).'],
  ['세력강도만 보면 승률이 낮다', '급등주 10개 중 8개가 세력강도 100%라면 8개를 다 살 수는 없다. 세력강도만으로 매매하면 쪽박을 찰 수 있어, 거래대금 조건을 반드시 더한다.'],
  ['3개월 조용 → 거래대금 2,000억 폭발', '직전 3개월 동안 거래량이 없다가 갑자기 거래량이 터지면서 거래대금이 2,000억 원 이상 나온 종목. 최근 거래대금이 실린다는 것은 세력이 들어오고 있다는 신호라 신빙성이 올라간다.'],
  ['이런 종목은 들어가지 않는다', '세력강도가 17%처럼 낮거나, 거래대금이 2,000억에 못 미치거나, 앞에서 이미 거래량을 터뜨린 종목은 제외한다. 최소 3개월 동안 거래량이 없던 종목을 찾는다.'],
  ['당일 단타가 주력', '이 매매법은 당일 단타에서 수익이 가장 크고 중기도 가능하다. 영상 사례: 엑시콘 +19%(1,730원)에서 조건 확인 → 당일 +28%까지 상승(약 +7%). 다만 고점을 다 먹을 수는 없으니 현실 목표는 보수적으로 +5% 안팎.'],
  ['조건은 실시간으로 바뀐다', '같은 엑시콘도 시간이 지나 세력강도가 0%가 되자 진입 대상이 아니었다. 볼 때마다 세력강도와 거래대금을 다시 확인하고, 조건이 꺼지면 들어가지 않는다.'],
  ['확인하는 방법', '키움: 화면번호 1400 입력 → X-Ray 잔량분석의 세력강도 확인. 거래대금: 차트에서 지표 추가 → 「거래대금」을 더블클릭해 차트 아래에 띄우고 최근 2,000억 이상 터졌는지 읽는다.'],
];

/* 세력강도(추정, 0~100): 기관+외국인 순매수 비중 55 · 최근 3일 순매수 연속성 25 · 가격의 힘 20 */
function xrManual(code) { const m = store.get('xrManual', {}) || {}, x = m[code]; return x && x.d === xrToday() ? x.v : null; }
function xrStock(s, cfg) {
  const C = s.spark, O = s.spark_o, H = s.spark_h, L = s.spark_l, V = s.spark_vol; if (!C || !O || !H || !L || !V || C.length < 70) return null;
  const n = C.length, i = n - 1, lv = s._vlive && s._vlive.intr ? s._vlive : null;
  const tv = k => k === i && lv ? lv.tv : C[k] * V[k] / 1e8;   // 장중 오늘은 「지금까지」 실제 거래대금
  const tvProj = lv ? C[i] * V[i] / 1e8 : null;                // 장중 하루 환산
  // ② 최근 3일 안 거래대금 폭발 · 직전 약 3개월(62거래일) 조용
  let spike = 0, spikeAt = i; for (let k = i - 2; k <= i; k++) { const t = tv(k); if (t > spike) { spike = t; spikeAt = k; } }
  const prior = []; for (let k = i - 64; k <= i - 3; k++) prior.push(C[k] * V[k] / 1e8);
  const med = xrMed(prior), pmax = Math.max(...prior), mul = med ? spike / med : null, pmul = med ? pmax / med : null;
  const quiet = med > 0 && pmul <= cfg.qm && pmax < cfg.tv * 0.5;
  const spikeOk = spike >= cfg.tv && mul != null && mul >= 5;
  // ① 세력강도 추정
  const ser = typeof ivSeries === 'function' ? ivSeries(s) : null;
  let big = null, bigs = [], ratio = null, A = null, B = null;
  if (ser && ser.d && ser.d.length) {
    const m = ser.d.length; for (let k = Math.max(0, m - 3); k < m; k++) { const f = ser.f[k], g = ser.i[k]; bigs.push(f == null && g == null ? null : (f || 0) + (g || 0)); }
    big = bigs[bigs.length - 1];
    if (big != null) { const ref = tv(i) || 1; ratio = big / ref; A = big > 0 ? xrC(ratio / 0.10, 0, 1) * 55 : 0; B = bigs.filter(x => x != null && x > 0).length / 3 * 25; }
  }
  const pos = H[i] > L[i] ? (C[i] - L[i]) / (H[i] - L[i]) : 1, bull = C[i] > O[i], Cp = (bull ? 8 : 0) + pos * 12;
  const est = A == null ? null : Math.round(xrC(A + B + Cp));
  const man = xrManual(s.code), str = man != null ? man : est;
  const strOk = str != null && str >= cfg.st;
  // 점수
  const spikeSc = xrC(spike / cfg.tv, 0, 1) * 60 + (mul ? xrC(Math.log(mul) / Math.log(20), 0, 1) * 40 : 0);
  const quietSc = quiet ? 100 : pmul == null ? 0 : xrC(100 - (pmul - cfg.qm) * 15);
  const score = Math.round(xrC((str != null ? str : 35) * 0.4 + spikeSc * 0.3 + quietSc * 0.2 + Cp * 5 * 0.1));
  // 판정
  let vd, vt;
  if (strOk && quiet && spikeOk) { vd = 'go'; vt = '진입 후보 — 세 조건 모두 충족'; }
  else if (quiet && spikeOk) { vd = 'str'; vt = str == null ? '거래대금 조건 충족 · 세력강도는 키움 1400에서 확인' : `거래대금 조건 충족 · 세력강도 ${str} — 부족`; }
  else if (spikeOk && !quiet) { vd = 'used'; vt = '이미 앞서 거래량이 터진 종목 — 제외'; }
  else if (strOk && !spikeOk) { vd = 'tv'; vt = `세력 유입 · 거래대금 ${xrEok(spike)} — 기준 ${xrEok(cfg.tv)} 미달`; }
  else { vd = 'no'; vt = '조건 미달'; }
  const chg = lv ? lv.chg : s.chg, c = C[i];
  const warn = chg != null && chg >= 25 ? '상한가 근처 — 남은 폭이 작아 추격 주의' : chg != null && chg <= 0 ? '오늘 음봉·하락 — 세력 이탈 가능성' : null;
  const plan = { entry: c, stop: Math.round(Math.max(c * 0.97, O[i] < c ? O[i] : 0)), t1: Math.round(c * 1.05), t2: Math.round(c * 1.07), mStop: Math.round(c * 0.93), mT: Math.round(c * 1.15) };
  const met = (strOk ? 1 : 0) + (quiet ? 1 : 0) + (spikeOk ? 1 : 0), rec = vd !== 'used' && spike >= 200 && mul != null && mul >= 3 && (chg == null || chg > 0) && met >= 1;
  return { met, rec, s, c, chg, spike, spikeAt: i - spikeAt, tvProj, med, pmax, mul, pmul, quiet, spikeOk, big, bigs, ratio, est, man, str, strOk, pos, bull, score, vd, vt, warn, plan, intr: !!lv };
}

/* 확률 검증: 「직전 62거래일 조용(최대 ≤ 중앙값×4) + 그날 거래대금이 처음으로 기준 이상 · 평소 5배↑ + 양봉·고가 근처(60%↑) 마감」 날 종가 매수 */
function xrBacktest(tp, sl, H) {
  const key = [tp, sl, H, S.data.meta.asof].join('|'); if (XR.bt && XR.bt.key === key) return XR.bt;
  const TH = [200, 500, 1000, 2000], R = TH.map(t => ({ t, n: 0, w: 0, ret: 0, nx: 0 }));
  S.data.stocks.forEach(s => {
    const B = s._base || {}, C = B.c || s.spark, V = B.v || s.spark_vol, O = B.o || s.spark_o, Hh = B.h || s.spark_h, Ll = B.l || s.spark_l; if (!C || !V || !O || !Hh || !Ll || C.length < 80) return;
    const n = C.length, tv = k => C[k] * V[k] / 1e8; let skip = -1;
    for (let t = 66; t < n - 1; t++) {
      if (t <= skip) continue;
      const T = tv(t); if (T < 200) continue;
      const prior = []; for (let k = t - 64; k <= t - 3; k++) prior.push(tv(k));
      const med = xrMed(prior), pmax = Math.max(...prior); if (!med || pmax > med * 4 || T < med * 5) continue;
      if (Math.max(tv(t - 1), tv(t - 2)) >= T * 0.6) continue;           // 첫 폭발일만
      const pos = Hh[t] > Ll[t] ? (C[t] - Ll[t]) / (Hh[t] - Ll[t]) : 1; if (!(C[t] > O[t] && pos >= 0.6)) continue;
      if (pmax >= T * 0.5) continue;                                     // 앞서 이미 비슷하게 터진 적 있으면 제외
      const e = C[t]; let res = null;
      for (let k = t + 1; k <= Math.min(n - 1, t + H); k++) { if (Ll[k] <= e * (1 - sl / 100)) { res = -sl; break; } if (Hh[k] >= e * (1 + tp / 100)) { res = tp; break; } }
      if (res == null) { if (t + H > n - 1) continue; res = (C[t + H] / e - 1) * 100; }
      const nx = Hh[t + 1] >= e * 1.05;
      R.forEach(r => { if (T >= r.t) { r.n++; r.w += res > 0; r.ret += res; r.nx += nx; } });
      skip = t + H;
    }
  });
  XR.bt = { key, R, tp, sl, H }; return XR.bt;
}

function xrCfg() { const c = store.get('xrCfg', null) || {}; return { tv: +c.tv || 2000, st: +c.st || 80, qm: +c.qm || 4 }; }
function xrCompute() {
  if (!S.data) return null;
  const cfg = xrCfg(), rows = [];
  S.data.stocks.forEach(s => { try { const r = xrStock(s, cfg); if (r) rows.push(r); } catch (e) {} });
  const hasFlow = rows.some(r => r.est != null);
  XR.last = { rows, cfg, hasFlow, at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 16) }; XR.lt = Date.now();
  return XR.last;
}

/* ── 화면 ── */
function xrBar(v, man) { return v == null ? '<span class="muted">자료 없음</span>' : `<span class="xr-bar ${v >= 80 ? 'hi' : v >= 60 ? 'md' : ''}"><i style="width:${v}%"></i><b>${v}${man ? '✎' : ''}</b></span>`; }
const xrOk = (b, t) => `<span class="xr-ck ${b ? 'ok' : 'no'}">${b ? '✓' : '✗'} ${t}</span>`;
function xrRow(r, i) {
  const s = r.s, op = XR.open.has(s.code), vc = { go: 'good', str: 'mid', tv: 'mid', used: 'bad', no: '' }[r.vd];
  return `<tr class="kj-r ${op ? 'open' : ''}" data-xr="${esc(s.code)}"><td class="mono">${i + 1}</td>
    <td class="l"><b class="kj-nm" data-xran="${esc(s.code)}">${esc(s.name)}</b><small>${s.market === 'KOSPI' ? '코스피' : '코스닥'} · ${esc(s.sector || '')}</small></td>
    <td class="mono ${cls(r.chg)}">${fmt(r.c)}<small>${xrP(r.chg)}</small></td>
    <td><span class="kj-sc2 ${r.score >= 70 ? 'hi' : r.score >= 55 ? 'md' : ''}">${r.score}</span></td>
    <td>${xrBar(r.str, r.man != null)}</td>
    <td class="mono">${xrEok(r.spike)}<small>${r.spikeAt === 0 ? (r.intr ? '오늘 지금까지' : '오늘') : r.spikeAt + '일 전'}${r.mul ? ` · 평소 ${fmt(r.mul, r.mul < 10 ? 1 : 0)}배` : ''}</small></td>
    <td>${r.quiet ? `<span class="kj-tg good">조용했음</span>` : `<span class="kj-tg">${r.pmul ? `이전 최대 ${fmt(r.pmul, 1)}배` : '–'}</span>`}<small>평소 ${xrEok(r.med)}</small></td>
    <td class="mono ${cls(r.big)}">${r.big == null ? '–' : xrEok(r.big)}${r.ratio != null ? `<small>거래대금의 ${xrP(r.ratio * 100)}</small>` : ''}</td>
    <td class="l"><span class="xr-met m${r.met}">충족 ${r.met}/3</span> <span class="kj-st ${vc}">${esc(r.vt)}</span>${r.warn ? `<small class="xr-warn">${esc(r.warn)}</small>` : ''}</td></tr>
    ${op ? `<tr class="kj-open"><td colspan="9">${xrDetail(r)}</td></tr>` : ''}`;
}
function xrDetail(r) {
  const s = r.s, p = r.plan, cfg = XR.last.cfg, bt = XR.bt, B = bt ? bt.R.find(x => x.t === (cfg.tv >= 2000 ? 2000 : cfg.tv >= 1000 ? 1000 : cfg.tv >= 500 ? 500 : 200)) : null;
  return `<div class="kj-det"><div><h5>영상 체크리스트</h5><div class="xr-cks">
      ${xrOk(r.strOk, `세력강도 ${r.str == null ? '?' : r.str}${r.man != null ? '(직접 입력)' : '(추정)'} ≥ ${cfg.st}`)}
      ${xrOk(r.quiet, `직전 3개월 조용 — 평소 거래대금 ${xrEok(r.med)}, 이전 최대 ${xrEok(r.pmax)}${r.pmul ? ` (${fmt(r.pmul, 1)}배)` : ''}`)}
      ${xrOk(r.spikeOk, `최근 3일 거래대금 ${xrEok(r.spike)} ≥ ${xrEok(cfg.tv)}${r.mul ? ` · 평소의 ${fmt(r.mul, 1)}배` : ''}${r.tvProj ? ` · 오늘 하루 환산 ${xrEok(r.tvProj)}` : ''}`)}</div>
      <ul class="mt-s"><li>기관+외국인 순매수: 최근 3일 ${r.bigs.length ? r.bigs.map(x => x == null ? '–' : xrEok(x)).join(' → ') : '자료 없음'}${r.ratio != null ? ` · 오늘 거래대금 대비 ${fmt(r.ratio * 100, 1)}%` : ''}</li>
      <li>가격의 힘: ${r.bull ? '양봉' : '음봉'} · 하루 범위의 ${fmt(r.pos * 100, 0)}% 위치${r.pos >= 0.7 ? '(고가 근처 — 끝까지 사는 힘)' : r.pos <= 0.3 ? '(저가 근처 — 위에서 팔림)' : ''}</li></ul>
      <div class="xr-man"><label class="small">키움 [1400] 세력강도 직접 입력 <input id="xrManV" class="inp" type="number" min="0" max="999" value="${r.man != null ? r.man : ''}" placeholder="예: 100" style="width:90px"></label><button class="btn ghost small" data-xrman="${esc(s.code)}">적용</button>${r.man != null ? `<button class="btn ghost small" data-xrclr="${esc(s.code)}">지우기</button>` : ''}<small class="hint">오늘만 적용 · 추정값보다 우선</small></div></div>
    <div><h5>당일 단타 계획 <small class="muted">(손절·목표는 영상에 없는 사이트 기본값)</small></h5><div class="kj-plan">
      <div><span>매수</span><b>${fmt(p.entry)}원</b><small>세력강도·거래대금이 살아 있을 때만 · 꺼지면 보류</small></div>
      <div class="bad"><span>손절</span><b>${fmt(p.stop)}원</b><small>−3% 또는 오늘 시가 이탈 중 높은 값</small></div>
      <div class="good"><span>익절</span><b>${fmt(p.t1)} / ${fmt(p.t2)}</b><small>보수적 +5% · 영상 사례 +7%</small></div>
      <div><span>보유</span><b>당일 정리</b><small>장 마감 전 청산 원칙(단타)</small></div>
      <div><span>중기로 갈 때</span><b>${fmt(p.mStop)} / ${fmt(p.mT)}</b><small>손절 −7% · 목표 +15%</small></div></div>
      ${B && B.n ? `<p class="hint">같은 규칙(거래대금 ${xrEok(B.t)}↑ 첫 폭발 + 양봉 마감) 과거 성적: 승률 ${fmt(B.w / B.n * 100, 0)}% (${B.n}번) — ${B.n < 10 ? '표본이 적어 판단 보류' : B.w / B.n >= 0.6 ? '60% 이상' : '60% 미만, 소액으로만'}</p>` : ''}
      <div class="row gap wrap mt-s"><button class="btn primary small" data-xrgo="ob" data-c="${esc(s.code)}">호가 분석(실시간 체결강도)</button><button class="btn ghost small" data-xrgo="an" data-c="${esc(s.code)}">종목 분석</button><button class="btn ghost small" data-xrgo="tm" data-c="${esc(s.code)}">매매 타이밍</button></div></div></div>`;
}
function xrBtHtml() {
  const sel = store.get('xrBt', '5|3|1'), [tp, sl, H] = sel.split('|').map(Number), B = xrBacktest(tp, sl, H), rate = x => x.n ? x.w / x.n * 100 : null;
  return `<div class="row gap wrap"><label class="small">규칙 <select id="xrBt">${[['5|3|1', '다음 날 +5% / −3% (단타)'], ['5|3|3', '3일 안 +5% / −3%'], ['7|4|3', '3일 안 +7% / −4%'], ['15|7|20', '20일 안 +15% / −7% (중기)']].map(([k, nm]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${nm}</option>`).join('')}</select></label>
      <span class="hint">「직전 3개월 조용 + 처음으로 평소 5배↑·기준 이상 거래대금 + 양봉·고가 근처 마감」 날 종가에 샀다고 가정 · 일봉만으로는 당일 단타를 재현할 수 없어 다음 날부터 계산 · 익절·손절이 같은 날이면 손절로 계산 · 세력강도는 과거 자료가 없어 「양봉·고가 근처 마감」으로 대신</span></div>
    <div class="kj-bt">${B.R.map(x => `<div class="kj-btc ${x.n >= 10 ? (rate(x) >= 60 ? 'ok' : 'no') : ''}"><small>거래대금 ${xrEok(x.t)}↑</small><b>${x.n ? fmt(rate(x), 0) + '%' : '–'}</b><span>${x.n}번${x.n ? ` · 평균 ${xrP(x.ret / x.n)} · 다음 날 고가 +5% 도달 ${fmt(x.nx / x.n * 100, 0)}%` : ''}${x.n && x.n < 10 ? ' · 표본 적음' : ''}</span></div>`).join('')}</div>
    <p class="hint">거래대금 기준을 높일수록 영상이 말한 「2,000억」에 가까워져요. 표본이 적으면 판단을 보류하고, 시장 분위기가 바뀌면 결과도 바뀌니 주기적으로 다시 보세요.</p>`;
}
function renderXr() {
  const box = $('#xrBody'); if (!box || !S.data) return;
  const D = XR.last && Date.now() - XR.lt < 30e3 ? XR.last : xrCompute(); if (!D) return;
  const live = typeof kcOpenMkt === 'function' && kcOpenMkt();
  $('#xrMeta').innerHTML = `${live ? '<span class="gov-live"></span> 장중 — ' : ''}${D.at} 계산 · ${D.rows.length}종목${D.hasFlow ? '' : ' · 투자자별 수급 불러오는 중(세력강도 추정 대기)'}`;
  const f = { mkt: $('#xrFm').value, v: $('#xrFv').value, sort: $('#xrFo').value, q: ($('#xrQ').value || '').trim() };
  let L = D.rows.filter(r => (f.mkt === 'all' || r.s.market === f.mkt) && (f.q ? (r.s.name.includes(f.q) || r.s.code.includes(f.q)) :
    f.v === 'rec' ? r.rec : f.v === 'go' ? r.vd === 'go' : f.v === 'spike' ? (r.quiet && r.spikeOk) : f.v === 'str' ? r.strOk && r.chg > 0 : f.v === 'big' ? r.spike >= D.cfg.tv : true));
  const cmp = { score: (a, b) => b.score - a.score, str: (a, b) => (b.str ?? -1) - (a.str ?? -1), tv: (a, b) => b.spike - a.spike, mul: (a, b) => (b.mul || 0) - (a.mul || 0), chg: (a, b) => (b.chg || 0) - (a.chg || 0) }[f.sort];
  L = f.v === 'rec' && f.sort === 'score' && !f.q ? L.sort((a, b) => b.met - a.met || b.score - a.score) : L.sort(cmp);
  const nGo = D.rows.filter(r => r.vd === 'go').length, nSp = D.rows.filter(r => r.quiet && r.spikeOk).length, nBig = D.rows.filter(r => r.spike >= D.cfg.tv).length, nUsed = D.rows.filter(r => r.vd === 'used').length;
  $('#xrCnt').innerHTML = `<div class="kj-ns"><div><small>세 조건 모두</small><b class="${nGo ? 'up' : ''}">${nGo}</b></div><div><small>3개월 조용 → 폭발</small><b>${nSp}</b></div><div><small>거래대금 ${xrEok(D.cfg.tv)}↑(최근 3일)</small><b>${nBig}</b></div><div><small>이미 터진 적 있어 제외</small><b>${nUsed}</b></div></div>`;
  const recNote = f.v === 'rec' && !f.q && L.length ? `<p class="hint xr-recn">${nGo ? `영상 기준(세 조건)을 모두 채운 <b>${nGo}종목</b>이 맨 위에 있고, 그 아래는` : '오늘은 영상 기준(세 조건)을 모두 채운 종목이 없어서,'} <b>조건에 가까운 순서</b>(충족 개수 → X-Ray 점수)로 보여 줘요. 대상: 최근 3일 거래대금 200억↑ · 평소 3배↑ · 상승 중 · 이미 거래량이 터졌던 종목 제외.</p>` : '';
  box.innerHTML = recNote + (L.length ? `<div class="table-wrap"><table class="tbl kj-tb xr-tb"><thead><tr><th>#</th><th class="l">종목</th><th>현재가</th><th>X-Ray 점수</th><th>세력강도</th><th>최근 3일 최대 거래대금</th><th>직전 3개월</th><th>기관+외국인(최근일)</th><th class="l">판정</th></tr></thead><tbody>${L.slice(0, XR.n).map(xrRow).join('')}</tbody></table></div>${L.length > XR.n ? `<button class="btn ghost small mt-s" id="xrMore">더 보기 (${L.length}종목 중 ${XR.n})</button>` : ''}`
    : `<p class="hint">조건에 맞는 종목이 없어요. ${f.v === 'go' || f.v === 'spike' ? `거래대금 기준(${xrEok(D.cfg.tv)})을 낮추거나 「보기」를 넓혀 보세요. 영상 기준 2,000억은 하루에 몇 종목만 나오는 엄격한 조건이에요.` : '필터를 넓혀 보세요.'}</p>`);
  $$('#xrBody tr[data-xr]').forEach(tr => tr.onclick = e => { if (e.target.closest('[data-xran],[data-xrgo],.xr-man')) return; const c = tr.dataset.xr; XR.open.has(c) ? XR.open.delete(c) : XR.open.add(c); renderXr(); });
  $$('#xrBody [data-xran]').forEach(el => el.onclick = e => { e.stopPropagation(); showAnalysis(el.dataset.xran); });
  $$('#xrBody [data-xrgo]').forEach(b => b.onclick = e => { e.stopPropagation(); const c = b.dataset.c, g = b.dataset.xrgo, s = S.data.stocks.find(x => x.code === c);
    if (g === 'an') showAnalysis(c); else if (g === 'tm' && typeof openTiming === 'function') openTiming(c);
    else if (g === 'ob' && typeof obStart === 'function') { switchTab('ob'); if ($('#obQ')) $('#obQ').value = s ? s.name : c; obStart(c, 'obMount'); } });
  $$('#xrBody [data-xrman]').forEach(b => b.onclick = e => { e.stopPropagation(); const v = +b.closest('.xr-man').querySelector('input').value; if (!(v >= 0) || b.closest('.xr-man').querySelector('input').value === '') return; const m = store.get('xrManual', {}) || {}; m[b.dataset.xrman] = { v: Math.round(v), d: xrToday() }; store.set('xrManual', m); XR.lt = 0; renderXr(); });
  $$('#xrBody [data-xrclr]').forEach(b => b.onclick = e => { e.stopPropagation(); const m = store.get('xrManual', {}) || {}; delete m[b.dataset.xrclr]; store.set('xrManual', m); XR.lt = 0; renderXr(); });
  const mo = $('#xrMore'); if (mo) mo.onclick = () => { XR.n += 40; renderXr(); };
  const bt = $('#xrBtBox'); if (bt && !bt.dataset.key) { const draw = () => { bt.innerHTML = xrBtHtml(); const s = $('#xrBt'); if (s) s.onchange = () => { store.set('xrBt', s.value); draw(); }; bt.dataset.key = 1; }; setTimeout(draw, 50); }
}
async function xrLoop(force) {
  if (XR.busy || !S.data) return;
  const on = $('#tab-xray') && $('#tab-xray').classList.contains('on'); if (!force && (document.hidden || !on)) return;
  XR.busy = true; try { XR.lt = 0; renderXr(); } catch (e) { console.error(e); } XR.busy = false;
}
function initXr() {
  $('#xrRules').innerHTML = XR_RULES.map(([t, d], i) => `<div class="kj-rule"><b>${i + 1}. ${esc(t)}</b><p>${esc(d)}</p></div>`).join('');
  const cfg = xrCfg();
  $('#xrCfg').innerHTML = `<label class="small">거래대금 기준 <select id="xrCtv">${[[2000, '2,000억 (영상 기준)'], [1000, '1,000억'], [500, '500억'], [200, '200억']].map(([v, t]) => `<option value="${v}" ${v === cfg.tv ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="small">세력강도 기준 <select id="xrCst">${[100, 90, 80, 70, 60].map(v => `<option value="${v}" ${v === cfg.st ? 'selected' : ''}>${v} 이상${v === 80 ? ' (추정값 권장)' : v === 100 ? ' (키움 값 직접 입력 시)' : ''}</option>`).join('')}</select></label>
    <label class="small">「조용함」 기준 <select id="xrCqm">${[[3, '이전 최대가 평소의 3배 이하(엄격)'], [4, '4배 이하'], [6, '6배 이하(느슨)']].map(([v, t]) => `<option value="${v}" ${v === cfg.qm ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  ['xrCtv', 'xrCst', 'xrCqm'].forEach(id => $('#' + id).onchange = () => { store.set('xrCfg', { tv: +$('#xrCtv').value, st: +$('#xrCst').value, qm: +$('#xrCqm').value }); XR.lt = 0; XR.n = 40; renderXr(); });
  ['xrFm', 'xrFv', 'xrFo'].forEach(id => { const el = $('#' + id); if (el) el.onchange = () => { XR.n = 40; renderXr(); }; });
  const q = $('#xrQ'); if (q) q.oninput = () => renderXr();
  setInterval(() => xrLoop(false), 60e3);
  const tb = $('button[data-tab="xray"]'); if (tb) tb.addEventListener('click', () => { if (!XR.last) $('#xrBody').innerHTML = '<p class="hint">거래대금과 수급을 계산하는 중이에요…</p>'; setTimeout(() => xrLoop(true), 30); });
  if ($('#tab-xray') && $('#tab-xray').classList.contains('on')) setTimeout(() => xrLoop(true), 1500);
  if (typeof FM !== 'undefined') {
    FM.xr_str = { key: 'xr_str', label: '세력강도(추정, X-Ray식)', group: '종합', type: 'num', unit: '점', get: s => { const r = XR.last && XR.last.rows.find(x => x.s === s); return r ? r.str : null; } };
    FM.xr_score = { key: 'xr_score', label: 'X-Ray 점수(세력 추종)', group: '종합', type: 'num', unit: '점', get: s => { const r = XR.last && XR.last.rows.find(x => x.s === s); return r ? r.score : null; } };
  }
}
(function waitBootXr() {
  if (typeof S !== 'undefined' && S.data && S.data.stocks && S.data.stocks[0] && S.data.stocks[0]._sc) setTimeout(initXr, 700);
  else setTimeout(waitBootXr, 900);
})();
