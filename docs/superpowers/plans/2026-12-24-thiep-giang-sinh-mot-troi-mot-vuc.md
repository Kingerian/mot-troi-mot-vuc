# Thiệp Giáng sinh "Một trời một vực" — Implementation Plan

> **For agentic workers:** Thực thi tuần tự theo các task; mỗi task kết thúc bằng kiểm tra được. Steps dùng checkbox `- [ ]`.

**Goal:** Một thiệp Giáng sinh web tương tác, 3D, có nhạc, deploy lên GitHub Pages để gửi Trúc qua link.

**Architecture:** Vite vanilla JS. `src/world.js` dựng thế giới Three.js thủ tục (hai đảo, tuyết, sao, ruy băng) và expose `World` với các hàm camera/phase/setSize/burst. `src/audio.js` Web Audio. `src/main.js` điều phối cover → story → letter, chuyển chương, bàn phím/vuốt, gọi world/audio. `src/styles.css` chứa thiết kế cover, thẻ thư, overlay và responsive. `index.html` giữ nội dung lời chúc thật trong DOM.

**Tech Stack:** Vite 7, three (pin), gsap, playwright-core (dev, dùng Chrome cài sẵn), GitHub Actions + Pages.

**Spec:** `docs/superpowers/specs/2026-12-24-thiep-giang-sinh-mot-troi-mot-vuc-design.md`

## Global Constraints

- Lời chúc trong DOM phải khớp nguyên văn spec, kể cả "=))", "ah." và dấu câu.
- Không dùng ảnh/asset ngoài; font tự host; mọi hình ảnh 3D/SVG tự dựng.
- Tối ưu mobile 390×844 và 360×740; desktop 1440×900; không tràn ngang, không chữ < 14px cho nội dung chính.
- Tôn trọng `prefers-reduced-motion`; WebGL lỗi vẫn đọc được thư và bấm được mọi nút.
- `window.__card` expose `open()`, `go(n)`, `next()`, `openLetter()`, `closeLetter()`, `state()` để kiểm thử.

## Review Focus

- Chữ trong thẻ thư có tràn/cắt ở 360×740 hoặc khi chương 4 dài không.
- Camera ở từng chương có làm chủ thể bị thẻ thư/top bar che không.
- WebGL context mất hoặc không tạo được thì fallback có hiện và nút vẫn chạy.
- Nhạc chỉ phát sau gesture; tắt/bật không rè, không chồng nhiều nhạc khi mở lại.
- Overlay thư: focus trap, Esc, cuộn được trên màn hình thấp, "Thả sao" chạy được nhiều lần.

---

### Task 1: Scaffold + font + tokens

**Files:** `package.json`, `vite.config.js`, `index.html` (skeleton), `src/fonts.css`, `public/fonts/*.woff2`, `public/robots.txt`, `.gitignore`.

- [ ] Tạo `package.json` (scripts `dev`, `build`, `preview`, `shoot`), cài `three`, `gsap`, `vite`, `playwright-core`.
- [ ] Tải font Fraunces (normal/italic, vi+latin), Be Vietnam Pro 400..700 (vi+latin), Caveat 700 (latin) vào `public/fonts/`, viết `@font-face` với `font-display: swap`.
- [ ] `index.html`: `<title>Một trời một vực — Giáng sinh gửi Trúc</title>`, noindex meta, app root, module script.
- [ ] Chạy `npm run build` thành công.

### Task 2: Cover + markup + CSS nền tảng

**Files:** `index.html`, `src/styles.css`, `src/cover.js` (hoặc trong main).

- [ ] Cover 100dvh: background nhiều lớp SVG/CSS (moon, hills, village), thiệp kem, tiêu đề "Một trời / một vực", tem "Gửi em Trúc", minh họa SVG hai đảo + ruy băng, con dấu sáp button, gợi ý "Ấn con dấu để mở".
- [ ] Tuyết cover (DOM/CSS random hạt).
- [ ] Khung story: scene container, paper card với 5 chapter templates + progress sao, top bar (brand, Đọc thư, Nhạc), nút Đi tiếp/Quay lại, letter overlay (đủ lời chúc + nút Thả sao/Đóng), canvas confetti, no-webgl fallback.
- [ ] Chụp cover ở desktop/mobile, tinh chỉnh đến khi đẹp và không tràn.

### Task 3: Thế giới 3D

**Files:** `src/world.js`, `src/world/*` (nếu tách), `src/styles.css` (scene).

- [ ] Sky dome shader (gradient + aurora), stars Points, moon + halo, snow Points, floating clouds.
- [ ] Đảo mây: mây, trăng lưỡi liềm, xe tuần lộc, quà, sao treo, đồ trang trí.
- [ ] Đảo tuyết: đất đá + tuyết, cabin (cửa, cửa sổ phát sáng, vòng hoa, ống khói + khói), cây thông (sao, dây kim tuyến, châu), 2 người tuyết nắm tay, quà, đèn đường, cây nhỏ.
- [ ] Ruy băng vàng nối hai đảo + các ngôi sao nhấp nháy.
- [ ] Lighting + bloom + fog; camera rig 6 shot; pointer parallax; resize; DPR/pixel ratio; WebGL fallback.
- [ ] Chụp từng shot bằng hook `__card.go(n)` và tinh chỉnh bố cục/màu.

### Task 4: Luồng chương + hiệu ứng chữ + camera

**Files:** `src/main.js`, `src/styles.css`.

- [ ] Mở thiệp: iris reveal từ con dấu, ẩn cover, hiện story, phát nhạc, vào chương 0.
- [ ] Chuyển chương: swap thẻ thư có stagger; camera tween (chương 1 hai nhịp trời→vực); hiệu ứng chữ; cập nhật progress/nút; chương 4 bắn sao + đổi CTA.
- [ ] Điều hướng: click, phím, vuốt, wheel debounce; chặn double-trigger; Quay lại.
- [ ] Mở/đóng letter overlay + focus trap + Esc; nút "Thả sao" chạy confetti 2D nhiều lần; "Xem lại từ đầu" reset.

### Task 5: Âm thanh

**Files:** `src/audio.js`.

- [ ] Nhạc hộp Jingle Bells dễ thương, vòng lặp, volume thấp, Web Audio; toggle bền trạng thái; SFX mở thiệp/chuyển chương/thả sao.
- [ ] Không lỗi khi AudioContext bị chặn; nút toggle có aria-pressed và nhãn rõ.

### Task 6: QA + deploy

**Files:** `scripts/shoot.mjs`, `.github/workflows/pages.yml`, `README.md`.

- [ ] Playwright script: mở local, chụp cover + 5 chương + letter overlay ở 1440×900, 390×844, 360×740; log console errors, kiểm tra overflow ngang, text bị cắt, trạng thái giảm chuyển động; lưu ảnh vào `qa/`.
- [ ] Soát ảnh, sửa các lỗi thị trường/layout; chạy lại đến khi sạch.
- [ ] `npm run build`; tạo repo GitHub công khai, push, bật Pages qua Actions; kiểm tra URL công khai bằng HTTP + Playwright.
- [ ] Ghi chú link, cách tự host lại, những điểm cần lưu ý (repo công khai, noindex).
