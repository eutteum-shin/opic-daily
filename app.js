"use strict";
const app = document.getElementById("app"), bar = document.getElementById("bar");
const V = document.currentScript.src.split("v=")[1] || "";
const SHADES = ["#b0305c","#a32a63","#95306f","#83357a","#6f3a83","#5b3f8b","#46468f","#32508e","#22598a","#1a617e","#1c676c","#2d6a55"];
const TYPE_HOW = "문장을 누르면 그 문장만 들려요.";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("opic." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("opic." + k, JSON.stringify(v)); } catch {} },
};

/* ---------- 열쇠와 복호화 ---------- */
const keyText = new URLSearchParams(location.hash.slice(1)).get("k") || new URLSearchParams(location.search).get("k") || store.get("key", "");
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
let cryptoKey;
async function open(name) {
  const r = await fetch(`data/${name}.bin?v=${V}`);
  if (!r.ok) throw new Error(r.status === 404 ? "missing" : "network");
  const buf = await r.arrayBuffer();
  cryptoKey ??= await crypto.subtle.importKey("raw", b64(keyText), "AES-GCM", false, ["decrypt"]);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, cryptoKey, buf.slice(12));
}
const openJson = async n => JSON.parse(new TextDecoder().decode(await open(n)));
const link = d => (d ? `?d=${d}` : "?") + "#k=" + keyText;

/* ---------- 소리 ---------- */
const player = new Audio();
player.preload = "auto";
const RATES = [1, 0.85, 0.7, 1.15];
let rate = store.get("rate", 1), queue = [], current = null, audioDay = null, stopAt = 0, raf = 0;
function applyRate() { player.playbackRate = rate; player.preservesPitch = true; document.getElementById("speed").textContent = rate.toFixed(rate === 0.85 || rate === 1.15 ? 2 : 1) + "배"; }
async function loadAudio() {
  if (audioDay === day) return;
  audioDay = day;
  try {
    player.src = URL.createObjectURL(new Blob([await open("a" + pad(day))], { type: "audio/mpeg" }));
    player.load();
  } catch { audioDay = null; }
}
function mark(el) {
  document.querySelectorAll(".on").forEach(e => e.classList.remove("on"));
  current = el;
  if (el) (el.closest(".words li") || el).classList.add("on"), el.classList.add("on");
}
function stop() { player.pause(); cancelAnimationFrame(raf); queue = []; mark(null); document.getElementById("playAll").textContent = "전체 듣기"; }
function next() {
  const el = queue.shift();
  if (!el) return stop();
  const [s, d] = el.dataset.a.split(",").map(Number);
  mark(el);
  if (queue.length || el.dataset.follow) el.scrollIntoView({ block: "center", behavior: "smooth" });
  player.currentTime = s; stopAt = s + d; applyRate();
  player.play().then(tick).catch(() => { stop(); alert("소리가 아직 준비되지 않았어요. 잠시 뒤 다시 눌러 주세요."); });
}
function tick() {
  cancelAnimationFrame(raf);
  const step = () => {
    if (player.paused) return;
    if (player.currentTime >= stopAt) {
      player.pause();
      if (queue.length) setTimeout(() => current && next(), 550); else stop();
      return;
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
const play = els => { player.pause(); cancelAnimationFrame(raf); queue = [...els]; next(); };

/* ---------- 화면 조각 ---------- */
const pad = n => String(n).padStart(2, "0");
const L = (x, cls = "") => `<button type="button" class="line ${cls}" data-a="${x.a || ""}"><span class="e" lang="en">${esc(x.en)}</span><span class="k">${esc(x.ko)}</span></button>`;
const lines = xs => xs.map(x => L(x)).join("");
const listen = (sel, t = "이어서 듣기") => `<button type="button" class="act" data-play="${sel}">${t}</button>`;

function timerHtml(id, goal) {
  return `<div class="timer" data-goal="${goal}" id="${id}"><p class="time">0:00</p><div class="gauge"><i></i></div>
  <button type="button" class="act main" data-timer>말하기 시작</button></div>`;
}

let day, data;
async function showLesson() {
  data = await openJson("d" + pad(day));
  const L_ = data, exam = L_.type === "모의고사";
  document.documentElement.style.setProperty("--shade", SHADES[Math.floor((day - 1) / 7) % 12]);
  document.title = `${day}일차 ${L_.title}`;
  let n = 0; const H = t => `<h2><b>${++n}</b>${t}</h2>`;
  let lastStep = -1;
  const answer = L_.answer.map(x => {
    const head = x.step !== lastStep && L_.steps[x.step] ? `<p class="step">${esc(L_.steps[x.step].label)}</p>` : "";
    lastStep = x.step; return head + L(x);
  }).join("");
  const kakao = /KAKAOTALK/i.test(navigator.userAgent)
    ? `<a class="ext" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.origin + location.pathname + link(day))}">소리가 안 나면 여기를 눌러 기본 브라우저로 여세요</a>` : "";
  app.innerHTML = `
  <header class="top"><a href="${link(0)}">84일 팔레트 보기</a>
    <h1>${esc(L_.title)}</h1><p>${esc(L_.goal)}</p>
    <p class="when">${day}일차, ${Math.floor((day - 1) / 7) + 1}주차. ${esc(L_.type)} 문제예요.</p></header>${kakao}
  ${L_.review ? `<section>${H("어제 문장 다시 말하기")}<p class="how">한국어만 보고 영어로 말한 뒤 눌러서 확인하세요.</p><div class="hide-en keep">${L(L_.review)}</div></section>` : ""}
  <section class="q">${H("질문 듣기")}<p class="how">시험에서는 두 번까지 들을 수 있어요. 먼저 듣고 읽으세요.</p>
    <div id="sq">${lines(L_.question.lines)}</div>${listen("#sq", "질문 듣기")}<p class="note">${esc(L_.question.intent)}</p></section>
  <section>${H("답변 뼈대 잡기")}<p class="how">문장을 외우기 전에 이 순서부터 머리에 넣으세요.</p>
    <ol class="steps">${L_.steps.map(s => `<li><strong>${esc(s.label)}</strong><span>${esc(s.tip)}</span></li>`).join("")}</ol></section>
  <section>${H("요점부터 말하기")}<p class="how">첫 20초에 무엇을, 어떤 느낌으로, 왜 그런지 말하세요. 긴 답변이 어려운 날은 이 두 문장으로 시작해서 예시 하나만 붙여도 돼요.</p>
    <div id="sm">${lines(L_.coach.mp)}</div>${listen("#sm", "요점 듣기")}</section>
  <section>${H("한 문장씩 따라 하기")}<p class="how">${TYPE_HOW} 듣고 바로 똑같이 따라 하세요.</p>
    <div id="sa">${answer}</div>${listen("#sa", "답변 전체 듣기")}
    ${L_.swap?.length ? `<h3>내 이야기로 바꿔 말하기</h3><p class="how">통째로 외운 티가 나면 감점이에요. 한두 문장은 이렇게 바꿔 보세요.</p>${lines(L_.swap)}` : ""}</section>
  <section class="rule">${H("오늘의 실전 비법")}<h3>${esc(L_.coach.rule.title)}</h3><p>${esc(L_.coach.rule.body)}</p>
    ${L_.coach.rule.no ? `<p class="no"><b>이렇게 하면 아까워요</b><span lang="en">${esc(L_.coach.rule.no)}</span></p><p class="yes"><b>이렇게 해 보세요</b></p>` : ""}${lines(L_.coach.rule.yes)}</section>
  <section>${H("안 보고 말해 보기")}<p class="how">뼈대만 떠올리면서 60초를 채워 보세요. 틀려도 멈추지 마세요.</p>${timerHtml("t1", 60)}</section>
  <section>${H(exam ? "이어지는 시험 문제" : "이어서 나오는 질문")}<p class="how">${exam ? "답변을 열기 전에 먼저 소리 내어 답하세요." : "시험은 같은 주제로 2~3문제가 연달아 나와요."}</p>
    ${L_.followups.map((f, i) => `<h3>${esc(f.type)}</h3><div id="fq${i}">${lines(f.q)}</div>${listen("#fq" + i, "질문 듣기")}
    <details><summary>답변 예시 보기</summary><div class="in" id="fa${i}">${lines(f.a)}</div></details>`).join("")}</section>
  <section>${H("돌려 쓰는 문장 틀")}<p class="how">다른 주제에도 그대로 쓸 수 있어요.</p>
    ${L_.patterns.map(p => `<div class="pat"><p class="p" lang="en">${esc(p.p)}</p><p class="m">${esc(p.ko)}</p>${lines(p.ex)}</div>`).join("")}
    ${L_.fillers?.length ? `<h3>막힐 때 시간 버는 말</h3>${L_.fillers.map(f => L({ en: f.en, ko: `${f.ko} ${f.when}`, a: f.a })).join("")}` : ""}</section>
  <section>${H(`필수 단어 ${L_.vocab.length}개`)}<p class="how">${exam ? "그동안 배운 단어에서 골랐어요. 뜻을 떠올린 뒤 눌러 확인하세요." : "단어를 누르면 소리가 나요. 예문까지 소리 내어 읽으세요."}</p>
    <button type="button" class="act" id="quiz">${exam ? "뜻 보기" : "뜻 가리고 시험 보기"}</button>
    <ul class="words ${exam ? "quiz" : ""}" id="sw">${L_.vocab.map(v => `<li><button type="button" class="w" data-a="${v.a || ""}"><span class="t" lang="en">${esc(v.w)}</span><span class="m">${esc(v.ko)}</span></button>${L({ en: v.en, ko: v.exko, a: v.xa })}</li>`).join("")}</ul></section>
  <section>${H("발음 고치기")}${L_.sound.map(s => L({ en: s.en, ko: s.tip, a: s.a })).join("")}</section>
  <section class="end">${H("오늘의 한 문장")}<p class="how">내일 아침에 다시 물어볼게요.</p>${L(L_.key)}
    <button type="button" class="act main" id="done">${store.get("done", []).includes(day) ? "오늘 공부 완료됨" : "오늘 공부 완료"}</button>
    ${bookBtn(Math.ceil(day / 7), "이번 주 교재 PDF 받기")}
    <a class="ext" href="${link(0)}">84일 팔레트 보기</a></section>`;
  bar.hidden = false; setHide(store.get("hide", "")); applyRate(); loadAudio();
}

/* ---------- 교재 PDF ---------- */
const inKakao = /KAKAOTALK/i.test(navigator.userAgent);
const bookBtn = (w, t) => inKakao
  ? `<a class="act book" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.origin + location.pathname + link(day))}">${t} (기본 브라우저에서 받기)</a>`
  : `<button type="button" class="act book" data-book="${w}">${t}</button>`;
async function getBook(btn) {
  const w = +btn.dataset.book, was = btn.textContent;
  btn.disabled = true; btn.textContent = "교재를 여는 중";
  try {
    const url = URL.createObjectURL(new Blob([await open("b" + pad(w))], { type: "application/pdf" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `오픽_IM3_${w}주차_교재.pdf` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    btn.textContent = was;
  } catch (e) { console.error(e); btn.textContent = "받지 못했어요. 다시 눌러 주세요"; }
  btn.disabled = false;
}

async function showPalette() {
  bar.hidden = true;
  const idx = await openJson("index"), done = store.get("done", []), last = store.get("last", 1), fresh = store.get("fresh", 0);
  store.set("fresh", 0);
  document.title = "84일 오픽 팔레트";
  app.innerHTML = `<div class="pal"><h1>84일 오픽 팔레트</h1><p>하루를 끝내면 그날의 색이 채워져요. 지금 ${done.length}칸을 채웠어요.</p>
  ${idx.weeks.map((w, i) => `<div class="wk"><h2>${i + 1}주차 ${esc(w)}</h2><div class="pans">${idx.days.slice(i * 7, i * 7 + 7).map((t, j) => {
    const d = i * 7 + j + 1;
    return `<a class="pan ${done.includes(d) ? "done" : ""} ${d === last ? "now" : ""} ${d === fresh ? "fresh" : ""}" style="--c:${SHADES[i]}" href="${link(d)}" aria-label="${d}일차 ${esc(t)}${done.includes(d) ? ", 완료" : ""}" title="${esc(t)}">${d}</a>`;
  }).join("")}</div>${bookBtn(i + 1, `${i + 1}주차 교재 PDF 받기`)}</div>`).join("")}</div>`;
}

/* ---------- 조작 ---------- */
const HIDE = [["", "한국어 가리기"], ["hide-ko", "영어 가리기"], ["hide-en", "모두 보이기"]];
function setHide(h) {
  app.classList.remove("hide-ko", "hide-en"); if (h) app.classList.add(h);
  document.querySelectorAll(".peek").forEach(e => e.classList.remove("peek"));
  document.getElementById("hide").textContent = HIDE.find(x => x[0] === h)[1]; store.set("hide", h);
}
document.getElementById("hide").onclick = () => setHide(HIDE[(HIDE.findIndex(x => x[0] === store.get("hide", "")) + 1) % 3][0]);
document.getElementById("speed").onclick = () => { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; store.set("rate", rate); applyRate(); };
document.getElementById("playAll").onclick = e => {
  if (current) return stop();
  e.target.textContent = "멈추기"; play(document.querySelectorAll("#sq .line, #sa .line"));
};
let ticking = 0;
app.addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.book) return getBook(t);
  if (t.dataset.play) return play(document.querySelectorAll(t.dataset.play + " .line"));
  if (t.id === "quiz") { const on = document.getElementById("sw").classList.toggle("quiz"); t.textContent = on ? "뜻 보기" : "뜻 가리고 시험 보기"; return; }
  if (t.id === "done") {
    const d = new Set(store.get("done", [])); d.add(day); store.set("done", [...d]); store.set("fresh", day); location.href = link(0); return;
  }
  if ("timer" in t.dataset) return runTimer(t);
  if (t.classList.contains("line") || t.classList.contains("w")) {
    t.classList.add("peek"); t.closest(".words li")?.classList.add("peek");
    if (t.dataset.a) play([t]);
  }
});
function runTimer(btn) {
  const box = btn.closest(".timer"), goal = +box.dataset.goal, time = box.querySelector(".time"), g = box.querySelector("i");
  if (ticking) { clearInterval(ticking); ticking = 0; btn.textContent = "다시 말하기"; return; }
  stop(); const t0 = Date.now(); btn.textContent = "그만 말하기";
  ticking = setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    time.textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`; g.style.width = Math.min(100, s / goal * 100) + "%";
    if (s >= 120) { clearInterval(ticking); ticking = 0; btn.textContent = "다시 말하기"; }
  }, 250);
}

/* ---------- 시작 ---------- */
let total = 84;
(async () => {
  if (!keyText) { app.innerHTML = `<p class="notice">카카오톡으로 받은 링크로 열어 주세요.</p>`; return; }
  store.set("key", keyText);
  day = +new URLSearchParams(location.search).get("d") || 0;
  try {
    if (day) { store.set("last", day); await showLesson(); } else await showPalette();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p class="notice">${err.message === "missing" ? "아직 올라오지 않은 레슨이에요." : err.message === "network" ? "인터넷 연결을 확인하고 새로 고쳐 주세요." : "링크가 잘렸을 수 있어요. 카카오톡의 버튼을 다시 눌러 주세요."}</p>`;
  }
})();
addEventListener("hashchange", () => location.reload());
