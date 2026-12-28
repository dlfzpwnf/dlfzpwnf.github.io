// 시각은 모두 한국 시간 글자 "YYYY-MM-DD HH:MM:SS" (글자 비교 = 시간 비교)
export function monday(s) {
  const d = new Date(s.slice(0, 10) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 한 주 기록 rows = {id: [{s, e, title, cat, approx?, lost?}]} 에 멤버별 마지막 방송 last 를 합친다.
// 바뀌었으면 새 객체, 아니면 null. seen = {id: {s, at}} 방송 중인 걸 마지막으로 본 시각
export function merge(rows, week, last, seen = {}) {
  const out = structuredClone(rows);
  let changed = false;
  for (const [id, v] of Object.entries(last)) {
    for (const x of out[id] || []) {
      // 못 본 사이 끝나고 새 방송이 켜짐 → 본 데까지만 어림값으로, 본 적도 없으면 종료 모름
      if (x.e || x.lost || x.s >= v.s) continue;
      const at = seen[id]?.s === x.s ? seen[id].at : null;
      if (at && at > x.s) { x.e = at < v.s ? at : v.s; x.approx = true; } else x.lost = true;
      changed = true;
    }
    if (monday(v.s) !== week) continue;
    const list = (out[id] ||= []);
    const x = list.find((r) => r.s === v.s);
    if (!x) {
      list.push({ s: v.s, e: v.e, title: v.title, cat: v.cat });
      list.sort((a, b) => (a.s < b.s ? -1 : 1));
      changed = true;
    } else if (v.e && x.e !== v.e) {
      Object.assign(x, { e: v.e, title: v.title, cat: v.cat });
      delete x.approx; delete x.lost;
      changed = true;
    }
  }
  return changed ? out : null;
}
