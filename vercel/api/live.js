// 지금 누가 방송 중인지 알려주는 창구 (Vercel 프로젝트 illusion-schedule-live).
// 사이트가 물어볼 때와 정해진 시각(vercel.json crons)에 치지직에 확인하고, 1분 동안은 같은 답을 돌려쓴다.
// 확인할 때마다 실제 방송 시작·종료를 저장 공간에 쌓는다 (lib/store.js).
import { record } from "../lib/store.js";

const SCHEDULE = "https://dlfzpwnf.github.io/data/schedule.json";
const STATUS = (id) => `https://api.chzzk.naver.com/polling/v2/channels/${id}/live-status`;

async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const seen = {};                                   // {id: {s, at}} 방송 중인 걸 마지막으로 본 시각
let recent = null;                                 // 주소를 바꿔 가며 불러도 1분에 한 번만 확인하게

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    if (recent && Date.now() - recent.at < 50e3) return send(res, recent.body);
    const { members } = await getJSON(SCHEDULE);
    const on = {}, last = {}, failed = [];
    await Promise.all(members.map(async (m) => {
      try {
        const c = (await getJSON(STATUS(m.chzzk.replace(/\/+$/, "").split("/").pop()))).content;
        if (!c) throw new Error("empty");
        if (!c.openDate) return;
        const v = { s: c.openDate, title: c.liveTitle || "", cat: c.liveCategoryValue || "" };
        if (c.status === "OPEN") { on[m.id] = v; last[m.id] = { ...v, e: null }; }
        else if (c.closeDate && c.closeDate >= c.openDate) last[m.id] = { ...v, e: c.closeDate };
      } catch { failed.push(m.id); }
    }));
    if (failed.length === members.length) throw new Error("chzzk unavailable");
    const now = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 19).replace("T", " ");
    const body = { updated: now.replace(" ", "T") + "+09:00", on, last, failed };
    try {
      body.weeks = await record(last, seen, now);
    } catch (e) {                                  // 저장이 안 돼도 방송 중 표시는 나가야 한다
      console.error("record", e);
      body.storage = "error";
    }
    for (const [id, v] of Object.entries(on)) seen[id] = { s: v.s, at: now };
    recent = { at: Date.now(), body };
    send(res, body);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: e.message });
  }
}

function send(res, body) {
  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  res.setHeader("Vercel-CDN-Cache-Control", "max-age=60");
  res.status(200).json(body);
}
