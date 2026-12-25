import "./fonts.css";
import "./styles.css";
import gsap from "gsap";
import { createAudio } from "./audio.js";
import { initWorld } from "./world.js";

const $ = (sel) => document.querySelector(sel);
const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
const root = $("#app");
const cover = $("#cover");
const openBtn = $("#openBtn");
const story = $("#story");
const noteBody = $("#noteBody");
const chapters = [...document.querySelectorAll(".chapter")];
const nextBtn = $("#nextBtn");
const nextLabel = $("#nextLabel");
const prevBtn = $("#prevBtn");
const progress = $("#progress");
const storyHint = $("#storyHint");
const letterOverlay = $("#letterOverlay");
const letterSheet = $("#letterSheet");
const letterClose = $("#letterClose");
const letterBackdrop = $("#letterBackdrop");
const starBtn = $("#starBtn");
const starLabel = $("#starLabel");
const soundBtn = $("#soundBtn");
const brandHome = $("#brandHome");
const letterBtn = $("#letterBtn");
const confettiCanvas = $("#confetti");
const sceneWrap = $("#sceneWrap");

const LAST = chapters.length - 1;
const NEXT_TEXT = ["Bắt đầu đi nào", "Đi tiếp nhé", "Đến bên cây thông", "Lời cuối gửi em", "Mở trọn lá thư"];
const PREV_TEXT = ["Quay lại", "Về đảo mây", "Lên đảo mây", "Về người tuyết", "Lùi lại"];
const CHAPTER_NAMES = ["Lời chào", "Một trời một vực", "Sự kiện ấy", "Lời chúc", "Yêu thương"];

const state = { open: false, chapter: 0, letterOpen: false, webgl: false, returning: false };

/* ------------------------------------------------------------------ *
 *  Tuyết & sao trời trên bìa
 * ------------------------------------------------------------------ */

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const rand = seededRand(24122026);

function buildCoverSky() {
  const starLayer = $("#coverStars");
  const snowLayer = $("#coverSnow");
  starLayer.replaceChildren();
  snowLayer.replaceChildren();

  for (let i = 0; i < 54; i += 1) {
    const s = document.createElement("span");
    const spark = i % 6 === 0;
    s.className = `cstar${spark ? " is-spark" : ""}`;
    const size = spark ? 7 + rand() * 9 : 1.4 + rand() * 2.8;
    s.style.width = `${size}px`;
    s.style.height = `${size}px`;
    s.style.left = `${rand() * 100}%`;
    s.style.top = `${rand() * 66}%`;
    s.style.setProperty("--dur", `${2.6 + rand() * 4.2}s`);
    s.style.setProperty("--delay", `${-rand() * 6}s`);
    if (!spark) s.style.opacity = `${0.35 + rand() * 0.55}`;
    if (spark && rand() > 0.55) s.style.background = "#fff3d6";
    starLayer.appendChild(s);
  }

  if (reduced) return;
  const count = window.innerWidth < 640 ? 26 : 44;
  for (let i = 0; i < count; i += 1) {
    const f = document.createElement("span");
    const spark = i % 5 === 0;
    f.className = `flake${spark ? " is-spark" : ""}`;
    const size = spark ? 7 + rand() * 8 : 2 + rand() * 4.5;
    f.style.setProperty("--x", `${rand() * 100}%`);
    f.style.setProperty("--s", `${size}px`);
    f.style.setProperty("--d", `${8 + rand() * 11}s`);
    f.style.setProperty("--delay", `${-rand() * 16}s`);
    f.style.setProperty("--drift", `${(rand() * 2 - 1) * 70}px`);
    f.style.setProperty("--o", `${0.4 + rand() * 0.55}`);
    snowLayer.appendChild(f);
  }
}

/* ------------------------------------------------------------------ *
 *  Âm thanh
 * ------------------------------------------------------------------ */

let audio = null;
try {
  audio = createAudio();
} catch {
  audio = null;
}
let soundOn = true;

function syncSoundButton() {
  soundBtn.setAttribute("aria-pressed", String(soundOn));
  soundBtn.setAttribute("aria-label", soundOn ? "Tắt nhạc" : "Bật nhạc");
}

soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  if (audio) {
    if (soundOn) {
      audio.start().catch(() => {});
      audio.setEnabled(true);
    } else {
      audio.setEnabled(false);
    }
  }
  syncSoundButton();
});
syncSoundButton();

/* ------------------------------------------------------------------ *
 *  Thế giới 3D
 * ------------------------------------------------------------------ */

let world = null;
function ensureWorld() {
  if (world) return world;
  try {
    world = initWorld($("#world"));
    window.__world = world;
    state.webgl = true;
  } catch (err) {
    console.warn("Không khởi tạo được WebGL, dùng cảnh dự phòng.", err);
    world = null;
    state.webgl = false;
    root.classList.add("no-webgl");
  }
  return world;
}

/* ------------------------------------------------------------------ *
 *  Thanh tiến trình
 * ------------------------------------------------------------------ */

const progressBtns = CHAPTER_NAMES.map((name, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "note-star";
  b.setAttribute("aria-label", `Chương ${i + 1}: ${name}`);
  b.innerHTML = '<svg aria-hidden="true"><use href="#ic-star" /></svg>';
  b.addEventListener("click", () => {
    if (state.letterOpen) return;
    go(i);
  });
  progress.appendChild(b);
  return b;
});

function updateChrome() {
  progressBtns.forEach((b, i) => {
    b.classList.toggle("is-active", i === state.chapter);
    b.classList.toggle("is-done", i < state.chapter);
    if (i === state.chapter) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
  prevBtn.disabled = state.chapter === 0;
  prevBtn.querySelector("#prevLabel").textContent = PREV_TEXT[state.chapter];
  nextLabel.textContent = NEXT_TEXT[state.chapter];
  storyHint.classList.toggle("is-hidden", state.chapter > 0);
}

/* ------------------------------------------------------------------ *
 *  Chuyển chương
 * ------------------------------------------------------------------ */

let chapterTl = null;
let burstTimer = 0;

function revealChapter(idx) {
  const section = chapters[idx];
  noteBody.scrollTop = 0;
  const kids = [...section.children];
  if (chapterTl) chapterTl.kill();
  if (reduced) {
    gsap.set(kids, { clearProps: "all" });
    return;
  }
  chapterTl = gsap.fromTo(
    kids,
    { y: 18, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.62, stagger: 0.09, delay: 0.06, ease: "power3.out", overwrite: true, clearProps: "transform,opacity" }
  );
}

function go(idx, { silent = false, immediate = false } = {}) {
  const target = Math.max(0, Math.min(LAST, idx));
  const changed = target !== state.chapter;
  state.chapter = target;
  chapters.forEach((c, i) => {
    const on = i === target;
    c.classList.toggle("is-active", on);
    c.setAttribute("aria-hidden", String(!on));
  });
  updateChrome();
  world?.setChapter(target, immediate || !changed);
  if (!silent) {
    audio?.chime(target);
    revealChapter(target);
    if (target === 3 || target === 4) {
      window.clearTimeout(burstTimer);
      burstTimer = window.setTimeout(() => {
        world?.triggerBurst();
        if (target === 4) window.setTimeout(() => world?.triggerBurst(), 420);
      }, reduced ? 0 : 520);
    }
  }
}

function next() {
  if (state.chapter >= LAST) {
    openLetter();
    return;
  }
  go(state.chapter + 1);
}

function prev() {
  if (state.chapter <= 0) return;
  go(state.chapter - 1);
}

nextBtn.addEventListener("click", () => {
  audio?.chime(state.chapter + 1);
  next();
});
prevBtn.addEventListener("click", prev);

/* ------------------------------------------------------------------ *
 *  Mở / đóng thiệp
 * ------------------------------------------------------------------ */

let lastFocus = null;
let openToken = null;

function open({ instant = false } = {}) {
  if (state.open) return;
  state.open = true;
  state.returning = false;
  root.dataset.stage = "story";
  story.setAttribute("aria-hidden", "false");
  cover.setAttribute("aria-hidden", "true");
  cover.inert = true;
  story.inert = false;

  ensureWorld()?.setPaused(false);

  if (audio) {
    audio.start().then(() => {
      if (soundOn) audio.sparkleOpen();
    }).catch(() => {});
  }

  const token = (openToken = {});

  if (instant || reduced) {
    cover.classList.remove("is-leaving");
    cover.classList.add("is-gone");
    root.classList.add("is-open");
  } else {
    const tl = gsap.timeline();
    tl.to(".seal-svg", { scale: 0.86, rotate: -3, duration: 0.13, ease: "power2.in" })
      .to(".seal-svg", { scale: 1.3, rotate: 4, duration: 0.3, ease: "back.out(3)" })
      .to(".seal-svg", { clearProps: "transform", duration: 0.05 }, 0.42);
    void tl;
    root.classList.add("is-open");
    window.setTimeout(() => {
      if (!state.open || openToken !== token) return;
      cover.classList.add("is-leaving");
      window.setTimeout(() => {
        if (!state.open || openToken !== token) return;
        cover.classList.add("is-gone");
      }, reduced ? 50 : 760);
    }, reduced ? 0 : 430);
  }

  if (changedToFirst) {
    /* noop */
  }
  updateChrome();
  if (state.chapter === 0) revealChapter(0);
  else revealChapter(state.chapter);
  world?.setChapter(state.chapter, true);

  window.setTimeout(() => {
    if (state.open && !state.letterOpen) nextBtn.focus({ preventScroll: true });
  }, instant || reduced ? 30 : 620);
}

let changedToFirst = false;

function goCover() {
  if (!state.open) return;
  closeLetter(true);
  openToken = null;
  state.open = false;
  state.returning = true;
  state.chapter = 0;
  root.classList.remove("is-open");
  root.dataset.stage = "cover";
  story.setAttribute("aria-hidden", "true");
  cover.setAttribute("aria-hidden", "false");
  cover.inert = false;
  story.inert = true;
  cover.classList.remove("is-gone", "is-leaving");
  chapters.forEach((c, i) => {
    c.classList.toggle("is-active", i === 0);
    c.setAttribute("aria-hidden", String(i !== 0));
  });
  world?.setChapter(0, true);
  world?.setPaused(true);
  updateChrome();
  state.returning = false;
  window.setTimeout(() => openBtn.focus({ preventScroll: true }), reduced ? 20 : 320);
}

openBtn.addEventListener("click", () => open());
brandHome.addEventListener("click", goCover);
letterBtn.addEventListener("click", openLetter);

/* ------------------------------------------------------------------ *
 *  Cử chỉ: bàn phím, cuộn, vuốt
 * ------------------------------------------------------------------ */

let wheelAcc = 0;
let wheelLock = 0;

window.addEventListener("keydown", (e) => {
  if (state.letterOpen) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeLetter();
    }
    return;
  }
  if (!state.open) {
    if ((e.key === "Enter" || e.key === " ") && document.activeElement === document.body) {
      e.preventDefault();
      openBtn.click();
    }
    return;
  }
  const t = e.target;
  if (t instanceof HTMLElement && t.closest("input, textarea, select, [contenteditable='true']")) return;
  if (e.key === "ArrowRight" || e.key === "PageDown") {
    e.preventDefault();
    next();
  } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
    e.preventDefault();
    prev();
  } else if (/^[1-5]$/.test(e.key)) {
    e.preventDefault();
    go(Number(e.key) - 1);
  }
});

function onWheel(e) {
  if (!state.open || state.letterOpen) return;
  if (e.target instanceof HTMLElement && e.target.closest("#letterOverlay")) return;
  if (Math.abs(e.deltaY) < 4) return;
  if (noteBody.contains(e.target) && noteBody.scrollHeight > noteBody.clientHeight + 4) return;
  e.preventDefault();
  const now = performance.now();
  if (now < wheelLock) return;
  wheelAcc += e.deltaY;
  if (Math.abs(wheelAcc) < 58) return;
  const dir = wheelAcc > 0 ? 1 : -1;
  wheelAcc = 0;
  wheelLock = now + (reduced ? 250 : 900);
  if (dir > 0) next();
  else prev();
}
window.addEventListener("wheel", onWheel, { passive: false });

let touchStart = null;
function onTouchStart(e) {
  if (!state.open || state.letterOpen || e.touches.length !== 1) {
    touchStart = null;
    return;
  }
  const t = e.touches[0];
  touchStart = { x: t.clientX, y: t.clientY, time: performance.now() };
}
function onTouchEnd(e) {
  if (!touchStart || !state.open || state.letterOpen) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  const dt = performance.now() - touchStart.time;
  touchStart = null;
  if (dt > 900) return;
  const horizontal = Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.25;
  const vertical = Math.abs(dy) > 62 && Math.abs(dy) > Math.abs(dx) * 1.25;
  if (!horizontal && !vertical) return;
  // Vuốt trái / vuốt lên = đi tiếp; vuốt phải / vuốt xuống = quay lại
  const forward = horizontal ? dx < 0 : dy < 0;
  if (forward) next();
  else prev();
}
sceneWrap.addEventListener("touchstart", onTouchStart, { passive: true });
sceneWrap.addEventListener("touchend", onTouchEnd, { passive: true });
story.addEventListener("touchstart", (e) => {
  if (e.target instanceof HTMLElement && e.target.closest("button")) return;
  if (e.target instanceof HTMLElement && e.target.closest("#noteBody") && noteBody.scrollHeight > noteBody.clientHeight + 4) return;
  onTouchStart(e);
}, { passive: true });
story.addEventListener("touchend", (e) => {
  if (e.target instanceof HTMLElement && e.target.closest("button")) return;
  onTouchEnd(e);
}, { passive: true });

/* ------------------------------------------------------------------ *
 *  Lá thư & hiệu ứng sao
 * ------------------------------------------------------------------ */

function openLetter() {
  if (state.letterOpen) return;
  lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : nextBtn;
  state.letterOpen = true;
  story.inert = true;
  letterOverlay.hidden = false;
  letterSheet.scrollTop = 0;
  requestAnimationFrame(() => {
    letterOverlay.classList.add("is-open");
  });
  world?.setPaused(true);
  audio?.chime(0);
  window.setTimeout(() => letterClose.focus({ preventScroll: true }), 60);
}

function closeLetter(instant = false) {
  if (!state.letterOpen) return;
  state.letterOpen = false;
  letterOverlay.classList.remove("is-open");
  const finish = () => {
    letterOverlay.hidden = true;
    if (state.open) story.inert = false;
    if (!instant) {
      world?.setPaused(document.hidden);
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
      else nextBtn.focus({ preventScroll: true });
    }
  };
  if (instant || reduced) finish();
  else window.setTimeout(finish, 300);
}

letterClose.addEventListener("click", () => closeLetter());
letterBackdrop.addEventListener("click", () => closeLetter());
$("#letterBack").addEventListener("click", () => closeLetter());

letterOverlay.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  const focusables = [...letterSheet.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.getClientRects().length);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

/* ---------- Pháo hoa sao 2D ---------- */

const cctx = confettiCanvas.getContext("2d");
let confettiParts = [];
let confettiRaf = 0;
let confettiDpr = 1;
let starThrown = 0;

function sizeConfetti() {
  confettiDpr = Math.min(window.devicePixelRatio || 1, 2);
  confettiCanvas.width = Math.floor(window.innerWidth * confettiDpr);
  confettiCanvas.height = Math.floor(window.innerHeight * confettiDpr);
}
window.addEventListener("resize", sizeConfetti);
sizeConfetti();

const CONFETTI_COLORS = ["#FFD166", "#E5415A", "#FF8FA8", "#59D8B2", "#FF8A4C", "#FFF3DE", "#FFC23E"];

function drawStarShape(ctx, r, points = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const rad = i % 2 === 0 ? r : r * inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function spawnStarBurst() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const n = reduced ? 40 : W < 640 ? 110 : 170;
  const origins = [
    { x: W * 0.16, y: H * 0.96, vx: 3.4, vy: -7.4, spread: 0.62, ang: -Math.PI / 2 + 0.52 },
    { x: W * 0.84, y: H * 0.96, vx: -3.4, vy: -7.4, spread: 0.62, ang: -Math.PI / 2 - 0.52 },
  ];
  for (let i = 0; i < n; i += 1) {
    const o = origins[i % 2];
    const ang = o.ang + (Math.random() - 0.5) * o.spread * 2;
    const sp = 6 + Math.random() * 13;
    const star = Math.random() < 0.42;
    confettiParts.push({
      x: o.x + (Math.random() - 0.5) * 24,
      y: o.y + (Math.random() - 0.5) * 12,
      vx: Math.cos(ang) * sp + o.vx * (0.35 + Math.random() * 0.5),
      vy: Math.sin(ang) * sp + o.vy * (0.32 + Math.random() * 0.45),
      g: star ? 0.19 : 0.24,
      drag: 0.988,
      life: 0,
      ttl: 170 + Math.random() * 110,
      size: star ? 7 + Math.random() * 9 : 5 + Math.random() * 7,
      rot: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 0.22,
      shape: star ? "star" : Math.random() < 0.5 ? "ribbon" : "circle",
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      sway: Math.random() * 6.28,
      swayAmp: 0.4 + Math.random() * 1.1,
    });
  }
  if (!confettiCanvas.classList.contains("is-on")) {
    confettiCanvas.classList.add("is-on");
    lastConfetti = performance.now();
    confettiRaf = requestAnimationFrame(paintConfetti);
  }
}

let lastConfetti = 0;
function paintConfetti(now) {
  confettiRaf = 0;
  const dt = Math.min(2.4, (now - lastConfetti) / 16.67 || 1);
  lastConfetti = now;
  const W = confettiCanvas.width;
  const H = confettiCanvas.height;
  cctx.clearRect(0, 0, W, H);
  cctx.save();
  cctx.scale(confettiDpr, confettiDpr);

  for (let i = confettiParts.length - 1; i >= 0; i -= 1) {
    const p = confettiParts[i];
    p.life += dt;
    if (p.life > p.ttl || p.y > window.innerHeight + 60) {
      confettiParts.splice(i, 1);
      continue;
    }
    p.vy += p.g * dt;
    p.vx *= Math.pow(p.drag, dt);
    p.vy *= Math.pow(p.drag, dt);
    p.x += (p.vx + Math.sin(p.sway + p.life * 0.06) * p.swayAmp * 0.35) * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    const fade = Math.min(1, p.life / 8) * Math.min(1, (p.ttl - p.life) / 36);
    cctx.save();
    cctx.translate(p.x, p.y);
    cctx.rotate(p.rot);
    cctx.globalAlpha = Math.max(0, fade) * 0.95;
    cctx.fillStyle = p.color;
    cctx.shadowColor = p.color;
    cctx.shadowBlur = p.shape === "star" ? 14 : 0;
    if (p.shape === "star") {
      drawStarShape(cctx, p.size);
      cctx.fill();
    } else if (p.shape === "ribbon") {
      const wobble = 0.4 + Math.abs(Math.sin(p.rot * 1.7)) * 0.6;
      cctx.fillRect(-p.size, (-p.size * 0.42) * wobble, p.size * 2, p.size * 0.84 * wobble);
    } else {
      cctx.beginPath();
      cctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
      cctx.fill();
    }
    cctx.restore();
  }
  cctx.restore();
  if (confettiParts.length) {
    confettiRaf = requestAnimationFrame(paintConfetti);
  } else {
    confettiCanvas.classList.remove("is-on");
    cctx.clearRect(0, 0, W, H);
  }
}

starBtn.addEventListener("click", () => {
  starThrown += 1;
  starLabel.textContent = starThrown === 1 ? "Thả thêm sao nữa" : "Thêm sao nữa nhé";
  audio?.starBurst();
  spawnStarBurst();
  if (reduced) return;
  const sheet = letterSheet;
  gsap.fromTo(sheet, { y: 0 }, { y: -5, duration: 0.11, yoyo: true, repeat: 1, ease: "power2.out", clearProps: "transform" });
});

/* ------------------------------------------------------------------ *
 *  Khởi động
 * ------------------------------------------------------------------ */

document.addEventListener("visibilitychange", () => {
  if (!world) return;
  world.setPaused(document.hidden || !state.open || state.letterOpen);
});

// cảnh dự phòng khi không có WebGL
if (!window.WebGLRenderingContext) root.classList.add("no-webgl");

buildCoverSky();
updateChrome();
go(0, { silent: true, immediate: true });

// dựng thế giới 3D sớm để lúc mở thiệp không bị khựng
window.setTimeout(() => {
  const w = ensureWorld();
  if (w) {
    w.setChapter(state.chapter, true);
    if (!state.open) w.setPaused(true);
  }
}, 90);

window.__card = {
  open: (opts) => open(opts),
  cover: () => goCover(),
  go: (n, opts) => go(n, opts),
  next: () => next(),
  prev: () => prev(),
  openLetter: () => openLetter(),
  closeLetter: (instant) => closeLetter(instant),
  burst: () => world?.triggerBurst(),
  state: () => ({
    ...state,
    sound: soundOn,
    hasWorld: Boolean(world),
    cssWebgl: !root.classList.contains("no-webgl"),
  }),
};
