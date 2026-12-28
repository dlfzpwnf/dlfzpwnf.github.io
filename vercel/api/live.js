// 지금 누가 방송 중인지 알려주는 창구 (Vercel 프로젝트 illusion-schedule-live).
// 사이트가 물어볼 때만 치지직에 확인하고, 1분 동안은 같은 답을 돌려쓴다.
const SCHEDULE = "https://dlfzpwnf.github.io/data/schedule.json";
const STATUS = (id) => `https://api.chzzk.naver.com/polling/v2/channels/${id}/live-status`;

async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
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
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=60");
    const updated = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 19) + "+09:00";
    res.status(200).json({ updated, on, last, failed });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: e.message });
  }
}
