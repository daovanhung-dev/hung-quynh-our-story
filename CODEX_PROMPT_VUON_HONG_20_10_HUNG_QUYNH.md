Jn

# CODEX IMPLEMENTATION PROMPT — KHU VƯỜN HỒNG 20/10 CỦA HÙNG & QUỲNH

Bạn là **Senior Angular + Three.js Engineer, 3D Technical Artist, Interaction Designer và QA Engineer**. Nhiệm vụ này là **IMPLEMENT END-TO-END**, không chỉ viết kế hoạch. Hãy thực sự khảo sát mã, triển khai, chạy build/test, sửa lỗi và bàn giao báo cáo.

## 0. Hai nguồn dự án và mục đích

**Repository đích (ỨNG DỤNG CHÍNH — chỉ repo này nhận thay đổi):**
https://github.com/daovanhung-dev/hung-quynh-our-story.git

**Repository tham khảo về phong cách mô hình thu nhỏ:**
https://github.com/xiaoninemao/japanese-miniature-scenes.git

Trang mẫu xem trước:
https://xiaoninemao.github.io/japanese-miniature-scenes/rainy-florist/

Mục tiêu: **thay chính xác giao diện xuất hiện sau khi người dùng bấm nút “Xem khu vườn của chúng ta” trong tính năng quà 20/10 hiện tại** bằng một **khu vườn hoa hồng isometric 3D/2.5D, dựng sẵn, hoàn chỉnh, siêu lãng mạn**, tôn vinh Ngày Phụ nữ Việt Nam 20/10, dành riêng cho Quỳnh. Giữ nguyên phần lá thư gốc, toàn bộ nội dung và trình tự đọc thư → bấm nút → vào khu vườn. Không tạo một website độc lập tách khỏi ứng dụng.

**Ý nghĩa yêu cầu “không thể thay đổi cấu trúc”:** Cảnh quan, lối đi, hoa, vị trí nội thất sân vườn là **bố cục cố định do nhà thiết kế tạo sẵn**; Quỳnh có thể xoay/zoom/pan, bật đèn, chạm hoa, mở thư, nghe nhạc và khám phá kỷ niệm nhưng KHÔNG có chế độ xây dựng/đặt/xóa/chuyển đồ vật.

## 1. Quy trình khảo sát bắt buộc — KHÔNG dự đoán vị trí nút

1. Trong working tree của ứng dụng chính, chạy `pwd`, `git status --short`, `git branch --show-current`, `node --version`. Không ghi đè, reset, stash hay xóa thay đổi chưa commit của người dùng. Đọc `AGENTS.md`, `.agent/CONTEXT.md`, `.agent/TASK_ROUTING.md`, `.agent/GITHUB_PAGES.md` và tài liệu đặc thù phù hợp.
2. Tìm đúng màn 20/10, bức thư gốc, route đang chạy và nút “Xem khu vườn của chúng ta” bằng tìm kiếm xuyên mã nguồn (cả Unicode không dấu và tên biến tiếng Anh). Ví dụ:
   - `rg -n -i 'xem khu vườn|khu vườn của chúng ta|bước vào khu vườn|october.?20|20.?10|rose.?garden|garden' src public docs test e2e || true`
   - Kiểm tra cả files chưa commit, component/template điều khiển state, sự kiện click, router, lazy component, các file từ phiên làm việc trước.
3. **Điểm quan trọng:** Nhánh `main` công khai quan sát được của repo chính hiện chưa có route 20/10 và chưa có nút trên. Có thể tính năng hiện tại nằm trong working tree local hoặc bản ZIP overlay chưa merge. Hãy ưu tiên working tree thực tế. Nếu không tìm thấy, tạo route/event 20/10 chuẩn Angular và triển khai luồng mới; tuyệt đối không tự ý chuyển `/our-home` thành vườn 20/10. Nếu thiếu bản thư nguyên văn, KHÔNG tự tạo thư giả hoặc sửa thư; ghi rõ blocker và chỉ yêu cầu đúng asset/nội dung thiếu.
4. Clone repo tham khảo vào thư mục tạm ngoài working tree (ví dụ `/tmp/japanese-miniature-scenes-20-10-reference`) để nghiên cứu kiến trúc; không copy cả monorepo vào thư mục `src` hay public production. Tập trung kiểm tra:
   - `scenes/rainy-florist/src/model.ts`
   - `scenes/rainy-florist/src/viewer.ts`
   - `scenes/rainy-florist/src/kit.ts`
   - `scenes/rainy-florist/src/config.ts`
   - `scenes/rainy-florist/src/types.ts`
   - `scenes/rainy-florist/tests/model.test.mjs`
   - các cảnh khác để học cách phối cảnh, mô hình tỉ mỉ, batching và animation.
5. **Kiểm tra giấy phép trước khi tái sử dụng**: tại thời điểm yêu cầu, chưa tìm thấy file LICENSE trong repo tham khảo. Đừng mặc định là MIT hoặc miễn phí sử dụng mã. Nếu chưa có giấy phép/quyền rõ ràng cho tác phẩm phái sinh và tái phân phối, chỉ dùng repo để nghiên cứu hành vi/góc nhìn; **tự triển khai mã, hình học và asset gốc tương đương**, không copy mã/tài nguyên upstream vào repo công khai. Nếu có sự cho phép, ghi nguồn và tuân thủ điều kiện giấy phép. Đây không phải lý do để ngừng triển khai phần có thể thực hiện hợp pháp.
6. Lập checklist tác động file, tiêu chí nghiệm thu và rủi ro, rồi bắt tay triển khai ngay. Không dừng ở báo cáo ý tưởng.

## 2. Creative direction — HÙNG ♡ QUỲNH · 20.10.2026

Tên trải nghiệm: **“Khu vườn của chúng mình — Gửi vợ yêu ngày 20/10”**.

Góc nhìn **orthographic isometric diorama**: toàn bộ khu vườn như một mô hình đất hình vuông/bo góc đặt giữa nền không gian tối hồng mận hoặc pastel kem; camera cố định ban đầu nhìn chéo từ trên xuống khoảng 35–45° so với mặt đất, nhìn được 2 cạnh bên của đế đất và toàn cảnh như hình ngôi nhà thu nhỏ mà người dùng đã gửi. Không dựng FPS, không first-person, không khu vườn SVG phẳng 2D. Dùng geometry 3D thật và Three.js.

**Bảng màu**: hồng phấn `#F8BBD0`, hồng sữa `#FCE4EC`, hồng đào `#F5A5B8`, hồng hoa hồng `#E85D83`, đỏ nhung `#B91C49`, đỏ đậm `#8C173B`, vàng nắng `#F9D89C`, kem `#FFF5E9`, xanh lá thanh `#749E76`, xanh nước `#7FCAD1`. Tổng thể **ấm, tươi, sang trọng, lãng mạn**, không tím đen game, không neon rực, không quá nhiều UI che khuất cảnh.

**Bố cục cố định, liền khối, có nhịp thị giác rõ ràng:**

- Tâm điểm: **cổng vòm trái tim lớn bện hoa hồng đỏ và hồng phấn**, hướng thẳng về camera, đặt ở trung tâm phía sau một chiếc ghế đôi gỗ/sắt thanh lịch. Trong lòng trái tim có **ảnh thật của Hùng & Quỳnh** (dùng media hiện có trong `MemoryService`, không AI hóa hoặc sửa khuôn mặt); crop giữ tỷ lệ, render qua plane texture hoặc overlay HTML neo theo tọa độ 3D, cẩn thận CORS/asset URL và memory cleanup.
- Hai bên là các **luống hoa hồng dày, được trồng có trật tự**: đỏ nhung nhiều nhất, xen hồng pastel và trắng kem vừa đủ tạo điểm nhấn. Hoa cao thấp tự nhiên, cánh hoa rõ nét, không phải một mảng đỏ liền. Có cây leo trên cổng vòm, bồn hồng thấp sát đường, các bụi hồng lớn ở góc.
- Lối đi bằng đá sỏi/đá lát màu kem tạo đường dẫn logic từ cổng nhỏ phía trước đến trái tim và ghế đôi; hai bên có đèn vườn, hàng rào gỗ thấp, chậu đất nung, bảng tên `Hùng ♡ Quỳnh` và `20 · 10 · 2026`.
- Góc phải phía sau: **ao/suối nhỏ Việt Nam** với mặt nước xanh biếc, cầu gỗ cong nhỏ, hoa súng/hoa sen và đốm nắng phản chiếu. Nếu diện tích hạn chế, chỉ làm một đoạn sông/ao xinh xắn trong đế, tuyệt đối không để nước cắt ngang đường đi bất hợp lý.
- Góc trái phía sau: **chòi nghỉ nhỏ mái ngói đỏ** lấy cảm hứng nhà vườn Việt Nam, giàn hoa hồng leo, rèm mỏng, đèn vàng ấm. Có thể có hai tách trà.
- Tiền cảnh và nền xa có các chi tiết **quê Việt mùa hè**: tre trúc, bờ cỏ, vài khóm lúa vàng, đom đóm, chuồn chuồn, cánh diều xa; chỉ đưa trâu hoặc chú bé chăn trâu nếu có thể tạo hình thẩm mỹ, cân đối và không cạnh tranh với hoa hồng/trái tim. Trọng tâm luôn là tình yêu của hai người, không biến thành bản đồ làng quê hoặc công viên xây dựng.
- Bướm trắng, bướm hồng, bướm vàng lượn nhẹ giữa các luống hoa; một đôi chim én/chim nhỏ bay vòng ở hậu cảnh (có animation cánh), không bay xuyên vật thể, không rung giật.
- Không gian có chiều sâu bằng bóng đổ, ambient occlusion phù hợp nếu khả thi, sương mỏng, ánh nắng xuyên lá và bloom vừa phải; chuyển động gió thật nhẹ ở lá và hoa.

**Chỉ tiêu chất lượng hoa hồng**:

- Mô hình bông hồng phải có cánh lớp ngoài, cánh cuộn ở giữa, đài hoa, lá và thân. Mỗi bông nhìn gần phải giống hoa hồng, không dùng sphere màu đỏ hoặc icon/emojis thay thế.
- Dùng `InstancedMesh`/mesh batching/LOD và dùng lại geometry + materials; có thể 300–1000 bông trên desktop, 100–350 bông trên mobile tùy kết quả profile GPU, nhưng đây là **mục tiêu mềm**. Đặt chất lượng hình ảnh, không che lối đi và khung hình quan trọng hơn số đếm. Chia vùng high/medium/low-detail để hoa ở tiền cảnh và quanh trái tim sắc nét hơn vùng xa.
- Mỗi luống có 3–5 biến thể kích thước, độ nở, góc nghiêng, sắc độ; các vị trí được seeded random nên BỐ CỤC BẤT BIẾN sau refresh.
- Không đặt các bông hồng xuyên nhau hoặc xuyên tường, lối đi, mặt nước; kiểm tra bounding boxes/va chạm cơ bản bằng logic thiết kế.

## 3. Tương tác với cảnh: CHỈ KHÁM PHÁ, KHÔNG SỬA CẢNH

Thiết kế tối thiểu 8 interaction hotspots, sử dụng raycasting trên mesh có `userData.interactionId` hoặc picking proxy riêng, không gán sự kiện cho toàn cảnh:

1. `heart-photo`: chạm cổng trái tim → ảnh đôi phóng nhẹ, hiện `Chồng thương vợ nhiều lắm ạ! ❤️` và tùy chọn xem ảnh kỷ niệm.
2. `rose-red`: chạm bông hồng đỏ → hoa mở cánh, cánh hoa bay, bật ra một lời thương ngắn.
3. `rose-pink`: chạm hồng phấn → thông điệp về sự dịu dàng và niềm tin.
4. `bench`: chạm ghế đôi → hiện lời hẹn: `Một ngày không xa, hai đứa mình sẽ ngồi cạnh nhau thật lâu.`
5. `letter-box`: chạm hộp thư → mở lại **bức thư 20/10 nguyên văn**, phải giữ nguyên nội dung, punctuation, emoji và ngắt đoạn.
6. `lantern`: chạm đèn vườn → bật/tắt đèn và chuyển mood chiều vàng → tối dịu, có nút trở về ánh sáng ban đầu.
7. `bridge-water`: chạm chiếc cầu/ao → gợn nước, hiện dòng chữ `Dù cách nhau ngàn dặm, thương nhớ vẫn tìm về nhau.`
8. `butterfly`: chạm hoặc chọn nút trợ năng tương ứng → bướm đậu lên hoa và hiện thông điệp ngắn.

Mỗi interaction phải có **lối tiếp cận bằng nút HTML có tên tiếng Việt** để dùng trên mobile, keyboard, hỗ trợ màn hình đọc; không bắt buộc click trúng một cánh hoa vài pixel. Không popup bất ngờ khi rê chuột; lựa chọn bằng click/tap. Modal có Escape để đóng, focus management và không gây scroll lock lỗi khi quay lại.

Các điều khiển camera: kéo xoay, chụm zoom, pan hai ngón; nút `Về góc nhìn ban đầu`, `Xem toàn cảnh`, `Tạm dừng chuyển động`, `Mở lại thư`, `Bật/tắt nhạc`. Giới hạn camera không chui dưới đế, không zoom xuyên vật thể, không làm mất mô hình khỏi khung hình. Không phát tự động nhạc có tiếng trước khi người dùng bấm nút.

## 4. Luồng trải nghiệm và tích hợp Angular

- Giữ route/event 20/10 **đang có ở working tree** và bố cục thư hiện tại. Không tạo trùng route/event. Nếu chưa có, thêm một mục `20/10 — Gửi người vợ yêu dấu` vào `EVENT_ITEMS` trong `src/app/core/content/hub.content.ts`, thêm route lazy-loaded `/october-20` trong `src/app/app.routes.ts` và xây dựng màn lễ kỷ niệm với bức thư từ nội dung gốc được cung cấp/đã lưu (không tự viết lại).
- Khi bấm **“Xem khu vườn của chúng ta”**: chuyển **trong cùng feature** sang scene mới (state transition hoặc Angular child route phù hợp), ẩn cảnh 2.5D cũ nếu có. Bức thư vẫn còn và được mở lại bằng `Mở lại thư`.
- **KHÔNG thay `/our-home`**: đó là ngôi nhà 3D sáu phòng riêng, tiếp tục hoạt động bình thường; không sửa `src/app/features/our-home/` ngoài trường hợp chia sẻ utility an toàn.
- Tạo các module có trách nhiệm rõ ràng (tên có thể điều chỉnh theo codebase):
  - `src/app/features/october-20/components/rose-garden-scene.component.ts` — mount/unmount Three.js.
  - `src/app/features/october-20/scene/rose-garden-world.ts` — hình học 3D & phân khu.
  - `src/app/features/october-20/scene/rose-model.ts` — procedural rose geometry/LOD.
  - `src/app/features/october-20/scene/garden-animations.ts` — bướm, chim, nước, gió.
  - `src/app/features/october-20/scene/garden-interactions.ts` — IDs, picking, raycaster.
  - `src/app/features/october-20/content/garden-messages.ts` — nội dung lời thương.
  - `src/app/features/october-20/components/garden-controls.component.ts` — nút điều khiển/accessible hotspots nếu cần.
  - Styles SCSS cùng feature, không làm rò rỉ CSS sang toàn website.
- Ưu tiên dùng dependency `three` có sẵn trong dự án chính (đã dùng Three.js 0.180.x) và API Angular standalone, không thêm Vue/React/Svelte, không nhúng nguyên trang Vite bằng iframe nếu có thể chuyển thành Angular feature. Không thêm backend/API/database.
- Với nguồn từ `japanese-miniature-scenes`, học mô hình `buildScene / viewer / config / geometry kit` và cách `OrthographicCamera`, nhưng phải bảo đảm quyền sử dụng; tránh bê nguyên toàn bộ source khi upstream không có giấy phép rõ ràng.
- Chỉ render khi scene có kích thước thật (ResizeObserver), giới hạn `devicePixelRatio` theo thiết bị; render loop nên tạm dừng khi tab hidden/offscreen nếu phù hợp. **Dispose** toàn bộ renderer, controls, geometries, materials, texture, composer, listeners, RAF, ResizeObserver khi Angular destroy để quay lại thư và vào scene nhiều lần không memory leak.
- Các mesh cần raycast độc lập không được nhập chung thành mesh tĩnh mất ID; tách picking proxy và animation mesh riêng. `InstancedMesh` có thể xử lý `instanceId` để truy ra nhóm hoa.
- Nếu WebGL không chạy, tạo fallback tĩnh ĐẸP và rõ thông báo/đường thoát, không có khung đen hoặc lỗi crash. Giữ được nút quay lại thư.

## 5. Ảnh đôi, nhạc, văn bản và bản quyền

- Dùng ảnh đôi đã có thông qua `MemoryService.getAllImageMedia()` và có thể tham khảo `OUR_HOME_PHOTO_IDS`/`selectOurHomePhotos` trong `src/app/features/our-home/content/photo-selection.ts`. Các ID gợi ý: `2026-01-04-img-3745`, `2026-01-04-img-7226`, `2026-01-04-img-7230`, `2026-01-04-img-7235`. Kiểm tra id thực tế trước khi dùng. Ưu tiên `displaySrc`/`mediumSrc` và fallback có chủ đích. Không dùng ảnh người ngẫu nhiên; không đưa base64 khổng lồ vào TS. Giữ nguyên gương mặt.
- Nếu nhạc YouTube hiện đã tồn tại trong feature, giữ hoạt động qua thao tác `Xem khu vườn của chúng ta`/nút `Bật nhạc`, tôn trọng autoplay policies, iframe embed và quyền người dùng điều khiển. Link người dùng chọn: `https://www.youtube.com/watch?v=icHGPwEhMHo`. Không dùng thủ thuật trích xuất audio trái phép hoặc khẳng định autoplay luôn có tiếng; không che hoàn toàn trình phát vi phạm yêu cầu của nền tảng. Có fallback phát/tắt nhạc.
- Bức thư 20/10 đã được người dùng soạn rất dài, **cấm tóm tắt/cắt nội dung/chỉnh văn phong**. Lấy đúng source hiện có trong local working tree/overlay; nếu không tồn tại, ghi blocker thay vì tự sáng tác bản thay thế.
- Toàn bộ nội dung giao diện bằng tiếng Việt, sử dụng dấu chuẩn. Các nhãn tình yêu thân thương, không quá sến và không đưa lời nói mới vào thay nội dung thư.
- Không công khai asset bí mật hoặc thông tin cá nhân mới trên GitHub Pages. Ghi nhận source/attribution hợp pháp của external assets nếu có.

## 6. Hiệu năng, chất lượng và kiểm thử

- Mục tiêu desktop mượt, mobile vẫn dùng được. Chọn chất lượng adaptive theo GPU/viewport; ưu tiên số draw calls thấp, giới hạn shadow-casting, geometry reuse, texture sizes hợp lý, culling và LOD; tránh sử dụng 1000 Mesh riêng nếu có thể InstancedMesh.
- Chỉ dùng postprocessing Bloom có điều tiết để hoa **sắc nét**, không làm cánh hoa trắng bệch. Dùng SRGB, tone mapping và ánh sáng chiều tự nhiên. Trên mobile giảm mật độ hoa và postprocessing trước khi giảm độ rõ nét của trái tim/ảnh đôi.
- Xử lý desktop 1440×900, laptop 1366×768, mobile 390×844, mobile nhỏ 360×740. Không có scroll ngang, không che khuất ấn phẩm trái tim ở màn nhỏ; tạo góc camera responsive.
- Tôn trọng `prefers-reduced-motion`: dừng chim/bướm/gió/hoa bay, nhưng vẫn thấy đầy đủ scene và tương tác được.
- Viết unit/contract tests cho: tồn tại route & event, nút đi vào garden, scene tạo đúng đối tượng, danh sách hotspot unique, ảnh đôi/fallback, camera constraints, no-edit mode, được dispose, thư không thay đổi, và reduced-motion.
- Viết E2E Playwright cho luồng: `/events` → 20/10 → đọc thư → `Xem khu vườn của chúng ta` → scene ready → xoay/zoom → chạm hoa → chạm hộp thư → xem lại thư → về vườn → quay lại sự kiện. Nếu source 20/10 hiện chưa tồn tại, hoàn thiện scaffold khi có nội dung gốc.
- Chạy và sửa lỗi thật: `npm test`, `npm run check:scripts`, `npm run build:pages`, `npm run test:e2e` phù hợp điều kiện môi trường. Đặc biệt kiểm tra GitHub Pages base path `/hung-quynh-our-story/`, reload route trực tiếp, ảnh WebP và textures, URL nhạc, console warnings. Không ghi "pass" nếu chưa chạy hoặc test bị skip.
- Sau chạy scripts media, kiểm tra `git status`/diff và không commit file generated không liên quan; không chạy `npm run migrate:memories`.

## 7. Quy trình thực thi bắt buộc

1. Audit working tree và tìm đúng nút/luồng hiện tại.
2. Clone/upstream-reference → nghiên cứu camera/model/kit/rendering và xác minh license.
3. Chọn cách xây scene hợp pháp và ghi ngắn gọn lý do trong `docs/tasks/` hoặc worklog phù hợp.
4. Implement geometry + bloom + responsive 3D diorama, dựng bố cục vườn cố định cực kỳ chi tiết.
5. Implement hotspots, ảnh đôi, overlay UI, mở lại thư, nhạc có điều khiển, fallback và teardown.
6. Tích hợp đúng click handler nút `Xem khu vườn của chúng ta`, không thay các trang không liên quan.
7. Chạy build + test + E2E; sửa toàn bộ lỗi tự quan sát được.
8. Nếu có khả năng chụp ảnh trình duyệt, chụp ít nhất góc desktop và mobile, kiểm tra mô hình có thực sự **có chiều sâu isometric** và hoa hồng đủ đẹp. Nếu hình chưa đẹp, tiếp tục cải tiến đến khi đạt, không dừng vì TypeScript build pass.
9. Báo cáo: file đã thay đổi, nguồn/giấy phép, cách chạy thử local, đường dẫn trên Pages sau deploy, số object/hoa high–medium–low detail, kết quả tests, hạn chế còn lại. **KHÔNG tự push lên main hoặc deploy khi chưa được người dùng yêu cầu.**

## 8. Tiêu chí nghiệm thu cuối cùng (Definition of Done)

[ ] Trang 20/10 được mở từ `/events` (hoặc giữ mục event hiện tại nếu đã có), không tạo trùng.
[ ] Bức thư dài **được giữ nguyên từng chữ** và mở ra trước khi vào vườn.
[ ] Nhấn chính xác `Xem khu vườn của chúng ta` → khu vườn 3D mới, không còn scene cũ.
[ ] Camera mở đầu là isometric orthographic nhìn được toàn bộ **mô hình vườn thu nhỏ có đế đất**.
[ ] Bố cục sắp xếp sẵn, chất lượng thẩm mỹ cao; không có build/edit/delete mode.
[ ] Hàng trăm bông hồng đỏ/hồng được tối ưu, rõ cánh, phân tầng, không xuyên nhau; trái tim ảnh đôi ở giữa.
[ ] Thể hiện bối cảnh Việt Nam 20/10 bằng ngói đỏ, tre, sen, gió nhẹ, nắng hè và bảng tiếng Việt; không sao chép nguyên vườn Nhật.
[ ] Có bướm, chim bay, ánh nắng và những vật thể có thể nhấp/tap, tương tác thực tế chứ không chỉ là các nút trang trí.
[ ] Mobile và desktop hoạt động; WebGL failure fallback, keyboard, `prefers-reduced-motion` đầy đủ.
[ ] Không phá `/our-home`, `/timeline`, `/birthday`, `/museum`, `/love-fight` và những feature khác.
[ ] Không đưa code/asset không có quyền sử dụng lên repo công khai.
[ ] Build Pages và các tests phù hợp chạy thành công, báo cáo trung thực nếu còn blocker.

**Ưu tiên cao nhất: CẢNH PHẢI THẬT ĐẸP. Không làm bản prototype sơ sài, không dùng placeholder box/emoji làm hoa. Xây một món quà Hùng thực sự tự hào khi gửi cho vợ Quỳnh.**
