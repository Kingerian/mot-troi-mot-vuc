# Một trời một vực — Thiệp Giáng sinh gửi Trúc

Một tấm thiệp web tương tác: bìa thiệp giấy màu kem, con dấu sáp mở ra thế giới 3D "một trời một vực" — đảo mây có xe tuần lộc ở trên, đảo tuyết có cabin, cây thông và hai người tuyết nắm tay ở dưới, nối với nhau bằng dải lụa vàng. Lá thư hiện dần theo từng chương, kết thúc bằng pháo hoa sao và bản nhạc hộp "Jingle Bells" tổng hợp bằng Web Audio.

## Chạy thử

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # xuất dist/
npm run preview  # http://127.0.0.1:4173
```

Kiểm thử giao diện tự động (cần Chrome cài sẵn, server preview đang chạy):

```bash
npm run shoot    # ảnh chụp lưu trong qa/
```

## Điều khiển

- Ấn con dấu để mở thiệp; nút **Đi tiếp / Quay lại**, phím ← →, phím số 1–5, lăn chuột hoặc vuốt ngang để chuyển chương.
- **Đọc thư** mở trọn lá thư; trong thư có nút **Thả sao may mắn** và nút tắt/bật nhạc.
- Tự chuyển sang cảnh SVG dự phòng nếu máy không hỗ trợ WebGL; tôn trọng `prefers-reduced-motion`.

## Cấu trúc

- `index.html` — bìa, thế giới, lá thư, sprite SVG
- `src/main.js` — điều phối chương, cử chỉ, lá thư, pháo hoa sao
- `src/world.js` — cảnh Three.js dựng hoàn toàn bằng hình học thủ tục
- `src/audio.js` — nhạc hộp + hiệu ứng chuông Web Audio
- `src/styles.css`, `src/fonts.css`, `public/fonts/` — giao diện và font tự lưu trữ (Fraunces, Be Vietnam Pro, Caveat)

Trang đã đặt `noindex, nofollow` và `robots.txt` chặn máy tìm kiếm.
