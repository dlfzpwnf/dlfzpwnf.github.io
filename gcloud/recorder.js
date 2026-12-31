// 치지직에서 멤버별 방송 상태를 확인하고 실제 방송 시작·종료를 주별 파일에 쌓는다.
import { addDays, kst, merge, monday, union } from "./merge.js";
import { Conflict, createStore } from "./store.js";

export const START = "2027-01-01 00:00:00";        // 이때 이후까지 이어진 방송부터 기록한다
const SCHEDULE = "https://dlfzpwnf.github.io/data/schedule.json";
const STATUS = (id) => `https://api.chzzk.naver.com/polling/v2/channels/${id}/live-status`;
const MIN = 6e4;

export function createRecorder({ fetch, now, bucket, prefix = "", start = START, log = () => {} }) {
  const store = createStore({ fetch, now, bucket, prefix });
  const files = {};                                // {월요일: {rows, gen, dirty}}
  let state = null;                                // {json: {seen, tick, members}, gen, savedAt}
  let body = null, checkedAt = -Infinity, running = null, saveError = null;

  async function getJSON(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }
  const twice = (f) => f().catch(f);

  async function loadState() {
    if (state) return;
    const { json, gen } = await store.read("state.json");
    state = { json: { seen: {}, tick: null, members: null, ...json }, gen, savedAt: json ? now() : -Infinity };
  }
  let membersAt = -Infinity;
  async function members(known) {                  // 멤버 목록은 10분마다 새로 읽고, 못 읽으면 전에 알던 목록
    if (known && now() - membersAt < 10 * MIN) return known;
    try {
      const list = (await twice(() => getJSON(SCHEDULE))).members.map((m) => ({ id: m.id, ch: m.chzzk.replace(/\/+$/, "").split("/").pop() }));
      if (!list.length) throw new Error("empty");
      membersAt = now();
      return list;
    } catch (e) {
      if (known) return known;
      throw new Error("members " + e.message);
    }
  }
  async function file(week) {
    if (!files[week]) {
      const { json, gen } = await store.read(`weeks/${week}.json`);
      files[week] = { rows: json || {}, gen, dirty: false };
    }
    return files[week];
  }
  async function save(week) {
    const f = files[week], name = `weeks/${week}.json`;
    try {
      f.gen = await store.write(name, f.rows, f.gen);
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;       // 저장 못 한 내용은 dirty 로 남아 다음 확인 때 다시 저장한다
      const { json, gen } = await store.read(name);
      f.rows = union(json || {}, f.rows);
      f.gen = await store.write(name, f.rows, gen);
    }
    f.dirty = false;
  }

  async function check(scheduled) {
    let storageErr = null;
    try { await loadState(); } catch (e) { storageErr = e; }
    const S = state?.json || { seen: {}, tick: null, members: null };
    const list = await members(S.members);
    S.members = list;
    const on = {}, last = {}, failed = [], why = [];
    await Promise.all(list.map(async ({ id, ch }) => {
      try {
        const c = (await twice(() => getJSON(STATUS(ch)))).content;
        if (!c || (c.status !== "OPEN" && c.status !== "CLOSE")) throw new Error("shape " + JSON.stringify(c).slice(0, 200));
        if (!c.openDate) return;                   // 방송한 적 없음
        const v = { s: c.openDate, e: null, title: c.liveTitle || "", cat: c.liveCategoryValue || "" };
        if (c.status === "OPEN") on[id] = v;
        else if (c.closeDate && c.closeDate >= c.openDate) v.e = c.closeDate;
        else return;                               // 꺼졌는데 종료 시각이 아직 없음 → 다음 확인 때
        last[id] = v;
      } catch (e) { failed.push(id); why.push(`${id}: ${e.message}`); }
    }));
    const t = kst(now());
    if (failed.length === list.length) throw new Error("chzzk unavailable");

    const keep = {};                               // 기록 대상만
    for (const [id, v] of Object.entries(last)) if ((v.e || t) >= start) keep[id] = v;
    const cur = monday(t), weeks = {};
    let wrote = 0;
    if (state) {
      for (const week of [addDays(cur, -7), cur]) {
        try {
          const f = await file(week);
          const next = merge(f.rows, week, keep, S.seen);
          if (next) { f.rows = next; f.dirty = true; }
        } catch (e) { storageErr = e; }
      }
      for (const [id, v] of Object.entries(on)) S.seen[id] = { s: v.s, at: t };
      if (scheduled) S.tick = t;
      for (const week of Object.keys(files)) {
        if (files[week].dirty) try { await save(week); wrote++; } catch (e) { storageErr = e; }
        if (week >= addDays(cur, -7)) weeks[week] = files[week].rows;
        else if (!files[week].dirty) delete files[week];
      }
      if (wrote || now() - state.savedAt >= 15 * MIN) {   // 다시 켜졌을 때를 위한 메모. 한도를 아끼려고 15분마다
        try {
          try { state.gen = await store.write("state.json", S, state.gen); }
          catch (e) {
            if (!(e instanceof Conflict)) throw e;
            state.gen = await store.write("state.json", S, (await store.read("state.json")).gen);
          }
          state.savedAt = now();
        } catch (e) { storageErr = e; }
      }
    }
    saveError = storageErr ? saveError || t : null;
    body = { updated: t.replace(" ", "T") + "+09:00", on, last: keep, failed, weeks, tick: S.tick, saveError };
    log({ severity: storageErr ? "ERROR" : failed.length ? "WARNING" : "INFO", message: `check on=${Object.keys(on).length} failed=${failed.length} wrote=${wrote}${why.length ? " " + why.join(", ") : ""}${storageErr ? " storage: " + storageErr.message : ""}`, scheduled, at: t });
    return body;
  }

  // 동시에 여러 번 불려도 확인은 하나씩. 예약 확인은 직전 확인이 20초 안이면 그 결과를 쓴다
  function run(scheduled) {
    if (running) return running;
    checkedAt = now();
    running = check(scheduled).finally(() => { running = null; });
    return running;
  }
  return {
    async tick() {
      if (running) await running.catch(() => {});
      if (body && now() - checkedAt < 20e3) { if (state) body.tick = state.json.tick = kst(now()); return body; }
      return run(true);
    },
    async live() {                                 // 예약이 돌고 있으면 치지직에 따로 묻지 않는다
      if (body && now() - checkedAt < 75e3) return body;
      try { return await run(false); } catch (e) { if (body) return body; throw e; }
    },
    async week(start) { return files[start]?.rows || (await store.read(`weeks/${start}.json`)).json || {}; },
  };
}
