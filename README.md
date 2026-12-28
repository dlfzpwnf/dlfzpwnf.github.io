# 일루전 라이브 주간 스케줄 (비공식)

https://dlfzpwnf.github.io

일루전 라이브 공식 홈페이지에 매주 올라오는 라이버 스케줄 이미지를 한 장의 주간 표로 모아 보여주는 비공식 팬메이드 페이지입니다.
스케줄과 이미지의 출처는 [일루전 라이브 공식 홈페이지](https://www.illusionlive.com/schedule)입니다.

- `docs/` — 사이트 (GitHub Pages)
- `docs/data/schedule.json` — 이번 주 데이터, `docs/data/archive/` — 지난 주들
- `scripts/` — 이미지 수집, 데이터 검사
- `WEEKLY_TASK.md`, `EXTRACT_RULES.md` — 매주 갱신 절차와 추출 규칙

## 방송 중 표시·실제 방송 길이
- 지금 상태: `vercel/api/live.js` (Vercel 프로젝트 `illusion-schedule-live`, https://illusion-schedule-live.vercel.app/api/live). 사이트가 물어볼 때 치지직에 확인하고 1분 동안 같은 답을 쓴다. 저장소와 자동 연결돼 있지 않으므로 고치면 Vercel에 다시 배포해야 한다.
- 지난 기록: `.github/workflows/live.yml` + `scripts/live_poll.py` 가 `live` 브랜치에 저장. 위 창구가 안 되면 사이트는 여기 기록으로 표시한다.
