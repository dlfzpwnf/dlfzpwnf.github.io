(() => {
  "use strict";

  const FADE_HOURS = 3;              // 시작 후 그라데이션이 사라지기까지 시간
  const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
  const KIND_LABEL = { guerrilla: "게릴라", tbd: "시간 미정" };

  const $ = (sel) => document.querySelector(sel);
  const board = $("#board");

  const toH = (hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    return h + m / 60;
  };
  // 제목+게임을 한 줄로 이어 9글자 넘으면 "…"로 줄인다 (마우스 올리면 전체). 게임 이름은 흰색 굵게
  const MAX_CHARS = 9;
  function titleHTML(it, clipped) {
    const t = it.title, g = it.game;
    // 글자 단위로 [문자, 게임여부] 배열을 만든다
    let chars;
    if (!g) chars = Array.from(t).map((c) => [c, false]);
    else if (t.includes(g)) {
      const gs = Array.from(t.slice(0, t.indexOf(g))).length, ge = gs + Array.from(g).length;
      chars = Array.from(t).map((c, i) => [c, i >= gs && i < ge]);
    } else chars = [...Array.from(t).map((c) => [c, false]), [" ", false], ...Array.from(g).map((c) => [c, true])];
    let tail = "";
    if (clipped && chars.length > MAX_CHARS) {
      chars = chars.slice(0, MAX_CHARS);
      while (chars.length && chars[chars.length - 1][0] === " ") chars.pop();
      tail = "…";
    }
    let html = "", run = "", runG = null;
    const flush = () => { if (run) html += runG ? `<b class="g">${esc(run)}</b>` : esc(run); run = ""; };
    for (const [c, isG] of chars) { if (isG !== runG) { flush(); runG = isG; } run += c; }
    flush();
    return html + tail;
  }
  const fmtH = (h) => String(Math.floor(h) % 24).padStart(2, "0");
  // 12시간제(오전/오후) 표기
  let h12 = localStorage.getItem("h12") === "1";
  const ampm = (h) => (h % 24 < 12 ? "오전" : "오후");
  const h12n = (h) => (h % 12 || 12);
  const fmtTime = (hhmm) => {
    if (!h12) return hhmm;
    const [h, m] = hhmm.split(":").map(Number);
    return `${ampm(h)} ${h12n(h)}${m ? ":" + String(m).padStart(2, "0") : "시"}`;
  };
  const fmtTick = (t, prev) => {
    if (!h12) return fmtH(t);
    const n = h12n(Math.floor(t) % 24);
    return prev === undefined || ampm(prev) !== ampm(t) ? `<small>${ampm(t)}</small>${n}` : String(n);
  };

  // 한국 시간 기준 현재 시각
  function nowKST() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(new Date());
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
    const hour = Number(p.hour) % 24;
    return { date: `${p.year}-${p.month}-${p.day}`, h: hour + Number(p.minute) / 60, hm: `${String(hour).padStart(2, "0")}:${p.minute}` };
  }

  function addDays(iso, n) {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  const md = (iso) => `${Number(iso.slice(5, 7))}.${Number(iso.slice(8, 10))}`;

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // 표시할 시간 범위: 하루 전체. 자정을 넘긴 방송은 다음 날 칸으로 이어진다
  const DAY_WINDOW = [0, 24];

  let data, win, dates, todayIdx = -1, sorting = false;

  // 사용자가 정한 멤버 순서 (브라우저에 저장). 목록에 없는 멤버는 원래 순서대로 뒤에
  const getOrder = () => { try { return JSON.parse(localStorage.getItem("order")) || []; } catch { return []; } };
  function ordered() {
    const o = getOrder();
    const rank = (id) => { const i = o.indexOf(id); return i < 0 ? 1e4 : i; };
    return data.members.map((m, i) => [m, i]).sort((a, b) => rank(a[0].id) - rank(b[0].id) || a[1] - b[1]).map((x) => x[0]);
  }

  function render() {
    const [lo, hi] = win;
    const span = hi - lo;
    const pct = (h) => ((h - lo) / span) * 100;
    const tickStep = span > 16 ? 3 : 2;
    const ticks = [];
    for (let h = Math.ceil(lo / tickStep) * tickStep; h < hi; h += tickStep) if (h > lo) ticks.push(h);

    board.innerHTML = "";

    // 헤더 행
    board.append(el("div", "hcell corner", `<button type="button" class="sort-btn" aria-pressed="${sorting}">${sorting ? "완료" : "⇅ 순서"}</button>`));
    dates.forEach((iso, d) => {
      const h = el("div", "hcell" + (d % 2 ? " alt" : "") + (d === todayIdx ? " today" : ""));
      h.dataset.day = d;
      h.innerHTML = `<span class="hday">${DAYS[d]}</span><span class="hdate">${md(iso)}</span>
        <div class="ticks">${ticks.map((t, i) => `<span style="left:${pct(t)}%">${fmtTick(t, ticks[i - 1])}</span>`).join("")}</div>`;
      board.append(h);
    });
    board.append(el("div", "hcell tail"));   // 휴대폰: 일요일 오른쪽 여유 칸

    const gridLines = ticks.map((t) => `<i style="left:${pct(t)}%"></i>`).join("");

    ordered().forEach((m, r) => {
      const who = el("div", "who");
      who.style.order = r + 1;
      who.style.setProperty("--c", m.color);
      who.dataset.id = m.id;
      who.tabIndex = 0;
      who.setAttribute("role", "button");
      who.setAttribute("aria-label", `${m.name} 스케줄만 보기`);
      who.innerHTML = `
        <div class="ava">
          <img src="img/${m.id}.webp" alt="" loading="lazy">
          <a class="go" href="${esc(m.x)}" target="_blank" rel="noopener" aria-label="${esc(m.name)} X(트위터) 바로가기">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.2h1.7L7.4 4.73H5.58l11.09 14.47Z"/></svg>X
          </a>
          <a class="onair" href="${esc(m.chzzk)}" target="_blank" rel="noopener" aria-label="${esc(m.name)} 방송 중, 방송국으로" hidden>LIVE</a>
        </div>
        <div class="name">${esc(m.name)}</div>`;
      board.append(who);

      for (let d = 0; d < 7; d++) {
        const cell = el("div", "cell" + (d % 2 ? " alt" : "") + (d === todayIdx ? " today" : ""));
        cell.style.order = r + 1;
        cell.style.setProperty("--c", m.color);
        cell.dataset.id = m.id;
        cell.dataset.day = d;
        cell.append(el("div", "grid-lines", gridLines));

        const items = m.items.filter((i) => i.day === d);
        const lives = items.filter((i) => i.kind === "live").sort((a, b) => toH(a.time) - toH(b.time));
        const pills = items.filter((i) => i.kind === "guerrilla" || i.kind === "tbd");
        const offs = items.filter((i) => i.kind === "off");

        // 가까운 시간대 방송이 겹치면 위/아래 2줄로
        const crowded = lives.some((x, k) => k > 0 && toH(x.time) - toH(lives[k - 1].time) < FADE_HOURS);

        lives.forEach((it, k) => {
          const s = toH(it.time);
          const next = lives[k + 1] ? toH(lives[k + 1].time) : hi;
          const lane = crowded ? (k % 2 ? " lane-b" : " lane-a") : "";
          const cx = it.cancelled ? " cancelled" : "";   // X 공지로 무산된 방송: 취소선
          const bar = el("div", "bar" + lane + cx);
          bar.style.left = pct(s) + "%";
          bar.style.width = (FADE_HOURS / span) * 100 + "%";
          cell.append(bar);

          // 다음 방송 전까지만 보이고, 그날 마지막 방송은 날짜 경계를 넘어가도 그대로 오른쪽에 적는다
          const lab = el("a", "label" + lane + cx);
          lab.href = m.chzzk; lab.target = "_blank"; lab.rel = "noopener";
          lab.style.left = pct(s) + "%";
          lab.dataset.h = s;
          // 다음 날 첫 방송 글자와 겹치지 않을 만큼만 넘어간다
          const tomorrow = m.items.filter((i) => i.day === d + 1 && i.kind === "live").map((i) => toH(i.time));
          const room = lives[k + 1] && !crowded
            ? next - s
            : tomorrow.length ? (hi - s) + (Math.min(...tomorrow) - lo)
            : (hi - s) + span * 0.45;               // 다음 날이 휴방/게릴라면 그 칸의 절반 앞까지만
          lab.style.maxWidth = `calc(${(room / span) * 100}% - 2px)`;
          const shortHTML = titleHTML(it, true), longHTML = titleHTML(it, false);
          lab.innerHTML = `<span class="t">${esc(fmtTime(it.time))}</span><span class="s"><span class="nm">${
            shortHTML !== longHTML ? `<span class="cut">${shortHTML}</span><span class="long">${longHTML}</span>` : longHTML}</span>${
            it.sub || it.note ? `<span class="full">${it.sub ? " · " + esc(it.sub) : ""}${it.note ? " ※ " + esc(it.note) : ""}</span>` : ""}<span class="full real"></span></span>`;
          cell.append(lab);
        });

        pills.forEach((it) => {
          const p = el("a", "pill" + (it.cancelled ? " cancelled" : ""), `<b>${KIND_LABEL[it.kind]}</b><span>${it.title === "게릴라" ? "" : titleHTML(it, false)}${it.sub ? " · " + esc(it.sub) : ""}${it.note ? " ※ " + esc(it.note) : ""}</span>`);
          p.href = m.chzzk; p.target = "_blank"; p.rel = "noopener";
          cell.append(p);
          // X 공지로 알려진 예상 시작 시각: 알약 위에, 그 시각 자리에 (꼬리표 안의 같은 비율 지점이 시각을 가리킨다)
          if (it.eta && !it.cancelled) {
            const at = pct(toH(it.eta)), txt = `예상 ${esc(fmtTime(it.eta))}쯤`;
            const tag = el("div", "eta", `${txt}<i style="left:${at}%"></i>`);
            tag.style.left = at + "%";
            tag.style.transform = `translateX(${-at}%)`;
            cell.append(tag);
            p.querySelector("b").insertAdjacentHTML("afterend", `<em class="eta-in">${txt}</em>`);   // 줄이 낮을 때
          }
        });

        if (!lives.length && !pills.length && offs.length) {
          const o = el("div", "off", `<span>${esc(offs[0].title)}</span>`);
          o.tabIndex = 0;
          cell.append(o);
        }
        board.append(cell);
      }
      const tail = el("div", "cell tail" + (7 % 2 ? " alt" : ""));
      tail.style.order = r + 1;
      tail.style.setProperty("--c", m.color);
      tail.dataset.id = m.id;
      board.append(tail);
    });

    board.classList.toggle("sorting", sorting);
    drawNow();
    applyFocus();
    requestAnimationFrame(makeRoomForSpill);
  }

  // 전날 방송 글자가 넘어온 휴방 칸은, 휴방 문구를 그 글자 뒤로 밀어 겹치지 않게
  function makeRoomForSpill() {
    board.querySelectorAll(".off, .pill").forEach((o) => {
      const cell = o.parentElement;
      const prev = cell.previousElementSibling;
      if (!prev || !prev.classList.contains("cell")) return;
      const cellLeft = cell.getBoundingClientRect().left;
      let spill = 0;
      prev.querySelectorAll(".label").forEach((l) => { spill = Math.max(spill, l.getBoundingClientRect().right - cellLeft); });
      o.style.left = spill > 0 ? spill + 8 + "px" : "";
    });
  }
  addEventListener("resize", () => requestAnimationFrame(makeRoomForSpill));

  // ---- 펼친 방송명이 화면 오른쪽 밖으로 나가면 왼쪽으로 당겨서 다 보이게 ----
  function fitOpen(a) {
    a.style.transform = "";
    const wrap = board.parentElement;
    const wr = wrap.getBoundingClientRect();
    const nameW = board.querySelector(".hcell.corner")?.offsetWidth || 0;
    const rightEdge = Math.min(wr.left + wrap.clientLeft + wrap.clientWidth, innerWidth) - 6;
    const leftEdge = wr.left + nameW + 4;
    const r = a.getBoundingClientRect();
    const over = r.right - rightEdge;
    if (over > 0) a.style.transform = `translateX(${-Math.max(0, Math.min(over, r.left - leftEdge))}px)`;
  }
  // PC: 마우스 올릴 때
  board.addEventListener("mouseover", (e) => {
    if (document.documentElement.classList.contains("touch")) return;
    const a = e.target.closest("a.label, a.pill");
    if (a && !a.contains(e.relatedTarget)) fitOpen(a);
  });
  board.addEventListener("mouseout", (e) => {
    const a = e.target.closest("a.label, a.pill");
    if (a && !a.contains(e.relatedTarget) && !a.classList.contains("open")) a.style.transform = "";
  });
  // 모바일: 첫 탭은 방송명 펼치기, 펼쳐진 걸 한 번 더 누르면 방송국으로.
  // 펼친 글이 화면 오른쪽 밖으로 나가면, 시작 위치는 그대로 두고 표를 그만큼만 오른쪽으로 밀어 보여준다.
  // 걸친 상태에서: 빈 곳 탭 → 접고 원래 요일로 / 오른쪽으로 밀기 → 다음 요일 / 왼쪽으로 밀기 → 원래 요일.
  const touch = matchMedia("(hover: none)");
  const syncTouch = () => document.documentElement.classList.toggle("touch", touch.matches);
  syncTouch();
  touch.addEventListener?.("change", syncTouch);
  let openDay = null;      // 펼친 방송이 있는 요일 (펼쳐져 있는 동안만)
  let pinDay = null;       // 요일 바에 표시할 요일 (펼침·자동 이동 중엔 고정)
  let autoTo = null, autoTimer = 0;
  function autoScroll(left, day) {
    autoTo = Math.max(0, Math.min(left, wrapEl.scrollWidth - wrapEl.clientWidth));
    pinDay = day;
    wrapEl.style.scrollSnapType = "none";
    wrapEl.scrollTo({ left: autoTo, behavior: "smooth" });
    clearTimeout(autoTimer);
    autoTimer = setTimeout(finishAuto, 1200);     // 중간에 끊겨도 정확한 자리에 맞춘다
    markDay();
  }
  function finishAuto() {
    clearTimeout(autoTimer);
    if (autoTo === null) return;
    const target = autoTo;
    autoTo = null;
    const settle = () => { if (Math.abs(wrapEl.scrollLeft - target) > 1) wrapEl.scrollTo({ left: target, behavior: "instant" }); };
    settle();
    setTimeout(() => {                            // 남은 관성/애니메이션이 있으면 한 번 더 정확히 맞춘다
      settle();
      if (openDay === null) { wrapEl.style.scrollSnapType = ""; pinDay = null; }
      markDay();
    }, 120);
  }
  function collapse() {
    board.querySelectorAll("a.open").forEach((a) => {
      a.classList.remove("open", "wrapped");
      a.style.transform = "";
      a.style.removeProperty("max-width");
      a.blur();
    });
  }
  // 접기. goDay 가 있으면 그 요일 화면으로 돌아간다
  function closeOpen(goDay = openDay) {
    collapse();
    const shifted = wrapEl.style.scrollSnapType === "none";
    openDay = null;
    if (mobile.matches && goDay !== null && (shifted || shownDay() !== goDay)) autoScroll(goDay * dayW(), goDay);
    else { if (autoTo === null) wrapEl.style.scrollSnapType = ""; pinDay = null; markDay(); }
  }
  function openMobile(a) {
    const wr = wrapEl.getBoundingClientRect();
    const nameW = board.querySelector(".hcell.corner")?.offsetWidth || 0;
    const leftEdge = wr.left + wrapEl.clientLeft + nameW + 4;
    const rightEdge = wr.left + wrapEl.clientLeft + wrapEl.clientWidth - 6;
    const day = +a.closest(".cell").dataset.day;
    if (openDay === null) openDay = mobile.matches ? Math.min(day, shownDay()) : day;
    pinDay = openDay;
    a.classList.add("open");
    // 화면 폭보다 긴 글은 화면 폭에 맞춰 줄바꿈
    if (a.getBoundingClientRect().width > rightEdge - leftEdge) {
      a.classList.add("wrapped");
      a.style.setProperty("max-width", rightEdge - leftEdge + "px", "important");
    }
    const r = a.getBoundingClientRect();
    const shift = Math.min(r.right - rightEdge, r.left - leftEdge);
    if (shift > 0 && mobile.matches) autoScroll(wrapEl.scrollLeft + shift, openDay);
    else markDay();
  }
  // 탭할 때 링크에 포커스가 가면 브라우저가 표를 옆으로 스크롤해 버려서 막는다
  board.addEventListener("mousedown", (e) => {
    if (touch.matches && e.target.closest("a.label, a.pill")) e.preventDefault();
  });
  document.addEventListener("click", (e) => {
    if (!touch.matches) return;
    if (Date.now() - lastSwipe < 400) { e.preventDefault(); e.stopPropagation(); return; }  // 옆으로 넘긴 직후의 탭은 무시
    const a = e.target.closest("a.label, a.pill");
    if (!a) { if (openDay !== null) closeOpen(e.target.closest("#daynav") ? null : undefined); return; }
    if (a.classList.contains("open")) { closeOpen(); return; } // 두 번째 탭: 링크 그대로 이동
    e.preventDefault();
    collapse();
    openMobile(a);
  }, true);
  // 모바일 가로 넘김은 직접 처리한다 (CSS touch-action: pan-y).
  // 처음 움직인 방향이 확실히 가로일 때만 요일을 넘기고, 세로로 내리는 중엔 옆 요일로 새지 않는다.
  // 펼친 상태에서: 왼쪽으로 밀기(다음 날 쪽) → 접고 다음 요일 / 반대 → 접고 원래 요일.
  // 세로로 움직였으면(관성 포함) 끝난 뒤 0.5초 동안은 가로 넘김을 받지 않는다.
  let sw = null, lastSwipe = 0, lastTop = 0, vLock = 0;
  board.parentElement.addEventListener("scroll", () => {
    if (wrapEl.scrollTop === lastTop) return;
    lastTop = wrapEl.scrollTop;
    if (!sw && Date.now() < vLock) vLock = Date.now() + 500;   // 세로로 밀고 뗀 뒤 관성으로 미끄러지는 동안 연장
    updFold();
  }, { passive: true });
  // 휴대폰: 표를 아래로 내리면 위쪽 영역 접기, 맨 위까지 올리면 펼치기
  const foldBox = document.querySelector(".fold");
  function updFold() {
    const root = document.documentElement, on = root.classList.contains("folded");
    if (!mobile.matches) { if (on) root.classList.remove("folded"); return; }
    const st = wrapEl.scrollTop;
    // 접어도 계속 스크롤할 거리가 남을 때만 접는다 (접자마자 맨 위로 튕겨 다시 펼쳐지는 깜빡임 방지)
    if (!on && st > 40 && wrapEl.scrollHeight - wrapEl.clientHeight > foldBox.offsetHeight + 40) slideFold(true);
    else if (on && st <= 0) slideFold(false);
  }
  // 접기/펼치기: 레이아웃은 한 번에 바꾸고, 아래 요소들은 원래 자리에서 새 자리로 transform 으로 미끄러지게 (FLIP)
  function slideFold(on) {
    const root = document.documentElement;
    const els = [...document.body.children].filter((n) => n !== foldBox && n.offsetParent !== null && n.tagName !== "DIALOG");
    const before = els.map((n) => n.getBoundingClientRect().top);
    root.classList.toggle("folded", on);
    els.forEach((n, i) => {
      const dy = before[i] - n.getBoundingClientRect().top;
      if (!dy) return;
      n.style.transition = "none";
      n.style.transform = `translateY(${dy}px)`;
    });
    void document.body.offsetHeight;              // 시작 위치를 확정한 뒤 바로 미끄러지기 시작
    els.forEach((n) => {
      if (!n.style.transform) return;
      n.style.transition = "transform .3s cubic-bezier(.2, .7, .2, 1)";
      n.style.transform = "";
      n.addEventListener("transitionend", () => { n.style.transition = ""; }, { once: true });
    });
  }
  board.parentElement.addEventListener("touchstart", (e) => {
    if (autoTo !== null) { clearTimeout(autoTimer); autoTo = null; }   // 손가락이 닿으면 자동 이동은 멈춘다
    if (!mobile.matches || e.touches.length !== 1 || (sorting && e.target.closest(".who"))) { sw = null; return; }
    const t = e.touches[0];
    // 방금까지 세로로 스크롤 중(관성 포함)이었다면 이번 손짓은 세로로만 본다
    const vBusy = Date.now() < vLock;
    sw = { top: wrapEl.scrollTop, x: t.clientX, y: t.clientY, t: Date.now(), left: wrapEl.scrollLeft, base: openDay ?? pinDay ?? shownDay(), axis: vBusy ? "y" : null, dx: 0, dy: 0 };
  }, { passive: true });
  board.parentElement.addEventListener("touchmove", (e) => {
    if (!sw || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (!sw.axis && Math.hypot(dx, dy) > 12) sw.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
    sw.dy = dy;
    if (sw.axis !== "x") return;
    sw.dx = dx;
    wrapEl.style.scrollSnapType = "none";
    wrapEl.scrollLeft = sw.left - dx;               // 손가락을 따라 옆으로
  }, { passive: true });
  const swipeEnd = () => {
    const g = sw;
    sw = null;
    if (!g) return;
    // 실제로 세로로 24px 넘게 움직였을 때만 잠근다 (가로로 밀다 살짝 흔들린 건 무시)
    if (g.axis !== "x" && Math.abs(wrapEl.scrollTop - g.top) > 24) vLock = Date.now() + 500;
    if (g.axis !== "x") return;
    lastSwipe = Date.now();
    const ax = Math.abs(g.dx), ay = Math.abs(g.dy);
    const fast = ax > 35 && Date.now() - g.t < 250;
    // 가로로 시작했어도 끝까지 세로로 많이 움직였으면 넘기지 않고 제자리로
    const step = (ax > 60 || fast) && ax > ay * 1.2 ? (g.dx < 0 ? 1 : -1) : 0;
    if (openDay !== null) { closeOpen(step > 0 ? Math.min(6, openDay + 1) : openDay); return; }
    // 마지막 요일에서 더 밀면 오른쪽 여유 공간까지, 거기서 되돌리면 마지막 요일로
    const last = maxStart(), inTail = g.left > last * dayW() + 4;
    if (step > 0 && g.base >= last) { autoScroll(wrapEl.scrollWidth - wrapEl.clientWidth, last); return; }
    if (step < 0 && inTail) { autoScroll(last * dayW(), last); return; }
    const to = Math.max(0, Math.min(last, g.base + step));
    autoScroll(to * dayW(), to);
  };
  board.parentElement.addEventListener("touchend", swipeEnd, { passive: true });
  board.parentElement.addEventListener("touchcancel", swipeEnd, { passive: true });
  board.parentElement.addEventListener("scroll", () => {
    if (autoTo !== null) {
      if (Math.abs(wrapEl.scrollLeft - autoTo) <= 1) finishAuto();
      return;
    }
    // 손가락 없이 생긴 스크롤(트랙패드 등)로 펼친 게 밀려나면 접기만 한다
    if (openDay !== null && !sw && wrapEl.style.scrollSnapType !== "none") closeOpen(null);
  }, { passive: true });

  // ---- 초상화 클릭 → 해당 라이버만 보기 ----
  let focusId = null;
  function applyFocus() {
    board.classList.toggle("focus", !!focusId);
    board.querySelectorAll(".who, .cell").forEach((n) => n.classList.toggle("is-focus", n.dataset.id === focusId));
  }
  function toggleFocus(id) {
    focusId = focusId === id ? null : id;
    applyFocus();
  }
  board.addEventListener("click", (e) => {
    if (e.target.closest(".sort-btn")) { setSorting(!sorting); return; }
    if (sorting) return;                           // 순서 바꾸는 중엔 이름 눌러도 그 라이버만 보기 안 함
    if (e.target.closest("a")) return;             // 링크(X, 방송국)는 그대로 이동
    const who = e.target.closest(".who");
    if (who) toggleFocus(who.dataset.id);
    else if (focusId && e.target.closest(".cell:not(.is-focus)")) toggleFocus(focusId); // 흐린 곳 누르면 해제
  });
  board.addEventListener("keydown", (e) => {
    const who = e.target.closest(".who");
    if (who && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleFocus(who.dataset.id); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && focusId) toggleFocus(focusId); });

  // ---- 멤버 순서: 왼쪽 위 '순서' 버튼 → 이름 칸을 끌어서 옮기기 ----
  // 줄은 CSS order 로만 바꿔서 끄는 도중에 다시 그리지 않는다
  function setSorting(on) {
    sorting = on;
    if (on && focusId) toggleFocus(focusId);
    board.classList.toggle("sorting", on);
    const b = board.querySelector(".sort-btn");
    if (b) { b.textContent = on ? "완료" : "⇅ 순서"; b.setAttribute("aria-pressed", on); }
  }
  function applyRowOrder(ids) {
    ids.forEach((id, r) => board.querySelectorAll(`.who[data-id="${CSS.escape(id)}"], .cell[data-id="${CSS.escape(id)}"]`).forEach((n) => (n.style.order = r + 1)));
  }
  let drag = null;
  board.addEventListener("pointerdown", (e) => {
    if (!sorting) return;
    const who = e.target.closest(".who");
    if (!who || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    try { who.setPointerCapture(e.pointerId); } catch {}
    drag = { id: who.dataset.id, ids: ordered().map((m) => m.id), who };
    who.classList.add("dragging");
  });
  board.addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.y = e.clientY;
    if (!drag.raf) edgeScroll();
    reorderAt(drag.y);
  });
  // 손가락을 표 위/아래 끝에 대고 있으면 그쪽으로 계속 스크롤
  function edgeScroll() {
    if (!drag) return;
    const wr = wrapEl.getBoundingClientRect();
    const head = board.querySelector(".hcell")?.offsetHeight || 50;
    const v = drag.y < wr.top + head + 24 ? -6 : drag.y > wr.bottom - 24 ? 6 : 0;
    if (v) { const before = wrapEl.scrollTop; wrapEl.scrollTop += v; if (wrapEl.scrollTop !== before) reorderAt(drag.y); }
    drag.raf = requestAnimationFrame(edgeScroll);
  }
  function reorderAt(y) {
    const rows = drag.ids.map((id) => board.querySelector(`.who[data-id="${CSS.escape(id)}"]`).getBoundingClientRect());
    const others = drag.ids.filter((id) => id !== drag.id);
    const at = drag.ids.filter((id, i) => id !== drag.id && (rows[i].top + rows[i].bottom) / 2 < y).length;
    const next = [...others.slice(0, at), drag.id, ...others.slice(at)];
    if (next.join() !== drag.ids.join()) {
      drag.ids = next;
      applyRowOrder(next);
      localStorage.setItem("order", JSON.stringify(next));
    }
  }
  const dragEnd = () => {
    if (!drag) return;
    cancelAnimationFrame(drag.raf);
    drag.who.classList.remove("dragging");
    drag = null;
    drawNow();
  };
  board.addEventListener("pointerup", dragEnd);
  board.addEventListener("pointercancel", dragEnd);

  // ---- 현재 시각 하이라이트 ----
  function drawNow() {
    board.querySelectorAll(".nowline").forEach((n) => n.remove());
    const now = nowKST();
    const idx = dates.indexOf(now.date);
    if (idx !== todayIdx) { todayIdx = idx; render(); return; }
    drawAir();
    $("#now").innerHTML = idx >= 0 ? `지금 <b>${DAYS[idx]} ${fmtTime(now.hm)}</b> (한국 시간)` : `지금 ${now.date.replaceAll("-", ".")} ${fmtTime(now.hm)} (한국 시간)`;
    const n = onAir();
    if (n) $("#now").innerHTML += ` <span class="now-air">· 방송 중 <b>${Object.keys(n).length}명</b> <small>(${airAge() < 1 ? "방금" : Math.round(airAge()) + "분 전"} 확인)</small></span>`;
    if (idx < 0) return;
    const [lo, hi] = win;
    let h = now.h;
    if (h < lo && h + 24 < hi) h += 24;
    if (h < lo || h > hi) return;
    const left = ((h - lo) / (hi - lo)) * 100 + "%";
    board.querySelectorAll(`.cell[data-day="${idx}"], .hcell[data-day="${idx}"] .ticks`).forEach((c) => {
      const n = el("div", "nowline");
      n.style.left = left;
      c.append(n);
    });
  }

  // ---- 실제 방송 기록 (GitHub Actions 가 live 브랜치에 몇 분마다 적는다: scripts/live_poll.py) ----
  const AIR_NOW = "https://illusion-schedule-live.vercel.app/api/live";   // 물어보는 순간의 상태 (1분에 한 번 갱신, vercel/api/live.js). 안 되면 아래 기록을 쓴다
  const AIR_API = "https://api.github.com/repos/dlfzpwnf/dlfzpwnf.github.io/contents/";   // 1분 안에 새 내용. 시간당 60번 제한
  const AIR_RAW = "https://raw.githubusercontent.com/dlfzpwnf/dlfzpwnf.github.io/live/";  // 제한에 걸렸을 때. 최대 5분 늦음
  const AIR_STALE = 90;                            // 확인이 이만큼(분) 끊기면 '방송 중'을 믿지 않는다
  let air = null, airWeeks = {}, airAsked = {}, airAskedAt = 0, airSig = "";
  const kstMs = (t) => Date.parse(t.slice(0, 10) + "T" + t.slice(11, 19) + "Z");   // 한국 시각 글자끼리만 비교
  const nowMs = () => Date.now() + 9 * 36e5;
  const airAge = () => Math.max(0, (nowMs() - kstMs(air.updated)) / 6e4);
  const onAir = () => (air && airAge() < AIR_STALE ? air.on : null);
  const hm = (t) => fmtTime(t.slice(11, 16));
  const lenText = (min) => (min >= 60 ? Math.floor(min / 60) + "시간" : "") + (min % 60 || min < 60 ? (min % 60) + "분" : "");
  const airRead = (r) => { if (r.ok) return r.json(); if (r.status === 404) return null; throw new Error(r.status); };
  const airGet = (f) => fetch(`${AIR_API}${f}?ref=live`, { headers: { Accept: "application/vnd.github.raw+json" } }).then(airRead)
    .catch(() => fetch(AIR_RAW + f, { cache: "no-cache" }).then(airRead));
  function loadAirWeek(start) {
    if (airAsked[start]) return;
    airAsked[start] = true;                        // 새로 받는 동안엔 받아 둔 기록을 그대로 보여준다
    airGet(`weeks/${start}.json`).then((j) => { airWeeks[start] = j || {}; if (data) drawNow(); }).catch(() => { airAsked[start] = false; });
  }
  function refreshAir() {
    if (document.hidden) return;
    fetch(AIR_NOW, { signal: AbortSignal.timeout(8000) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .catch(() => airGet("live.json")).then((j) => {
      if (!j || (air && j.updated < air.updated)) return;   // 늦은 사본이 새 내용을 덮지 않게
      for (const id of j.failed || []) if (air?.on[id]) j.on[id] = air.on[id];   // 이번에 확인 못 한 멤버는 직전 상태 유지
      const sig = JSON.stringify(Object.entries(j.on).map(([id, v]) => [id, v.s]));
      // 누가 켜거나 껐으면, 또는 받아 둔 기록이 지금 상태와 안 맞으면(늦은 사본) 기록도 다시 받는다
      const open = Object.values(airWeeks).flatMap((w) => Object.entries(w).flatMap(([id, l]) => l.filter((x) => !x.e).map((x) => id + x.s)));
      const now = Object.entries(j.on).map(([id, v]) => id + v.s);
      const off = open.some((k) => !now.includes(k)) || (Object.keys(airWeeks).length && now.some((k) => !open.includes(k)));
      // j.last(멤버별 마지막 방송)가 있으면 기록이 늦어도 화면은 맞으므로 가끔만 다시 받는다
      if ((air && sig !== airSig) || (off && (!j.last || Date.now() - airAskedAt > 10 * 6e4))) { airAsked = {}; airAskedAt = Date.now(); }
      air = j; airSig = sig;
      if (data) drawNow();
    }).catch(() => {});
  }
  // 한 멤버의 실제 방송 목록: 저장된 기록 + 방금 확인한 마지막 방송
  function airRows(id, prev, start) {
    const rows = [...(airWeeks[prev]?.[id] || []), ...(airWeeks[start]?.[id] || [])];
    const v = air.last?.[id];
    if (!v) return rows;
    const i = rows.findIndex((x) => x.s === v.s);
    if (i < 0) rows.push(v); else rows[i] = { ...rows[i], ...v, approx: false };
    return rows;
  }
  function drawAir() {
    const live = onAir() || {};
    board.querySelectorAll(".who").forEach((w) => {
      const v = live[w.dataset.id], b = w.querySelector(".onair");
      w.classList.toggle("live", !!v);
      b.hidden = !v;
      b.title = v ? `${v.title}${v.cat ? " · " + v.cat : ""} (${hm(v.s)}부터)` : "";
    });
    board.querySelectorAll(".air").forEach((n) => n.remove());
    board.querySelectorAll(".label .real").forEach((n) => (n.textContent = ""));
    if (!air) return;
    const start = data.week.start, prev = addDays(start, -7);
    loadAirWeek(prev); loadAirWeek(start);         // 지난주 일요일 밤 방송이 월요일로 넘어올 수 있다
    const base = kstMs(start + " 00:00:00");
    for (const m of data.members) for (const x of airRows(m.id, prev, start)) {
      const isOn = !x.e && live[m.id]?.s === x.s;
      const endMs = x.e ? kstMs(x.e) : isOn ? nowMs() : kstMs(air.updated);
      const a = (kstMs(x.s) - base) / 36e5, b = (endMs - base) / 36e5;
      if (b <= a) continue;
      const min = Math.round((b - a) * 60);
      const endText = x.e ? `${x.approx ? "약 " : ""}${b >= (Math.floor(a / 24) + 1) * 24 ? "다음 날 " : ""}${hm(x.e)}` : isOn ? "방송 중" : "?";
      for (let d = Math.max(0, Math.floor(a / 24)); d < 7 && d * 24 < b; d++) {
        const cell = board.querySelector(`.cell[data-id="${CSS.escape(m.id)}"][data-day="${d}"]`);
        const from = Math.max(a, d * 24) - d * 24, to = Math.min(b, d * 24 + 24) - d * 24;
        const first = a >= d * 24, last = b <= d * 24 + 24;
        const bar = el("div", "air" + (first ? " first" : "") + (last ? " last" : "") + (isOn && last ? " on" : ""));
        bar.style.left = (from / 24) * 100 + "%";
        bar.style.width = `calc(${((to - from) / 24) * 100}%${last ? "" : " + 1px"})`;   // 자정을 넘기면 칸막이 위까지 이어지게
        bar.title = `실제 방송 ${hm(x.s)} ~ ${endText} (${lenText(min)})\n${x.title}`;
        bar.append(el("span", "", first ? lenText(min) : last && x.e ? `↪ ${hm(x.e)}까지` : ""));
        cell.append(bar);
      }
      // 펼친 방송명에도 실제 시각을 적는다: 같은 날 시작 시각이 가장 가까운 예정 방송 (3시간 안)
      const d0 = Math.floor(a / 24);
      if (d0 < 0 || d0 > 6) continue;
      const near = [...board.querySelectorAll(`.cell[data-id="${CSS.escape(m.id)}"][data-day="${d0}"] .label:not(.cancelled)`)]
        .map((l) => [Math.abs(l.dataset.h - (a - d0 * 24)), l]).sort((p, q) => p[0] - q[0])[0];
      if (near && near[0] <= 3) near[1].querySelector(".real").textContent = ` · 실제 ${hm(x.s)}~${isOn ? "방송 중" : endText}`;
    }
  }
  refreshAir();
  setInterval(refreshAir, 60 * 1000);
  document.addEventListener("visibilitychange", refreshAir);

  // ---- 화면 높이에 맞춰 줄 높이 늘리기 ----
  function fitRows() {
    if (!data) return;
    const wrap = board.parentElement;
    const fs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fs")) || 1;
    const minH = Math.round(62 * Math.max(1, fs * 0.95));
    const maxH = Math.round(118 * Math.max(1, fs));
    const head = board.querySelector(".hcell")?.offsetHeight || 50;
    let other = 0;
    for (const el of document.body.children) if (el !== wrap && el.offsetParent !== null) other += el.offsetHeight;
    const foldEl = document.querySelector(".fold");
    // 접혀 있어도 펼친 기준으로 계산 (접히면 제목 영역이 위에 떠 있어 표가 그만큼 올라가 있다)
    const foldGap = foldEl && document.documentElement.classList.contains("folded") ? foldEl.offsetHeight : 0;
    const avail = innerHeight - other - head - 4;
    const n = data.members.length;
    const mode = curRowH();
    let h;
    if (mode === "fit") {
      const cs = getComputedStyle(wrap);
      const edge = parseFloat(cs.marginBottom) + wrap.offsetHeight - wrap.clientHeight;   // 아래 여백 + 테두리 + 가로 스크롤바
      const top = wrap.getBoundingClientRect().top + scrollY + foldGap;
      h = Math.max(20, Math.floor((innerHeight - top - head - edge - 1) / n));   // 스크롤 없이 전원이 한 화면에
    } else if (mode !== "auto") h = mode;
    else h = Math.max(minH, Math.min(maxH, Math.floor(avail / n)));
    document.documentElement.style.setProperty("--row-h", h + "px");
    document.documentElement.classList.toggle("rows-tight", h < 40 * fs);
    document.documentElement.classList.toggle("rows-short", h < 56 * fs);   // 방송 길이 글자가 제목과 겹칠 높이
    layoutDays();
    requestAnimationFrame(makeRoomForSpill);
  }
  addEventListener("resize", fitRows);

  // ---- 모바일: 하루씩 보기 + 요일 바 ----
  const mobile = matchMedia("(max-width: 720px)");
  const wrapEl = board.parentElement;
  mobile.addEventListener("change", updFold);
  const dayW = () => board.querySelector('.hcell[data-day="0"]')?.offsetWidth || 1;
  const shownDay = () => Math.max(0, Math.min(6, Math.round(wrapEl.scrollLeft / dayW())));
  // 한 화면에 보이는 요일 수 (휴대폰 기본 1, PC 기본 7 = 화면 폭에 맞춤)
  const daysKey = () => (mobile.matches ? "days-m" : "days-d");
  const curDays = () => parseFloat(localStorage.getItem(daysKey())) || (mobile.matches ? 1 : 7);
  const maxStart = () => Math.max(0, Math.min(6, Math.ceil(7 - curDays() - 1e-9)));
  function layoutDays() {
    const root = document.documentElement;
    const n = curDays();
    if (!mobile.matches && n >= 7) {
      root.style.removeProperty("--day-w");
      root.classList.remove("fixed-days", "narrow-days");
      return;
    }
    const keep = shownDay();
    const nameW = board.querySelector(".hcell.corner")?.offsetWidth || 70;
    root.style.setProperty("--day-w", Math.max(60, (wrapEl.clientWidth - nameW) / n) + "px");
    root.classList.toggle("fixed-days", !mobile.matches);
    root.classList.toggle("narrow-days", (wrapEl.clientWidth - nameW) / n < 200);
    wrapEl.scrollLeft = keep * dayW();
    markDay();
  }
  function scrollToDay(d, smooth) {
    if (smooth) autoScroll(d * dayW(), d);
    else wrapEl.scrollLeft = d * dayW();
  }
  function buildDaynav() {
    const nav = $("#daynav");
    nav.innerHTML = dates.map((iso, d) =>
      `<button type="button" data-day="${d}"${d === todayIdx ? ' class="today"' : ""}><b>${DAYS[d]}</b><span>${md(iso)}</span></button>`).join("");
    nav.onclick = (e) => { const b = e.target.closest("button"); if (b) scrollToDay(+b.dataset.day, true); };
  }
  function markDay() {
    if (!mobile.matches) return;
    const d = pinDay ?? shownDay();      // 방송명 펼쳐서 살짝 밀린 동안·자동 이동 중엔 그 요일 유지
    const k = Math.max(1, Math.floor(curDays() + 1e-9));   // 여러 날이 보이면 보이는 날 모두 표시
    $("#daynav").querySelectorAll("button").forEach((b) => b.classList.toggle("on", +b.dataset.day >= d && +b.dataset.day < d + k));
  }
  wrapEl.addEventListener("scroll", markDay, { passive: true });

  // ---- 글자 크기 ----
  const FS_STEPS = [0.85, 1, 1.15, 1.3, 1.5];
  function setFs(v) {
    document.documentElement.style.setProperty("--fs", v);
    localStorage.setItem("fs", v);
    $("#fs-now").textContent = Math.round(v * 100) + "%";
    $("#fs-down").disabled = v <= FS_STEPS[0];
    $("#fs-up").disabled = v >= FS_STEPS[FS_STEPS.length - 1];
    fitRows();
  }
  const curFs = () => parseFloat(localStorage.getItem("fs")) || 1;
  $("#fs-down").onclick = () => setFs(FS_STEPS[Math.max(0, FS_STEPS.indexOf(curFs()) - 1)] ?? 1);
  $("#fs-up").onclick = () => setFs(FS_STEPS[Math.min(FS_STEPS.length - 1, FS_STEPS.indexOf(curFs()) + 1)] ?? 1);
  $("#fs-now").onclick = () => setFs(1);

  // ---- 화이트/다크 ----
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
  function paintThemeBtn() {
    const dark = document.documentElement.dataset.theme !== "light";
    $("#theme").innerHTML = dark ? `${SUN}화이트` : `${MOON}다크`;
  }
  $("#theme").onclick = () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    paintThemeBtn();
  };
  paintThemeBtn();

  // ---- 24시간/12시간 ----
  const paintClockBtn = () => { $("#clock").textContent = h12 ? "오전·오후" : "24시간"; };
  $("#clock").onclick = () => {
    h12 = !h12;
    localStorage.setItem("h12", h12 ? "1" : "0");
    paintClockBtn();
    rerender();
  };
  paintClockBtn();
  function rerender() {
    if (!data) return;
    const keep = wrapEl.scrollLeft;
    render(); fitRows(); wrapEl.scrollLeft = keep; markDay();
  }

  // ---- 보기 설정: 칸 높이 / 보이는 요일 수 / 멤버 순서 ----
  const curRowH = () => { const v = localStorage.getItem("rowh"); return v === "fit" ? "fit" : +v || "auto"; };
  const dlg = $("#viewdlg");
  function paintView() {
    const mode = curRowH();
    dlg.querySelectorAll("[data-rowh]").forEach((b) => b.classList.toggle("on", b.dataset.rowh === mode));
    const h = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--row-h")) || 62;
    $("#rowh").value = h;
    $("#rowh-v").textContent = (mode === "auto" ? "자동 · " : mode === "fit" ? "한 화면 · " : "") + h + "px";
    $("#days").value = curDays();
    $("#days-v").textContent = curDays() + "일" + (!mobile.matches && curDays() >= 7 ? " (화면 맞춤)" : "");
    if (!data) return;
    const list = ordered();
    $("#order-list").innerHTML = list.map((m, i) => `<li data-id="${esc(m.id)}" style="--c:${esc(m.color)}">
      <img src="img/${esc(m.id)}.webp" alt=""><span class="nm">${esc(m.name)}</span>
      <button type="button" data-mv="top"${i ? "" : " disabled"} aria-label="${esc(m.name)} 맨 위로">맨 위</button>
      <button type="button" data-mv="-1"${i ? "" : " disabled"} aria-label="${esc(m.name)} 위로">▲</button>
      <button type="button" data-mv="1"${i < list.length - 1 ? "" : " disabled"} aria-label="${esc(m.name)} 아래로">▼</button></li>`).join("");
  }
  $("#view").onclick = () => { paintView(); dlg.showModal(); };
  $("#vd-close").onclick = () => dlg.close();
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });   // 바깥(어두운 곳) 누르면 닫기
  dlg.querySelectorAll("[data-rowh]").forEach((b) => (b.onclick = () => {
    localStorage.setItem("rowh", b.dataset.rowh);
    fitRows(); paintView();
  }));
  $("#rowh").oninput = (e) => {
    localStorage.setItem("rowh", e.target.value);
    fitRows(); paintView();
  };
  $("#days").oninput = (e) => {
    localStorage.setItem(daysKey(), e.target.value);
    fitRows(); paintView();
  };
  $("#order-list").onclick = (e) => {
    const b = e.target.closest("button[data-mv]");
    if (!b) return;
    const ids = ordered().map((m) => m.id);
    const id = b.closest("li").dataset.id;
    const i = ids.indexOf(id);
    ids.splice(i, 1);
    ids.splice(b.dataset.mv === "top" ? 0 : Math.max(0, i + +b.dataset.mv), 0, id);
    localStorage.setItem("order", JSON.stringify(ids));
    rerender(); paintView();
    dlg.querySelector(`li[data-id="${CSS.escape(id)}"] button[data-mv="${b.dataset.mv}"]`)?.focus();
  };
  $("#order-reset").onclick = () => { localStorage.removeItem("order"); rerender(); paintView(); };

  // ---- 시작 / 주 이동 ----
  let weeks = [], latest = null, weekI = -1, started = false;
  function show(json) {
    data = json;
    win = DAY_WINDOW;
    dates = Array.from({ length: 7 }, (_, i) => addDays(data.week.start, i));
    $("#range").textContent = `${data.week.start.replaceAll("-", ".")} – ${md(data.week.end)}`;
    weekI = weeks.indexOf(data.week.start);
    $("#wk-prev").disabled = weekI <= 0;
    $("#wk-next").disabled = weekI < 0 || weekI >= weeks.length - 1;

    const today = nowKST().date;
    todayIdx = dates.indexOf(today);
    const s = $("#stale");
    s.hidden = true;
    if (data.week.start !== latest.week.start) {
      s.hidden = false;
      s.textContent = "지난 기록을 보고 있어요.";
      s.append(Object.assign(document.createElement("button"), {
        type: "button", className: "stale-back", textContent: "최신 주로 →",
        onclick: () => show(latest),
      }));
    } else if (today > data.week.end) {
      s.hidden = false;
      s.textContent = "이번 주 스케줄이 아직 반영되지 않았어요. 지난주 스케줄을 보여주고 있어요.";
    }
    render();
    buildDaynav();
    setFs(curFs());
    // 화면이 좁아 가로 스크롤이 생기면 오늘 칸이 보이게
    const th = board.querySelector(".hcell.today");
    const wrap = board.parentElement;
    if (mobile.matches) {
      scrollToDay(todayIdx >= 0 ? todayIdx : 0);
      markDay();
    } else if (th && wrap.scrollWidth > wrap.clientWidth) {
      const nameW = board.querySelector(".hcell.corner").offsetWidth;
      wrap.scrollLeft = Math.max(0, th.offsetLeft - nameW - 8);
    } else wrap.scrollLeft = 0;
    if (!started) { started = true; setInterval(drawNow, 60 * 1000); }
  }
  const cache = {};
  function goWeek(i) {
    const start = weeks[i];
    if (!start) return;
    if (start === latest.week.start) return show(latest);
    (cache[start] ||= fetch(`data/archive/${start}.json`, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    })).then(show).catch(() => { delete cache[start]; });
  }
  $("#wk-prev").onclick = () => goWeek(weekI - 1);
  $("#wk-next").onclick = () => goWeek(weekI + 1);

  Promise.all([
    fetch("data/schedule.json", { cache: "no-cache" }).then((r) => r.json()),
    fetch("data/archive/index.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
  ])
    .then(([json, list]) => {
      latest = json;
      weeks = [...new Set([...list, json.week.start])].sort();
      show(json);
    })
    .catch((err) => {
      board.innerHTML = `<p style="padding:24px">스케줄을 불러오지 못했어요. (${esc(err.message)})</p>`;
    });
})();
