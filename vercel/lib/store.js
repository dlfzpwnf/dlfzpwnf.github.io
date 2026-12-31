// 주별 기록 저장: Vercel Blob 비공개 저장소의 weeks/<월요일>.json
// 무료 한도(월 저장 2,000 · 읽기 10,000)를 아끼려고, 읽은 건 기억해 두고 바뀐 게 있을 때만 쓴다.
import { get, put } from "@vercel/blob";
import seed from "./seed.js";
import { addDays, merge, monday } from "./merge.js";

const KEEP = 30 * 6e4;
const memory = {};                                 // {월요일: {rows, at}}
const path = (week) => `weeks/${week}.json`;

export async function readWeek(week) {
  // 실패하면 던진다 (빈 기록으로 덮어쓰지 않게). 1KB 를 넘으면 압축돼 오면서 ETag 앞에 W/ 가 붙고,
  // 그대로 ifMatch 에 쓰면 저장이 항상 거절된다 → 압축 없이 받고, 붙어 있으면 뗀다
  const r = await get(path(week), { access: "private", useCache: false, headers: { "accept-encoding": "identity" } });
  if (!r) return { rows: seed[week] || {}, etag: null };
  return { rows: await new Response(r.stream).json(), etag: r.blob.etag.replace(/^W\//, "") };
}

async function save(week, last, seen) {
  const { rows, etag } = await readWeek(week);     // 쓰기 직전 최신본에 다시 합친다
  const next = merge(rows, week, last, seen);
  if (next) await put(path(week), JSON.stringify(next), {
    access: "private", contentType: "application/json", addRandomSuffix: false,
    ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}),
  });
  return { rows: next || rows, at: Date.now() };
}

// 이번 주·지난주 기록에 last 를 반영하고 두 주의 기록을 돌려준다
export async function record(last, seen, now) {
  const cur = monday(now), weeks = {};
  for (const week of [addDays(cur, -7), cur]) {
    let m = memory[week];
    if (!m || Date.now() - m.at > KEEP) m = memory[week] = { rows: (await readWeek(week)).rows, at: Date.now() };
    if (merge(m.rows, week, last, seen)) {
      try {
        m = memory[week] = await save(week, last, seen);
      } catch (e) {                                // 다른 서버가 먼저 저장했을 수 있으니 최신본으로 한 번 더
        console.warn("retry", week, e.message);
        m = memory[week] = await save(week, last, seen);
      }
    }
    weeks[week] = m.rows;
  }
  return weeks;
}
