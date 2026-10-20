# ❤️ Quà 20 tháng 10 — Hùng ♡ Quỳnh

**Bản giao tính năng Angular hoàn chỉnh, lắp trực tiếp vào project GitHub** `daovanhung-dev/hung-quynh-our-story`.

## Cài đặt (Linux/macOS)

1. Giải nén ZIP; giữ nguyên cấu trúc thư mục.
2. Mở Terminal tại thư mục vừa giải nén (nơi có `install.sh`).
3. Chạy:

```bash
bash install.sh /duong/dan/den/hung-quynh-our-story
cd /duong/dan/den/hung-quynh-our-story
node --test test/october-20-content.test.mjs
npm run build:pages
npm start
```

4. Mở `http://localhost:4200/october-20` hoặc vào `/events` và chọn **Gửi vợ yêu · 20 tháng 10**.

Nếu repository đã có đủ source và dependency, **không phải tự sửa bất kỳ URL, route, CSS hay nội dung thư nào**. Script chèn event và route idempotent, giữ các mục khác. Script không tự push/deploy. Nếu cần deploy, push code lên `main` theo quy trình GitHub Pages hiện hành sau khi QA. Khi deploy thành công, đường dẫn dự kiến là:

`https://daovanhung-dev.github.io/hung-quynh-our-story/october-20`

## Các phần bàn giao

- `src/app/features/october-20/october-20.page.ts`: nguyên luồng thư → khu vườn, 2.5D parallax, khung ảnh trái tim, tình huống/âm nhạc.
- `src/app/features/october-20/october-20.page.scss`: phong cách mùa hạ, responsive, mobile, reduced motion, chi tiết tương tác.
- `public/content/october-20-letter.md`: toàn bộ thư 20/10 nguyên lời của Hùng; không chỉnh sửa văn phong.
- `public/october-20/01-*.svg` đến `05-*.svg`: cảnh đồng quê gốc tự thiết kế, bao gồm trời hạ, tre, xóm làng, ruộng lúa, trâu và chú bé chăn trâu, sông xanh, thuyền, cầu tre, cánh diều, hoa sen, hoa dại.
- `src/app/app.routes.ts`, `src/app/core/content/hub.content.ts`: bản tích hợp tham khảo từ commit `86a79bd18f`. `install.sh` **không chép đè** hai file này mà chèn có điều kiện vào file hiện tại của người dùng.
- `test/october-20-content.test.mjs` và `e2e/october-20.spec.ts`: kiểm tra nội dung, tích hợp và hành vi.
- `docs/OCTOBER_20_DESIGN_AND_QA.md`: kiến trúc và QA checklist.

## Ảnh hai vợ chồng

Hình trái tim **không sử dụng ảnh giả gương mặt**. Mã nguồn sử dụng `MemoryService` và `selectOurHomePhotos` của repository, lấy bộ ảnh đôi đã được bạn duyệt cho Our Home. Ảnh được tạo biến thể WebP bởi pipeline có sẵn khi chạy `npm start` hoặc `npm run build:pages`. ZIP này không sao chép ảnh kỷ niệm gốc từ dự án vì chúng đã có sẵn ở repository.

## Âm nhạc YouTube

Video được chọn: https://www.youtube.com/watch?v=icHGPwEhMHo

Sau khi người nhận bấm **Bước vào khu vườn**, ứng dụng mở embed của đúng video thông qua `youtube-nocookie.com`. Trình phát được đặt trong một bảng nhạc nhỏ ở cuối cảnh (có nút bật/tắt). Trình duyệt hoặc chính YouTube có thể chặn autoplay, nhúng hoặc phát có tiếng. Không thể cam kết **phát có tiếng hoàn toàn tự động và ẩn player tuyệt đối** bằng YouTube embed; ứng dụng hiện phương án nhấn Phát trực tiếp khi cần. Để làm nhạc nền không hiển thị player, cần cung cấp một audio file có quyền sử dụng trực tiếp.

## Phạm vi và bằng chứng

Đây là **gói mã nguồn tích hợp (overlay)**, không phải ZIP của toàn bộ repository có hàng trăm MB ảnh gốc/video/game. Nó chứa **đủ tất cả file mới của trang** và phần tích hợp route/event; phải được lắp vào checkout hiện có bằng một lệnh. Do môi trường tạo artifact không truy cập được `npm`/GitHub qua mạng để tải toàn repo và dependency, chưa thể khẳng định đã chạy được production build Angular hay kiểm thử E2E trong checkout đầy đủ. Node contract tests và kiểm tra định dạng SVG đã được thực hiện trên package.
