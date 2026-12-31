// 가상 실험: 가짜 시계·가짜 치지직·가짜 Cloud Storage 로 실제 코드를 1분씩 며칠 치 돌리고, 정답과 기록을 하나하나 비교한다.
// node test/sim.js [시드 개수] [상황 번호,...]
import assert from "node:assert";
import { createRecorder, START } from "../recorder.js";
import { addDays, kst, monday } from "../merge.js";

const MIN = 6e4, H = 36e5, ms = (s) => Date.parse(s.replace(" ", "T") + "+09:00");
const T0 = ms("2026-12-31 20:00:00"), T1 = ms("2027-01-13 06:00:00");
const N = 14;
AbortSignal.timeout = () => undefined;   // 실험은 쉬지 않고 돌아 5초 타이머가 치워지지 않고 쌓인다 (메모리 부족)

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const res = (status, json, headers = {}) => new Response(json === undefined ? "" : JSON.stringify(json), { status, headers });

// 멤버별 정답 방송 목록. 가끔 튕겼다가 다시 켜고, 자정·주말을 넘기고, 아주 짧은 방송도 있다
function makeTruth(r) {
  const truth = {};
  for (let i = 0; i < N; i++) {
    const list = (truth["m" + i] = []);
    let t = T0 - 30 * H + r() * 20 * H;
    while (t < T1) {
      let parts = r() < 0.5 ? 2 + Math.floor(r() * 2) : 1;
      while (parts--) {
        const len = r() < 0.1 ? (1 + r() * 10) * MIN : (0.5 + r() * 11) * H;
        const s = Math.floor(t / 1000) * 1000, e = Math.floor((t + len) / 1000) * 1000;
        list.push({ s, e }); t = e + (parts ? (0.3 + r() * 9) * MIN : 0);
      }
      t += (4 + r() * 30) * H;
    }
  }
  return truth;
}

async function simulate(seed, o) {
  const r = rng(seed), truth = makeTruth(r), blobs = {}, looks = [];
  let clock = T0, gen = 100, writes = 0, reads = 0;
  const within = (list) => list.some(([a, b]) => clock >= a && clock < b);
  const windows = (n, len) => Array.from({ length: n }, () => { const a = T0 + r() * (T1 - T0); return [a, a + r() * len]; });
  const gcsDown = windows(o.gcsDown || 0, 90 * MIN), chzzkDown = windows(o.chzzkDown || 0, 60 * MIN), schedDown = windows(o.schedDown || 0, 60 * MIN), pagesDown = windows(o.pagesDown || 0, 120 * MIN);
  let look = null;
  const fetch = async (url, init = {}) => {
    if (url.includes("metadata.google")) return res(200, { access_token: "x", expires_in: 3600 });
    if (url.includes("schedule.json")) return within(pagesDown) ? res(503) : res(200, { members: Array.from({ length: N }, (_, i) => ({ id: "m" + i, chzzk: `https://chzzk.naver.com/m${i}/` })) });
    if (url.includes("chzzk")) {
      const id = url.match(/channels\/(m\d+)\//)[1];
      if (within(chzzkDown) || r() < (o.chzzkFail || 0)) { if (r() < 0.3) throw new Error("timeout"); return res(500); }
      const cur = truth[id].filter((x) => x.s <= clock).at(-1);
      if (!cur) return res(200, { content: { status: "CLOSE", openDate: null, closeDate: null } });
      const open = clock < cur.e;
      if (o.glitch && open && r() < 0.01) return res(200, { content: { status: "CLOSE", openDate: kst(cur.s), closeDate: kst(clock), liveTitle: "", liveCategoryValue: "" } });   // 방송 중인데 잠깐 꺼진 것처럼 보임
      if (o.glitch && !open && clock < cur.e + 2 * MIN && r() < 0.5) return res(200, { content: { status: "CLOSE", openDate: kst(cur.s), closeDate: null } });   // 꺼진 직후 종료 시각이 늦게 채워짐
      look?.(id, cur);
      return res(200, { content: { status: open ? "OPEN" : "CLOSE", openDate: kst(cur.s), closeDate: open ? null : kst(cur.e), liveTitle: "방송 " + cur.s, liveCategoryValue: "talk" } });
    }
    if (within(gcsDown) || r() < (o.gcsFail || 0)) return res(503);
    const u = new URL(url);
    if (init.method === "POST") {
      const name = u.searchParams.get("name"), b = blobs[name];
      if (u.searchParams.get("ifGenerationMatch") !== String(b?.gen || 0)) return res(412);
      blobs[name] = { text: init.body, gen: ++gen }; writes++;
      if (r() < (o.lostReply || 0)) return res(503);   // 저장은 됐는데 응답만 사라진 경우
      return res(200, { generation: String(gen) });
    }
    const name = decodeURIComponent(u.pathname.split("/o/")[1]); reads++;
    return blobs[name] ? new Response(blobs[name].text, { headers: { "x-goog-generation": String(blobs[name].gen) } }) : res(404, { error: "No such object" });
  };
  const boot = () => createRecorder({ fetch, now: () => clock, bucket: "b" });
  const step = async (app, kind) => {
    const got = {}; look = (id, cur) => { got[id] = cur; };
    const at = clock; let ok = true;
    try { const b = await app[kind](); if (b.saveError) ok = false; } catch { ok = false; }
    look = null; looks.push({ at, got, ok });
  };
  let app = boot(), old = null, ticks = 0;
  for (let t = T0; t < T1; t += MIN) {
    clock = t + (o.jitter ? r() * 15e3 : 0);
    if (r() < (o.restart || 0)) { if (r() < 0.5) old = app; app = boot(); }   // 새 서버로 바뀜. 가끔 옛 서버도 잠깐 같이 돈다
    if (!within(schedDown) && r() >= (o.skip || 0)) { ticks++; await step(app, "tick"); if (r() < (o.dup || 0)) await step(app, "tick"); }
    if (old) { await step(old, "tick"); if (r() < 0.3) old = null; }
    if (r() < (o.visit || 0)) { clock += r() * 30e3; await step(app, "live"); }
  }
  // 마지막엔 모든 게 정상으로 돌아와 몇 번 더 확인
  gcsDown.length = chzzkDown.length = schedDown.length = pagesDown.length = 0; const saved = { ...o }; for (const k in o) o[k] = 0;
  for (let i = 0; i < 3; i++) { clock = T1 + i * MIN; await step(app, "tick"); }
  Object.assign(o, saved);

  // ---- 정답과 비교 (저장소에 실제로 남은 파일만 본다) ----
  const rows = {}; let total = 0, exact = 0, approx = 0, lost = 0, unseen = 0, missed = 0, wrong = 0, worst = 0;
  for (const [name, b] of Object.entries(blobs)) if (name.startsWith("weeks/")) for (const [id, list] of Object.entries(JSON.parse(b.text))) for (const x of list) {
    assert.equal(name, `weeks/${monday(x.s)}.json`, "엉뚱한 주에 저장");
    assert(!rows[id + x.s], "같은 방송이 두 번 저장"); rows[id + x.s] = x;
  }
  for (const [id, list] of Object.entries(truth)) for (const b of list) {
    const key = id + kst(b.s), x = rows[key]; delete rows[key];
    if (kst(b.e) < START) { assert(!x, "1월 1일 전에 끝난 방송이 저장됨"); continue; }
    const seen = looks.filter((l) => l.got[id] === b && l.at + 30e3 >= b.s && kst(l.at) >= START);
    if (!seen.length) { if (b.s <= T1 + 2 * MIN) unseen++; continue; }
    total++;
    if (!x) { missed++; assert(o.mayMiss, `빠진 방송 ${key} (seed ${seed})`); continue; }
    if (T1 + 2 * MIN < b.e) { assert.equal(x.e, null); exact++; continue; }
    if (x.lost) { lost++; assert(o.mayMiss, "종료 모름"); continue; }
    assert(x.e, `끝난 방송인데 종료가 빔 ${key}`);
    if (!x.approx) {
      // 치지직이 틀린 종료 시각을 준 직후, 다시 확인하기 전에 새 방송이 켜지면 바로잡을 방법이 없다
      if (o.glitch && x.e !== kst(b.e)) { wrong++; assert(o.mayMiss || Math.abs(ms(x.e) - b.e) < 90e3); continue; }
      assert.equal(x.e, kst(b.e), "종료 시각이 틀림"); exact++; continue;
    }
    const err = Math.abs(ms(x.e) - b.e); worst = Math.max(worst, err); approx++;
    if (!o.mayMiss) assert(!looks.some((l) => l.got[id] === b && l.at >= b.e), `끝난 걸 봤는데 어림값 ${key}`);
  }
  assert.equal(Object.keys(rows).length, 0, "없던 방송이 저장됨");
  return { ticks, total, exact, approx, lost, missed, wrong, unseen, worst, writes, reads };
}

// ---- 두 서버가 동시에 저장할 때: 늦게 쓴 쪽이 먼저 쓴 기록을 지우면 안 된다 ----
async function conflict() {
  const blobs = {}; let gen = 0, clock = ms("2027-01-05 12:00:00"), only = "a";
  const open = { a: "2027-01-05 11:50:00", b: "2027-01-05 11:55:00" };
  const fetch = async (url, init = {}) => {
    if (url.includes("metadata")) return res(200, { access_token: "x", expires_in: 3600 });
    if (url.includes("schedule.json")) return res(200, { members: [{ id: "a", chzzk: "x/a" }, { id: "b", chzzk: "x/b" }] });
    if (url.includes("chzzk")) { const id = url.match(/channels\/(\w)/)[1]; return id === only ? res(200, { content: { status: "OPEN", openDate: open[id], liveTitle: id } }) : res(500); }
    const u = new URL(url), name = u.searchParams.get("name") || decodeURIComponent(u.pathname.split("/o/")[1]);
    if (init.method === "POST") {
      if (u.searchParams.get("ifGenerationMatch") !== String(blobs[name]?.gen || 0)) return res(412);
      blobs[name] = { text: init.body, gen: ++gen }; return res(200, { generation: String(gen) });
    }
    return blobs[name] ? new Response(blobs[name].text, { headers: { "x-goog-generation": String(blobs[name].gen) } }) : res(404, {});
  };
  const mk = () => createRecorder({ fetch, now: () => clock, bucket: "b" });
  const A = mk(), B = mk();
  only = "a"; await A.tick(); clock += MIN; only = "x"; await B.tick().catch(() => {});
  only = "a"; await B.tick().catch(() => {}); clock += MIN;          // B 도 a 를 알게 됨
  open.a = "2027-01-05 12:01:30"; await A.tick(); clock += MIN;       // A 만 a 의 새 방송을 저장
  only = "b"; await B.tick();                                         // B 가 옛 사본 위에 b 를 저장 → 충돌
  const w = JSON.parse(blobs["weeks/2027-01-04.json"].text);
  assert.deepEqual([w.a.length, w.b.length], [2, 1], "충돌 때 기록이 지워짐");
  console.log("동시 저장 충돌: 양쪽 기록 모두 남음");
}
if (!process.argv[3]) await conflict();

const runs = Number(process.argv[2]) || 12;
const CASES = [
  ["평소: 1분마다 정상", {}],
  ["예약 시각이 흔들리고 겹쳐 돎 + 방문자", { jitter: 1, dup: 0.05, skip: 0.02, visit: 0.3 }],
  ["서버가 하루 몇 번 새로 뜸", { jitter: 1, restart: 0.003, visit: 0.1 }],
  ["치지직이 가끔 실패·먹통", { jitter: 1, chzzkFail: 0.1, chzzkDown: 6 }],
  ["저장소가 가끔 실패·먹통", { jitter: 1, gcsFail: 0.1, gcsDown: 6, lostReply: 0.05 }],
  ["예약·사이트 주소가 한동안 멈춤", { jitter: 1, schedDown: 6, pagesDown: 6 }],
  ["치지직이 잠깐 틀린 상태를 알려 줌", { jitter: 1, glitch: 1 }],
  ["전부 한꺼번에 (최악)", { jitter: 1, glitch: 1, dup: 0.03, skip: 0.05, visit: 0.2, restart: 0.004, chzzkFail: 0.1, chzzkDown: 4, gcsFail: 0.1, gcsDown: 4, lostReply: 0.05, schedDown: 4, pagesDown: 3, mayMiss: 1 }],
];
const only = process.argv[3];
for (const [i, [name, o]] of CASES.entries()) {
  if (only && !only.split(",").includes(String(i))) continue;
  const sum = {};
  for (let s = 1; s <= runs; s++) for (const [k, v] of Object.entries(await simulate(s * 101 + 7, { ...o }))) sum[k] = k === "worst" ? Math.max(sum[k] || 0, v) : (sum[k] || 0) + v;
  console.log(`${name}: 확인 ${sum.ticks}회, 방송 ${sum.total} → 정확 ${sum.exact}, 어림 ${sum.approx} (최대 오차 ${(sum.worst / MIN).toFixed(1)}분), 종료모름 ${sum.lost}, 빠짐 ${sum.missed}, 치지직 오답 ${sum.wrong}, 한 번도 안 보인 방송 ${sum.unseen} | 30일 환산 쓰기 ${Math.round(sum.writes / runs / 12.4 * 30)} 읽기 ${Math.round(sum.reads / runs / 12.4 * 30)}`);
}
