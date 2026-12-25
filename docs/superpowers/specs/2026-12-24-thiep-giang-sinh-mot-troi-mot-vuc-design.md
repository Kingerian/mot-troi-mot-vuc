# Thiệp Giáng sinh "Một trời một vực" — Design Doc

Ngày: 2026-12-24
Người nhận: Trúc
Người gửi: Anh Hoàng
Kênh: đường link (static web, tối ưu điện thoại trước, đẹp trên desktop)

## Ý tưởng

Một tấm thiệp web tương tác kể câu chuyện trong chính lời chúc: **"một trời một vực"** được hiểu theo nghĩa đen thành hai hòn đảo bay — một hòn đảo trên mây có trăng lưỡi liềm, xe tuần lộc và sao; một hòn đảo tuyết có cabin, cây thông, hai người tuyết nắm tay nhau. Một dải ruy băng ánh vàng nối hai thế giới lại. Người xem mở con dấu sáp, rồi đi qua từng chương của lá thư bằng nút "Đi tiếp"/vuốt lên; mỗi chương máy quay đưa tới một phần của thế giới 3D và lá thư hiện dần trên tấm giấy kem.

## Điều gì khiến nó "wow"

- **Mở thiệp bằng màn "iris"** từ con dấu sáp: thiệp giấy tách ra, thế giới 3D hiện ra qua vòng sáng.
- **Một thế giới 3D thật, dựng hoàn toàn bằng code** (Three.js): đảo mây + trăng + xe tuần lộc; đảo tuyết + cabin + cây thông + hai người tuyết nắm tay; tuyết rơi, cực quang, sao băng, dải ruy băng vàng nối hai đảo. Không phụ thuộc ảnh/asset ngoài.
- **Chuyển cảnh có nhịp**: chương "một trời một vực" đưa mắt từ đảo mây xuống đảo tuyết; chương "hiện tại" ghé sát hai người tuyết; chương cuối kéo về toàn cảnh với pháo hoa sao.
- **Lá thư được viết dần** trên giấy kem, chữ hiển thị đúng nguyên văn lời chúc, có chữ ký viết tay "Anh Hoàng".
- **Mở trọn lá thư**: bản thư đầy đủ trên nền giấy đẹp, có nút "Thả sao may mắn" (confetti + hợp âm chuông).
- **Nhạc hộp Giáng sinh** (Jingle Bells, public domain) tổng hợp bằng Web Audio, bật khi mở thiệp, có nút tắt/bật rõ ràng.

## Lời chúc (nguyên văn, không sửa)

> Gửi em Trúc,
>
> Merry Christmas! Nhìn lại giáng sinh năm ngoái với giáng sinh bây giờ đúng là một trời một vực dữ ha =)). Thôi thì cũng phải có sự kiện như thế thì mới có chuyện như hiện tại được mà. Chúc em có một ngày giáng sinh thật vui và rạng rỡ để chuẩn bị tinh thần sang năm mới nhé. Anh yêu em nhiều lắm ah.
>
> Anh Hoàng

## Hướng thẩm mỹ

- **Tông màu**: xanh đêm `#062A33` → xanh tím `#141A46`, giấy kem `#FFF3DF`, mực `#153039`, đỏ berry `#E5415A`, cam quýt `#FF8A4C`, vàng bơ `#FFD166`, hồng kẹo `#FF8FA8`, bạc hà `#59D8B2`.
- **Chữ**: Fraunces (display, variable, Vietnamese) + Be Vietnam Pro (body). Caveat chỉ cho chữ ký tay.
- **Chất liệu**: giấy kem có grain nhẹ, tem thư và dấu bưu điện vẽ bằng SVG, con dấu sáp đỏ có ngôi sao dập nổi; thế giới 3D phong cách đồ chơi/thủ công mềm (rounded, matte, đèn ấm).
- Không dùng layout landing-page, không card-grid, không gradient tím generic, không emoji trang trí (ngoại trừ "=))" trong lời chúc gốc).

## Cấu trúc trải nghiệm

1. **Cover (100dvh)**: nền xanh đêm, trăng vàng lớn, đồi tuyết nhiều lớp, làng nhỏ có đèn; thiệp kem ở giữa với tiêu đề "Một trời / một vực", tranh SVG hai đảo và dải ruy băng; tem "Gửi em Trúc"; con dấu sáp = nút mở. Tuyết rơi.
2. **Story (100dvh, không cuộn trang)**: `canvas` 3D + thẻ thư giấy kem.
   - Chương 0: "Gửi em Trúc," + "Merry Christmas!" — toàn cảnh.
   - Chương 1: câu "một trời một vực" — camera từ đảo mây hạ xuống đảo tuyết; chữ "một trời"/"một vực" đổi màu theo nhịp.
   - Chương 2: câu "sự kiện… hiện tại" — cận cảnh hai người tuyết nắm tay trước cabin.
   - Chương 3: câu chúc "thật vui và rạng rỡ" — cận cảnh cây thông, sao, quà; bắn sao.
   - Chương 4: "Anh yêu em nhiều lắm ah." + chữ ký "Anh Hoàng" — toàn cảnh rực rỡ; nút "Mở trọn lá thư" + "Xem lại từ đầu".
   - Điều hướng: nút Đi tiếp/Quay lại, phím ← → / Space, vuốt lên/xuống, lăn chuột có debounce. Progress là 5 ngôi sao nhỏ.
3. **Letter overlay**: tờ giấy kem lớn, đủ lời chúc, tem và dấu sáp, nút "Thả sao may mắn", "Đóng thư"; focus trap, Esc để đóng.
4. **Fallback**: nếu WebGL không khả dụng, nền cảnh SVG/CSS tĩnh vẫn đẹp; mọi nội dung và nút vẫn hoạt động. `prefers-reduced-motion` giảm chuyển động camera/tuyết/confetti.

## Kỹ thuật

- Vite + vanilla JS ES modules + Three.js (pin version) + GSAP. Font tự host trong `public/fonts` (hoặc `src/assets/fonts`).
- 3D: procedural geometry, `MeshStandardMaterial`/`MeshPhysicalMaterial`, đèn hemisphere + directional có bóng đổ + point light ấm; `EffectComposer` + `UnrealBloomPass` nhẹ; DPR cap; giảm hạt trên mobile; một vòng `requestAnimationFrame`.
- Camera rig: target position/lookAt/fov được GSAP tween theo chương; rAF lerp + pointer parallax nhẹ. `window.__card` hook để kiểm thử.
- Âm thanh: Web Audio API — nhạc hộp Jingle Bells + sparkle; khởi tạo sau gesture mở thiệp; toggle.
- Không backend. Deploy GitHub Pages qua GitHub Actions từ `dist/`; repo công khai `Kingerian/mot-troi-mot-vuc`; thêm `robots.txt` disallow và meta noindex để hạn chế bị index.

## Kiểm thử & nghiệm thu

- `npm run build` sạch.
- Playwright (Chrome có sẵn) chụp ảnh cover, từng chương, letter overlay ở 1440×900, 390×844, 360×740; không lỗi console; kiểm tra tràn chữ, tương phản, focus bàn phím, reduced motion.
- Kiểm tra link GitHub Pages thật sau khi deploy (HTTP 200 + Playwright).

## Ngoài phạm vi

- Không cần tên miền riêng, backend lưu lời nhắn, hay phân tích truy cập.
- Không thêm lời chúc ngoài nguyên văn; chỉ thêm nhãn giao diện ngắn.
