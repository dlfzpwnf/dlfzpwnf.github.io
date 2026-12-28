# 일루전 라이브 주간 스케줄 (비공식)

https://dlfzpwnf.github.io

일루전 라이브 공식 홈페이지에 매주 올라오는 라이버 스케줄 이미지를 한 장의 주간 표로 모아 보여주는 비공식 팬메이드 페이지입니다.
스케줄과 이미지의 출처는 [일루전 라이브 공식 홈페이지](https://www.illusionlive.com/schedule)입니다.

- `docs/` — 사이트 (GitHub Pages)
- `docs/data/schedule.json` — 이번 주 데이터, `docs/data/archive/` — 지난 주들
- `scripts/` — 이미지 수집, 데이터 검사
- `WEEKLY_TASK.md`, `EXTRACT_RULES.md` — 매주 갱신 절차와 추출 규칙

## 방송 중 표시·실제 방송 길이
Vercel 프로젝트 `illusion-schedule-live` (소스 `vercel/`) 가 맡는다. 시간표 자체와는 별개라 멈춰도 시간표는 그대로 나온다.
- `/api/live`: 지금 방송 중인 멤버 + 멤버별 마지막 방송 + 이번 주·지난주 실제 방송 기록. 1분 동안 같은 답을 쓴다. 부를 때마다 바뀐 게 있으면 기록을 저장한다.
- `/api/week?start=<월요일>`: 지난 주의 실제 방송 기록.
- 아무도 안 볼 때를 위해 평균 30분 간격 예약(`vercel.json` crons 48개, 하나당 하루 한 번. 무료 요금제는 그 시간대 안 아무 때나 돈다)이 `/api/live` 를 부른다.
- 저장 위치: Vercel Blob 비공개 저장소 `illusion-schedule-live` 의 `weeks/<월요일>.json`. 무료 한도(월 저장 2,000·읽기 10,000)를 넘으면 30일 막힌다.
- 이 저장소와 자동 연결돼 있지 않으므로 `vercel/` 을 고치면 Vercel 에 다시 배포해야 한다.
