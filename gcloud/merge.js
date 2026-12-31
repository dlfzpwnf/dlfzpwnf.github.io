// 시각은 모두 한국 시간 글자 "YYYY-MM-DD HH:MM:SS" (글자 비교 = 시간 비교)
export const kst = (ms) => new Date(ms + 9 * 36e5).toISOString().slice(0, 19).replace("T", " ");
export function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function monday(s) {
  const d = new Date(s.slice(0, 10) + "T00:00:00Z");
  return addDays(s.slice(0, 10), -((d.getUTCDay() + 6) % 7));
}

// 한 주 기록 rows = {id: [{s, e, title, cat, approx?, lost?}]} 에 방금 확인한 방송 last = {id: {s, e, title, cat}} 를 합친다.
// seen = {id: {s, at}} 방송 중인 걸 마지막으로 본 시각. 바뀌었으면 새 객체, 아니면 null.
export function merge(rows, week, last, seen) {
  const out = structuredClone(rows);
  let changed = false;
  for (const [id, v] of Object.entries(last)) {
    const at = (x) => (seen[id]?.s === x.s && seen[id].at > x.s ? seen[id].at : null);
    for (const x of out[id] || []) {               // 못 본 사이 끝나고 새 방송이 켜짐 → 마지막으로 본 때까지만 어림값
      if (x.e || x.lost || x.s >= v.s) continue;
      const t = at(x);
      if (t) { x.e = t < v.s ? t : v.s; x.approx = true; } else x.lost = true;
      changed = true;
    }
    if (monday(v.s) !== week) continue;
    const x = (out[id] || []).find((r) => r.s === v.s);
    if (!x) {
      (out[id] ||= []).push({ s: v.s, e: v.e, title: v.title, cat: v.cat });
      out[id].sort((a, b) => (a.s < b.s ? -1 : 1));
      changed = true;
    } else if (x.e !== v.e || x.approx || x.lost) { // 끝남 · 어림값이 정확해짐 · 같은 방송이 다시 이어짐
      Object.assign(x, { e: v.e, title: v.title, cat: v.cat });
      delete x.approx; delete x.lost;
      changed = true;
    }
  }
  return changed ? out : null;
}

// 저장 직전 다른 쪽이 먼저 저장했을 때: 같은 방송은 더 정확한 쪽을 남기고 합친다
export function union(a, b) {
  const rank = (x) => (x.e && !x.approx ? 3 : x.e ? 2 : x.lost ? 1 : 0);
  const out = structuredClone(a);
  for (const [id, list] of Object.entries(b)) {
    const to = (out[id] ||= []);
    for (const x of list) {
      const i = to.findIndex((r) => r.s === x.s);
      if (i < 0) to.push(structuredClone(x)); else if (rank(x) > rank(to[i])) to[i] = structuredClone(x);
    }
    to.sort((p, q) => (p.s < q.s ? -1 : 1));
  }
  return out;
}
