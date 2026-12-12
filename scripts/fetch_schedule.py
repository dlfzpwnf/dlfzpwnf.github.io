"""공식 스케줄 페이지에서 이번 주 스케줄 이미지(원본)를 내려받는다.

사용: python -I scripts/fetch_schedule.py
결과: work/<업로드날짜>/01.png ... 와 manifest.json, 그리고 표준출력에 요약(JSON)
- new_week: docs/data/schedule.json 의 source_upload 와 업로드 날짜가 다르면 true
"""
import json
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = "https://www.illusionlive.com/schedule"
UA = {"User-Agent": "Mozilla/5.0 (schedule-viewer)"}


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def main() -> int:
    html = get(PAGE).decode("utf-8", "replace")
    # 갤러리 항목의 data-src = 원본(1920x1080) 이미지, 페이지 순서 그대로
    urls = re.findall(r'id="gal_item_\d+"\s+data-src="([^"]+)"', html)
    if not urls:
        print(json.dumps({"ok": False, "error": "갤러리 이미지를 찾지 못함 (페이지 구조 변경?)"}, ensure_ascii=False))
        return 1
    dates = sorted({m.group(1) for u in urls if (m := re.search(r"/(\d{8})/", u))})
    upload = dates[-1] if dates else "unknown"
    out = ROOT / "work" / upload
    out.mkdir(parents=True, exist_ok=True)
    files = []
    for i, u in enumerate(urls, 1):
        p = out / f"{i:02d}.png"
        if not p.exists():
            p.write_bytes(get(u))
        files.append(str(p))

    cur = ROOT / "docs" / "data" / "schedule.json"
    prev = json.loads(cur.read_text(encoding="utf-8")).get("source_upload") if cur.exists() else None
    summary = {
        "ok": True,
        "upload_date": upload,
        "all_upload_dates": dates,
        "count": len(files),
        "previous_upload": prev,
        "new_week": upload != prev,
        "images": files,
        "urls": urls,
    }
    (out / "manifest.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
