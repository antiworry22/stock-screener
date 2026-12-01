/* 융합 전략 — 「주도주 찾기」 · 「세력 추종」 · 「조건검색 추천」 세 기능의 논리를 하나로
   역할 분담: 주도주 = 무엇을 살까(지수보다 강한 대장주 · 재무) / 세력 = 누가 사고 있나(큰손 수급 · 조용하다 터진 거래대금)
             조건검색 = 언제 들어갈까(오늘의 단기 돌파 신호 · 과거 성적)
   융합 점수 = 주도주 40 + 세력 30 + 조건검색 30 + 합의 가산(2곳 +5, 3곳 +10) − 감점(20일선 이탈 −10, 이미 거래량 터진 종목 −8)
   행동 판정: 눌림 매수(주도주 타이밍 + 수급 확인) / 돌파 초기 소액(조건 충족 + 강한 종목 + 수급) / 과열 — 눌림 대기 / 관찰 / 제외
   계획: 진입·손절·목표 + 일봉 120개 매물대(위 저항·아래 지지) + 합의 수에 따른 비중 */
'use strict';

const FS = { busy: false, last: null, lt: 0, open: new Set(), n: 40 };
/* 비율(가중치): 화면에서 바꾸면 합이 100이 되게 맞춰 저장 */
const FS_PRESET = [['기본', 40, 30, 30], ['균등', 34, 33, 33], ['주도주 중심', 60, 20, 20], ['수급(세력) 중심', 25, 50, 25], ['단기 신호 중심', 25, 25, 50]];
function fsWRaw() { const w = (typeof store !== 'undefined' && store.get('fsW', null)) || [40, 30, 30]; return [0, 1, 2].map(i => Math.max(0, Math.min(100, Math.round(+w[i] || 0)))); }
function fsW() { const w = fsWRaw(), t = w[0] + w[1] + w[2]; return t ? w.map(v => v / t) : [1 / 3, 1 / 3, 1 / 3]; }
const fsP = v => v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${fmt(v, Math.abs(v) < 10 ? 1 : 0)}%`;
const FS_ACT = {
  pull: ['눌림 매수 — 지금 구간', 'good', '주도주 20일선 눌림 + 수급·신호 확인'],
  brk: ['돌파 초기 — 소액 선진입', 'mid', '조건검색 신호 + 강한 종목 + 수급 → 1/3 먼저, 눌림에 추가'],
  hot: ['과열 — 20일선 눌림 대기', 'mid', '여러 기능이 골랐지만 20일선 위로 많이 떠 있어 지금 사면 추격'],
  near: ['눌림 진행 — 접근 대기', '', '20일선까지 내려오면 매수 구간'],
  watch: ['관찰', '', '한 곳만 고른 종목'],
  avoid: ['제외', 'bad', '20일선 이탈 또는 이미 거래량이 터진 종목'],
};

/* 일봉 120개 매물대 */
function fsProfile(s, px) {
  const C = s.spark, H = s.spark_h, L = s.spark_l, O = s.spark_o, V = s.spark_vol; if (!C || !H || !L || !V) return null;
  const lo = Math.min(...L), hi = Math.max(...H), nb = 24, bin = (hi - lo) / nb || 1, tot = new Array(nb).fill(0);
  C.forEach((c, i) => { const a = Math.max(0, Math.floor((L[i] - lo) / bin)), z = Math.min(nb - 1, Math.floor((H[i] - lo) / bin)), per = (V[i] || 0) / (z - a + 1); for (let k = a; k <= z; k++) tot[k] += per; });
  const all = tot.reduce((p, q) => p + q, 0) || 1, avg = all / nb, mid = k => lo + (k + 0.5) * bin, poc = tot.indexOf(Math.max(...tot));
  let res = null, sup = null;
  for (let k = 0; k < nb; k++) { if (tot[k] < avg * 1.3) continue; const p = mid(k); if (p > px * 1.005) { if (!res || p < res.p) res = { p, sh: tot[k] / all * 100 }; } else if (p < px * 0.995) { if (!sup || p > sup.p) sup = { p, sh: tot[k] / all * 100 }; } }
  return { poc: mid(poc), pocSh: tot[poc] / all * 100, res, sup };
}

async function fsCompute() {
  if (!S.data) return null;
  let K = null, X = null, C = null, mk = null;
  try {
    if (typeof kjbLoadIdx === 'function') await kjbLoadIdx();
    // 「주도주 찾기」와 같은 흐름: 섹터 흐름 실시간 자료 → 1분 실시간 가격 → 계산 → 섹터 반영(대장주 점수·섹터 약세 경고)
    if (typeof sfLoad === 'function') { try { await sfLoad(); } catch (e) { } }
    if (typeof kjbLivePx === 'function') KJB.lp = kjbLivePx();
    K = typeof KJB !== 'undefined' && KJB.last && Date.now() - KJB.lt < 60e3 ? KJB.last : (typeof kjbCompute === 'function' ? kjbCompute() : null);
    if (K && typeof kjbApplySf === 'function') { KJB.sfmT = 0; kjbApplySf(K.rows); }
    mk = K && K.mk; } catch (e) { console.error(e); }
  try { X = typeof XR !== 'undefined' && XR.last && Date.now() - XR.lt < 60e3 ? XR.last : (typeof xrCompute === 'function' ? xrCompute() : null); } catch (e) { console.error(e); }
  try { C = typeof KC !== 'undefined' && KC.last && Date.now() - KC.lt < 60e3 ? KC.last : (typeof kcCompute === 'function' ? kcCompute() : null); } catch (e) { console.error(e); }
  const M = new Map(), g = s => { if (!M.has(s.code)) M.set(s.code, { s }); return M.get(s.code); };
  (K && K.rows || []).forEach(r => g(r.s).k = r); (X && X.rows || []).forEach(r => g(r.s).x = r); (C && C.rows || []).forEach(r => g(r.s).c = r);
  const rows = [];
  M.forEach(o => {
    const { s, k, x, c } = o;
    const kC = k ? (k.capt2 != null ? k.capt2 : k.capt) : 0, kSel = !!(k && k.strong && kC >= 60), xSel = !!(x && x.vd !== 'used' && (x.vd === 'go' || x.met >= 2 || (x.str != null && x.str >= 75 && (x.spikeOk || (x.mul != null && x.mul >= 2))))), cSel = !!(c && (c.E.all || c.total >= 78));
    const agree = kSel + xSel + cSel; if (!agree && !(k && k.strong)) return;
    const Ks = k ? Math.round(kC * 0.6 + k.st * 0.4) : 0, Xs = x ? x.score : 0, Cs = c ? Math.round(c.total) : 0;
    const W3 = fsW(); let sc = Ks * W3[0] + Xs * W3[1] + Cs * W3[2] + (agree === 3 ? 10 : agree === 2 ? 5 : 0);
    const pen = []; if (k && k.state === 'weak') { sc -= 10; pen.push('20일선 이탈'); } if (x && x.vd === 'used') { sc -= 8; pen.push('이미 거래량 터진 종목'); }
    sc = Math.round(Math.max(0, Math.min(100, sc)));
    const flow = !!(x && ((x.str != null && x.str >= 60) || x.spikeOk || (x.mul != null && x.mul >= 3) || (x.big != null && x.big > 0)));
    let act;
    if (pen.length && agree < 2) act = 'avoid';
    else if (k && k.state === 'pull' && !k.sfWarn && (kSel || k.strong) && (flow || cSel)) act = 'pull';
    else if (k && k.state === 'pull' && k.sfWarn) act = 'near';
    else if (c && c.E.all && k && k.strong && flow) act = 'brk';
    else if (k && k.state === 'chase' && agree >= 2) act = 'hot';
    else if (k && k.state === 'near' && (kSel || agree >= 2)) act = 'near';
    else if (pen.length) act = 'avoid';
    else act = 'watch';
    if (k && k.sfWarn) pen.push(`섹터 약세(${k.sf ? k.sf.name : ''}) — 눌림이어도 보류`);
    const px = k ? k.c : c ? c.Z.c[c.Z.c.length - 1] : x ? x.c : s.price;
    rows.push({ s, k, x, c, kSel, xSel, cSel, agree, Ks, Xs, Cs, sc, pen, flow, act, px, chg: k ? k.chg : x ? x.chg : c ? c.E.chg : s.chg });
  });
  rows.sort((a, b) => b.agree - a.agree || b.sc - a.sc);
  FS.last = { rows, mk, at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 16), have: { k: !!K, x: !!X, c: !!C } }; FS.lt = Date.now();
  return FS.last;
}

/* 계획 */
function fsPlan(r) {
  const px = r.px, VP = fsProfile(r.s, px), size = r.agree === 3 ? '정해 둔 1회 비중의 100%' : r.agree === 2 ? '1회 비중의 절반' : '1회 비중의 1/4 또는 관찰';
  let entry, stop, tg, how;
  if (r.act === 'brk' && r.c) {
    const m5 = r.c.E.m5, l = r.c.Z.l[r.c.Z.l.length - 1]; stop = Math.round(Math.max(l, m5 ? m5 * 0.99 : l, px * 0.92));
    entry = px; tg = [Math.round(px * 1.05), Math.round(px * 1.10)];
    how = `① 종가 근처 1/3 → ② 다음 날 5일선(${m5 ? fmt(Math.round(m5)) : '–'}원) 눌림 1/3 → ③ 20일선(${r.k && r.k.plan ? fmt(r.k.plan.entry) : '–'}원) 눌림 1/3`;
  } else if (r.k && r.k.plan) {
    const p = r.k.plan; entry = p.entry; stop = p.stop; tg = [p.t1, p.t2, p.t3];
    how = r.act === 'pull' ? '지금 구간에서 2~3번 나눠 매수(20일선 지지 확인)' : `20일선(${fmt(p.entry)}원)까지 내려오길 기다렸다가 분할 매수`;
  } else { entry = px; stop = Math.round(px * 0.95); tg = [Math.round(px * 1.05), Math.round(px * 1.10)]; how = '주도주 조건이 약해 소액·관찰'; }
  const risk = entry ? (1 - stop / entry) * 100 : null;
  let resNote = ''; if (VP && VP.res && tg[0] && VP.res.p < tg[0]) resNote = ` · 1차 목표 전에 매물대(${fmt(Math.round(VP.res.p))}원)가 있어 그 근처에서 일부 정리 고려`;
  return { entry, stop, tg, how, risk, size, VP, resNote };
}

/* 화면 */
function fsBadge(on, t, v) { return `<span class="fs-b ${on ? 'on' : ''}" title="${esc(t)}">${esc(t)}${v != null ? `<small>${v}</small>` : ''}</span>`; }
function fsBadges(r) {
  return fsBadge(r.kSel, '주도주', r.k ? `대장 ${r.k.capt2 != null ? r.k.capt2 : r.k.capt}` : '–') + fsBadge(r.xSel, '세력', r.x ? (r.x.str != null ? `강도 ${r.x.str}` : `${r.x.met}/3`) : '–') + fsBadge(r.cSel, '조건', r.c ? `${fmt(r.c.total, 0)}점${r.c.E.all ? '✓' : ''}` : '–');
}
function fsCard(r) {
  const A = FS_ACT[r.act];
  return `<div class="fs-card" data-fsc="${esc(r.s.code)}"><div class="fs-ch"><b>${esc(r.s.name)}</b><span class="kj-sc2 ${r.sc >= 70 ? 'hi' : r.sc >= 55 ? 'md' : ''}">${r.sc}</span></div>
    <div class="fs-cp"><span class="mono ${cls(r.chg)}">${fmt(r.px)} ${fsP(r.chg)}</span><small>${r.s.market === 'KOSPI' ? '코스피' : '코스닥'} · ${esc(r.s.sector || '')}</small></div>
    <div class="fs-bs">${fsBadges(r)}</div><span class="kj-st ${A[1]}">${A[0]}</span></div>`;
}
function fsDetail(r) {
  const P = fsPlan(r), k = r.k, x = r.x, c = r.c, G = c && typeof kcGrade === 'function' ? kcGrade(c.total, c.E.all) : ['', ''];
  return `<div class="kj-det fs-det"><div><h5>세 기능이 본 이유</h5><ul>
      <li><b>주도주(무엇을)</b> — ${k ? `지수 대비 20일 ${fsP(k.rs20)}p · 강도 ${k.st} · 대장주 점수 ${k.capt2 != null ? `${k.capt2}(기본 ${k.capt}${k.sfAdj ? ` ${k.sfAdj > 0 ? '+' : ''}${k.sfAdj} 섹터` : ''})` : k.capt}${k.lead ? ' · 지수보다 먼저 고점 돌파' : ''}${k.sf ? ` · 섹터 ${esc(k.sf.name)} ${esc((typeof SF_ST !== 'undefined' && SF_ST[k.sf.st] ? SF_ST[k.sf.st][0] : k.sf.st))}${k.sf.isLeader ? '(업종 대장주)' : ''}` : ''}${k.rt ? ' · 실시간 가격 반영' : ''} · 재무 ${k.fin} · <em>${esc(k.stTxt)}</em>` : '분석 대상 아님(봉 부족)'}</li>
      <li><b>세력(누가)</b> — ${x ? `세력강도 ${x.str == null ? '자료 없음' : x.str + (x.man != null ? '(직접 입력)' : '(추정)')} · 최근 3일 거래대금 ${fmt(Math.round(x.spike))}억${x.mul ? `(평소 ${fmt(x.mul, 1)}배)` : ''} · ${x.quiet ? '3개월 조용했음' : '이전에도 거래 많았음'} · <em>${esc(x.vt)}</em>` : '자료 없음'}</li>
      <li><b>조건검색(언제)</b> — ${c ? `키움 조건 ${c.E.pass}/${c.E.need} 충족${c.E.all ? '(모두 충족 — 오늘 신호)' : ''} · 가능성 ${fmt(c.total, 1)}점 ${esc(G[0] || '')} ${esc(G[1] || '')}` : '오늘 조건과 거리가 멀어요(2개 이상 부족)'}</li>
      ${r.pen.length ? `<li class="bad-t">감점: ${esc(r.pen.join(' · '))}</li>` : ''}</ul>
      ${P.VP ? `<h5 class="mt-s">매물대 (최근 120거래일)</h5><ul><li>최대 매물대 ${fmt(Math.round(P.VP.poc))}원(거래 ${fmt(P.VP.pocSh, 0)}%) — ${r.px >= P.VP.poc ? '지금가가 그 위 — 지지로 작용하기 쉬움' : '지금가가 그 아래 — 돌파 전까지 저항'}</li>
        <li>위 저항 ${P.VP.res ? `${fmt(Math.round(P.VP.res.p))}원(${fmt(P.VP.res.sh, 0)}%)` : '두꺼운 매물 없음 — 가볍게 오를 수 있음'} · 아래 지지 ${P.VP.sup ? `${fmt(Math.round(P.VP.sup.p))}원(${fmt(P.VP.sup.sh, 0)}%)` : '두꺼운 매물 없음'}</li></ul>` : ''}</div>
    <div><h5>융합 매매 계획 <small class="muted">(${esc(FS_ACT[r.act][0])})</small></h5><div class="kj-plan">
      <div><span>매수</span><b>${fmt(P.entry)}원</b><small>${esc(P.how)}</small></div>
      <div class="bad"><span>손절</span><b>${fmt(P.stop)}원</b><small>${P.risk != null ? `매수가 대비 −${fmt(P.risk, 1)}%` : ''} · 닿으면 기계적으로</small></div>
      <div class="good"><span>목표</span><b>${P.tg.map(t => fmt(t)).join(' / ')}</b><small>+5%에서 1/3, 나머지는 추세 따라${esc(P.resNote)}</small></div>
      <div><span>비중</span><b>${r.agree}곳 합의</b><small>${esc(P.size)}</small></div></div>
      <div class="row gap wrap mt-s"><button class="btn primary small" data-fsgo="rp" data-c="${esc(r.s.code)}">차트 리플레이·매물대</button><button class="btn ghost small" data-fsgo="an" data-c="${esc(r.s.code)}">종목 분석</button><button class="btn ghost small" data-fsgo="kjb">주도주 찾기</button><button class="btn ghost small" data-fsgo="xray">세력 추종</button><button class="btn ghost small" data-fsgo="kc">조건검색 추천</button></div></div></div>`;
}
async function renderFs(force) {
  const box = $('#fsBody'); if (!box || !S.data) return;
  const D = !force && FS.last && Date.now() - FS.lt < 30e3 ? FS.last : await fsCompute(); if (!D) return;
  const open = typeof kcOpenMkt === 'function' && kcOpenMkt(), miss = Object.entries(D.have).filter(([, v]) => !v).map(([k]) => ({ k: '주도주', x: '세력', c: '조건검색' })[k]);
  const W3 = fsWRaw(); const sub = $('#fsSub'); if (sub) sub.textContent = `주도주(무엇을) ${W3[0]}% × 세력(누가) ${W3[1]}% × 조건검색(언제) ${W3[2]}% — 세 기능의 논리를 하나로`;
  $('#fsMeta').innerHTML = `${open ? '<span class="gov-live"></span> 장중 — ' : ''}${D.at} 계산${miss.length ? ` · ${miss.join('·')} 자료 준비 중` : ''}`;
  // 시장 환경
  const mk = D.mk || {}, ms = ['KOSPI', 'KOSDAQ'].filter(m => mk[m]).map(m => `${m === 'KOSPI' ? '코스피' : '코스닥'} <b class="${mk[m].st[0] === 'up' ? 'up' : mk[m].st[0] === 'down' ? 'down' : ''}">${esc(mk[m].st[1])}</b>`);
  const down = ['KOSPI', 'KOSDAQ'].some(m => mk[m] && mk[m].st[0] === 'down');
  $('#fsMkt').innerHTML = ms.length ? `<p class="kj-cr ${down ? 'warn' : ''}">지수 먼저: ${ms.join(' · ')}${down ? ' — 하락 추세 시장은 아래 비중을 다시 절반으로 줄이세요.' : ''}</p>` : '';
  // 공통 추천
  const t3 = D.rows.filter(r => r.agree === 3), t2 = D.rows.filter(r => r.agree === 2);
  $('#fsCommon').innerHTML = `<h3 class="mt">세 기능 공통 추천 <small class="muted">주도주 ✓ · 세력 ✓ · 조건검색 ✓ — ${t3.length}종목</small></h3>
    ${t3.length ? `<div class="fs-cards">${t3.map(fsCard).join('')}</div>` : '<p class="hint">오늘은 세 기능이 모두 고른 종목이 없어요. 아래 두 기능 공통 종목을 보세요.</p>'}
    <h4 class="mt">두 기능 공통 <small class="muted">${t2.length}종목</small></h4>
    ${t2.length ? `<div class="fs-cards sm">${t2.slice(0, 24).map(fsCard).join('')}</div>${t2.length > 24 ? `<p class="hint">외 ${t2.length - 24}종목은 아래 표에서 「2곳 이상」으로 보세요.</p>` : ''}` : '<p class="hint">두 기능이 함께 고른 종목도 없어요.</p>'}`;
  // 행동판
  const cnt = a => D.rows.filter(r => r.act === a).length;
  $('#fsActs').innerHTML = `<div class="kj-ns">${['pull', 'brk', 'hot', 'near'].map(a => `<div><small>${FS_ACT[a][0]}</small><b class="${a === 'pull' && cnt(a) ? 'up' : ''}">${cnt(a)}</b></div>`).join('')}</div>`;
  const f = { act: $('#fsFa').value, ag: +$('#fsFg').value, mkt: $('#fsFm').value, q: ($('#fsQ').value || '').trim() };
  let L = D.rows.filter(r => (f.mkt === 'all' || r.s.market === f.mkt) && (f.q ? stkHit(r.s, f.q) : (r.agree >= f.ag && (f.act === 'all' ? r.act !== 'avoid' : r.act === f.act))));
  if ($('#fsFo').value === 'sc') L = L.slice().sort((a, b) => b.sc - a.sc);
  box.innerHTML = L.length ? `<div class="table-wrap"><table class="tbl kj-tb fs-tb"><thead><tr><th>#</th><th class="l">종목</th><th>현재가</th><th>융합 점수</th><th>세 기능</th><th>주도주</th><th>세력</th><th>조건</th><th class="l">행동</th></tr></thead><tbody>${L.slice(0, FS.n).map((r, i) => {
      const A = FS_ACT[r.act], op = FS.open.has(r.s.code);
      return `<tr class="kj-r ${op ? 'open' : ''}" data-fs="${esc(r.s.code)}"><td class="mono">${i + 1}</td><td class="l"><b class="kj-nm">${esc(r.s.name)}</b><small>${r.s.market === 'KOSPI' ? '코스피' : '코스닥'} · ${esc(r.s.sector || '')}</small></td>
        <td class="mono ${cls(r.chg)}">${fmt(r.px)}<small>${fsP(r.chg)}</small></td><td><span class="kj-sc2 ${r.sc >= 70 ? 'hi' : r.sc >= 55 ? 'md' : ''}">${r.sc}</span></td>
        <td><span class="fs-ag a${r.agree}">${'●'.repeat(r.agree)}${'○'.repeat(3 - r.agree)}</span></td><td class="mono">${r.Ks || '–'}</td><td class="mono">${r.Xs || '–'}</td><td class="mono">${r.Cs || '–'}</td>
        <td class="l"><span class="kj-st ${A[1]}">${A[0]}</span><small>${esc(A[2])}</small></td></tr>${op ? `<tr class="kj-open"><td colspan="9">${fsDetail(r)}</td></tr>` : ''}`; }).join('')}</tbody></table></div>${L.length > FS.n ? `<button class="btn ghost small mt-s" id="fsMore">더 보기 (${L.length}종목 중 ${FS.n})</button>` : ''}`
    : '<p class="hint">조건에 맞는 종목이 없어요. 「합의」를 1곳 이상으로, 「행동」을 전체로 넓혀 보세요.</p>';
  $$('#fsBody tr[data-fs]').forEach(tr => tr.onclick = e => { if (e.target.closest('[data-fsgo]')) return; const c = tr.dataset.fs; FS.open.has(c) ? FS.open.delete(c) : FS.open.add(c); renderFs(); });
  $$('#tab-fuse3 [data-fsc]').forEach(el => el.onclick = () => { FS.open.add(el.dataset.fsc); $('#fsQ').value = el.dataset.fsc; renderFs().then(() => { const t = $('#fsBody'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); });
  $$('#fsBody [data-fsgo]').forEach(b => b.onclick = e => { e.stopPropagation(); const g = b.dataset.fsgo, c = b.dataset.c;
    if (g === 'rp') { if (typeof openReplay === 'function') openReplay(c); } else if (g === 'an') showAnalysis(c); else { const tb = $(`button[data-tab="${g}"]`); if (tb) tb.click(); } });
  const mo = $('#fsMore'); if (mo) mo.onclick = () => { FS.n += 40; renderFs(); };
}
async function fsLoop(force) {
  if (FS.busy || !S.data) return; const on = $('#tab-fuse3') && $('#tab-fuse3').classList.contains('on'); if (!force && (document.hidden || !on)) return;
  FS.busy = true; try { await renderFs(true); } catch (e) { console.error(e); } FS.busy = false;
}
function fsWUi() {
  const box = $('#fsWBox'); if (!box) return; const w = fsWRaw();
  box.innerHTML = `<div class="fs-w">${[['주도주', '무엇을'], ['세력', '누가'], ['조건검색', '언제']].map(([t, d], i) => `<label class="fs-wi"><span>${t} <small>(${d})</small></span><input type="range" min="0" max="100" step="1" value="${w[i]}" data-fsw="${i}"><input type="number" min="0" max="100" step="1" value="${w[i]}" data-fswn="${i}" class="inp"><b>%</b></label>`).join('')}
    <div class="fs-wsum" id="fsWSum"></div>
    <div class="row gap wrap fs-wp">${FS_PRESET.map(([t, a, b, c]) => `<button class="chip ${w[0] === a && w[1] === b && w[2] === c ? 'on' : ''}" data-fsp="${a},${b},${c}">${t} ${a}·${b}·${c}</button>`).join('')}<span class="hint">세 칸을 각각 따로 정해요 — 한 칸을 바꿔도 다른 칸은 그대로 · 이 브라우저에 저장</span></div></div>`;
  const sum = () => { const v = $$('#fsWBox [data-fswn]').map(el => Math.max(0, Math.min(100, Math.round(+el.value || 0)))), t = v[0] + v[1] + v[2], el = $('#fsWSum'); if (!el) return;
    el.innerHTML = t === 100 ? `합계 <b>100%</b>` : t === 0 ? `<span class="bad-t">합계 0% — 세 칸이 모두 0이면 같은 비율(33·33·33)로 계산해요</span>` : `합계 <b class="${t > 100 ? 'up' : 'down'}">${t}%</b> — 합이 100이 아니어서 입력한 비율대로 나눠 반영해요(실제 반영 ${v.map(x => fmt(x / t * 100, 0)).join(' : ')})`; };
  let tmr = null;
  const save = () => { const v = $$('#fsWBox [data-fswn]').map(el => Math.max(0, Math.min(100, Math.round(+el.value || 0)))); store.set('fsW', v); sum();
    const sub = $('#fsSub'); if (sub) sub.textContent = `주도주(무엇을) ${v[0]}% × 세력(누가) ${v[1]}% × 조건검색(언제) ${v[2]}% — 세 기능의 논리를 하나로`;
    $$('#fsWBox [data-fsp]').forEach(b => b.classList.toggle('on', b.dataset.fsp === v.join(',')));
    clearTimeout(tmr); tmr = setTimeout(() => renderFs(true), 250); };
  $$('#fsWBox [data-fsw]').forEach(el => el.oninput = () => { const n = $(`#fsWBox [data-fswn="${el.dataset.fsw}"]`); if (n) n.value = el.value; save(); });
  $$('#fsWBox [data-fswn]').forEach(el => { el.oninput = () => { const v = Math.max(0, Math.min(100, Math.round(+el.value || 0))), r = $(`#fsWBox [data-fsw="${el.dataset.fswn}"]`); if (r) r.value = v; save(); };
    el.onchange = () => { el.value = Math.max(0, Math.min(100, Math.round(+el.value || 0))); save(); }; });
  $$('#fsWBox [data-fsp]').forEach(b => b.onclick = () => { const v = b.dataset.fsp.split(',').map(Number); $$('#fsWBox [data-fswn]').forEach((el, i) => el.value = v[i]); $$('#fsWBox [data-fsw]').forEach((el, i) => el.value = v[i]); save(); });
  sum();
}
function initFs() {
  fsWUi();
  ['fsFa', 'fsFg', 'fsFm', 'fsFo'].forEach(id => { const el = $('#' + id); if (el) el.onchange = () => { FS.n = 40; renderFs(); }; });
  const q = $('#fsQ'); if (q) q.oninput = () => renderFs();
  setInterval(() => fsLoop(false), 90e3);
  const tb = $('button[data-tab="fuse3"]'); if (tb) tb.addEventListener('click', () => { if (!FS.last) $('#fsBody').innerHTML = '<p class="hint">세 기능을 계산하고 합치는 중이에요…</p>'; setTimeout(() => fsLoop(true), 40); });
  if ($('#tab-fuse3') && $('#tab-fuse3').classList.contains('on')) setTimeout(() => fsLoop(true), 2500);
  if (typeof FM !== 'undefined') {
    FM.fs_score = { key: 'fs_score', label: '융합 점수(주도주·세력·조건검색)', group: '종합', type: 'num', unit: '점', get: s => { const r = FS.last && FS.last.rows.find(x => x.s === s); return r ? r.sc : null; } };
    FM.fs_agree = { key: 'fs_agree', label: '세 기능 합의 수', group: '종합', type: 'num', unit: '곳', get: s => { const r = FS.last && FS.last.rows.find(x => x.s === s); return r ? r.agree : null; } };
  }
}
(function waitBootFs() {
  if (typeof S !== 'undefined' && S.data && S.data.stocks && S.data.stocks[0] && S.data.stocks[0]._sc) setTimeout(initFs, 1200);
  else setTimeout(waitBootFs, 900);
})();
