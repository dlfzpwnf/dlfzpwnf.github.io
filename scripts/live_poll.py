"""치지직에서 멤버별 방송 상태를 확인해 기록한다. (GitHub Actions 가 5분마다 실행: .github/workflows/live.yml)

사용: python -I scripts/live_poll.py <저장 폴더>
저장 폴더(= `live` 브랜치):
  live.json            {"updated": 확인 시각, "on": {id: {s, title, cat}}}   지금 방송 중인 멤버
  weeks/<월요일>.json   {id: [{s, e, title, cat}]}   실제 방송 시작·종료 (한국 시간, 시작한 날이 속한 주)
                       e 가 null 이면 아직 방송 중. approx 는 종료 시각이 어림값이라는 뜻.
바뀐 게 있거나 마지막 저장에서 HEARTBEAT 분이 지났을 때만 파일을 쓴다.
"""
import datetime as dt
import json
import pathlib
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
KST = dt.timezone(dt.timedelta(hours=9))
URL = "https://api.chzzk.naver.com/polling/v2/channels/{}/live-status"
HEARTBEAT = 20
FMT = "%Y-%m-%d %H:%M:%S"


def fetch(m):
    cid = m["chzzk"].rstrip("/").split("/")[-1]
    try:
        with urllib.request.urlopen(URL.format(cid), timeout=10) as r:
            return m["id"], json.load(r).get("content"), None
    except Exception as e:  # 한 명 실패해도 나머지는 계속
        return m["id"], None, repr(e)


def read(p, default):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def write(p, d):
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(d, ensure_ascii=False, indent=1) + "\n")


def monday(s):
    d = dt.datetime.strptime(s, FMT).date()
    return (d - dt.timedelta(days=d.weekday())).isoformat()


def update(out, results, now):
    """결과를 파일에 반영한다. 저장했으면 True."""
    live = read(out / "live.json", {"updated": None, "on": {}})
    prev_on, on = live["on"], {}
    weeks, dirty = {}, set()

    def week(s):
        k = monday(s)
        if k not in weeks:
            weeks[k] = read(out / "weeks" / f"{k}.json", {})
        return k, weeks[k]

    for mid, c, _ in results:
        old = prev_on.get(mid)
        s = (c or {}).get("openDate")
        if not c:                       # 이번에 확인 못 함 → 지난 상태 유지
            if old:
                on[mid] = old
            continue
        is_open = c.get("status") == "OPEN"
        if old and old["s"] != s:       # 못 본 사이 끝나고 새 방송이 켜짐 → 마지막으로 본 시각까지로 적는다
            k, w = week(old["s"])
            for x in w.get(mid, []):
                if x["s"] == old["s"] and not x["e"]:
                    x["e"] = max(live["updated"][:19].replace("T", " "), old["s"])
                    x["approx"] = True
                    dirty.add(k)
        if not s:
            continue
        info = {"s": s, "title": c.get("liveTitle") or "", "cat": c.get("liveCategoryValue") or ""}
        e = None if is_open else c.get("closeDate")
        if is_open:
            on[mid] = info
        elif not e or e < s:
            continue
        k, w = week(s)
        rows = w.setdefault(mid, [])
        x = next((r for r in rows if r["s"] == s), None)
        if x is None:
            rows.append({"s": s, "e": e, "title": info["title"], "cat": info["cat"]})
            rows.sort(key=lambda r: r["s"])
            dirty.add(k)
        elif x["e"] != e:
            x["e"] = e
            x.pop("approx", None)
            dirty.add(k)

    changed = bool(dirty) or {i: v["s"] for i, v in on.items()} != {i: v["s"] for i, v in prev_on.items()}
    last = dt.datetime.fromisoformat(live["updated"]) if live["updated"] else None
    if not changed and last and now - last < dt.timedelta(minutes=HEARTBEAT):
        return False
    for k in dirty:
        write(out / "weeks" / f"{k}.json", weeks[k])
    write(out / "live.json", {"updated": now.isoformat(timespec="seconds"), "on": on})
    return True


def main():
    out = pathlib.Path(sys.argv[1])
    members = json.loads((ROOT / "docs" / "data" / "schedule.json").read_text(encoding="utf-8"))["members"]
    with ThreadPoolExecutor(3) as ex:
        results = list(ex.map(fetch, members))
    bad = [(i, e) for i, c, e in results if not c]
    for i, e in bad:
        print("확인 실패:", i, e)
    if len(bad) == len(members):
        print("전부 실패 — 아무것도 바꾸지 않음")
        return
    print("저장함" if update(out, results, dt.datetime.now(KST)) else "바뀐 것 없음",
          "/ 방송 중:", [i for i, c, _ in results if c and c.get("status") == "OPEN"])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
