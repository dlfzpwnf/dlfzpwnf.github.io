// Cloud Run 서비스 illusion-schedule-live. 1분마다 Cloud Scheduler 가 /tick 을 부른다.
import http from "node:http";
import { gzipSync } from "node:zlib";
import { createRecorder } from "./recorder.js";
import { kst, monday } from "./merge.js";

const rec = createRecorder({ fetch, now: Date.now, bucket: process.env.BUCKET, prefix: process.env.PREFIX, start: process.env.START,   // PREFIX·START 는 시험용 사본에서만 쓴다
  log: (o) => console.log(JSON.stringify(o)) });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (code, body, cache = "no-store") => {
    const raw = Buffer.from(JSON.stringify(body)), gz = /\bgzip\b/.test(req.headers["accept-encoding"] || "");
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": cache, Vary: "Accept-Encoding", ...(gz ? { "Content-Encoding": "gzip" } : {}) });
    res.end(gz ? gzipSync(raw) : raw);
  };
  try {
    if (url.pathname === "/tick") { const b = await rec.tick(); return send(b.saveError ? 500 : 200, { updated: b.updated, saveError: b.saveError }); }
    if (url.pathname === "/live") return send(200, await rec.live(), "public, max-age=20");
    if (url.pathname === "/week") {
      const s = url.searchParams.get("start") || "";
      if (!/^20\d\d-\d\d-\d\d$/.test(s) || isNaN(Date.parse(s)) || monday(s) !== s || s < "2026-12-28" || s > kst(Date.now())) return send(400, { error: "start" });
      return send(200, await rec.week(s), "public, max-age=300");
    }
    send(404, { error: "not found" });
  } catch (e) {
    console.log(JSON.stringify({ severity: "ERROR", message: `${url.pathname} ${e.message}` }));
    send(502, { error: "unavailable" });
  }
});
server.listen(process.env.PORT || 8080);
process.on("SIGTERM", () => server.close(() => process.exit(0)));
