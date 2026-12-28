// 지난 주의 실제 방송 기록: /api/week?start=2026-12-21
import { readWeek } from "../lib/store.js";
import { monday } from "../lib/merge.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const start = String(req.query.start || "");
  const today = new Date(Date.now() + 9 * 36e5).toISOString();
  if (!/^20\d\d-\d\d-\d\d$/.test(start) || isNaN(Date.parse(start)) || monday(start) !== start || start < "2026-11-30" || start > today)
    return res.status(400).json({ error: "start" });
  try {
    const { rows } = await readWeek(start);
    const old = Date.parse(today) - Date.parse(start) > 15 * 864e5;
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    res.setHeader("Vercel-CDN-Cache-Control", `max-age=${old ? 86400 : 600}`);
    res.status(200).json(rows);
  } catch (e) {
    console.error("week", start, e);
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: "storage" });
  }
}
