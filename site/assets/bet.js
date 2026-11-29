/* 시가·종가 베팅 — 유튜브 영상 2편의 매매법을 화면으로 옮김
   ⓐ 「시초가에 베팅해서 5분 안에 급등 먹고 퇴근합니다(상한가 눌림매매)」
      1일차 상한가 → 2일차 거래대금이 1일차의 2배 이상 + 양봉 → 3일차 시가 매수 · 목표 +5% · 당일 매매
      (2배 미만이거나 2일차가 음봉이면 제외) + 상한가 종목을 기록해 두고 10~20일 조정 뒤 재상승을 노리는 보조 아이디어
   ⓑ 「종가베팅 매매법(시그널 종가베팅)」
      키움 신호식 「선 모두 돌파 매수」(화면에 나온 수식 그대로):
        타점 = ma(C,120) · 공식 = TEMA(C,20) · 개발진행 = (26일 최고가+26일 최저가)/2(일목 기준선)
        돌파 = crossup(개발진행, 공식) · 신호 = 돌파 && C > 타점  → 캔들 위에 숫자 1
      + 기준선26 · TEMA20 · 120일선 세 선이 모두 캔들 아래 → 15:20 전후 종가 매수 → 다음 날 시가/종가 매도 · 목표 +5% */
'use strict';

const BET = { busy: false, last: null, lt: 0, btA: null, btB: null };
const betP = v => v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${fmt(v, Math.abs(v) < 10 ? 1 : 0)}%`;
const betEok = v => v == null || !isFinite(v) ? '–' : Math.abs(v) >= 10000 ? fmt(v / 10000, 2) + '조' : fmt(v, v < 10 ? 1 : 0) + '억';
const betKst = () => new Date(Date.now() + 9 * 3600e3);
const BET_RULES_A = [
  ['상한가가 나온 종목부터 찾는다', '상한가는 시장 참여자들이 그 종목에 강하게 반응했다는 뜻이다. 매매는 상한가 종목을 찾는 데서 시작한다.'],
  ['2일차 거래대금이 1일차의 2배 이상', '상한가 다음 날 거래대금이 상한가 당일보다 2배 이상 늘면 관심이 식지 않았다는 증거다(예: 15억 → 35억, 42억 → 279억 = 통과 / 127억 → 222억 = 2배 미달이라 탈락).'],
  ['2일차는 양봉이어야 한다', '다음 날 주가가 떴더라도, 거래대금이 미친 듯이 늘었더라도 음봉으로 끝났으면 기준에 맞지 않는다.'],
  ['3일차 시가에 산다', '강한 종목은 장 초반부터 매수세가 붙는다. 전날 거래대금이 또 터졌다면 다음 날 시가부터 갭 상승·강한 출발이 나올 가능성이 커서 시가 베팅이 확률적으로 탄력을 먹기 좋다.'],
  ['목표 +5%, 당일 매매', '처음에는 +5%부터 먹는 연습을 한다(영상 사례: 시가 대비 +3%~+14%). 당일 매매를 원칙으로 하고, 조건이 맞으면 망설이지 않는다.'],
  ['상한가 종목을 기록해 둔다', '상한가 간 종목을 달력 등에 저장해 두면, 보통 10~20일 정도 조정한 뒤 다시 큰 움직임이 나오는 경우가 많다. 직장인·중장기 투자자는 이 방식으로 바꿔 쓸 수 있다.'],
  ['과거 날짜로 직접 검증한다', '키움 [0177] 화면에서 특정 날짜의 상한가 종목을 불러와 이 규칙을 대 보고, 적중률을 스스로 확인한다.'],
];
const BET_RULES_B = [
  ['종가베팅이란', '장 마감 직전(보통 15:20 전후), 하루 흐름이 거의 다 나온 시점에 사는 방법. 오늘 강하게 마감한 종목은 다음 날 아침에도 그 힘이 이어지는 경우가 많다(아침 9시에 사면 시가베팅).'],
  ['① 캔들 위 숫자 1을 찾는다', '키움 신호식 「선 모두 돌파 매수」가 뜬 봉. 수식: 120일선(타점), TEMA 20(공식), 일목 기준선 26(개발진행)을 두고 「crossup(기준선, TEMA) 그리고 종가 > 120일선」일 때 숫자 1을 표시한다. 단기 상승 전환 신호를 잡으려는 수식이라고 설명한다.'],
  ['② 선 3개가 모두 캔들 아래', '일목 기준선(26), TEMA(20), 120일 이동평균선 세 선이 모두 그 봉 아래에 있어야 한다. 하나라도 위에 있으면(선을 돌파하지 못했으면) 사지 않는다.'],
  ['③ 종가에 사고 다음 날 판다', '조건이 맞으면 15:20 전후 종가에 매수하고, 다음 날 시가나 종가에 판다. 더 끌고 가도 되지만 오래 들고 갈수록 확률이 떨어지니 +5%를 짧게 치고 빠진다.'],
  ['숫자 1은 종가 무렵에 확인', '장중에는 숫자 1이 떴다 사라질 수 있다. 종가 무렵(15시 전후)에 신호가 뜬 종목을 찾아 매매한다.'],
];

/* 지표 */
function betEma(a, n) { const k = 2 / (n + 1), o = []; let e = null; for (let i = 0; i < a.length; i++) { const x = a[i]; if (x == null) { o.push(e); continue; } e = e == null ? x : x * k + e * (1 - k); o.push(e); } return o; }
function betTema(a, n) { const e1 = betEma(a, n), e2 = betEma(e1, n), e3 = betEma(e2, n); return e1.map((x, i) => x == null ? null : 3 * x - 3 * e2[i] + e3[i]); }
function betKijun(h, l, n, i) { if (i - n + 1 < 0) return null; let hi = -Infinity, lo = Infinity; for (let k = i - n + 1; k <= i; k++) { if (h[k] > hi) hi = h[k]; if (l[k] < lo) lo = l[k]; } return (hi + lo) / 2; }
const betLimit = (c, h, k) => k > 0 && c[k] / c[k - 1] - 1 >= 0.29 && c[k] >= h[k] * 0.995;

/* 오늘 봉 = 실시간(조건검색 화면과 같은 방식: 거래량은 지금까지 누적) */
function betSeries(s) {
  const Z = typeof kcSeries === 'function' ? kcSeries(s, typeof kcLive === 'function' ? (() => { try { return kcLive(); } catch (e) { return null; } })() : null)
    : (s.spark ? { c: [...s.spark], o: [...s.spark_o], h: [...s.spark_h], l: [...s.spark_l], v: [...s.spark_vol] } : null);
  if (!Z || Z.c.length < 40) return null;
  const n = Z.c.length, sh = s._vlive && S.data.meta && s._vlive.d > S.data.meta.asof;   // 장중 새 날 봉이 붙어 한 칸 밀렸으면 120일선도 한 칸 밀기
  const ma = (s.spark_ma120 && s.spark_ma120.length === n) ? (sh ? [...s.spark_ma120.slice(1), null] : [...s.spark_ma120]) : Z.c.map(() => null);
  if (n >= 120) { let t = 0; for (let k = n - 120; k < n; k++) t += Z.c[k]; ma[n - 1] = t / 120; }   // 오늘 120일선은 실시간 종가로 다시 계산
  const proj = s._vlive && s._vlive.intr ? s.spark_vol[s.spark_vol.length - 1] : null;               // 장중 하루 환산 거래량
  return { ...Z, ma, n, intr: !!(s._vlive && s._vlive.intr), proj };
}

/* ⓐ 상한가 눌림 */
function betA(s, Z) {
  const { c, o, h, l, v, n } = Z, i = n - 1, tv = k => c[k] * v[k] / 1e8, out = [];
  // D2 = 오늘(내일 시가 후보) 또는 어제(오늘이 3일차 = 시가 매수일)
  [i, i - 1].forEach(d2 => {
    const d1 = d2 - 1; if (d1 < 1 || !betLimit(c, h, d1)) return;
    const t1 = tv(d1), t2 = tv(d2), t2p = d2 === i && Z.proj ? c[i] * Z.proj / 1e8 : null, mul = t1 ? t2 / t1 : null;
    const bull = c[d2] > o[d2], ok = mul >= 2 && bull;
    const r = { s, kind: d2 === i ? 'tmr' : 'today', c: c[i], chg: (c[i] / c[i - 1] - 1) * 100, t1, t2, t2p, mul, mulP: t2p && t1 ? t2p / t1 : null, bull, ok, d2chg: (c[d2] / c[d2 - 1] - 1) * 100 };
    if (d2 === i - 1) { r.open = o[i]; r.now = (c[i] / o[i] - 1) * 100; r.hi = (h[i] / o[i] - 1) * 100; r.lo = (l[i] / o[i] - 1) * 100; }
    r.why = ok ? (d2 === i ? (Z.intr ? '조건 충족 중(장중 잠정) — 마감까지 유지되면 내일 시가 매수' : '조건 충족 — 내일 시가 매수 후보') : '조건 충족 — 오늘 시가 매수일')
      : !bull ? '2일차 음봉 — 제외' : `거래대금 ${fmt(mul || 0, 1)}배 — 2배 미달${t2p && t1 && t2p / t1 >= 2 ? ` (하루 환산 ${fmt(t2p / t1, 1)}배)` : ''}`;
    out.push(r);
  });
  // 상한가 기록장: 최근 25거래일 안 상한가
  let rec = null; for (let k = i; k >= Math.max(1, i - 25); k--) { if (betLimit(c, h, k)) { rec = { s, k, ago: i - k, lc: c[k], now: c[i], fromL: (c[i] / c[k] - 1) * 100, hiAfter: Math.max(...h.slice(k, i + 1)), tv: tv(k) }; rec.dd = (c[i] / rec.hiAfter - 1) * 100; break; } }
  return { rows: out, rec };
}

/* ⓑ 시그널 종가베팅 */
function betB(s, Z, mode) {
  const { c, o, h, l, v, ma, n } = Z, i = n - 1, T = betTema(c, 20), K = k => betKijun(h, l, 26, k);
  const sig = k => { const k0 = K(k), k1 = K(k - 1); if (k0 == null || k1 == null || T[k] == null || T[k - 1] == null || ma[k] == null) return false;
    const cr = mode === 'b' ? (T[k] > k0 && T[k - 1] <= k1) : (k0 > T[k] && k1 <= T[k - 1]); return cr && c[k] > ma[k]; };
  const out = [];
  [i, i - 1].forEach(k => {
    if (k < 30 || !sig(k)) return;
    const kj = K(k), lines = [kj, T[k], ma[k]], top = Math.max(...lines), above = c[k] > top, lowAbove = l[k] > top;
    const r = { s, kind: k === i ? 'today' : 'yest', c: c[i], chg: (c[i] / c[i - 1] - 1) * 100, kj, tema: T[k], ma: ma[k], above, lowAbove, gap: (c[k] / top - 1) * 100, tv: c[k] * v[k] / 1e8 };
    if (k === i - 1) { r.entry = c[k]; r.openR = (o[i] / c[k] - 1) * 100; r.nowR = (c[i] / c[k] - 1) * 100; r.hiR = (h[i] / c[k] - 1) * 100; }
    r.ok = above; r.why = !above ? `${[kj > c[k] ? '기준선' : '', T[k] > c[k] ? 'TEMA' : '', ma[k] > c[k] ? '120일선' : ''].filter(Boolean).join('·')}이 캔들 위 — 선 돌파 못함, 제외`
      : k === i ? (Z.intr ? '숫자 1 + 세 선 아래(장중 잠정) — 15:20 전후 다시 확인' : '숫자 1 + 세 선 아래 — 종가베팅 대상') : '어제 종가베팅 대상 — 오늘 시가/종가 매도';
    out.push(r);
  });
  return out;
}

/* 확률 검증 ⓐ: 상한가 → 2일차 2배↑·양봉 → 3일차 시가 매수 (비교: 조건 미충족 상한가) */
function betBtA() {
  const key = S.data.meta.asof; if (BET.btA && BET.btA.key === key) return BET.btA;
  const mk = () => ({ n: 0, hit: 0, win: 0, ret: 0, sl: 0, gap: 0 }), P = mk(), F = mk();
  S.data.stocks.forEach(s => {
    const B = s._base || {}, c = B.c || s.spark, o = B.o || s.spark_o, h = B.h || s.spark_h, l = B.l || s.spark_l, v = B.v || s.spark_vol; if (!c || !o || !h || !l || !v) return;
    for (let k = 1; k < c.length - 2; k++) {
      if (!betLimit(c, h, k)) continue;
      const ok = c[k + 1] * v[k + 1] >= 2 * c[k] * v[k] && c[k + 1] > o[k + 1], X = ok ? P : F, e = o[k + 2]; if (!(e > 0) || !(c[k + 1] > 0)) continue;
      X.n++; X.hit += h[k + 2] >= e * 1.05; const r = (c[k + 2] / e - 1) * 100; X.win += r > 0; X.ret += r;
      X.sl += h[k + 2] >= e * 1.05 && l[k + 2] > e * 0.97 ? 1 : 0; X.gap += (e / c[k + 1] - 1) * 100;
    }
  });
  BET.btA = { key, P, F }; return BET.btA;
}
/* 확률 검증 ⓑ: 신호일 종가 매수 → 다음 날 시가/종가 매도 */
function betBtB() {
  const key = S.data.meta.asof; if (BET.btB && BET.btB.key === key) return BET.btB;
  const res = {};
  ['a', 'b'].forEach(mode => {
    const R = { all: { n: 0, wo: 0, ro: 0, wc: 0, rc: 0, hit: 0 }, ok: { n: 0, wo: 0, ro: 0, wc: 0, rc: 0, hit: 0 } };
    S.data.stocks.forEach(s => {
      const B = s._base || {}, c = B.c || s.spark, o = B.o || s.spark_o, h = B.h || s.spark_h, l = B.l || s.spark_l, ma = s.spark_ma120; if (!c || !o || !h || !l || !ma || ma.length !== c.length) return;
      const T = betTema(c, 20);
      for (let k = 40; k < c.length - 1; k++) {
        const k0 = betKijun(h, l, 26, k), k1 = betKijun(h, l, 26, k - 1); if (k0 == null || k1 == null || ma[k] == null) continue;
        const cr = mode === 'b' ? (T[k] > k0 && T[k - 1] <= k1) : (k0 > T[k] && k1 <= T[k - 1]); if (!cr || !(c[k] > ma[k])) continue;
        const above = c[k] > Math.max(k0, T[k], ma[k]), e = c[k], ro = (o[k + 1] / e - 1) * 100, rc = (c[k + 1] / e - 1) * 100, hit = h[k + 1] >= e * 1.05;
        [R.all].concat(above ? [R.ok] : []).forEach(X => { X.n++; X.wo += ro > 0; X.ro += ro; X.wc += rc > 0; X.rc += rc; X.hit += hit; });
      }
    });
    res[mode] = R;
  });
  BET.btB = { key, ...res }; return BET.btB;
}

function betCompute() {
  if (!S.data) return null;
  const mode = store.get('betMode', 'a'), A = [], REC = [], B = [];
  S.data.stocks.forEach(s => { try { const Z = betSeries(s); if (!Z) return; const a = betA(s, Z); A.push(...a.rows); if (a.rec) REC.push(a.rec); B.push(...betB(s, Z, mode)); } catch (e) {} });
  BET.last = { A, REC, B, mode, at: betKst().toISOString().slice(11, 16) }; BET.lt = Date.now();
  return BET.last;
}

/* ── 화면 ── */
function betPhase() {
  const k = betKst(), m = k.getUTCHours() * 60 + k.getUTCMinutes(), wd = k.getUTCDay();
  if (wd < 1 || wd > 5) return ['off', '주말 — 마지막 거래일 기준이에요. ⓐ는 다음 거래일 시가, ⓑ는 다음 거래일 15:20 전후가 실행 시점이에요.'];
  if (m < 540) return ['pre', '장 시작 전 — ⓐ 「오늘 시가 매수일」 종목을 9시 시가에 확인하세요.'];
  if (m < 900) return ['mid', '장중 — ⓐ 오늘 시가 매수 종목은 +5% 목표 관리, ⓑ 신호는 아직 잠정이에요(15:00~15:20에 다시 확인).'];
  if (m <= 930) return ['close', '종가베팅 시간대 — ⓑ 숫자 1 + 세 선 아래 종목을 15:20 전후에 확인하세요.'];
  return ['after', '장 마감 — ⓐ 「내일 시가 매수 후보」를 내일 9시에, ⓑ 어제·오늘 신호 종목은 다음 날 시가/종가 매도로 관리하세요.'];
}
function betNm(s) { return `<b class="kj-nm" data-betan="${esc(s.code)}">${esc(s.name)}</b><small>${s.market === 'KOSPI' ? '코스피' : '코스닥'} · ${esc(s.sector || '')}</small>`; }
function betAHtml(D) {
  const rows = D.A.slice().sort((a, b) => (b.ok - a.ok) || (a.kind === b.kind ? 0 : a.kind === 'tmr' ? -1 : 1) || (b.mul || 0) - (a.mul || 0));
  const tmr = rows.filter(r => r.ok && r.kind === 'tmr').length, td = rows.filter(r => r.ok && r.kind === 'today').length;
  const tbl = rows.length ? `<div class="table-wrap"><table class="tbl kj-tb"><thead><tr><th class="l">종목</th><th>현재가</th><th>1일차 상한가 거래대금</th><th>2일차 거래대금</th><th>2일차 봉</th><th class="l">판정</th><th>3일차(오늘) 시가 기준</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.ok ? 'bx-ok' : ''}"><td class="l">${betNm(r.s)}</td>
      <td class="mono ${cls(r.chg)}">${fmt(r.c)}<small>${betP(r.chg)}</small></td>
      <td class="mono">${betEok(r.t1)}</td>
      <td class="mono">${betEok(r.t2)}<small class="${r.mul >= 2 ? 'good-t' : ''}">${r.mul ? fmt(r.mul, 1) + '배' : ''}${r.t2p ? ` · 환산 ${betEok(r.t2p)}` : ''}</small></td>
      <td>${r.bull ? `<span class="kj-tg good">양봉 ${betP(r.d2chg)}</span>` : `<span class="kj-tg">음봉 ${betP(r.d2chg)}</span>`}</td>
      <td class="l"><span class="kj-st ${r.ok ? 'good' : ''}">${esc(r.why)}</span></td>
      <td class="mono">${r.kind === 'today' ? `시가 ${fmt(r.open)}<small>지금 <b class="${cls(r.now)}">${betP(r.now)}</b> · 고가 ${betP(r.hi)} · 저가 ${betP(r.lo)}${r.hi >= 5 ? ' · <b class="good-t">+5% 도달</b>' : ''}</small>` : r.ok ? `<small>내일 시가 매수 · 목표 +5% · 손절 −3%(사이트 기본값)</small>` : '–'}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="hint">최근 이틀 안에 상한가 다음 날이 된 종목이 없어요.</p>';
  return `<div class="kj-ns"><div><small>내일 시가 매수 후보</small><b class="${tmr ? 'up' : ''}">${tmr}</b></div><div><small>오늘 시가 매수일(어제 충족)</small><b>${td}</b></div><div><small>상한가 다음 날 종목(전체)</small><b>${rows.length}</b></div></div>${tbl}`;
}
function betRecHtml(D) {
  const L = D.REC.filter(r => r.ago >= 1).sort((a, b) => a.ago - b.ago), zone = L.filter(r => r.ago >= 10 && r.ago <= 20);
  return L.length ? `<p class="hint">최근 25거래일 안에 상한가를 간 ${L.length}종목 · 그중 <b>10~20일 조정 구간</b> ${zone.length}종목(영상: 이 구간에서 다시 큰 움직임이 자주 나온다).</p>
    <div class="bx-recs">${L.map(r => `<div class="bx-rec ${r.ago >= 10 && r.ago <= 20 ? 'zone' : ''}" data-betan="${esc(r.s.code)}"><b>${esc(r.s.name)}</b><span>${r.ago}거래일 전 상한가${r.ago >= 10 && r.ago <= 20 ? ' · 조정 구간' : ''}</span><small>상한가 종가 대비 ${betP(r.fromL)} · 이후 고점 대비 ${betP(r.dd)} · 당일 ${betEok(r.tv)}</small></div>`).join('')}</div>` : '<p class="hint">최근 25거래일 안에 상한가 종목이 없어요.</p>';
}
function betBHtml(D) {
  const rows = D.B.slice().sort((a, b) => (b.ok - a.ok) || (a.kind === b.kind ? 0 : a.kind === 'today' ? -1 : 1) || b.tv - a.tv), nT = rows.filter(r => r.ok && r.kind === 'today').length, nY = rows.filter(r => r.ok && r.kind === 'yest').length;
  const tbl = rows.length ? `<div class="table-wrap"><table class="tbl kj-tb"><thead><tr><th class="l">종목</th><th>현재가</th><th>숫자 1</th><th>기준선26 · TEMA20 · 120일선</th><th>거래대금</th><th class="l">판정</th><th>어제 종가 매수 → 오늘</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.ok ? 'bx-ok' : ''}"><td class="l">${betNm(r.s)}</td>
      <td class="mono ${cls(r.chg)}">${fmt(r.c)}<small>${betP(r.chg)}</small></td>
      <td><span class="bx-one">1</span><small>${r.kind === 'today' ? '오늘' : '어제'}</small></td>
      <td class="mono"><small>${fmt(Math.round(r.kj))} · ${fmt(Math.round(r.tema))} · ${fmt(Math.round(r.ma))}</small>${r.above ? `<small class="good-t">세 선 모두 아래 (최고선보다 ${betP(r.gap)})</small>` : '<small>위에 남은 선 있음</small>'}</td>
      <td class="mono">${betEok(r.tv)}</td>
      <td class="l"><span class="kj-st ${r.ok ? 'good' : ''}">${esc(r.why)}</span></td>
      <td class="mono">${r.kind === 'yest' ? `<small>매수 ${fmt(r.entry)} → 시가 <b class="${cls(r.openR)}">${betP(r.openR)}</b> · 지금 <b class="${cls(r.nowR)}">${betP(r.nowR)}</b> · 고가 ${betP(r.hiR)}${r.hiR >= 5 ? ' · <b class="good-t">+5% 도달</b>' : ''}</small>` : r.ok ? '<small>15:20 전후 종가 매수 · 다음 날 시가/종가 매도 · 목표 +5% · 손절 −3%(사이트 기본값)</small>' : '–'}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="hint">오늘·어제 숫자 1이 뜬 종목이 없어요.</p>';
  return `<div class="kj-ns"><div><small>오늘 종가베팅 대상</small><b class="${nT ? 'up' : ''}">${nT}</b></div><div><small>어제 대상 → 오늘 매도</small><b>${nY}</b></div><div><small>숫자 1 전체(선 조건 무관)</small><b>${rows.length}</b></div></div>${tbl}`;
}
function betBtHtml() {
  const A = betBtA(), B = betBtB(), mode = store.get('betMode', 'a'), r = (a, b) => b ? fmt(a / b * 100, 0) + '%' : '–', av = (a, b) => b ? betP(a / b) : '–';
  const cA = (X, t) => `<div class="kj-btc ${X.n >= 10 ? (X.hit / X.n >= 0.6 ? 'ok' : 'no') : ''}"><small>${t}</small><b>${r(X.hit, X.n)}</b><span>${X.n}번 · 3일차 고가 +5% 도달 · −3% 안 깨고 +5% ${r(X.sl, X.n)} · 시가→종가 승률 ${r(X.win, X.n)}, 평균 ${av(X.ret, X.n)} · 평균 시가 갭 ${av(X.gap, X.n)}</span></div>`;
  const cB = (X, t) => `<div class="kj-btc ${X.n >= 10 ? (X.wo / X.n >= 0.6 || X.wc / X.n >= 0.6 ? 'ok' : 'no') : ''}"><small>${t}</small><b>${r(X.wo, X.n)}</b><span>${X.n}번 · 다음 날 시가 매도 승률(평균 ${av(X.ro, X.n)}) · 종가 매도 승률 ${r(X.wc, X.n)}(평균 ${av(X.rc, X.n)}) · 다음 날 고가 +5% ${r(X.hit, X.n)}</span></div>`;
  return `<h4 class="mt-s">ⓐ 상한가 눌림 — 3일차 시가 매수</h4><div class="kj-bt">${cA(A.P, '영상 조건 충족(2배↑·양봉)')}${cA(A.F, '비교: 조건 미충족 상한가')}</div>
    <h4 class="mt">ⓑ 시그널 종가베팅 — 신호일 종가 매수</h4><div class="kj-bt">${cB(B[mode].ok, '숫자 1 + 세 선 아래(영상 조건)')}${cB(B[mode].all, '숫자 1 전체')}${cB(B[mode === 'a' ? 'b' : 'a'].ok, `참고: ${mode === 'a' ? 'TEMA가 기준선 상향돌파' : '화면 수식 그대로'} + 세 선 아래`)}</div>
    <p class="hint">최근 약 ${S.data.stocks[0].spark.length}거래일 일봉으로 계산. 일봉만으로는 장중 순서를 알 수 없어 「−3% 안 깨고 +5%」는 저가가 −3%를 안 깬 날만 셌어요. 초록 = 60% 이상, 빨강 = 60% 미만. 영상의 「적중률 90%(인공지능 답변)」은 실제 검증이 아니라 반영하지 않았어요.</p>`;
}
function renderBet() {
  if (!$('#betA') || !S.data) return;
  const D = BET.last && Date.now() - BET.lt < 30e3 ? BET.last : betCompute(); if (!D) return;
  const ph = betPhase();
  $('#betMeta').innerHTML = `${typeof kcOpenMkt === 'function' && kcOpenMkt() ? '<span class="gov-live"></span> 장중 — ' : ''}${D.at} 계산`;
  $('#betPhase').innerHTML = `<p class="kj-cr ${ph[0] === 'close' || ph[0] === 'pre' ? 'warn' : ''}">${esc(ph[1])}</p>`;
  $('#betA').innerHTML = betAHtml(D); $('#betRec').innerHTML = betRecHtml(D); $('#betB').innerHTML = betBHtml(D);
  $$('#tab-bet [data-betan]').forEach(el => el.onclick = () => showAnalysis(el.dataset.betan));
  const bt = $('#betBt'); if (bt && !bt.dataset.done) { bt.dataset.done = 1; setTimeout(() => { bt.innerHTML = betBtHtml(); }, 60); }
}
async function betLoop(force) {
  if (BET.busy || !S.data) return;
  const on = $('#tab-bet') && $('#tab-bet').classList.contains('on'); if (!force && (document.hidden || !on)) return;
  BET.busy = true; try { BET.lt = 0; renderBet(); } catch (e) { console.error(e); } BET.busy = false;
}
function initBet() {
  $('#betRulesA').innerHTML = BET_RULES_A.map(([t, d], i) => `<div class="kj-rule"><b>${i + 1}. ${esc(t)}</b><p>${esc(d)}</p></div>`).join('');
  $('#betRulesB').innerHTML = BET_RULES_B.map(([t, d], i) => `<div class="kj-rule"><b>${i + 1}. ${esc(t)}</b><p>${esc(d)}</p></div>`).join('');
  const md = $('#betMode'); if (md) { md.value = store.get('betMode', 'a'); md.onchange = () => { store.set('betMode', md.value); BET.lt = 0; const bt = $('#betBt'); if (bt) delete bt.dataset.done; renderBet(); }; }
  setInterval(() => betLoop(false), 60e3);
  const tb = $('button[data-tab="bet"]'); if (tb) tb.addEventListener('click', () => { if (!BET.last) $('#betA').innerHTML = '<p class="hint">상한가·신호 종목을 계산하는 중이에요…</p>'; setTimeout(() => betLoop(true), 30); });
  if ($('#tab-bet') && $('#tab-bet').classList.contains('on')) setTimeout(() => betLoop(true), 1500);
}
(function waitBootBet() {
  if (typeof S !== 'undefined' && S.data && S.data.stocks && S.data.stocks[0] && S.data.stocks[0]._sc) setTimeout(initBet, 800);
  else setTimeout(waitBootBet, 900);
})();
