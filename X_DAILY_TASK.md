# 매일 X(트위터) 일정 공지 확인 (예약 작업이 따르는 절차)

작업 폴더: `C:\Users\ODQ\Desktop\도마\illusion-schedule`
사이트: https://dlfzpwnf.github.io (`docs/` 폴더가 배포됨)

멤버들이 개인 X 계정에 올리는 일정 변경(휴방, 시간 변경, 요일 교체, 추가 방송, 게릴라 등)을 읽어 시간표에 반영한다.
**읽기만 한다.** 좋아요·팔로우·답글·글쓰기·DM 등 X에서 아무것도 누르거나 쓰지 않는다.

## 1. 브라우저 준비 (Claude in Chrome)
- 도구는 ToolSearch 한 번으로 불러온다:
  `select:mcp__claude-in-chrome__list_connected_browsers,mcp__claude-in-chrome__select_browser,mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__computer,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__browser_batch,mcp__claude-in-chrome__tabs_close_mcp`
- **반드시 "크롬" 브라우저만 쓴다. "웨일"은 절대 쓰지 않는다.**
  - 사용자는 웨일에도 Claude 확장을 켜 두고 쓴다. 웨일은 이름이 "Browser 1/2" 로 나오고, `navigator.userAgent`·`userAgentData.brands` 도 "Google Chrome" 으로 위장한다 → **이름·UA 로는 구분 불가.** (2026-12-17 이 방법으로 웨일을 크롬으로 착각함)
  - 크롬은 평소 꺼져 있다. 그래서 **"크롬을 켜기 전/후 연결 목록 비교"** 로 구분한다:
    1. PowerShell `(Get-Process chrome -ErrorAction SilentlyContinue | Measure-Object).Count` 로 크롬이 이미 떠 있는지 본다.
       - 이미 떠 있으면(사용자가 켜 둔 것) 구분할 수 없으므로 진행하지 말고 "크롬이 이미 켜져 있어 웨일과 구분 불가 — 확인 못 함"으로 보고하고 끝낸다. 크롬을 끄지 않는다.
    2. `list_connected_browsers` 결과의 deviceId 를 전부 적어 둔다 (= 웨일 쪽, 이 deviceId 들은 절대 select 하지 않는다).
    3. PowerShell: `Start-Process "C:\Program Files\Google\Chrome\Application\chrome.exe"` (웨일 실행 파일은 절대 실행하지 않는다) 후 `Start-Sleep -Seconds 10`.
    4. `list_connected_browsers` 다시 확인. **2번 목록에 없던 새 deviceId 가 정확히 하나** 생기면 그게 크롬이다. 없으면 10초 간격으로 최대 6번 반복.
       - 새 deviceId 가 없거나 둘 이상이면 진행하지 말고 "크롬 연결 안 됨/구분 불가 — 확인 못 함"으로 보고하고, 3번에서 켠 크롬을 끈 뒤 끝낸다.
    5. 그 deviceId 를 `select_browser` 로 고른다 (이름은 켤 때마다 바뀌므로 deviceId 로만). `navigate` 의 `newTab: true` 로 첫 프로필 주소를 바로 연다 (`about:blank` 는 열리지 않는다).
  - 사용자에게 묻는 창(AskUserQuestion, switch_browser)은 띄우지 않는다.
- 위에서 연 새 탭 하나만 쓴다. 끝나면 `tabs_close_mcp` 로 닫는다.
- **끝나면 크롬을 끈다** (확인이 실패해 중간에 끝낼 때도, 이번에 직접 켠 경우에만):
  `Get-Process chrome | ? MainWindowHandle -ne 0 | % { $_.CloseMainWindow() | Out-Null }; Start-Sleep 5; Get-Process chrome -ErrorAction SilentlyContinue | Stop-Process -Force`
  웨일(`whale`) 프로세스는 건드리지 않는다.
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

2026-12 부터 X 화면에 `<time>`·`data-testid` 가 없다. 그래서 글 주소(`/user/status/<id>`)의 ID 로 시각을 계산한다 (snowflake: `(id>>22)+1288834974657` ms, UTC).

GRAB (navigate 할 때마다 다시 넣는다):
```js
window.__g={}; window.__grab=()=>{for (const a of document.querySelectorAll('article')) { const l=[...a.querySelectorAll('a[href*="/status/"]')].find(x=>/^\/[^/]+\/status\/\d+$/.test(x.getAttribute('href'))); if(!l) continue; const h=l.getAttribute('href'); const [ ,user,,id]=h.split('/'); const dt=new Date(Number((BigInt(id)>>22n)+1288834974657n)).toISOString(); window.__g[h]={dt,user,txt:a.innerText};}}; window.__list=(c,u)=>{__grab(); const v=Object.values(__g); return v.filter(x=>x.dt>c&&(!u||x.dt<u)).sort((a,b)=>b.dt.localeCompare(a.dt)).map(x=>`${x.dt.slice(5,16)} @${x.user} | ${x.txt.split('\n').slice(3).join(' / ').slice(0,120)}`).join('\n')+`\n#older ${v.filter(x=>x.dt<=c).length} ${v.filter(x=>x.dt<=c).map(x=>x.dt.slice(5,10)).sort().slice(-3)}`}; __grab(); 1
```
LIST: `__list('CUTOFF')`
- 결과가 길면 잘린다(`[TRUNCATED]`). 그럴 땐 `__list('CUTOFF','<마지막으로 본 글 시각>')` 로 나머지를 이어서 받는다.
- `#older` 개수가 고정글(아주 오래된 날짜) 1개뿐이면 범위 끝까지 못 내려간 것 → Page_Down 2번 더.
- `@user` 가 그 멤버 본인 계정인 글만 판단에 쓴다 (리트윗은 원글 작성자가 나오므로 자동으로 걸러짐. 인용글은 본인 글 내용만).
- `dt` 는 UTC → **한국 시간(+9시간)** 으로 바꿔서 "오늘/내일/이번 주 목요일" 같은 말이 어느 날짜인지 정한다.

## 4. 판단과 반영
일정과 관계된 글만 고른다. 잡담·게임 감상·방송 시작 알림(링크만)은 무시하되, 방송 시작 알림은 "실제로 방송했는지" 확인용으로 쓸 수 있다.

**확실한 것만 반영** (날짜·시간·내용이 글에서 분명할 때):
- 해당 날짜가 속한 주의 파일을 고친다:
  - 이번 주(`docs/data/schedule.json` 의 week 안) → `docs/data/schedule.json` 과 `docs/data/archive/<week.start>.json` **둘 다** 똑같이.
  - 지난 주 → `docs/data/archive/<그 주 월요일>.json` 만. (지난 일이어도 기록용으로 반영한다.)
  - 아직 시간표가 없는 다음 주 → `work/x_pending.md` 에 "날짜, 멤버, 내용, 글 시각"을 적어 둔다 (월요일 주간 작업이 반영).
- 고치는 방법 (EXTRACT_RULES.md 의 필드 규칙을 따른다):
  - 시간 변경(새 시각을 분명히 밝힘, 예: "1시간 늦게 킬게요", "8시로 변경") → `time` 을 새 시각으로 수정, note 에 원래 시각 (예: "X 공지: 7시 → 8시로 늦춤"). 요일 교체 → `day` 수정. 추가 방송 → 새 item (`kind: "live"`, 게임이면 `game`, 합방이면 `sub: "w. …"`).
  - **미리 공지한 휴방**(시간표 나오기 전·전날 등, 원래 방송이 아예 계획에서 빠짐) → `kind: "off"`, `title: "휴방"`.
  - **당일 무산·취소**(합방 무산, 갑자기 못 함 등 "방송할 예정이었는데 안 함") → item 을 지우거나 off 로 바꾸지 말고 **원래 내용 그대로 두고 `"cancelled": true`** 를 단다. 사이트에서 시간·제목에 취소선이 그어지고 막대가 흐려진다. note 에 이유 (예: "X 공지: 합방 무산으로 방송 없음"). 게릴라/미정 pill 도 같음.
  - **지각·늦은 시작**(새 시각을 밝히지 않음: "조금 늦어요", "늦잠 잤어요 빨리 킬게요") → `time` 은 그대로 두고 note 에만 적는다 (예: "X 공지: 조금 늦어짐 → 18시쯤 시작"). 실제 시작 시각은 같은 멤버의 방송 시작 알림 글(치지직 링크) 시각으로 확인해 "~쯤 시작" 으로 쓴다. 10분 이내 차이는 적지 않는다.
  - **게릴라/시간 미정 방송의 예상 시각**: 원래 `guerrilla`·`tbd` 인 칸에 대해 "9시쯤 켤게요"처럼 시각을 알 수 있는 글이 나오면 `kind` 는 그대로 두고 `eta: "21:00"` 을 단다 (note 도 평소처럼). "저녁에", "이따가"처럼 시각을 정할 수 없으면 `eta` 는 쓰지 않고 note 만 적는다. 나중 글에서 시각이 바뀌면 `eta` 를 고친다.
  - 실제 방송 시작·종료 시각은 `live` 브랜치에 자동으로 기록되므로(`scripts/live_poll.py`) 여기서 손대지 않는다.
  - 일찍 시작·합방 상대 등 시청자에게 도움 될 작은 사실도 분명하면 note 로 덧붙여도 된다 (시간표 칸 자체는 바꾸지 않음).
  - note 는 마우스를 올리거나(모바일은 탭) 펼친 "상세 보기"에 `※ …` 로 보인다. 짧게 쓴다.
  - 바꾼 item 에는 항상 `note: "X 공지: <짧은 요약>"` 을 단다.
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
