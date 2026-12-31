// Cloud Storage 버킷에 JSON 읽고 쓰기. 읽은 뒤 다른 쪽이 먼저 고쳤으면 쓰기가 거절된다(Conflict).
export class Conflict extends Error {}
const TOKEN = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";

export function createStore({ fetch, now, bucket, prefix = "" }) {
  let token = null;
  async function auth() {
    if (!token || now() > token.until) {
      const r = await fetch(TOKEN, { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error("token " + r.status);
      const j = await r.json();
      token = { value: j.access_token, until: now() + (j.expires_in - 120) * 1000 };
    }
    return { Authorization: "Bearer " + token.value };
  }
  const base = `https://storage.googleapis.com`;
  return {
    // 없으면 {json: null, gen: "0"}. 그 밖의 실패는 던진다 (빈 기록으로 덮어쓰지 않게)
    async read(name) {
      const r = await fetch(`${base}/storage/v1/b/${bucket}/o/${encodeURIComponent(prefix + name)}?alt=media`, { headers: await auth(), signal: AbortSignal.timeout(8000) });
      if (r.status === 404) {
        if (/bucket does not exist/i.test(await r.text())) throw new Error("no bucket");
        return { json: null, gen: "0" };
      }
      if (!r.ok) throw new Error(`read ${name} ${r.status}`);
      const gen = r.headers.get("x-goog-generation");
      if (!gen) throw new Error(`read ${name} no generation`);
      return { json: await r.json(), gen };
    },
    async write(name, json, gen) {
      const r = await fetch(`${base}/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(prefix + name)}&ifGenerationMatch=${gen}`, {
        method: "POST", headers: { ...(await auth()), "Content-Type": "application/json" }, body: JSON.stringify(json), signal: AbortSignal.timeout(8000),
      });
      if (r.status === 412) throw new Conflict(name);
      if (!r.ok) throw new Error(`write ${name} ${r.status}`);
      return (await r.json()).generation;
    },
  };
}
