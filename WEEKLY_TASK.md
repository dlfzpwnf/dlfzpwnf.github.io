# 매주 스케줄 갱신 작업 (예약 작업이 따르는 절차)

작업 폴더: `C:\Users\ODQ\Desktop\도마\illusion-schedule`
사이트: https://dlfzpwnf.github.io (저장소 dlfzpwnf/dlfzpwnf.github.io, `docs/` 폴더가 배포됨)

## 1. 새 스케줄 확인
```
python -I scripts/fetch_schedule.py
```
- `new_week` 가 false 이면 → 아직 새 스케줄이 안 올라온 것. **아무것도 바꾸지 말고** "새 스케줄 없음 (업로드 날짜 …)" 라고만 보고하고 끝낸다.
- `count` 가 14가 아니면 멤버 변동 가능성 → 5번 참고.

## 2. 이미지 읽기
`images` 의 PNG를 하나씩 전부 직접 본다 (Read). 각 이미지에서:
- 왼쪽 위 필기체 이름으로 멤버 확인 (Nyaru, Cheong Yesol, Seomong, Rusticana, Fuyuno, Leee, D-Rom, Sohee, Kumori Keepie, EB, Comet, Wizliorkaa, Dorari, Yumeru)
- 오른쪽 위 날짜 범위 → week.start / week.end (월~일)
- 요일별 칸을 MON부터 SUN까지 빠짐없이

## 3. schedule.json 작성
`EXTRACT_RULES.md` 의 규칙을 **그대로** 따른다. 특히 **게임 이름 확인 절차**(고유명사 전부 뽑기 → 알려진 게임 목록 → 웹 검색 → 목록 갱신)를 빼먹지 않는다.

- 기존 `docs/data/schedule.json` 에서 멤버 정보(id, name, color, chzzk, x)는 그대로 두고 `items` 만 새로 채운다.
- `week`, `source_upload`(= fetch 결과의 upload_date), `updated`(지금 시각, +09:00) 갱신.
- 같은 내용을 `docs/data/archive/<week.start>.json` 에도 저장. (지난 기록 보기용. 예전 주 파일은 지우거나 고치지 않는다. `archive/index.json` 은 validate.py 가 자동으로 만든다.)
- 애매한 글자는 이미지를 확대해서 다시 확인한다. 추측으로 채우지 않는다.
- `work/x_pending.md` 가 있으면 (매일 X 확인 작업이 미뤄 둔 다음 주 변경): 이번 주에 해당하는 항목을 `note: "X 공지: …"` 와 함께 반영하고, 반영한 줄은 파일에서 지운다. (X_DAILY_TASK.md 4번 규칙과 같게)

## 4. 검사 후 배포
```
python -I scripts/validate.py
```
- errors 가 있으면 고치고 다시 검사. 고칠 수 없으면 커밋하지 말고 보고.
- 통과하면:
```
git add docs EXTRACT_RULES.md
git commit -m "schedule: <week.start> ~ <week.end>"
git push
```

## 5. 멤버 변동이 있을 때
- 이미지 수가 바뀌었거나 모르는 이름이 나오면: https://www.illusionlive.com/talent_gallery 에서 해당 멤버의 초상화와 치지직 / X 링크를 찾는다. 치지직 링크는 `https://chzzk.naver.com/live/<채널ID>` 형식으로 넣는다.
- 새 멤버: 초상화를 256x256 정사각 webp로 잘라 `docs/img/<id>.webp` 에 저장, members 에 추가 (색은 스케줄 이미지의 대표색).
- 빠진 멤버: members 에서 제거.
- `scripts/validate.py` 의 KNOWN 목록과 `EXTRACT_RULES.md` 멤버 목록도 같이 고친다.
- 보고에 변동 내용을 꼭 적는다.

## 6. 보고 (마지막에 짧게)
- 반영한 주 (예: 12.14 ~ 12.20), 커밋 여부
- game 표시 개수, "게임인지 모름" 낱말 목록
- 읽기 애매했던 칸, 멤버 변동
