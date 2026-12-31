# 일루전 라이브 주간 스케줄 (비공식)

https://dlfzpwnf.github.io

일루전 라이브 공식 홈페이지에 매주 올라오는 라이버 스케줄 이미지를 한 장의 주간 표로 모아 보여주는 비공식 팬메이드 페이지입니다.
스케줄과 이미지의 출처는 [일루전 라이브 공식 홈페이지](https://www.illusionlive.com/schedule)입니다.

- `docs/` — 사이트 (GitHub Pages)
- `docs/data/schedule.json` — 이번 주 데이터, `docs/data/archive/` — 지난 주들
- `scripts/` — 이미지 수집, 데이터 검사
- `WEEKLY_TASK.md`, `EXTRACT_RULES.md` — 매주 갱신 절차와 추출 규칙

## 방송 중 표시·실제 방송 길이
구글 클라우드 프로젝트 `ownwan-gemini` 의 Cloud Run 서비스 `illusion-schedule-live` (소스 `gcloud/`, 서울 asia-northeast3) 가 맡는다. **반드시 서울에 둔다**: 미국 서버에서는 한국에서만 볼 수 있는 방송(`krOnlyViewing`)을 치지직이 500 으로 거절해 기록이 빠진다. 1분 예약(Cloud Scheduler)과 저장소는 us-central1. 시간표 자체와는 별개라 멈춰도 시간표는 그대로 나온다.
- Cloud Scheduler `illusion-schedule-tick` 이 1분마다 `/tick` 을 불러 치지직에 14명 상태를 묻고, 바뀐 게 있으면 저장한다.
- `/live`: 방송 중인 멤버 + 마지막 방송 + 이번 주·지난주 실제 기록. `/week?start=<월요일>`: 지난 주 기록.
- 저장 위치: 비공개 버킷 `illusion-schedule-live-records` 의 `weeks/<월요일>.json`. 덮어쓴 옛 버전은 30일 보관.
- 기록은 2027-01-01 0시(한국)부터. 그때 이미 켜져 있던 방송은 시작 시각까지 포함한다 (`recorder.js` 의 `START`).
- 1분 실행이 20분 넘게 끊기거나 저장이 안 되면 사이트 위쪽에 "방송 기록 멈춤"이 뜬다. 원인은 Cloud Run 로그에서 `severity=ERROR` 로 찾는다.
- 고친 뒤에는 `node gcloud/test/sim.js` (가상 실험) 를 통과시키고 `gcloud run deploy illusion-schedule-live --source gcloud --region asia-northeast3 --project ownwan-gemini` 로 다시 올린다. 저장소 푸시만으로는 반영되지 않는다.
- 이 PC 의 gcloud: `C:\Users\ODQ\google-cloud-sdk\lib\gcloud.py` 를 Python 3.13 으로 실행, 로그인 정보는 `CLOUDSDK_CONFIG=C:\Users\ODQ\.gcloud-illusion`.

