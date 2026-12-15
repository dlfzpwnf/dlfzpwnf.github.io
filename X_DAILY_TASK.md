# 매일 X(트위터) 일정 공지 확인 (예약 작업이 따르는 절차)

작업 폴더: `C:\Users\ODQ\Desktop\도마\illusion-schedule`
사이트: https://dlfzpwnf.github.io (`docs/` 폴더가 배포됨)

멤버들이 개인 X 계정에 올리는 일정 변경(휴방, 시간 변경, 요일 교체, 추가 방송, 게릴라 등)을 읽어 시간표에 반영한다.
**읽기만 한다.** 좋아요·팔로우·답글·글쓰기·DM 등 X에서 아무것도 누르거나 쓰지 않는다.

## 1. 브라우저 준비 (Claude in Chrome)
- 도구는 ToolSearch 한 번으로 불러온다:
  `select:mcp__claude-in-chrome__list_connected_browsers,mcp__claude-in-chrome__select_browser,mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__computer,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__browser_batch,mcp__claude-in-chrome__tabs_close_mcp`
- **반드시 "크롬" 브라우저만 쓴다. "웨일"은 절대 쓰지 않는다.**
  - `list_connected_browsers` 에서 deviceId `8e65e243-6930-42a5-ac01-dcbf6044ec67` 이 있으면 `select_browser` 로 그것을 고른다.
  - 없거나 이름이 "웨일"이면 진행하지 말고 "크롬 연결 안 됨 — 확인 못 함"으로 보고하고 끝낸다. 사용자에게 묻는 창(AskUserQuestion, switch_browser)은 띄우지 않는다.
- `navigate` 의 `newTab: true` 로 새 탭을 하나 열어 그 탭만 쓴다. 끝나면 `tabs_close_mcp` 로 닫는다.
- 첫 프로필에서 로그인 화면이 나오면 진행하지 말고 "X 로그인 풀림"으로 보고하고 끝낸다. 비밀번호는 절대 입력하지 않는다.

## 2. 읽을 범위
- `work/x_last_check.txt` 에 지난 확인 시각(ISO, UTC)이 있다. 없으면 지금부터 48시간 전.
- 그 시각 **2시간 전**부터의 글만 본다 (겹치게 읽어 빠뜨림 방지).
- 멤버와 X 주소는 `docs/data/schedule.json` 의 members[].x (14명).

## 3. 프로필마다 (사람 속도로)
멤버 한 명마다 browser_batch 하나로:
1. `navigate` 로 프로필 주소 열기 → `computer wait 3`
2. `javascript_tool` 로 화면의 글 모으기 (아래 GRAB)
3. `computer key Page_Down` (repeat 2) → `computer wait 2`
4. 다시 GRAB 후 목록 반환 (아래 LIST, CUTOFF 를 2번에서 정한 시각으로 바꿔 넣기)
- 범위 안 글이 화면 끝까지 꽉 차 있으면(더 오래된 글이 하나도 안 보이면) Page_Down 2번을 한 번 더 하고 다시 LIST. 프로필당 최대 3번.
- 멤버 사이 쉬는 시간은 위 wait 로 충분. 14명 전체를 한 번만 돈다.

GRAB:
```js
window.__g={}; window.__grab=()=>{for (const a of document.querySelectorAll('article')) { const t=a.querySelector('time'); const id=t?.closest('a')?.getAttribute('href')||Math.random(); window.__g[id]={dt:t?.getAttribute('datetime'),user:a.querySelector('[data-testid=User-Name]')?.innerText.split('\n')[1]||'',soc:a.querySelector('[data-testid=socialContext]')?.innerText||'',txt:(a.querySelector('[data-testid=tweetText]')?.innerText||'').slice(0,300)};}}; __grab(); 1
```
LIST:
```js
__grab(); Object.values(__g).filter(x=>!x.dt||x.dt>'CUTOFF').sort((a,b)=>(b.dt||'').localeCompare(a.dt||'')).map(x=>`${x.dt} ${x.user} ${x.soc} | ${x.txt.replace(/\n+/g,' / ')}`).join('\n')
```
- `user` 가 그 멤버 본인 계정인 글만 판단에 쓴다 (리트윗·남의 글은 무시. 본인이 인용한 글은 본인 글 내용만).
- `dt` 는 UTC → **한국 시간(+9시간)** 으로 바꿔서 "오늘/내일/이번 주 목요일" 같은 말이 어느 날짜인지 정한다.

## 4. 판단과 반영
일정과 관계된 글만 고른다. 잡담·게임 감상·방송 시작 알림(링크만)은 무시하되, 방송 시작 알림은 "실제로 방송했는지" 확인용으로 쓸 수 있다.

**확실한 것만 반영** (날짜·시간·내용이 글에서 분명할 때):
- 해당 날짜가 속한 주의 파일을 고친다:
  - 이번 주(`docs/data/schedule.json` 의 week 안) → `docs/data/schedule.json` 과 `docs/data/archive/<week.start>.json` **둘 다** 똑같이.
  - 지난 주 → `docs/data/archive/<그 주 월요일>.json` 만. (지난 일이어도 기록용으로 반영한다.)
  - 아직 시간표가 없는 다음 주 → `work/x_pending.md` 에 "날짜, 멤버, 내용, 글 시각"을 적어 둔다 (월요일 주간 작업이 반영).
- 고치는 방법 (EXTRACT_RULES.md 의 필드 규칙을 따른다):
  - 시간 변경 → `time` 수정. 요일 교체 → `day` 수정. 휴방 → `kind: "off"`, `title: "휴방"`. 추가 방송 → 새 item (`kind: "live"`, 게임이면 `game`, 합방이면 `sub: "w. …"`).
  - 바꾼 item 에는 항상 `note: "X 공지: <짧은 요약>"` 을 단다 (예: "X 공지: 9시 → 10시로 변경").
  - 이미 같은 내용이면 건드리지 않는다.
- JSON 은 `json.dumps(d, ensure_ascii=False, indent=1) + "\n"` 형식, LF 줄바꿈으로 저장 (python -I 사용).

**애매한 것은 반영하지 않는다** (예: "수–토 휴가"인데 시간표엔 토요일 게릴라, "이번 주 휴방"인데 방송한 날이 있음): 보고에 "확인 필요"로 원문 요약과 함께 적는다.

## 5. 검사·배포
- 바꾼 게 있으면:
```
python -I scripts/validate.py
```
  ok 일 때만
```
git add docs/data
git commit -m "schedule: X 공지 반영 <오늘 날짜>"
git push
```
  다른 파일·브랜치는 건드리지 않는다. force push 금지.
- 바꾼 게 없으면 커밋하지 않는다.
- 마지막에 `work/x_last_check.txt` 에 이번 확인 시작 시각(UTC ISO)을 저장한다 (확인이 끝까지 됐을 때만).

## 6. 보고 (한국어, 짧게)
- 반영한 변경: 멤버 / 날짜 / 바뀐 내용 (없으면 "변경 없음")
- 확인 필요: 애매했던 글 요약
- 다음 주로 미뤄 둔 것 (x_pending.md)
- 문제: 크롬 연결 안 됨 / 로그인 풀림 / 읽기 실패한 멤버
