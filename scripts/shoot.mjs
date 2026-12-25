import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].find((p) => existsSync(p));

const BASE = process.env.URL || "http://127.0.0.1:4173/";
const OUT = "qa";
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--hide-scrollbars"],
});

const issues = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function makePage(name, width, height, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: Boolean(opts.touch),
    isMobile: Boolean(opts.mobile),
    reducedMotion: opts.reduced ? "reduce" : "no-preference",
  });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") issues.push(`[${name}] console: ${m.text()}`);
  });
  page.on("pageerror", (e) => issues.push(`[${name}] pageerror: ${e.message}`));
  page.on("requestfailed", (r) => issues.push(`[${name}] requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(BASE, { waitUntil: "networkidle" });
  await sleep(900);
  return { ctx, page };
}

async function audit(page, tag, selectors = []) {
  const res = await page.evaluate((sels) => {
    const out = { problems: [], rects: {} };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docOverflow = document.documentElement.scrollWidth > vw + 1;
    if (docOverflow) out.problems.push(`doc overflow ${document.documentElement.scrollWidth}>${vw}`);
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) { out.problems.push(`missing ${sel}`); continue; }
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || el.hidden) { out.rects[sel] = "hidden"; continue; }
      const r = el.getBoundingClientRect();
      out.rects[sel] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) {
        out.problems.push(`${sel} ngoài viewport: ${JSON.stringify(out.rects[sel])} vp=${vw}x${vh}`);
      }
      if (el.scrollWidth > el.clientWidth + 2 && cs.overflowX !== "visible") out.problems.push(`${sel} tràn ngang ${el.scrollWidth}>${el.clientWidth}`);
    }
    // nút bấm trong vùng đang hiển thị
    document.querySelectorAll("button").forEach((b) => {
      const cs = getComputedStyle(b);
      if (cs.display === "none" || cs.visibility === "hidden") return;
      if (b.closest("[hidden]")) return;
      if (b.closest(".cover") && !document.querySelector(".cover").classList.contains("is-gone") && !document.querySelector("#app").classList.contains("is-open")) return;
      if (b.closest(".story") && !document.querySelector("#app").classList.contains("is-open")) return;
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) {
        out.problems.push(`button ngoài màn: ${b.id || b.className} ${JSON.stringify([Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)])}`);
      }
    });
    return out;
  }, selectors);
  const bad = res.problems.filter((p) => !p.includes("hidden"));
  if (bad.length) issues.push(`[${tag}] ${bad.join(" | ")}`);
  return res;
}

/* ================= DESKTOP ================= */
{
  const { ctx, page } = await makePage("desk", 1440, 900);
  await page.screenshot({ path: `${OUT}/desk-cover.png` });
  await audit(page, "desk-cover", [".cover-card", "#openBtn", ".cover-hint", ".cover-from", ".cover-date"]);
  await page.click("#openBtn");
  await sleep(1800);
  const st = await page.evaluate(() => window.__card.state());
  if (!st.webgl) issues.push("[desk] WebGL không khởi tạo được");
  await page.screenshot({ path: `${OUT}/desk-ch0.png` });
  await audit(page, "desk-ch0", [".note", "#nextBtn", "#prevBtn", "#letterBtn", "#soundBtn", ".brand"]);
  for (let i = 1; i <= 4; i += 1) {
    await page.evaluate((n) => window.__card.go(n, { immediate: true }), i);
    await sleep(i === 4 ? 1500 : 1400);
    await page.screenshot({ path: `${OUT}/desk-ch${i}.png` });
    await audit(page, `desk-ch${i}`, [".note", ".chapter.is-active", "#nextBtn", "#prevBtn"]);
  }
  await page.click("#nextBtn");
  await sleep(750);
  await page.screenshot({ path: `${OUT}/desk-letter.png` });
  await audit(page, "desk-letter", [".letter-sheet", "#letterClose", "#starBtn", "#letterBack"]);
  await page.click("#starBtn");
  await sleep(650);
  await page.screenshot({ path: `${OUT}/desk-letter-stars.png` });
  const lf = await page.evaluate(() => document.activeElement?.id || document.activeElement?.className);
  if (!lf) issues.push("[desk] không có focus trong letter");
  await page.keyboard.press("Escape");
  await sleep(500);
  const afterEsc = await page.evaluate(() => ({ hidden: document.querySelector("#letterOverlay").hidden, st: window.__card.state() }));
  if (!afterEsc.hidden || afterEsc.st.letterOpen) issues.push("[desk] Escape không đóng thư");
  // chữ trong thư phải khớp nguyên văn
  const copy = await page.evaluate(() => document.querySelector(".letter-copy").innerText.replace(/\s+/g, " ").trim());
  const expected = "Merry Christmas! Nhìn lại giáng sinh năm ngoái với giáng sinh bây giờ đúng là một trời một vực dữ ha =)). Thôi thì cũng phải có sự kiện như thế thì mới có chuyện như hiện tại được mà. Chúc em có một ngày giáng sinh thật vui và rạng rỡ để chuẩn bị tinh thần sang năm mới nhé. Anh yêu em nhiều lắm ah. Anh Hoàng";
  if (copy !== expected) issues.push(`[desk] Nội dung thư lệch: ${copy}`);
  // về bìa thiệp rồi mở lại
  await page.click("#brandHome");
  await sleep(700);
  const back = await page.evaluate(() => ({
    st: window.__card.state(),
    stage: document.querySelector("#app").dataset.stage,
    coverGone: document.querySelector(".cover").classList.contains("is-gone"),
    coverAria: document.querySelector(".cover").getAttribute("aria-hidden"),
  }));
  if (back.st.open || back.stage !== "cover" || back.coverGone) issues.push(`[desk] về bìa lỗi: ${JSON.stringify(back)}`);
  await page.screenshot({ path: `${OUT}/desk-cover-return.png` });
  await page.click("#openBtn");
  await sleep(600);
  // điều hướng bằng bàn phím
  await page.keyboard.press("ArrowRight");
  await sleep(500);
  const kb = await page.evaluate(() => window.__card.state().chapter);
  if (kb !== 1) issues.push(`[desk] ArrowRight không sang chương 1 (đang ${kb})`);
  await page.keyboard.press("ArrowLeft");
  await sleep(400);
  const kb2 = await page.evaluate(() => window.__card.state().chapter);
  if (kb2 !== 0) issues.push(`[desk] ArrowLeft không về chương 0 (đang ${kb2})`);
  // phím số nhảy chương + Enter mở thư ở chương cuối
  await page.keyboard.press("5");
  await sleep(500);
  const kb3 = await page.evaluate(() => window.__card.state().chapter);
  if (kb3 !== 4) issues.push(`[desk] phím 5 không tới chương 4 (đang ${kb3})`);
  await page.focus("#nextBtn");
  await page.keyboard.press("Enter");
  await sleep(600);
  const lf2 = await page.evaluate(() => ({ open: window.__card.state().letterOpen, focus: document.activeElement?.id }));
  if (!lf2.open || lf2.focus !== "letterClose") issues.push(`[desk] Enter/Mở thư lỗi focus: ${JSON.stringify(lf2)}`);
  await page.keyboard.press("Tab");
  const inTrap = await page.evaluate(() => Boolean(document.activeElement?.closest("#letterSheet")));
  if (!inTrap) issues.push("[desk] focus thoát khỏi lá thư khi Tab");
  await page.keyboard.press("Escape");
  await sleep(450);
  const focusBack = await page.evaluate(() => ({ st: window.__card.state(), focus: document.activeElement?.id }));
  if (focusBack.st.letterOpen || focusBack.focus !== "nextBtn") issues.push(`[desk] đóng thư không trả focus: ${JSON.stringify(focusBack)}`);
  await ctx.close();
}

/* ================= MOBILE 390 ================= */
{
  const { ctx, page } = await makePage("m390", 390, 844, { mobile: true, touch: true });
  await page.screenshot({ path: `${OUT}/m390-cover.png` });
  await audit(page, "m390-cover", [".cover-card", "#openBtn", ".cover-hint", ".cover-from", ".cover-date"]);
  await page.tap("#openBtn");
  await sleep(1800);
  await page.screenshot({ path: `${OUT}/m390-ch0.png` });
  await audit(page, "m390-ch0", [".note", "#nextBtn", "#prevBtn", "#letterBtn", "#soundBtn", ".brand", ".chapter.is-active"]);
  for (let i = 1; i <= 4; i += 1) {
    await page.evaluate((n) => window.__card.go(n, { immediate: true }), i);
    await sleep(i === 4 ? 1500 : 1300);
    await page.screenshot({ path: `${OUT}/m390-ch${i}.png` });
    const a = await audit(page, `m390-ch${i}`, [".note", ".chapter.is-active", "#nextBtn", "#prevBtn"]);
    const fit = await page.evaluate(() => {
      const b = document.querySelector("#noteBody");
      const c = document.querySelector(".chapter.is-active");
      return { bodyScroll: b.scrollHeight, bodyClient: b.clientHeight, chTop: c.getBoundingClientRect().top, chBottom: c.getBoundingClientRect().bottom, footTop: document.querySelector(".note-foot").getBoundingClientRect().top };
    });
    if (fit.bodyScroll > fit.bodyClient + 2) issues.push(`[m390-ch${i}] nội dung chương phải cuộn (${fit.bodyScroll}>${fit.bodyClient})`);
  }
  await page.tap("#nextBtn");
  await sleep(750);
  await page.screenshot({ path: `${OUT}/m390-letter.png` });
  await audit(page, "m390-letter", [".letter-sheet", "#letterClose", "#starBtn", "#letterBack"]);
  await page.tap("#starBtn");
  await sleep(650);
  await page.screenshot({ path: `${OUT}/m390-letter-stars.png` });
  await ctx.close();
}

/* ================= SMALL MOBILE 360 ================= */
{
  const { ctx, page } = await makePage("m360", 360, 740, { mobile: true, touch: true });
  await page.screenshot({ path: `${OUT}/m360-cover.png` });
  await audit(page, "m360-cover", [".cover-card", "#openBtn", ".cover-hint"]);
  await page.tap("#openBtn");
  await sleep(1700);
  for (let i = 0; i <= 4; i += 1) {
    if (i) {
      await page.evaluate((n) => window.__card.go(n, { immediate: true }), i);
      await sleep(1200);
    }
    await audit(page, `m360-ch${i}`, [".note", ".chapter.is-active", "#nextBtn", "#prevBtn"]);
    const fit = await page.evaluate(() => {
      const b = document.querySelector("#noteBody");
      return { bodyScroll: b.scrollHeight, bodyClient: b.clientHeight };
    });
    if (fit.bodyScroll > fit.bodyClient + 2) issues.push(`[m360-ch${i}] nội dung chương phải cuộn (${fit.bodyScroll}>${fit.bodyClient})`);
    if (i === 1 || i === 4) await page.screenshot({ path: `${OUT}/m360-ch${i}.png` });
  }
  await page.evaluate(() => window.__card.openLetter());
  await sleep(700);
  await page.screenshot({ path: `${OUT}/m360-letter.png` });
  await audit(page, "m360-letter", [".letter-sheet", "#starBtn", "#letterBack"]);
  await ctx.close();
}

/* ================= NO WORLD / FALLBACK + REDUCED MOTION ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => issues.push(`[reduced] pageerror: ${e.message}`));
  await page.addInitScript(() => {
    // buộc WebGL thất bại để kiểm tra cảnh dự phòng
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (String(type).includes("webgl")) return null;
      return orig.call(this, type, ...rest);
    };
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await sleep(600);
  await page.click("#openBtn");
  await sleep(900);
  const st = await page.evaluate(() => ({ ...window.__card.state(), fb: getComputedStyle(document.querySelector("#sceneFallback")).display }));
  if (st.webgl) issues.push("[fallback] vẫn báo webgl=true");
  if (st.fb !== "block") issues.push(`[fallback] cảnh dự phòng không hiện (${st.fb})`);
  await page.screenshot({ path: `${OUT}/fallback-ch0.png` });
  await page.evaluate(() => window.__card.go(3, { immediate: true }));
  await sleep(900);
  await page.screenshot({ path: `${OUT}/fallback-ch3.png` });
  await page.evaluate(() => window.__card.openLetter());
  await sleep(700);
  await page.screenshot({ path: `${OUT}/fallback-letter.png` });
  await audit(page, "fallback-letter", [".letter-sheet", "#starBtn"]);
  await ctx.close();
}

await browser.close();

if (issues.length) {
  console.log("ISSUES:\n" + [...new Set(issues)].map((s) => " - " + s).join("\n"));
} else {
  console.log("OK — không phát hiện lỗi.");
}
