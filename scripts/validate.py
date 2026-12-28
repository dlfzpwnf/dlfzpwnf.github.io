"""docs/data/schedule.json 형식 검사. 문제 있으면 종료코드 1.

사용: python -I scripts/validate.py
"""
import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
KINDS = {"live", "guerrilla", "tbd", "off"}
KNOWN = ["nyaru", "chungyesol", "seomong", "rusticana", "fuyuno", "leee", "drom",
         "sohee", "keepie", "eb", "comet", "wizliorkaa", "dorari", "yumeru"]


def main() -> int:
    d = json.loads((ROOT / "docs" / "data" / "schedule.json").read_text(encoding="utf-8"))
    err, warn = [], []
    s = dt.date.fromisoformat(d["week"]["start"])
    e = dt.date.fromisoformat(d["week"]["end"])
    if s.weekday() != 0:
        err.append(f"week.start {s} 가 월요일이 아님")
    if e - s != dt.timedelta(days=6):
        err.append("week.end 가 start+6일이 아님")
    if not re.fullmatch(r"\d{8}", str(d.get("source_upload", ""))):
        err.append("source_upload(YYYYMMDD) 없음")

    ids = [m["id"] for m in d["members"]]
    if ids != KNOWN:
        warn.append(f"멤버 목록/순서가 기본과 다름: {ids}")
    for m in d["members"]:
        for k in ("id", "name", "color", "chzzk", "x", "items"):
            if k not in m:
                err.append(f"{m.get('id')}: {k} 없음")
        if not (ROOT / "docs" / "img" / f"{m['id']}.webp").exists():
            err.append(f"{m['id']}: 초상화 docs/img/{m['id']}.webp 없음")
        days = {i["day"] for i in m["items"]}
        if days != set(range(7)):
            err.append(f"{m['id']}: 빠진 요일 {sorted(set(range(7)) - days)}")
        for i in m["items"]:
            tag = f"{m['id']} day{i.get('day')}"
            if i.get("kind") not in KINDS:
                err.append(f"{tag}: kind 이상 {i.get('kind')}")
            if i.get("kind") == "live" and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", i.get("time", "")):
                err.append(f"{tag}: time 형식 이상 {i.get('time')}")
            if "eta" in i and (i.get("kind") not in ("guerrilla", "tbd")
                               or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", str(i["eta"]))):
                err.append(f"{tag}: eta 는 guerrilla/tbd 에만, HH:MM 형식 ({i['eta']})")
            if i.get("cancelled") and not i.get("note"):
                warn.append(f"{tag}: cancelled 인데 note(무산 이유) 없음")
            if not i.get("title"):
                err.append(f"{tag}: title 비어 있음")
            if i.get("game") and i.get("sub") and i["game"] in i["sub"]:
                warn.append(f"{tag}: sub 안에 게임 이름이 남아 있음 ({i['game']})")
    # 지난 기록 목록 (사이트의 ‹ › 주 이동용)
    arch = ROOT / "docs" / "data" / "archive"
    if not (arch / f"{d['week']['start']}.json").exists():
        err.append(f"archive/{d['week']['start']}.json 없음")
    weeks = sorted(p.stem for p in arch.glob("????-??-??.json"))
    (arch / "index.json").write_text(json.dumps(weeks), encoding="utf-8")
    games = sum(1 for m in d["members"] for i in m["items"] if i.get("game"))
    print(json.dumps({"ok": not err, "errors": err, "warnings": warn,
                      "members": len(ids), "games_marked": games}, ensure_ascii=False, indent=1))
    return 0 if not err else 1


if __name__ == "__main__":
    sys.exit(main())
