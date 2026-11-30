// 차트 리플레이용 봉 자료 중계
//  · /api/bars?c=005930&tf=min   1분봉 — 최근 여러 거래일(가능한 만큼) → 화면에서 5/10/30/60분으로 묶음
//  · /api/bars?c=005930&tf=day   일봉 — 최대 약 10년 → 화면에서 주·월봉으로 묶음
//  행: [yyyyMMddHHmm 또는 yyyyMMdd, 시가, 고가, 저가, 종가, 거래량]   진단: &diag=1
const UA_M = { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', 'Accept': 'application/json, text/plain, */*', 'Accept-Language': 'ko-KR,ko;q=0.9', 'Referer': 'https://m.stock.naver.com/' };
const UA_PC = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Accept-Language': 'ko-KR,ko;q=0.9', 'Referer': 'https://finance.naver.com/' };
async function get(url, headers, ms = 7000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers, signal: ac.signal }); const b = new Uint8Array(await r.arrayBuffer());
    let txt; try { txt = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { txt = new TextDecoder('euc-kr').decode(b); }
    return { status: r.status, txt };
  } finally { clearTimeout(t); }
}
const num = x => { if (x == null) return null; const v = parseFloat(String(x).replace(/[,+%\s원주]/g, '')); return Number.isFinite(v) ? v : null; };
function fchart(txt) {
  const out = [];
  for (const m of txt.matchAll(/data="(\d{8,12})\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^"]*)"/g)) {
    const c = num(m[5]); if (!c) continue; out.push([m[1], num(m[2]) || c, num(m[3]) || c, num(m[4]) || c, c, num(m[6]) || 0]);
  }
  return out;
}
// 하루치 분봉 안에서 거래량이 누적값이면 1분 거래량으로
function perMinute(rows) {
  const byDay = new Map(); rows.forEach(r => { const d = r[0].slice(0, 8); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); });
  const out = [];
  for (const [, a] of byDay) {
    a.sort((x, y) => x[0] < y[0] ? -1 : 1);
    let inc = 0; for (let i = 1; i < a.length; i++) if (a[i][5] >= a[i - 1][5]) inc++;
    const cum = a.length > 10 && inc / (a.length - 1) > 0.97;
    a.forEach((r, i) => out.push([r[0], r[1], r[2], r[3], r[4], cum ? (i ? Math.max(0, r[5] - a[i - 1][5]) : r[5]) : r[5]]));
  }
  return out;
}
const days = rows => [...new Set(rows.map(r => r[0].slice(0, 8)))];

export default async (req) => {
  const u = new URL(req.url), diag = u.searchParams.get('diag') === '1', D = {};
  const c = (u.searchParams.get('c') || '').replace(/\W/g, '').slice(0, 6), tf = u.searchParams.get('tf') === 'day' ? 'day' : 'min';
  const hdr = s => ({ headers: { 'cache-control': diag ? 'no-store' : `public, max-age=${s}`, 'netlify-cdn-cache-control': diag ? 'no-store' : `public, s-maxage=${s}`, 'access-control-allow-origin': '*' } });
  if (c.length !== 6) return Response.json({ ok: false, err: 'c=종목코드(6자리)가 필요해요' }, { status: 400 });
  const k = new Date(Date.now() + 9 * 3600e3);
  if (tf === 'day') {
    let rows = [];
    try { const r = await get(`https://fchart.stock.naver.com/sise.nhn?symbol=${c}&timeframe=day&count=2500&requestType=0`, UA_PC); if (r.status === 200) rows = fchart(r.txt); D.day = r.status === 200 ? `ok ${rows.length}` : `HTTP ${r.status}`; } catch (e) { D.day = '실패 ' + String(e).slice(0, 60); }
    return Response.json({ ok: rows.length > 0, code: c, tf, rows, ...(diag ? { diag: D } : {}) }, hdr(600));
  }
  // 1분봉: ① fchart(여러 날을 한 번에) ② 모자라면 신규 차트 API로 날짜별
  const map = new Map(), put = a => a.forEach(r => { if (r[0].length >= 12) map.set(r[0].slice(0, 12), r); });
  try { const r = await get(`https://fchart.stock.naver.com/sise.nhn?symbol=${c}&timeframe=minute&count=8000&requestType=0`, UA_PC, 9000); if (r.status === 200) { const a = fchart(r.txt); put(a); D.fchart = `ok ${a.length}행 ${days(a).length}일`; } else D.fchart = `HTTP ${r.status}`; } catch (e) { D.fchart = '실패 ' + String(e).slice(0, 60); }
  if (days([...map.values()]).length < 5) {
    const want = []; for (let i = 0, d = new Date(k); want.length < 12 && i < 20; i++, d.setUTCDate(d.getUTCDate() - 1)) { const wd = d.getUTCDay(); if (wd >= 1 && wd <= 5) want.push(d.toISOString().slice(0, 10).replace(/-/g, '')); }
    let got = 0; const have = new Set(days([...map.values()]));
    await Promise.all(want.map(async day => {
      try {
        const r = await get(`https://api.stock.naver.com/chart/domestic/item/${c}/minute?startDateTime=${day}0900&endDateTime=${day}1600`, UA_M, 6000); if (r.status !== 200) return;
        const j = JSON.parse(r.txt), rows = Array.isArray(j) ? j : (j.priceInfos || []);
        const a = rows.map(x => { const t = String(x.localDateTime || '').replace(/\D/g, ''); const cp = num(x.currentPrice ?? x.closePrice); return t.length >= 12 && cp ? [t.slice(0, 12), num(x.openPrice) || cp, num(x.highPrice) || cp, num(x.lowPrice) || cp, cp, num(x.accumulatedTradingVolume ?? x.tradingVolume) || 0] : null; }).filter(Boolean);
        if (a.length && !have.has(day)) { put(a); got++; }
      } catch (e) { }
    }));
    D.napi = `${got}/${want.length}일`;
  }
  const rows = perMinute([...map.values()]).sort((x, y) => x[0] < y[0] ? -1 : 1);
  return Response.json({ ok: rows.length > 0, code: c, tf, rows, days: days(rows), ...(diag ? { diag: D } : {}) }, hdr(60));
};
export const config = { path: '/api/bars' };
