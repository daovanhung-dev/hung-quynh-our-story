# MASTER PLAN — TÁI THIẾT KẾ NGÔI NHÀ 3D LIỀN KHỐI CỦA HÙNG & QUỲNH 🏡

**Tên tài liệu:** `OUR_HOME_3D_UNIFIED_HOUSE_CODEX_LUNA_PLAN.md`  
**Dành cho:** Chủ sản phẩm & AI coding agent (Codex 6 Luna)  
**Ngày khảo sát:** 14/10/2026 (múi giờ Việt Nam)  
**Repository:** <https://github.com/daovanhung-dev/hung-quynh-our-story>  
**Trang cần nâng cấp:** <https://daovanhung-dev.github.io/hung-quynh-our-story/our-home>  
**Nhánh đọc:** `main` · Git tree SHA `86a79bd18f32f8ac4719f08f990f7f69fe9f3c35` (thời điểm khảo sát)  
**Trạng thái:** **ĐẶC TẢ VÀ KẾ HOẠCH; chưa triển khai, chưa sửa repository, chưa push/deploy.**

> **Product vision:** “Đây không phải sáu bức tranh đặt cạnh nhau. Đây là một ngôi nhà duy nhất — nơi tất cả các phòng, ánh sáng, vật dụng và những điều chồng muốn dành cho vợ đều thuộc về cùng một không gian.”

---

## 0. QUAN TRỌNG: PHẠM VI KHẢO SÁT & TIÊU CHÍ SỰ THẬT

### 0.1 Đã kiểm tra trực tiếp

- Metadata repository qua GitHub; cây thư mục đầy đủ của `main`, package, agent context, route, model, content, builder 3D, component Three.js, SCSS, E2E, asset README và worklog.
- Đã đọc **hình ảnh thực tế** (không chỉ đoán tên file) của đủ **sáu WebP nguồn**, cùng kích thước **1024 × 1024 px**. Tất cả là artwork *2.5D/isometric render*, không phải ảnh đa góc có dữ liệu depth, mesh hoặc HDR gốc.
- Cấu trúc ứng dụng hiện tại: **Angular 22 standalone + TypeScript 6 + Three.js 0.180.0**, `OrbitControls`, lazy route `/our-home`, 18 tương tác của sáu khu vực, fallback ảnh WebP → SVG → CSS, album kỷ niệm, năm lá thư, nhạc, đồng hồ Việt–Nhật, lưu tiến trình trình duyệt.
- `house-3d-room.ts` hiện dựng **một `THREE.Group` theo `roomId`**; khi chuyển phòng, `house-scene.component.ts` gọi `disposeRoomModel()` rồi `createHouse3DRoom(...)`. Vì vậy mô hình 3D có thể xoay nhưng **các phòng đang tồn tại độc lập, chưa phải một house scene thống nhất**.
- `house-scene.component.ts` hiện tạo hemisphere light + directional light dùng chung cho *phòng đang xem*; `lampOn` điều khiển một `activeLamp` mỗi lần, chưa có registry ánh sáng toàn nhà.

### 0.2 Giới hạn khách quan

- Không truy cập được DOM/screenshot **trực tiếp của bản GitHub Pages đang chạy** bằng công cụ xem web trong lượt khảo sát này. Đánh giá **implementation hiện tại dựa trên mã nguồn `main`, asset, tài liệu worklog và E2E**, không khẳng định site production đã đồng bộ với commit mới nhất. Worklog mô tả các bản 3D được xem cục bộ và có lúc chưa deploy.
- **Không có phép dựng ngược 3D chính xác 100% từ duy nhất một ảnh cho mỗi phòng.** Mặt sau vật thể, tường bị khuất, độ sâu, roughness và phân bố năng lượng ánh sáng không xác định duy nhất. Trong dự án này, “giống 100%” được chuyển thành **mục tiêu fidelity cao với kiểm kê đầy đủ các chi tiết thấy được**, matching góc camera chuẩn theo từng ảnh, đánh giá ảnh đối chiếu, và có quy trình duyệt sai khác. Không cam kết tất cả góc camera khớp tuyệt đối một hình 2D.
- Ánh sáng trong file WebP **đã hòa/baked vào pixel**; không có light pass hay lightmap riêng. Chúng ta có thể **cắt vùng ánh sáng, đo màu sáng tương đối, tạo bản đồ mask xấp xỉ**, rồi xây dựng nguồn sáng 3D tương ứng. Không được mô tả light map suy luận như dữ liệu gốc/trích xuất vật lý chính xác.
- Tất cả các số đếm ở phần ảnh là **số vật thể phân biệt nhìn thấy được tại độ phân giải 1024 px**. Chỗ khó nhìn ghi rõ `~` (ước lượng), `≥` (ít nhất), `?` (chờ crop xác minh). Không giả vờ xác định số lượng cây lá, viên gạch hoặc điểm sáng skyline từ một ảnh tổng.

### 0.3 Thứ tự nguồn sự thật dành cho Codex

1. Source/config/test hiện tại, `git status`, asset gốc, screenshot chạy thực tế tại thời điểm Codex thi hành.
2. `AGENTS.md`, `.agent/CONTEXT.md`, `.agent/TASK_ROUTING.md`, `.agent/PROJECT_MAP.md`, `.agent/GITHUB_PAGES.md`.
3. Tài liệu **này** cho yêu cầu nâng cấp 3D liền khối; khi sai khác với source hiện tại, Codex báo cáo trước khi sửa.
4. `docs/worklog/our-home-implementation.md` để hiểu lịch sử thay đổi.
5. `docs/tasks/HUNG_QUYNH_OUR_HOME_IMPLEMENTATION_PLAN.md` là spec P0 cũ (ban đầu chủ đích 2.5D) — **không dùng nó để phủ nhận yêu cầu 3D mới**.

---

# PHẦN I — CHẨN ĐOÁN SOURCE THẬT

## 1. Kiến trúc đang có

| Thành phần hiện hữu | Đường dẫn chính xác | Vai trò / tình trạng | Hướng xử lý |
|---|---|---|---|
| Định tuyến | `src/app/app.routes.ts` | lazy route `/our-home` | Giữ nguyên route, không tác động route khác. |
| Page/flow | `src/app/features/our-home/our-home.page.ts` | intro, dialog, stamp, ảnh, thư, điều hướng | Giữ business logic; thêm house mode + camera focus + tương tác phòng liền mạch. |
| Scene controller | `src/app/features/our-home/components/house-scene.component.ts` | Three renderer, OrbitControls, raycasting, resize, lifecycle, fallback | Refactor từ scene đổi từng phòng sang **một scene toàn nhà**. |
| Builder hiện tại | `src/app/features/our-home/components/house-3d-room.ts` (~801 dòng) | procedural low-poly room độc lập | Giữ bản backup/compatibility, tách thành room interior factories và house assembler. |
| UI scene | `src/app/features/our-home/components/house-scene.component.scss` | canvas vuông, nút xoay, hotspot, fallback | Thiết kế giao diện nhập vai trên desktop và mobile. |
| Điều hướng cũ | `components/room-navigation.component.ts` | danh sách 6 khu vực | Giữ đường vào tự do, bổ sung minimap + nhìn tổng thể. |
| Dữ liệu room | `content/room-map.content.ts` | 6 IDs, **18 hotspots = 3/phòng** | Giữ ID, action, payload; mở rộng tọa độ thế giới và liên kết phòng. |
| Model | `models/our-home.model.ts` | type `HouseRoomId`, progress V1 | Thêm World/Light/Object types riêng; không phá progress V1. |
| Asset | `public/our-home/rooms/{name}-isometric.webp` | 6 ảnh gốc 1024 px | **Bất biến**, dùng làm truth-reference và fallback. |
| SVG | `public/our-home/rooms/{name}.svg` | 6 fallback | Giữ. |
| UI content | `content/house-copy.content.ts`, `content/letters.content.ts` | thông điệp cá nhân | Không sửa nội dung/lời văn đã được duyệt. |
| Kỷ niệm | `content/photo-selection.ts`, `MemoryService`, `PhotoViewerComponent` | bốn ảnh kỷ niệm đã chọn | Giữ nguồn dữ liệu, không tự sao chép ảnh thật vào model mới. |
| Nhạc | `components/house-music-player.component.ts` | phát theo thao tác người dùng | Giữ gesture gate, mute, vòng đời âm thanh. |
| Thời gian | `services/house-time.service.ts`, `components/two-clocks.component.ts` | VN/JP time | Giữ IANA timezone, không hardcode giờ. |
| Tests | `test/our-home-content.test.mjs`, `e2e/our-home.spec.ts` | room actions, intro, fallback, E2E | Mở rộng theo *world model*, screenshots, lights, cửa, camera. |
| Pages | `scripts/prepare-static-host.mjs`, `scripts/verify-static-artifact.mjs`, `.github/workflows/deploy-pages.yml` | static build `/hung-quynh-our-story/` | Giữ base path, thêm verify file `.glb`/manifest nếu phát sinh. |

### 1.1 Các vấn đề cụ thể trong mã

1. `createHouse3DRoom(roomId, lampOn)` tạo group mới theo `switch` cho mỗi room; không có map world, không có shared wall, không có cổng thông phòng.
2. `addShell(...)` vẽ **sàn riêng, hai bên tường + tường sau** cho nhiều phòng (tọa độ local như `x=±3.12`, `z=-2.4`). Nếu ghép nguyên group, sẽ tạo *tường chồng, sàn nối giả, phòng bị bít*.
3. Builder exterior `addEntrance(...)` tạo **căn cottage hoàn chỉnh đứng một mình** (mái, ống khói, cổng, sân). Muốn nhà chung phải thay bằng **front façade + porch + roof shared**, không đặt nguyên “nhà con” trong một “nhà mẹ”.
4. Scene chính chỉ nắm `roomModel` và `roomAnchors`; khi chuyển room gọi `disposeRoomModel()`. Các đèn/đồ vật ở phòng cũ mất khỏi scene nên không có cảnh nhìn xuyên nhiều phòng.
5. UI tự hào “360°” nhưng hiện là **xoay camera quanh một diorama**; góc phía sau phòng không có nội thất/không gian liền mạch như một game world.
6. Mô hình hiện dựng đơn giản so với ảnh: vị trí bàn máy đĩa của living lệch (source đặt trên console bên phải, ảnh đặt trên bàn giữa phòng); living có 3 tranh tường trong code so với **5 tranh tường phân biệt rõ** trong reference; entrance code có 2 đèn tường còn ảnh thấy **1 đèn trước nhà**; kitchen code chưa tái hiện đúng chụp đèn thả; bedroom source code đặt hộp thư sát đèn trên nightstand, ảnh có **hộp trang sức hồng trên tủ ngăn kéo**, còn nightstand là đèn và sách; balcony code có 15 mesh bóng fairy lights nhưng không phải 15 nguồn chiếu sáng thực.
7. `activeLamp` là một con trỏ `PointLight`, `ngOnChanges` dùng intensity chung 1.55/0.08; cần tách theo ID, kiểu đèn, tỏa sáng và trạng thái từng khu vực.
8. Một số ảnh là **ngày** (bếp có nắng chiếu), một số ảnh là **đêm** (phòng ngủ, study, balcony). Cần mood toàn nhà nhất quán nhưng có chế độ **Reference Lighting** để so khớp từng ảnh gốc.
9. `our-home.page.ts` có state room riêng. Thay đổi camera không được làm mất localStorage progress, stamps, quà hay 5 lá thư.

### 1.2 Quyết định kỹ thuật

**Chọn kiến trúc hybrid Three.js + GLB/GLTF (khi cần độ trung thực cao) + procedural details tái sử dụng.**

- **Runtime:** dùng Three.js sẵn có, Angular shell sẵn có. KHÔNG tự ý đổi toàn bộ app sang React/React Three Fiber, Babylon.js hay Phaser.
- **Nguồn mô hình:** ưu tiên xây mô hình high-fidelity trong Blender hoặc bằng procedural modeling tinh chỉnh, xuất GLB cho nội thất phức tạp; Three.js lắp ghép, điều khiển, ánh sáng và hotspot. Có thể hoàn thành bước đầu bằng procedural geometry, nhưng không được tuyên bố primitive boxes đủ đạt chất lượng ảnh.
- **Ảnh tham chiếu:** giữ nguyên sáu WebP và SVG. Trích crop các vật thể nhìn thấy được để làm bảng so sánh. Không dùng WebP như ảnh nền giả trong chế độ 3D rồi gọi đó là model 3D.
- **Trọng tâm kỹ thuật:** shared coordinate system, single scene, one floorplan, door portals, shared wall geometry, room-specific meshes, camera tour, lighting rig, rendering fidelity, test định lượng và duyệt mắt.
- **Render fallback:** nếu WebGL hỏng hoặc máy quá yếu, dùng WebP cùng nút chuyển phòng hiện tại để trải nghiệm tình cảm vẫn hoạt động.

---

# PHẦN II — KIỂM KÊ 6 ẢNH GỐC: NỘI THẤT, VI CHI TIẾT & ÁNH SÁNG

## 2. Quy tắc kiểm kê bắt buộc

- Mỗi asset cần một dòng **asset manifest**: `id`, `room`, `referenceFile`, `type`, `visibleCount`, `quantityConfidence`, `pixelBbox`, `material`, `baseColor`, `sizeEstimate`, `worldTransform`, `detailRequirements`, `lightingInteraction`, `interactiveHotspot`, `referenceCameraVisible`, `qaStatus`.
- Mỗi đồ vật lặp lại phải có **instance ID riêng**, ví dụ `living.wall-art.01` tới `.05`, `balcony.fairy-light.01` tới `.NN`. Lá cây/hoa có thể instancing theo cụm nhưng phải bảo toàn dáng rủ và mật độ của ảnh.
- Số có dấu `~`, `≥`, `?` là ngưỡng kiểm kê sơ bộ **cần crop và đối chiếu** trước khi đóng manifest; cấm Codex đổi chúng thành số “xác nhận” không có bằng chứng.
- Mọi đối tượng không thấy mặt sau cần đánh dấu `occludedGeometry: inferred`; mặt thấy trực tiếp là `observed`. Các phép đo pixel không phải mét thật.

### 2.1 Danh sách asset đã đọc

| ID | Source path | Kích thước ảnh | Vai trò |
|---|---|---|---|
| REF-ENT | `public/our-home/rooms/entrance-isometric.webp` | 1024×1024 | Exterior cottage, sân và lối vào |
| REF-LIV | `public/our-home/rooms/living-isometric.webp` | 1024×1024 | Góc khách tông hồng, máy đĩa than |
| REF-KIT | `public/our-home/rooms/kitchen-isometric.webp` | 1024×1024 | Bếp gỗ sáng, nắng qua cửa sổ |
| REF-STU | `public/our-home/rooms/study-isometric.webp` | 1024×1024 | Góc học tập ban đêm, đèn bàn |
| REF-BED | `public/our-home/rooms/bedroom-isometric.webp` | 1024×1024 | Phòng ngủ pastel, đèn đầu giường |
| REF-BAL | `public/our-home/rooms/balcony-isometric.webp` | 1024×1024 | Ban công hướng ra thành phố, trăng và ánh đèn |

## 3. REF-ENT — SÂN TRƯỚC, MẶT TIỀN NHÀ

**Tạo hình:** ngôi cottage ấm, mái ngói terracotta đỏ hồng có hai mái dốc, không gian mô hình đặt trên nền thảm cỏ/cốt sân vuông, ánh vàng hắt từ trong cửa sổ, nền cảnh đỏ tím tối; ảnh nhìn 3/4 hơi từ trên xuống.

**Kiểm kê vật thể (quan sát):**

| Nhóm | Vật thể và lượng cần dựng | Chi tiết không được lược bỏ |
|---|---|---|
| Kết cấu | 1 mặt tiền trát kem, mái dốc 2 phía ghép 1 đỉnh, **1 ống khói gạch**, các dầm/gờ gỗ | Mái ngói từng hàng lệch, texture gạch, đường viền mái, gờ hiên, vữa tường loang nhẹ, mép gỗ rõ nét. |
| Cửa | **1 cửa chính gỗ** với ô kính 4 phần ở gần đầu cửa; 1 bộ tay nắm/khóa | Cánh cửa có vân gỗ, khung cong, thanh nan, ánh sáng xuyên kính; cửa có bản lề và trạng thái mở khi vào. |
| Cửa sổ | **2 cửa sổ mặt hông** đang thấy (bên trái và bên phải), có song và rèm | Ít nhất **2 chụp đèn/bóng sáng bên trong**, bậu cửa, chậu cây nhỏ; cửa phải là hình học có chiều sâu và phát sáng từ phòng trong. |
| Đèn | **1 đèn tường ngoài hiên nhìn thấy rõ**, **2 đèn bàn bên trong cửa sổ nhìn thấy** | **3 fixture quan sát được**; vật liệu thủy tinh ấm, halo quanh 1 đèn hiên + glow trong hai cửa, ánh sáng lan lên lớp vữa/tường/cây. KHÔNG nhân đôi sconce chỉ vì code cũ có 2. |
| Trang trí | **1 bảng tên treo cạnh cửa**, **1 hộp thư hồng** có trụ và cờ, **1 thảm chùi chân** | Bảng tên viền uốn và ốc nhỏ; hộp thư bo cong, khe bỏ thư, núm và lá cờ. |
| Cổng/sân | Hiên gỗ với **2 bậc thềm**, ~5–6 phiến đá lát lối đi, hàng rào gỗ ngắn hai bên | Có bề dày, vân gỗ, cạnh đá không đều, bóng chạm nền, khe đất. |
| Thực vật | Giàn hoa hồng rủ trên mép mái trái; **2 chậu cây lớn gần lối cửa**, luống hoa hồng/trắng/vàng/tím, dây leo cạnh cửa sổ, 1 cây cảnh cao bên phải | Cành/vòng lá có chiều sâu, không dùng một khối cầu xanh thay cây; hàng chục hoa nhỏ **theo cụm**, không cần một mesh riêng cho từng cánh. |

**Đèn và vùng sáng bắt buộc trích:**

- `ENT-L01 / porch-sconce`: tâm gần **(646, 377) px**, độ sáng vàng cam, vùng halo khoảng (595..708, 315..458), đổ sáng lên tường kem và nhành oải hương dưới đèn; bóng tối nhẹ đằng sau đèn.
- `ENT-L02 / window-left-interior`: chụp đèn ấm **~(242, 462) px**, halo trong vùng kính bên trái; có ánh vàng phản vào song cửa và rèm.
- `ENT-L03 / window-right-interior`: chụp đèn ấm **~(770, 425) px**, halo cửa sổ bên phải; ánh hắt ấm lên khung gỗ, cây nhỏ bậu cửa.
- `ENT-A01 / environment`: ánh hắt vàng trên mái ngói, bồn cây và bậc thềm là **bounced light/baked look**, không tính là fixture riêng.

**Lưu ý kết nối:** `entrance` là **mặt tiền + hiên + sân của cùng tòa nhà**, không còn được dựng bằng một house module tách rời. Mở cửa hiên phải nhìn xuyên được vào `living`.

## 4. REF-LIV — PHÒNG KHÁCH ẤM HỒNG

**Bố cục:** góc phòng 2 vách phía sau, sàn gỗ, sofa hồng bên trái, ghế đơn kem bên phải, bàn trà trung tâm trên thảm hoa văn hồng kem; ánh sáng cam kiểu chiều tối.

| Nhóm | Vật thể và lượng cần dựng | Chi tiết bắt buộc |
|---|---|---|
| Ghế | **1 sofa dài hồng**, **1 ghế bành kem có tay gỗ**, **1 pouf len tròn hồng** | Sofa có tay, lưng và nệm phân khối; đường may/vân vải, gối rũ tự nhiên, pouf có sợi dệt/vòng đan. |
| Textile | Sofa có ≥3 gối vuông/hoa, **1 chăn len trắng rủ**; ghế đơn có **1 gối + 1 khăn/throw hồng** | Gối giữa hình hoa nhiều cánh; chăn có nếp gấp và tua rua chứ không chỉ là hộp. |
| Bàn | **1 bàn trà thấp gỗ** ở giữa; **1 bàn tròn nhỏ** bên trái sofa; **1 tủ console dài** sau sofa/ghế | Chân gỗ thon, góc bo, mặt bàn mỏng, ngăn tủ nan/cánh mây. |
| Máy nhạc | **1 mâm đĩa than nằm trên bàn trà**, **1 đĩa vinyl**, 1 cần kim, nắp hộp mở, nút/cạnh kim | **Không đặt máy đĩa trên tủ bên phải như code cũ** nếu mục tiêu là giống reference. |
| Trang trí trên bàn | **1 cốc**, **1 lọ hoa nhí**, chồng **~2 quyển sách**, **1 nến trên bàn** | Lòng cốc, lưỡi đĩa và bóng đổ, nến có bấc. |
| Tranh | **5 khung tranh trên tường sau sofa**: cụm 2 nhỏ trái + tranh phong cảnh lớn giữa + 2 phải; **1 khung tranh tựa tủ** | Tổng **≥6 tranh nhìn thấy**; hình trong tranh có màu/nhịp gần ảnh, không tái dùng một texture cho cả 6. |
| Kệ, sách | Kệ nổi chạy ngang bên phải (1 cụm), kệ dưới có chồng đĩa vinyl/sách (~nhiều) | Gáy sách kích thước thay đổi, nhiều chậu leo/dây rủ, vật gốm nhỏ. |
| Cây | 1 cây monstera lớn góc phải, 1 cụm cây cạnh sofa trái, chậu nhỏ trên kệ và console (~5–8 chậu phân biệt) | Lá xẻ của monstera, dây leo từ trên kệ, bóng lá trên vách. |
| Thảm | 1 thảm vuông hồng-cream họa tiết hình học và tua rìa | Nhiều tầng sợi/hoa văn, nằm dưới chân bàn/ghế. |

**Sổ đèn và phát sáng:**

- `LIV-L01 / tripod-floor-lamp` **1 đèn sàn lớn** bên phải, tâm chụp **~(807, 316)**: chụp kem sáng, rìa mềm, tường bên phải có **mảng vàng nhạt mạnh**, dải rọi rộng xuống ghế và cây.
- `LIV-L02 / small-table-lamp` **1 đèn bàn nhỏ** trên console, tâm **~(678, 390)**: halo cục bộ lên kệ, khung tranh nhỏ, kệ gỗ và lá cây gần.
- `LIV-C01 / side-candle` **1 nến** trên bàn tròn nhỏ bên trái, tâm **~(177, 528)**: lửa vàng nhỏ, ánh vàng lên gỗ và lá.
- `LIV-C02 / coffee-candle` **1 nến** trên bàn trà, tâm **~(481, 629)**: vùng vàng hẹp, glow phản vào sách/vinyl.
- `LIV-E01 / shelf-glow-object`: **1 vật trang trí sáng như quả cầu** trên kệ cao, tâm **~(598, 228)**; phân biệt `decorative emissive` với electric fixture cho tới khi crop xác nhận.
- **Tổng chắc chắn**: 2 đèn điện + 2 nến + 1 đồ trang trí phát sáng. Không tính mảng phản xạ như bóng đèn mới.

**Liên thông:** sofa không chắn cửa phía trái sang study; tủ console sát vách trong, có lối rộng ≥0.9 scene units sang kitchen và cửa hiên gần trung tâm.

## 5. REF-KIT — CĂN BẾP NẮNG VÀNG

**Bố cục:** hệ tủ bếp gỗ chữ L, cửa sổ sáng bên trái, bếp lò ở tường sau, tủ lạnh hai cánh bên phải, bàn ăn hai người gần phía trước, sàn gạch màu hồng đất.

| Nhóm | Vật thể và lượng | Chi tiết phải có |
|---|---|---|
| Tủ/kệ | 1 hệ tủ bếp **chữ L** (nhiều khoang + hộc kéo), 2 tầng kệ gỗ mở tại góc tường | Tay nắm đồng, gờ panel, bản lề, gạch backsplash có ron nhỏ. |
| Bồn rửa | 1 bồn sứ lớn màu kem, 1 vòi cong đồng, 1 khăn kẻ sọc vắt trước bồn | Lòng chậu âm sâu, bóng nước nhẹ, các đầu vòi. |
| Nấu ăn | 1 bếp lò/oven, 4 núm điều khiển nhìn thấy gần, **1 ấm nước kim loại** trên bếp, **1 máy hút mùi** trên đầu | Bếp nhiều họng, cánh lò có ô kính và tay nắm, tay cầm ấm, núm nắp. |
| Dụng cụ | Rail treo **~3 chảo** (màu đồng, xám/xanh), cốc gỗ cắm ≥3 muỗng vá; lọ/gia vị nhiều cái | Tay treo và cán dài nhỏ rõ nét, dụng cụ có độ dày. |
| Tủ lạnh | **1 tủ lạnh kem hai tầng/cánh**, **1 note trắng** gắn bằng nam châm | Tay nắm kim loại đồng, bo tròn góc, note không giả chữ cá nhân chưa có. |
| Bàn ăn | **1 bàn vuông/bo góc**, **2 ghế gỗ nệm hồng**, **2 bộ đĩa/bát**, **2 cốc**, **2 lót đĩa**, **1 bình hoa** | Chỉ 2 người; bát có lòng, ly có quai, hoa nhỏ và khăn/lót không phẳng lì. |
| Thực phẩm | 1 bát trái cây cam/đỏ, 1 thớt dựng, ít nhất 1 bình/lọ cạnh cửa sổ | Có cạnh, viền, cuống quả. |
| Cửa sổ | 1 cửa kính lớn chia ô, 1 rèm cuộn kem | Vệt nắng có hình ô cửa trên sàn gạch, vùng vàng xuyên qua lá.
| Dệt/sàn | 1 thảm sọc đỏ-cream cạnh bồn; sàn gạch ô vuông có ron rõ | Contact shadow chân bàn/chân ghế, gạch đổi sắc nhẹ. |
| Cây/chậu | Nhiều chậu thảo mộc nhỏ trên kệ, bàn bếp, bậu cửa (~9–13 chậu/cụm thấy được) | Một số lá rủ dài; không sao chép chậu/cây y hệt. |

**Ánh sáng:**

- `KIT-L01 / pendant-light`: **1 đèn thả trần chụp kim loại hồng/đồng**, tâm **~(719, 204)**, mặt trong sáng kem, quầng ấm ngay dưới chụp, hắt vàng lên vách và mặt gỗ gần bếp.
- `KIT-SUN01 / window-key`: **1 vùng sáng mặt trời qua cửa sổ** bên trái (không phải đèn điện): tia xiên màu vàng buổi sáng/chiều, projected four-pane window pattern ở vùng sàn gần **(330..510, 710..845)**, sáng trên bồn và lá.
- `KIT-? / small-glow`: một vài điểm vàng trên mặt bếp/kệ có thể là **nến nhỏ, đèn trang trí, hoặc highlight do render**. **Chưa đủ căn cứ để ghi thêm electric lamp**; tạo crop zoom và phân loại bằng manifest trước khi model hóa.
- Tổng fixture điện **xác nhận bằng ảnh: 1**, cộng **1 cửa sổ nắng chủ đạo**.

**Liên thông:** kitchen phải có cửa thông living qua tường chung; không bít lối bởi tủ lạnh. Hệ backsplash giữ đúng vị trí so với cửa bếp, khi nhìn toàn nhà vẫn nhìn thấy bếp.

## 6. REF-STU — GÓC HỌC TẬP DƯỚI ÁNH TRĂNG

**Bố cục:** bàn học gỗ lớn bên phải, cửa sổ bên trái nhìn ra trời đêm có trăng tròn, 2 ghế, thảm họa tiết hồng, nhiều cây và đồ gỗ nhỏ.

| Nhóm | Vật thể & lượng | Chi tiết không được bỏ |
|---|---|---|
| Bàn học | **1 bàn chữ nhật gỗ** có cụm ngăn kéo bên phải (**3 ngăn nhìn thấy**), tay nắm tròn | Đường cạnh bàn, kết cấu chân, vân gỗ mặt bàn và hộc kéo. |
| Đèn | **1 đèn bàn chụp kim loại vàng đồng**, đặt bên phải mặt bàn | Đế tròn, cổ cong/khớp, chụp chuông, **vệt sáng hình ellipse lên trang vở**. |
| Đồ học | **1 quyển sổ mở**, ~2–3 quyển sách chồng, ≥1 cốc đựng bút và nhiều bút, 1 lọ hoa nhỏ | Nếp giấy giữa sổ, nét line mờ, cây bút gỗ, gáy sách riêng. |
| Bảng kế hoạch | **1 corkboard lớn**, **≥4 tờ giấy ghi chú ghim**, khung gỗ và đầu ghim | Giấy không cần nội dung riêng tư nhưng cần mép giấy và bóng ghim. |
| Kệ | 1 kệ nổi trên corkboard chứa ~6 sách, 2–3 chậu/vật nhỏ | Dây lá leo đi xuống khỏi kệ. |
| Cửa sổ | **1 cửa kính 4 ô**, 2 dải rèm vải cream, 1 thanh rèm gỗ và 1 trăng tròn ngoài trời | Nền ngoài trời tím-xanh, bokeh xa, moon disc không gắn cứng lên cửa trong 3D. |
| Góc đọc | **1 ghế thư giãn kem** có gối và chăn hồng, **1 bàn nhỏ** với cốc và sách | Thân ghế bọc vải, tay gỗ; throw rủ mềm và có tua. |
| Ghế bàn | **1 ghế học gỗ** có gối hồng nhạt | Các nan tựa, 4 chân và nệm. |
| Decor | **1 đôn len tròn hồng**, 1 giỏ chứa ~3–4 cuộn giấy bên phải, 1 thảm hoa văn lớn, **2 khung tranh tường** rõ | Đôn đan tròn, giỏ có nan dệt, giấy cuộn có lòng rỗng. |
| Plants | 1 cây trầu bà lớn dưới cửa, chậu và các bình hoa trên cửa/kệ/bàn (≥5 cụm) | Lá và bóng lá tự nhiên, không 1 mảng màu phẳng. |

**Ánh sáng:**

- `STU-L01 / brass-desk-lamp`: **1 nguồn đèn điện xác nhận**, tâm chụp **~(751, 417)**; chụp đồng ánh kem nóng; **mảng vàng tập trung trên vở mở, khu vực giữa–phải bàn, corkboard cạnh đèn**, đổ bóng mềm xuống chân bàn.
- `STU-MOON01 / window-moon`: vầng trăng tròn **~(339, 201)** ngoài cửa, ánh lạnh rất yếu; ngoài trời tím xanh còn phòng vẫn vàng ấm. **Trăng không tính là bóng đèn trong phòng**.
- `STU-? / tiny-tealights`: hai vật sáng nhỏ gần chân đèn bên phải có thể là đĩa/nến/đồ trang trí; cần crop trước khi xác nhận. Không tự cộng vào tổng đèn.

## 7. REF-BED — PHÒNG NGỦ CỦA HAI ĐỨA

**Bố cục:** giường đôi gỗ đặt chếch góc trái, duvet hồng kem, tủ nhiều ngăn ở phía sau, nightstand và đèn ngủ phía phải; đêm có trăng tròn ngoài cửa.

| Nhóm | Vật thể và lượng | Chi tiết cần tái hiện |
|---|---|---|
| Giường | **1 giường đôi gỗ** có đầu giường và chân giường rõ, nệm dày, chăn duvet cream + hồng, **1 throw đan hồng phủ chéo** | Góc drape, những lớp chăn có độ dày và bóng; chăn đan có pattern/tua rõ. |
| Gối | **~4 gối phân biệt rõ** (hai gối tựa lớn, 1 gối chữ nhật họa tiết, 1 gối hoa hồng tròn); có thể có gối bị che | Phải có gối hoa dạng cánh nổi, không chỉ sphere tròn. Ghi count sau crop kiểm tra. |
| Tủ | **1 tủ ngăn kéo gỗ lớn** sau giường, **1 hộp kỷ vật hồng** trên mặt tủ | Tủ trong reference có các hàng ngăn; mặt tủ và tay nắm đều thấy. Hộp có nắp và khóa/ribbon nhỏ. |
| Nightstand | **1 tủ thấp nhỏ bên phải** (hộc và ngăn kéo), **1 chồng sách trong hộc**, **1 đèn ngủ tròn** trên mặt tủ | Giữ đèn tách biệt hộp thư; không tự di chuyển hộp quà sát lamp nếu trái reference. |
| Cửa sổ | **1 cửa sổ khung gỗ 4 ô**, rèm dài hai bên và thanh rèm; trăng tròn | Nền trời xanh tím, ánh trăng ảo, phản viền nhẹ trên rèm. |
| Wall decor | **~3 khung tranh trên tường** (bên trái, cạnh cửa, lớn bên phải); **1 khung nhỏ trên kệ**; **1 thảm macramé/treo tường bên phải** | Tranh thực vật và phong cảnh hồng; macramé có sợi/dải theo chiều dọc. |
| Chậu | Cây lá lớn trong giỏ bên trái giường, cây trên tủ ngăn kéo, cây rủ cạnh nightstand, chậu trên kệ, vài chậu nhỏ (~4–6 cụm) | Giỏ dệt, lá cong, dây rủ. |
| Thảm/đôn | **1 thảm hồng hoa văn** dưới giường, **1 pouf len hồng** chân giường | Tua rìa thảm và đường đan pouf. |

**Ánh sáng:**

- `BED-L01 / bedside-globe-lamp`: **1 đèn điện nhìn rõ**, chụp bầu cream tâm **~(823, 548)**, quầng vàng phủ mảng tường phải, nightstand, một phần chăn và thảm; bóng lá cây nhỏ cạnh đèn trên tường.
- `BED-MOON01 / exterior-moon`: trăng ngoài cửa **~(336, 210)**, ánh xanh/tím yếu hơn đèn nội thất; không tính vào số lượng đèn điện.
- **Cần phân biệt**: phần chăn sáng hồng là nhận ánh đèn/camera baked, không phải vật thể tự phát quang.

## 8. REF-BAL — BAN CÔNG MỘT ÁNH TRĂNG

**Bố cục:** loggia/ban công mở, 1 vách sau bên trái, lan can gỗ/kim loại bao hai mặt trước-phải, nhìn ra thành phố ven sông ban đêm; ánh vàng từ lồng đèn và các hạt fairy light.

| Nhóm | Vật thể và lượng | Chi tiết cần giữ |
|---|---|---|
| Kết cấu | Sàn đá/gạch vuông, **1 vách tường bên trái**, lan can phía trước và phải với nan đều, cột góc | Lan can đúng chiều cao, có khe trống nhìn xuyên; ban công là phần của **cùng nhà**, có cửa thông phòng. |
| Chỗ ngồi | **1 ghế bành mây/gỗ** bọc nệm cream, 1 gối hồng, 1 chăn hồng rủ tay ghế | Trong ảnh chỉ có **1 ghế nhìn thấy rõ**; copy cũ nói “ghế đôi” là lời văn cảm xúc, **không tự thêm ghế thứ 2** nếu làm lệch ảnh. |
| Bàn | **1 bàn trà tròn gỗ** có chân giao nhau, **2 đồng hồ để bàn** và **1 bình hoa nhỏ** | Hai mặt đồng hồ có kim, vành, chân; 2 đồng hồ VN/Nhật phải dựa múi giờ thật khi bật tính năng. |
| Đèn/vùng sáng | **1 lồng đèn gỗ/kim loại** trên kệ treo bên trái; dây **fairy lights trên cây cảnh** (~5–8 chấm sáng thấy rõ; code 3D hiện tạo 15 hạt nhưng có thể bị che) | Kính đèn glowing amber, nhiều bóng nhỏ ở nhiều độ sâu, ánh sáng bám lên lá/gỗ/sàn. |
| Trang trí cây | ≥1 giỏ cây treo trên tường, ≥1 chậu leo trên kệ, 1 cây nhỏ/ô liu cạnh lan can, **1 hộp hoa trước lan can**, các dây lá rủ | Hoa trắng hồng, tán cây cao và lá lấp lánh. |
| Textile | 1 thảm/chiếu cói sắc beige hồng đặt dưới bàn và ghế | Vân sợi dệt, mặt sàn lộ ở mép. |
| Ngoài trời | 1 trăng **lưỡi liềm**, sao thưa, phố xá xa + các cửa sổ sáng + mặt nước phản chiếu ánh đèn | Tạo **skybox/distant layers/parallax** hoặc geometry nền xa; không dán cứng 1 quad sát ban công khi cho camera xoay 360°. |

**Ánh sáng:**

- `BAL-L01 / hanging-lantern`: **1 đèn lồng xác nhận**, tâm **~(387, 179)**; halo cam mạnh lên kệ, dây leo và vách tường phía sau.
- `BAL-L02..N / fairy-light-bulbs`: **~5–8 đốm có thể tách bằng mắt tại góc chuẩn**, tập trung trên cây gần **(437..542, 298..452)**; 3D có thể dùng **12–16 hạt trang trí** để tạo mật độ tự nhiên, nhưng manifest cần ghi riêng **referenceVisibleCount** với `modelBulbCount`. Không tạo 12–16 `PointLight` đắt; dùng emissive spheres và 1–2 point lights cluster.
- `BAL-SKY01 / crescent-moon`: lưỡi liềm ở **~(826, 133)**; skyline nhiều đốm sáng phía xa, đổ phản quang nhẹ xuống mặt nước. Các đốm xa là environment, **không tính đèn của ngôi nhà**.

## 9. TỔNG KIỂM KÊ ÁNH SÁNG TỪ SÁU ẢNH

| Phòng | Đèn điện/đèn fixture phân biệt nhìn thấy | Nguồn sáng trang trí khác | Nguồn môi trường | Tình trạng |
|---|---:|---|---|---|
| Entrance | **3** (1 ngoài hiên + 2 đèn bàn bên trong cửa sổ) | Không xác nhận nến | Ambient/ánh cửa sổ | **3 thấy qua ảnh**, cần crop xác nhận chân đèn hai cửa sổ |
| Living | **2** (1 floor + 1 small lamp) | **2 nến + 1 glow orb trên kệ** | Phản xạ ánh vàng nội thất | Rõ |
| Kitchen | **1** đèn thả trần | Một số vật sáng nhỏ chưa rõ | **Nắng qua 1 cửa sổ** | Đèn chính rõ; nến cần audit |
| Study | **1** đèn bàn đồng | Vật tròn sáng nhỏ chưa phân loại | Trăng tròn + trời đêm | Đèn chính rõ |
| Bedroom | **1** đèn ngủ | Không thấy nến rõ | Trăng tròn + trời đêm | Rõ |
| Balcony | **1** đèn lồng | **~5–8 đốm fairy light thấy được** (số bulb mô hình có thể lớn hơn) | Trăng lưỡi liềm, phố sáng | Rõ về đèn lồng; fairy cần crop/count |
| **Tổng fixture điện/đèn lồng nhìn thấy** | **9** | 2 nến, 1 orb, fairy ~5–8 (chưa quy thành 1 fixture điện) | Mặt trời, mặt trăng, skyline | **Baseline thị giác, không phải bản kiểm kê điện thực tế toàn bộ căn nhà** |

### 9.1 Hợp đồng “trích xuất ánh sáng” cho từng đèn

Với **mỗi** `Lxx`, Codex/artist phải xuất và kiểm tra:

1. `fixture-crop.webp`: crop phần chụp đèn/giá/đế và bóng phát sáng, giữ ảnh gốc nguyên vẹn.
2. `light-region-crop.webp`: crop rộng hơn để thấy **quầng sáng, vùng tường/sàn nhận sáng, bóng đổ**.
3. `emissive-mask.png`: vùng vật liệu thực sự phát quang (chụp kính/filament/nến), mask bằng tay hoặc assist segmentation, duyệt bằng mắt.
4. `falloff-guide.png`: vùng ước lượng quầng sáng/bounce, mask **xấp xỉ** với falloff mềm; không coi là light pass gốc.
5. `palette.json`: màu trung bình ở điểm sáng/tường nhận sáng, `sourceRGB`, `sourceApproxKelvin`, `warmthNotes`, độ tin cậy; Kelvin chỉ là **design estimate**, không suy ngược Kelvin vật lý từ ảnh tone-mapped.
6. `light-spec.json`: loại ánh sáng, local transform, hướng, độ tỏa, cường độ tùy chỉnh, attenuation, shadow policy, trạng thái ON/OFF, performance tier, mesh emissive.
7. `reference-light-before-after.png`: render đèn bật/tắt trong 3D + ảnh tham chiếu cạnh nhau; kiểm xem thay đổi làm sáng **đúng khu vực** chứ không chỉ đổi lớp phủ CSS.

**Color direction tham khảo** (sẽ điều chỉnh bằng crop): warm electric 2400–3000 K, vùng vàng kem hồng; daylight bếp vàng mềm 4200–5500 K theo mỹ thuật; trăng xanh tím rất yếu. Không hardcode Kelvin như chứng cứ thu được từ WebP.

### 9.2 Pixel ROIs khởi tạo (chỉ là gợi ý để Codex crop chuẩn lại)

```yaml
referenceResolution: [1024, 1024]
coordinateConvention: "[x, y] origin top-left; roi [left, top, right, bottom]"
lightRegions:
  - {id: ENT-L01, center: [646, 377], roi: [580, 295, 720, 480]}
  - {id: ENT-L02, center: [242, 462], roi: [167, 368, 317, 540]}
  - {id: ENT-L03, center: [770, 425], roi: [675, 336, 850, 532]}
  - {id: LIV-L01, center: [807, 316], roi: [708, 218, 920, 520]}
  - {id: LIV-L02, center: [678, 390], roi: [615, 322, 740, 456]}
  - {id: LIV-C01, center: [177, 528], roi: [132, 475, 226, 578]}
  - {id: LIV-C02, center: [481, 629], roi: [437, 575, 532, 675]}
  - {id: LIV-E01, center: [598, 228], roi: [558, 183, 645, 275]}
  - {id: KIT-L01, center: [719, 204], roi: [625, 105, 809, 343]}
  - {id: KIT-SUN01, center: [325, 303], roi: [145, 160, 538, 600]}
  - {id: STU-L01, center: [751, 417], roi: [670, 332, 836, 573]}
  - {id: STU-MOON01, center: [339, 201], roi: [260, 147, 404, 268]}
  - {id: BED-L01, center: [823, 548], roi: [730, 458, 923, 701]}
  - {id: BED-MOON01, center: [336, 210], roi: [270, 153, 411, 275]}
  - {id: BAL-L01, center: [387, 179], roi: [310, 90, 460, 310]}
  - {id: BAL-SKY01, center: [826, 133], roi: [762, 54, 889, 217]}
  - {id: BAL-L02-CLUSTER, center: [485, 372], roi: [404, 278, 560, 478]}
```

Các tâm/ROI trên là **mốc crop thủ công khởi đầu**, KHÔNG phải pixel segmentation được xác nhận, cần mở từng crop tại zoom 200–400% rồi cập nhật file manifest. Đối tượng ánh sáng còn nghi vấn phải xuất crop riêng và phân loại đúng.

---
# PHẦN III — MẶT BẰNG 3D THỐNG NHẤT: KHÔNG CÒN SÁU PHÒNG RỜI

## 10. Kiến trúc không gian được chốt cho phiên bản V2

### 10.1 Phương án A — **Cozy Connected L-House** (ƯU TIÊN)

Nhìn từ trên xuống, hướng **+Z = mặt tiền/đường vào**, **+X = phía phải**, **+Y = hướng lên**:

```text
                 BẮC / SÂN SAU / -Z
       ┌────────────────┬────────────────┐
       │                │                │       ┌──────────────┐
       │  BEDROOM       │   BALCONY      │       │ VƯỜN PHÍA    │
       │  Phòng ngủ     │   Ban công     │       │ SAU BẾP      │
       │       B        │       A        │       │ (sân mở)     │
       │   [cửa B⇄A]   │                │       │              │
       ├──── cửa S⇄B ───┼── cửa L⇄A ─────┼───────┴──────────────┤
       │                │                │                      │
       │   STUDY        │    LIVING      │    KITCHEN           │
       │   Góc học      │    Phòng khách │    Căn bếp           │
       │       S        │       L        │       K              │
       │      ── cửa S⇄L──       ── cửa L⇄K ──                  │
       └────────────────┴─────┬──┴──────────────────────────────┘
                              │ Cửa chính
                         ┌────┴─────┐
                         │  PORCH   │
                         │ ENTRANCE │
                         └────┬─────┘
                        Sân, bậc, lối đá
                   NAM / MẶT TIỀN / +Z
```

> Sơ đồ là sơ đồ **quan hệ không gian**, không phải tọa độ mép tường pixel chính xác. **Balcony ở ngay phía sau living, cạnh bedroom**, giúp có cửa ra ban công từ phòng khách/giường ngủ. Căn bếp nằm bên phải living; study bên trái living. Ngoài phần footprint phía sau kitchen là một sân nhỏ, không phải khoảng trống UI vô nghĩa.

**Lý do chọn:** mỗi phòng có ít nhất một cửa tới không gian khác, tạo một hình khối có kết nối vật lý; có thể nhìn toàn nhà một lần; cửa hiên nhìn trực tiếp vào living; balcony cùng mặt sau nhưng giữ không gian ngoài trời; giữ được cả 6 ảnh tham chiếu trong các góc focus riêng.

### 10.2 World coordinates — bản đề xuất để triển khai

Tận dụng xấp xỉ kích thước phòng có sẵn trong `addShell`: sàn cũ **~6.42 × 4.98 unit**. **Đơn vị ở đây là scene unit**, không tự coi là mét kiến trúc thật.

```ts
// Proposal — triển khai thành TypeScript thật, không nhét nguyên vào component.
export const CELL_W = 6.4; // trục X, scene units
export const CELL_D = 5.0; // trục Z
export const FLOOR_Y = 0;
export const WALL_HEIGHT = 3.5;
export const WALL_THICKNESS = 0.18;
export const OPENING_WIDTH = 1.25; // cửa trong nhà, có thể tăng theo art

export const ZONES = {
  study:    {center: [-CELL_W, 0, +CELL_D/2], size: [CELL_W, CELL_D], indoor: true},
  living:   {center: [0,       0, +CELL_D/2], size: [CELL_W, CELL_D], indoor: true},
  kitchen:  {center: [+CELL_W, 0, +CELL_D/2], size: [CELL_W, CELL_D], indoor: true},
  bedroom:  {center: [-CELL_W, 0, -CELL_D/2], size: [CELL_W, CELL_D], indoor: true},
  balcony:  {center: [0,       0, -CELL_D/2], size: [CELL_W, CELL_D], indoor: false},
  entrance: {center: [0,       0, +CELL_D + 1.25], size: [3.1, 2.5], outdoor: true},
} as const;
```

> Đây là **tọa độ khởi tạo**, cần điều chỉnh theo khoảng không, tiêu cự và tỷ lệ sau khi đo vật thể từ ảnh. Đừng cố buộc tỷ lệ vật lý khiến giường, sofa, cầu thang bị méo. Mô hình chi tiết nên theo tọa độ phòng local rồi nhân transform vào world.

| Khu vực | World center ước lượng `(x,y,z)` | Kết nối có cửa/portal |
|---|---|---|
| Entrance (hiên) | `(0,0,+6.25)` | Cửa chính → living |
| Living | `(0,0,+2.5)` | Entrance, study, kitchen, balcony |
| Study | `(-6.4,0,+2.5)` | Living, bedroom |
| Kitchen | `(+6.4,0,+2.5)` | Living; mở nhìn ra vườn sau, không tạo fake door tới balcony nếu chưa liên thông thật |
| Bedroom | `(-6.4,0,-2.5)` | Study, balcony |
| Balcony | `(0,0,-2.5)` | Living, bedroom; nhìn ra skyline |

**Door/portal graph bất biến:**

```mermaid
flowchart TD
  E[Entrance / Porch] <-->|Front Door| L[Living]
  S[Study] <-->|Door| L
  K[Kitchen] <-->|Open Arch| L
  S <-->|Door| B[Bedroom]
  B <-->|Sliding Door| A[Balcony]
  L <-->|Glass Door| A
```

**Validation về kết nối:** `BFS('entrance')` phải tìm thấy `living, study, kitchen, bedroom, balcony` trong graph; tất cả edges phải tương ứng **cửa hoặc lối mở thật trong mesh**, không chỉ một nút menu.

### 10.3 Những gì chứng minh “liền khối”

1. **Một `THREE.Scene` duy nhất**, một `houseRoot: THREE.Group`, dưới đó là các group chứa phòng + ngoại thất; không tạo và hủy cả mô hình khi bấm menu phòng.
2. **Một foundation/continuous floor** có nối tại mép giữa các phòng, dùng surface/texture tùy phòng nhưng không có khe rỗng hoặc sàn chồng.
3. **Một bộ tường chung**: giữa S↔L, L↔K, S↔B, L↔A, B↔A chỉ có **một tường vật lý**, đã mở đúng portal. Không bao giờ có hai bức tường kín chồng vào nhau.
4. **Mái chung**: exterior look bao phủ khối nhà theo một kiến trúc cottage (các khối mái giao nhau gọn), balcony lộ thiên. Mái phải **tháo được hoặc cắt theo camera** để quan sát interior.
5. **Ngoại thất entrance gắn vào mặt tiền living**. Cánh cửa chính có bản lề/animation có thể nhìn từ cả ngoài và trong.
6. Cửa có **frame, lintel, jamb, ngưỡng, cánh**; có cửa mở thực sự nhìn xuyên, tránh dùng hai vách nguyên khối và teleport giả.
7. Khi xoay 360° có **mặt lưng/phía ngoài thực** và chuyển liên tục từ khu vực này sang khu vực khác; các vật thể không tự biến mất mỗi khi đổi phòng (trừ culling/LOD hợp lệ).
8. **Hệ ánh sáng chung**: bật đèn phòng này, ánh hắt sang phòng kề bên qua cửa; không bật độc lập lớp màu phủ toàn scene.
9. **Khi focus room**, các phòng khác được mờ/tạm cắt tường theo camera (dollhouse camera), chứ không bị xóa khỏi world; quay về Whole House đúng vị trí cũ.
10. **Có đường đi hợp lệ về mặt geometry**, không chỉ `HouseRoomId` điều hướng giữa các scene tách biệt.

### 10.4 Wall/opening builder — yêu cầu triển khai

- Tạo các **đoạn tường xung quanh lỗ cửa** thay vì box kín rồi dùng boolean CSG ở runtime. Ví dụ tường rộng `W`, portal tâm `u`, rộng `w`: `leftSegment`, `rightSegment`, `topLintel`; đưa doorway threshold vào floor.
- Phân loại `interiorDivider` và `exteriorWall`. Exterior có lớp plaster/trim ngoài, interior có màu và bo chân tường mỗi bên.
- **Thực hiện quy tắc một wall owner**: mỗi shared wall chỉ được khai báo một lần dưới `houseRoot/structure/walls` với canonical edge ID (`living--study`, không có `study--living` bản sao).
- Nếu room texture cần màu khác hai phía, dùng separate planes/material faces trên **cùng một core wall**; không tạo wall thickness thứ hai.
- Không xuyên nhau: lintel nằm trên portal; cánh mở đúng hướng và không va sofa/tủ; không để tường lấp cửa sổ ngoài trời.
- Frustum cutaway: toàn cảnh **hide roof + hide các tường phía trước camera** theo visibility layer; chế độ exterior trả mái/tường lại nguyên vẹn. Không xóa mesh, chỉ điều khiển visibility/transparency.

### 10.5 Giải quyết mâu thuẫn giữa ảnh rời và ngôi nhà chung

| Mâu thuẫn | Cách giải quyết ưu tiên |
|---|---|
| Mỗi room reference có 2 tường cao gặp nhau như diorama độc lập | Giữ **Reference Camera Mode**: ở góc này, tường cắt dùng geometry/occlusion đã chọn; **Whole House Mode** ưu tiên kết cấu liền mạch và cửa thông. |
| Mái ngói trong ảnh entrance là một cottage nhỏ hoàn chỉnh | Dùng bảng màu/ngói/chimney/đường mái nguyên bản nhưng **kéo thành roof system thống nhất** cho toàn bộ các phòng; mặt tiền cửa là một phần façade chính. |
| Study/bedroom/balcony là cảnh đêm trong khi bếp ban ngày | `auto time` để toàn nhà nhất quán; `reference mood` khóa ánh sáng theo room để ảnh so sánh khớp. Không để bất đồng thời tiết/giờ làm hỏng “1 căn nhà”. |
| Có cửa mới tại bức tường vốn kín trong ảnh | Ưu tiên **cửa mới tại khu vực ngoài tiêu điểm ảnh**. Trên reference camera, bố cục chính phải được giữ, tránh phủ mất tranh hoặc đồ vật. |
| Ngoài cửa sổ có trời/phố khác nhau | Sử dụng **một outdoor world/sky system**, với góc nhìn/horizon phù hợp từng mặt cửa; landmark đẹp có thể đặt theo hướng quan sát, không dùng 2 mặt trăng đối nghịch nhau trong world. |
| Camera sau lưng thấy mặt sau sofa, tủ và cây chưa có dữ liệu | Dựng backside suy luận có style phù hợp và ghi `inferred`, kiểm tra 360°. Không tuyên bố những mặt đó tái tạo “chuẩn ảnh gốc”. |

---

# PHẦN IV — KỸ THUẬT DỰNG LẠI NỘI THẤT VÀ CHẤT LƯỢNG VẬT LIỆU

## 11. Style bible — một căn nhà, một phong cách

**Phong cách:** handcrafted isometric cozy storybook dollhouse; mềm, chi tiết, ấm, pastel hồng–gỗ–kem, có cấu trúc vững chắc; **KHÔNG** low-poly thô, không photoreal người thật, không bão hòa neon, không nhựa bóng giả.

| Token | Màu định hướng | Dùng cho |
|---|---|---|
| Deep plum background | `#241C31` → `#392C43` | Không gian ngoài mô hình, bối cảnh diorama |
| Cream plaster | `#F1DCC7`, `#EAD1BD` | Tường vữa ấm, trim |
| Blush rose | `#C88288`, `#D9A1A0`, `#E9BFC0` | Sofa, bedding, chăn len, gối |
| Honey wood | `#B9825F`, `#D1A078`, `#8A5E47` | Sàn, bàn, tủ, cửa, khung |
| Clay terracotta | `#B85D50`, `#C96E5C` | Mái, chậu, accent |
| Sage leaf | `#75896A`, `#586C58` | Thực vật, vật trang trí |
| Amber glow | `#FFE0AC`, `#FFCA7D` | Bóng đèn, nến, highlight |
| Midnight outdoors | `#252D48`, `#52526B` | Trời đêm, cảnh quan thành phố |

Màu trên chỉ là **color tokens xuất phát từ quan sát phong cách**, không phải bảng màu lấy mẫu bằng phần mềm. Bản audit sẽ trích histogram/ROI để tinh chỉnh riêng từng chất liệu.

### 11.1 Material library có thể tái sử dụng

- `PaintedPlaster`: roughness cao, base color variations rất nhỏ, normal noise nhẹ, rough edge không đồng đều; tường **không trắng tinh**.
- `HoneyOak`: grain direction đúng trục ván, roughness 0.65–0.85; cạnh gỗ bo nhẹ (bevel).
- `TerracottaRoof`: lợp ngói **staggered geometry hoặc instancing**, có bump/joint, mảng màu luân phiên tự nhiên, không một dải texture phẳng kéo giãn.
- `CottonLinen`: weave/normal fine-grain, pastel roughness, seams, stitched edging.
- `KnittedThrow`: pattern knit thật rõ khi zoom, tesselation/normal map, tua rua và drape hình học; đừng thay bằng `BoxGeometry` phẳng.
- `WickerRattan`: nan dệt/alpha texture/geometry ở chỗ nổi bật (ghế ban công, rổ, tủ mây).
- `GlazedCeramic`: roughness vừa, độ phản xạ hạn chế; đồ gốm có miệng/lòng thật.
- `AntiqueBrass`: metalness nhẹ–vừa, roughness đa dạng, vàng vừa, không như vàng chrome.
- `SoftLampshade`: interior emissive, viền vải có texture, surface near-white nhưng không cháy sáng.
- `GlassWindow`: truyền sáng có tint nhẹ, độ dày, frame rõ; ưu tiên transparent plane ít overdraw, nếu dùng transmission cần benchmark mobile.
- `BotanicalFoliage`: cây lá riêng hình dáng; `InstancedMesh` cho hoa/lá lặp nhưng giữ tán phân tầng và branch silhouette.

### 11.2 Yêu cầu geometry theo kích thước cảm nhận

| Mức | Ví dụ | Giải pháp |
|---|---|---|
| Hero (vật lớn, trung tâm) | Bed, sofa, kitchen cabinets, cottage roof, balcony chair | Mesh bevel + soft silhouette + UV chuẩn, texture 512–1024/2K khi thật cần; GLB nếu procedural chưa đạt. |
| Interactive medium | Vinyl player, lamps, letter box, clocks, photo frames, notebook | Geometry 3D riêng, tương tác raycast, khớp close-up; dùng glTF modules hoặc procedural mesh được audit. |
| Small prop | Books, cups, pencil, candle, knobs, leaves, flowers | Instancing/atlas, thêm silhouette/tay cầm/viền, không gộp thành hộp không hình. |
| Microdetail | Cloth seam, rug threads, wood grain, tile grout, lip of cup | Normal/bump/roughness, decals, low-cost geometry có chủ đích. |
| Invisible backside | Mặt sau tủ, khung cửa ngoài ảnh | Dựng hợp lý theo design bible; đánh dấu suy luận. |

### 11.3 Dựng ảnh thành mô hình — pipeline bắt buộc

1. **Crop source:** cắt mỗi đồ vật chính thành crop rõ ràng từ ảnh gốc; đánh nhãn `REF-*`, không làm thay đổi 6 WebP gốc.
2. **Kiểm kê silhouette:** xác định khối tổng, profile, tỷ lệ chiều cao/rộng/depth suy luận; tạo landmark (đầu sofa, mặt bàn, đầu giường, thân đèn, viền cửa, cây cao).
3. **Blockout 3D:** làm khối geometry đúng vị trí/quay camera đúng, so screenshot trước khi làm vân vật liệu.
4. **Hero modeling:** làm mesh có đường bo/độ dày; GLB cho sofa/chăn/đồ gốm/giá đèn/giỏ mây; procedural cho vách và nhiều hộp tủ.
5. **UV/material:** nhập atlas/texture PBR vừa đủ, tránh giá thành MB cao; sử dụng sRGB cho albedo/emissive, linear data texture cho normal/roughness.
6. **Set dress:** đặt sách, ảnh, chậu, vải, nến, note, đồng hồ, thảm theo ảnh; đặt từng món chứ không randomly spawn.
7. **Lighting pass:** bật ánh sáng của chính room + phản xạ qua cửa, so ảnh gốc.
8. **Reference camera match:** dùng camera định nghĩa cho mỗi room (projection + azimuth + elevation + zoom + target), đối chiếu ảnh 1024 px; sau đó kiểm tra các góc 0°,90°,180°,270°,360°.
9. **Occlusion/connection check:** khi ở whole house, xem cửa thông, tường, roof, ánh sáng xuyên phòng và cảnh outdoor không bị đứt.
10. **Artist/owner review:** chốt sai khác còn lại trong `docs/our-home-v2/visual-diff-log.md`; không báo fidelity “100%” dựa vào ảnh minh họa không được kiểm chứng.

### 11.4 Camera & bố cục isometric

- **Whole-house opening:** camera kiểu orthographic nhìn nghiêng 3/4, hướng mặc định thấy **mặt tiền + một cạnh + mái đang cắt**; crop vừa footprint toàn nhà, không cắt mất ban công/sân/cổng.
- **Reference-room camera:** ưu tiên `OrthographicCamera` cho bố cục miniature tương tự ảnh; có pose độc lập theo room. Góc thật được calibrate từ landmark, không giả định một góc isometric 35.264° phù hợp cả sáu ảnh do ảnh được tạo riêng.
- **Controls:** OrbitControls cho toàn nhà, có clamped polar, pan tùy mode, zoom min/max theo bounding sphere của house, nút preset `Toàn nhà`, `Từng phòng`, `Mặt trước`, `Từ trên cao`, `Đặt lại`; công tắc `Hiện mái/Ẩn mái`.
- **Camera transition:** lerp/slerp/smooth damping 400–900ms theo reduced motion; giữ cùng canvas và cùng group. Không đổi browser URL khi focus trừ khi sử dụng query param đã được quy ước.
- **360°:** xoay azimuth 0–360° liền mạch; tường trước tự cutaway theo camera; mặt lưng nhà không trống hoặc bật/tắt giật.
- **Raycast:** từ tọa độ pointer qua viewport hiện tại, với selection layer `interactive`, ưu tiên closest eligible hit; gán `userData.objectId/hotspotId/roomId`, không chọn nhầm tường che. Drag threshold >9 px phải được coi là orbit, không kích hoạt vật thể.

### 11.5 Bắt buộc có **Reference Comparison Camera**

```ts
export interface ReferenceCameraPose {
  roomId: HouseRoomId;
  projection: 'orthographic' | 'perspective';
  position: [number, number, number];
  target: [number, number, number];
  orthoScale?: number;
  fov?: number;
  referenceImage: string;
  referenceMood: 'day' | 'warm-evening' | 'night';
  cropSafeRect?: [number, number, number, number];
}
```

- Khi QA `referenceMode=true`, ẩn menu overlays/hotspots và đặt cùng aspect **1:1** và pose đã hiệu chỉnh.
- Render 1024×1024 (offline QA), so cạnh ảnh gốc hoặc overlay opacity 50%.
- Screenshot không có Chrome toolbars, title UI hoặc tooltip; test riêng giao diện người dùng.
- Mỗi room có landmark table **≥8 landmarks**, ví dụ living: đầu sofa, 5 tranh, bàn vinyl, floor lamp, pouf, armchair; kitchen: tủ lạnh, chụp đèn, bồn, bếp, cửa sổ, bàn ăn; entrance: ridge/chimney/door/window/lamp/mailbox.

---

# PHẦN V — HỆ THỐNG ĐÈN, VÙNG ÁNH SÁNG VÀ MÔI TRƯỜNG NGOÀI TRỜI

## 12. Light rig có cấu trúc

### 12.1 Nguyên tắc

- **Không dùng một `activeLamp?: PointLight` cho cả 6 room**. Có `LightRegistry` theo `lightId`, `roomId`, `kind`, `fixtureMeshId`, `emissiveMeshes`, `threeLights`, `defaultOn`, `supportsToggle`, `strength`, `range`, `color`, `importance`.
- **Không dùng SCSS `.is-lamp-off` làm kỹ thuật tắt đèn chính**; CSS chỉ hỗ trợ overlay/mood UI. Khi tắt đèn phải giảm **light intensity + emissive intensity + glow sprite** của đúng fixture.
- Vùng tiếp giáp: ánh hắt của living vào study/kitchen qua cửa phải nhìn thấy nhưng giảm cường độ hợp lý (baked/proxy + realtime nearby point), tránh overbright.
- **Shadow budget:** ánh nắng directional 1 shadow caster khi phù hợp; ưu tiên lamp chủ đạo active room được cast shadow; các đèn nhỏ dùng baked AO/contact shadow hoặc không cast shadow, tránh 9 shadow maps trên điện thoại.
- **Emissive:** surface sáng (chụp bóng nến/thủy tinh) nhìn đẹp ngay cả khi engine giới hạn point light. Bloom selective rất nhẹ chỉ trên thiết bị đủ mạnh; không làm nhòe ảnh.
- **Nguồn sáng nhỏ:** fairy light & distant windows dùng instanced emissive + 1 cluster light, không sinh một `PointLight` cho mỗi hạt.

### 12.2 Cấu hình design target (tinh chỉnh bằng screenshot, không coi là đo từ ảnh)

| ID | Fixture 3D | Color intent | Shadow | Ghi chú về ánh sáng phải hiện đúng |
|---|---|---|---|---|
| ENT-L01 | porch wall lantern | amber ~2700K | mềm/local | Ellipse ấm trên tường kem và cây oải hương. |
| ENT-L02/L03 | lamp ẩn phía sau 2 cửa sổ | golden warm | không / baked | Cửa kính rực ấm, rèm có bóng mờ, không xuyên tường vô lý. |
| LIV-L01 | tripod standing lamp | warm cream ~2800K | một bóng chọn lọc | Mảng vàng lớn ở vách/ghế phải. |
| LIV-L02 | small mushroom/table lamp | amber ~2700K | không | Console, shelf, frame và cây gần sáng hơn rõ. |
| LIV-C01/C02 | candles | flame 2000–2300K | không | Glow cực gần, flicker biên độ nhỏ, không nhoè màn. |
| LIV-E01 | luminous shelf orb | warm ivory | không | Như đồ decor phát sáng, chưa mặc định là bóng chiếu lớn. |
| KIT-L01 | rose-copper pendant | cream warm ~2800K | mềm | Vệt sáng dưới chụp xuống bếp/bàn; viền kim loại ánh đồng. |
| KIT-SUN01 | sun through window | gold daylight | **có**/baked | Tạo khung song cửa sáng trên gạch, bóng lá, hướng nắng thực. |
| STU-L01 | adjustable brass task lamp | focused amber | mềm tùy tier | Vệt sáng chính tập trung trên sổ, bảng ghi chú cận kề. |
| BED-L01 | bedside globe | soft golden | mềm tùy tier | Wall wash vàng trên vách và bóng cây cạnh nightstand. |
| BAL-L01 | amber hanging lantern | golden amber | không hoặc mềm | Gần tường/kệ/dây leo ấm. |
| BAL-L02 | fairy bulb cluster | bright warm dots | không | Từng hạt sáng, 1–2 area proxy ánh hắt vào lá. |
| BAL-SKY01 | moon + night skyline | cold violet/cream | baked/environment | Không phải point light tại mỗi ô cửa phố. |

### 12.3 Implement `LightRegistry`

```ts
export type LightKind = 'electric' | 'candle' | 'fairy' | 'sun' | 'moon' | 'decorative';
export interface FixtureSpec {
  id: string;
  roomId: HouseRoomId;
  kind: LightKind;
  colorHex: string;
  powerPreset: 'hero' | 'local' | 'emissive-only' | 'environment';
  defaultOn: boolean;
  toggleable: boolean;
  fixtureObjectIds: readonly string[];
  emissionMaterialIds: readonly string[];
  referenceRegionId?: string;
  // Three coordinates resolved at runtime from house manifest.
}

export class HouseLightRegistry {
  // design contract, implementation in dedicated file:
  // register(spec, threeLight?, emissionMeshes): void
  // setOn(id, on): void
  // getState(id): boolean
  // setMood(mood): void
  // applyPerformanceTier(tier): void
  // dispose(): void
}
```

- Mặc định giữ các đèn vừa đủ sáng/tối theo từng mood, không có hiệu ứng nhấp nháy gây khó chịu.
- Nếu current hotspot `desk-lamp` được bấm → đúng `STU-L01` đổi trạng thái; `night-lamp` → `BED-L01`; thêm công tắc tất cả đèn cho **whole house** nhưng không làm mất hotspot cũ.
- Khi bật/tắt một fixture, không đổi trạng thái `lampOn` của **tất cả** room khác. Migration local progress nếu thêm lightStates phải versioned và kiểm tra dữ liệu cũ; có thể giữ light state trong scene service nếu không cần lưu.
- Render theo nhu cầu: requestAnimationFrame khi có camera change, light transition, animations; ngủ khi tab ẩn. Không chạy 60 FPS vô hạn chỉ cho ngọn nến.

### 12.4 Mô phỏng ánh sáng 3D + baked gián tiếp

- **Direct:** point/spot/area proxy hướng đúng; ánh nắng có direction riêng và cookie/gobo nếu cần tái hiện bóng khung cửa.
- **Indirect:** AO/contact shadow ở điểm chạm, lightmap/vertex color dùng với mặt tường và sàn; làm đèn trông có lực dù không bật path tracing thời gian thực.
- **Area feel:** thay vì 1 point light rất chói, dùng bóng phát quang + vùng ánh sáng rộng/soft edge. `RectAreaLight` cần shader uniforms và thường không cast shadow; chỉ dùng nếu benchmark qua.
- **Physically correct-ish rendering:** Linear workflow, `renderer.outputColorSpace = THREE.SRGBColorSpace`, `toneMapping` thử `ACESFilmicToneMapping`, kiểm soát exposure; tránh cùng lúc CSS saturation và bloom làm cháy màu.
- **Transparency/shadows:** lá cây đổ bóng nhẹ, không đổ những cạnh cứng kỳ lạ lên sofa/chăn.
- **Design matching:** khi tham chiếu ảnh tại góc chuẩn, crop lamp shade **đúng màu/cường độ cảm nhận** và tường nhận sáng cùng phía. Không cần match tuyệt đối histogram vì ảnh 2.5D có tone mapping và local paint effects.

### 12.5 Outside: bầu trời, phố và ánh trăng phải có 3D parallax

- **Day/night world environment chung:** một moon/sun theo mood; tránh xuất hiện trăng thứ hai cố định trên texture cửa sổ.
- Distant skyline: 2–3 depth layers cong hoặc một vòng cylindrical environment/distant static silhouettes, các cửa sổ sáng lấy từ instanced sprites; khi xoay 360° nền không biến mất hoặc lặp seam thô.
- Sông và phố nhỏ phía ban công: một dải mặt nước xa có roughness/gợn nhẹ và light reflection gọn, không cần full realtime reflection.
- Cửa sổ study/bedroom dùng cùng sky system với phối cảnh riêng; reference mode được phép thêm artistic rim fill để khớp ảnh.
- Trăng trên balcony là crescent, trong bedroom/study gốc là full moon: **mâu thuẫn nguồn**. Trong `auto world mood`, có **một phase/sky** nhất quán; `reference mood` theo phòng mới render pha trăng khớp từng ảnh độc lập. Ghi rõ trong UI QA/manifest, không bịa rằng sáu ảnh là một khung giờ/vị trí địa lý duy nhất.

---

# PHẦN VI — UI/UX CAO CẤP, SẮC NÉT VÀ ẤM CÚNG

## 13. Hai chế độ hiển thị nhưng **một mô hình 3D**

### 13.1 `Whole House` — nhìn tổng thể

- Hero canvas lấp không gian nhìn chính, **thấy mái/khối nhà liền mạch** như dollhouse cắt mái.
- Intro camera từ sân trước tiến nhẹ đến cửa chính; chỉ khi người dùng bấm “Vào nhà”, cửa mới mở và camera mượt vào living; reduced-motion chuyển tức thời, vẫn đủ nội dung.
- Các phòng vẫn trong cùng world, có đường cửa thật. Khi rê chuột/tap: highlight **nhẹ toàn vùng phòng**, tooltip tên phòng; click focus camera, không đổi model.
- Menu dưới hoặc bên phải gồm `Nhìn toàn nhà`, `Cửa nhà`, `Phòng khách`, `Căn bếp`, `Góc học tập`, `Phòng ngủ`, `Ban công`; luôn có đường thoát và quay về.
- Có thể xoay 360° và zoom; khi nhìn từ sau tự cutaway để không che nội thất.

### 13.2 `Focus Room` — ở trong một góc nhà

- Camera tới vùng room với bố cục gần ảnh tham chiếu, có caption tinh tế và 3 tương tác đang có.
- Các room khác có thể mờ ngoài vùng focus bằng opacity/visibility hoặc cutaway theo mặt quan sát, **không dispose model**.
- Icon hotspot nổi theo project anchors nhưng không chắn vật thật; hover highlight khối object, tap mở dialog; menu tương tác HTML **vẫn tồn tại** cho keyboard và fallback.
- `Back to house` đưa camera ra toàn cảnh (không reset album, thư hay progress).

## 14. Giao diện màn hình desktop

```text
┌─────────────────────────────────────────────────────────────────────┐
│  ♡ Ngôi nhà của Hùng & Quỳnh              [Nhạc] [Đèn] [Trợ giúp] │
│                                                                     │
│  Hôm nay em về nhà rồi.              ┌───────────────────────────┐ │
│                                     │  [Sơ đồ mặt bằng]         │ │
│   ┌───────────────────────────────┐ │  ● Living                 │ │
│   │                               │ │  ○ Kitchen                │ │
│   │   CANVAS 3D LIỀN KHỐI         │ │  ○ Bedroom                │ │
│   │   [house / focus / cutaway]   │ │  ○ Study                  │ │
│   │                               │ │  ○ Balcony                │ │
│   └───────────────────────────────┘ ├───────────────────────────┤ │
│ [↺] [◀ 45°] [45° ▶] [🏠 Toàn nhà]    │  Lời nhắn theo phòng       │ │
│ [☀ Ban ngày] [☾ Buổi tối] [Mái ◐]  │  3 vật có thể chạm        │ │
│                                     └───────────────────────────┘ │
│  “Ngoài kia có xa bao nhiêu, em vẫn có chỗ để trở về.”             │
└─────────────────────────────────────────────────────────────────────┘
```

**Design tokens đề xuất:** typography `Be Vietnam Pro`/font serif sẵn có của site; nền parchment mờ `#FFF7EE`, chữ deep wine `#563844`, viền warm sand `#E5CCBA`; radius 12–20px; shadow mờ đủ chiều sâu; tuyệt đối tránh glassmorphism quá trong làm chữ khó đọc. Nội dung tình cảm là điểm nhấn — 3D không nuốt mất lời nhắn.

## 15. UI trên điện thoại (ưu tiên Quỳnh dùng ở Nhật)

- Canvas width 100%, stage adaptive `max-height` tính theo viewport và safe area; **không cố ép canvas 1024 vuông khổng lồ** gây đẩy hết điều khiển xuống cuối màn.
- Header gọn: title + 2 nút nhỏ `Nhạc`, `Toàn nhà`.
- Bottom sheet kéo được cho `Danh sách phòng`, `3 hành động của phòng`, `Các lá thư`, `Sổ tay ánh sáng`.
- Khi sheet thu: chỉ 1 hàng thao tác quan trọng. Khi mở sheet: danh sách room không che toàn bộ canvas; chạm outside/Escape đóng.
- Tất cả nút ít nhất 44×44 CSS px; text ≥14 px cho nội dung chính (nếu dùng 12 px ở chú thích phải có contrast và room để đọc).
- Gesture: một ngón **xoay mô hình**, pinch **zoom**, tap nhẹ **tương tác**; drag threshold tránh nhấn nhầm; không dùng swipe đổi phòng trên canvas vì xung đột OrbitControls. Điều hướng bằng tab/bottom sheet riêng.
- Có chỉ dẫn 1 lần: “Kéo ngón tay để xoay, chạm đồ vật để khám phá”, nút `Đã hiểu`.
- Khi zoom vào đèn/gối/sổ, modal mở có backdrop, focus trap/restore và nút thoát rõ, giữ xử lý `prefers-reduced-motion`.
- DPI capped theo performance tier (1.0–1.5). Vẫn sắc nét nhờ texture mipmap/AA và định hướng camera, không dùng ảnh 512 phóng to làm texture hero.

## 16. Microinteractions nên có — không bày vẽ thừa

| Hành động | Hiệu ứng thật trong world | Ý nghĩa |
|---|---|---|
| Bấm cửa hiên | Cửa mở quanh bản lề, ánh living tràn ra một chút, camera đi vào | “Vợ iu về nhà rồi!” |
| Chạm sofa | Highlight nhẹ nệm, hiện lời ôm | Không tạo hiệu ứng đụng vật lý phức tạp. |
| Chạm vinyl | Mâm quay chậm **chỉ khi bật nhạc**, âm thanh cần user gesture | Gắn kỷ niệm vào đồ vật trong phòng. |
| Chạm kettle/tea | Hơi trà 3D rất nhẹ và mở lời nhắn hiện tại | Chăm sóc. |
| Chạm study lamp | Đèn vàng thật sáng/tắt, **vệt sáng trên trang sổ biến đổi**, không tối cả phòng | Đồng hành khi học. |
| Chạm bedroom lamp | Đèn ngủ mờ/tắt thật, bóng tường thay đổi | Bình yên. |
| Chạm hộp thư | Nắp mở, 5 lá thư hiện trong dialog không đổi nội dung | Bí mật tình yêu. |
| Chạm hai đồng hồ | Đồng hồ 3D quay kim theo giờ thật (VN/JP), popup chi tiết | Xa về khoảng cách, gần về thời gian. |
| Chạm đèn ban công | Một quầng vàng lan nhẹ lên cây; dây đèn tự glow | Ấm áp giữa phố xa. |
| Nhìn toàn nhà | Camera lùi, mái cắt êm, thấy các phòng sáng thông nhau | Xác nhận nhà là một thể thống nhất. |

### 16.1 Accessible UX contract

- Các điểm tương tác chính phải có **button HTML tương đương**, có label tiếng Việt rõ, không phụ thuộc canvas/raycast.
- Roving focus hoặc điều hướng tab nhất quán; ESC đóng dialog; Enter/Space kích hoạt; tooltips không phải cách duy nhất hiểu vật thể.
- Fallback khi WebGL/context lost, when reduced motion, high contrast and 200% text zoom.
- Không autoplay nhạc hoặc video; người dùng chủ động bật và tắt.
- Không khóa quà cuối theo số lần click; không yêu cầu nhập tình cảm/điền biểu mẫu hay dùng GPS.

---

# PHẦN VII — SOURCE TREE ĐÍCH, TYPES VÀ HỢP ĐỒNG KỸ THUẬT

## 17. Cấu trúc đề xuất (không xóa vội code cũ)

```text
src/app/features/our-home/
├── our-home.page.ts                      # shell/flow hiện có; giữ logic nội dung
├── our-home.page.scss                    # responsive UI mới
├── models/
│   ├── our-home.model.ts                 # giữ interface cũ
│   ├── house-world.model.ts              # world, zones, portals, objects, cameras
│   └── house-light.model.ts              # light fixture registry
├── content/
│   ├── room-map.content.ts               # giữ 18 action IDs / payloads
│   ├── house-copy.content.ts             # KHÔNG sửa lời đã duyệt
│   ├── letters.content.ts                # KHÔNG sửa 5 thư
│   ├── house-layout.content.ts           # ONE floorplan + connectivity
│   ├── house-object-manifest.ts          # mapping manifest generated/typed
│   ├── light-registry.content.ts         # fixture specs
│   └── reference-camera.content.ts       # camera đối chiếu cho mỗi room
├── components/
│   ├── house-scene.component.ts          # adapter + fallback + accessible scene API
│   ├── house-scene.component.scss        # UI style scene
│   ├── house-3d-room.ts                  # GIỮ dùng migrate, đánh dấu legacy sau QA
│   ├── house-world-canvas.component.ts   # ONE canvas / ONE persistent world (tùy tách)
│   ├── house-minimap.component.ts        # mini floorplan tương tác
│   ├── house-camera-controls.component.ts# mode/preset
│   └── ... các component thư/nhạc/đồng hồ/quà hiện có (giữ)
├── 3d/
│   ├── create-unified-house.ts           # entry: create root một lần
│   ├── structure/house-foundation.ts
│   ├── structure/house-walls.ts
│   ├── structure/house-roof.ts
│   ├── structure/house-portals.ts
│   ├── rooms/entrance-room.ts
│   ├── rooms/living-room.ts
│   ├── rooms/kitchen-room.ts
│   ├── rooms/study-room.ts
│   ├── rooms/bedroom-room.ts
│   ├── rooms/balcony-room.ts
│   ├── materials/cozy-material-library.ts
│   ├── lights/house-light-registry.ts
│   ├── lights/house-mood-controller.ts
│   ├── controls/house-camera-controller.ts
│   ├── controls/interaction-raycaster.ts
│   ├── render/render-quality-manager.ts
│   ├── render/scene-resource-disposer.ts
│   └── debug/house-debug-overlay.ts       # dev-only
public/our-home/
├── rooms/                                # giữ nguyên WebP + SVG
├── models/
│   ├── house-core.glb                    # nếu chọn asset GLB
│   ├── living-hero.glb                   # chỉ khi cần, chia theo phòng
│   └── ...
├── textures/                             # atlas/normal/roughness nhẹ
└── reference-derived/                   # CHỈ nếu cần ship masks; mặc định QA ngoài runtime
art-source/our-home/                     # nguồn Blender nếu team chọn Blender (không runtime)
scripts/our-home/                        # audit/crop/qa scripts chạy offline
├── extract-reference-details.mjs
├── validate-house-manifest.mjs
├── render-reference-cameras.mjs
└── compare-reference-renders.mjs
docs/our-home-v2/
├── REFERENCE_ASSET_AUDIT.md
├── object-manifest.json
├── light-manifest.json
├── floorplan.md
├── camera-calibration.json
├── visual-diff-log.md
├── QA_REPORT.md
└── screenshots/                          # ảnh QA sau khi build/chạy browser
```

**Không thêm file chỉ để tăng số lượng:** Nếu logic đơn giản có thể gộp module. Nhưng **không để toàn bộ world 3D, lamp, raycaster và UI tiếp tục nằm trong một TypeScript 56k+ ký tự**, khó review/QA.

## 18. World contract — có thể kiểm thử bằng TypeScript

```ts
export type HouseZoneId = HouseRoomId; // giữ IDs hiện tại để tương thích

export interface HouseZoneDefinition {
  id: HouseZoneId;
  center: readonly [number, number, number];
  size: readonly [number, number];
  kind: 'room' | 'terrace' | 'porch';
  parentStructuralId: 'house-core';
}

export interface HousePortalDefinition {
  id: string;
  from: HouseZoneId;
  to: HouseZoneId;
  wallId: string;
  width: number;
  height: number;
  localPosition: readonly [number, number, number];
  style: 'wood-door' | 'arch' | 'sliding-glass' | 'front-door';
  traversable: boolean;
}

export interface HouseAssetInstance {
  id: string;
  roomId: HouseZoneId;
  name: string;
  category: string;
  sourceReference: string;
  referenceBbox?: readonly [number, number, number, number];
  visibleCountBasis: 'observed' | 'estimated' | 'inferred';
  worldPosition: readonly [number, number, number];
  worldRotation: readonly [number, number, number];
  worldScale: readonly [number, number, number];
  renderAsset?: string;
  materialId?: string;
  hotspotId?: string;
  castsShadow?: boolean;
  receivesShadow?: boolean;
}

export interface UnifiedHouseRuntime {
  root: THREE.Group;
  structure: THREE.Group;
  zones: ReadonlyMap<HouseZoneId, THREE.Group>;
  objects: ReadonlyMap<string, THREE.Object3D>;
  interactionTargets: ReadonlyMap<string, THREE.Object3D>;
  portals: readonly HousePortalDefinition[];
  referenceCameras: ReadonlyMap<HouseZoneId, ReferenceCameraPose>;
  lights: HouseLightRegistry;
  dispose(): void;
}
```

- Tất cả group dưới `houseRoot` đều dùng **world transforms**, không tùy ý gọi `box(...,[0,...])` giữa các room mà không đặt `roomGroup.position`.
- Mọi object tương tác từ `room-map.content.ts` phải map được tới một `HouseAssetInstance` có `hotspotId`. Nếu visual hero object bị che sau camera, HTML action vẫn có.
- Có thể gộp nhiều mesh con dưới một interaction group, nhưng phải giữ `objectId` gốc. Ví dụ `bedroom.lamp` gồm shade + base + bulb + light.
- Một object được render **đúng một lần**, trừ instance bản sao có ID minh bạch (VD 2 tách café/cup).

## 19. Pseudocode ghép nhà (architecture sketch, không phải copy/paste runtime hoàn chỉnh)

```ts
export function createUnifiedHouse(ctx: HouseBuildContext): UnifiedHouseRuntime {
  const root = new THREE.Group();
  root.name = 'HUNG_QUYNH_CONNECTED_HOUSE';

  const structure = createContinuousFoundation(ctx.layout);
  root.add(structure);

  // Tất cả shared wall được tạo một lần, có opening đúng từ portal graph.
  const wallRoot = createSharedWallsWithOpenings(ctx.layout, ctx.portals);
  structure.add(wallRoot);
  structure.add(createUnifiedRoofWithCutaway(ctx.layout));
  structure.add(createFrontPorchAndGarden(ctx.layout));

  const zones = new Map<HouseZoneId, THREE.Group>();
  for (const zone of ctx.layout.zones) {
    const interior = createRoomInterior(zone.id, ctx.assets, ctx.materials);
    interior.position.set(...zone.center);
    // room interior chỉ có furniture + decorative details;
    // KHÔNG dựng addShell() bản sao tường kín như phiên bản cũ.
    zones.set(zone.id, interior);
    root.add(interior);
  }

  const lights = new HouseLightRegistry(/* IDs và mesh của toàn nhà */);
  const interactions = collectInteractionTargets(root);
  const referenceCameras = loadCalibratedReferenceCameras(ctx.cameras);
  return buildRuntime(root, structure, zones, interactions, ctx.portals, referenceCameras, lights);
}
```

`scene-controller` mới phải thiết kế sao cho:

```text
onInit: create renderer -> create one unified house -> register events -> render
onRoomSelected: camera.focus(roomId) -> cutaway(roomId) -> update UI
onWholeHouse: camera.overview() -> roof visibility preset -> update UI
onLampToggle: lightRegistry.setOn(fixtureId, nextState) -> render
onPointerClick: raycast ONE world -> resolve hotspotId -> emit existing HouseHotspot
onWebGLContextLost: fallback to room WebP -> keep all HTML actions
onDestroy: unregister controls/observers/listeners -> dispose room assets once
```

**Không có `disposeRoomModel()` trong `onRoomSelected`**. Chỉ dispose world khi rời route hoặc thay toàn bộ house version và cần teardown.

## 20. Asset loading & memory/resource lifecycle

- Source GLB/texture load qua relative base-aware paths (`new URL` hoặc `<base href>`/`document.baseURI` approach đã test), không dùng `/our-home/models/...` path bắt đầu slash root.
- Khi load `.glb`, dùng `GLTFLoader` từ addon của Three.js; texture/mapping coherent. Nếu chọn Draco/Meshopt phải bổ sung decoder và **đóng gói tĩnh trong Pages**, không phụ thuộc CDN.
- **Preload có chọn lọc:** khi vào `/our-home`, tải core + đồ foreground entrance/living; trì hoãn LOD/textures phòng sau nếu máy yếu; nhưng visual “cùng một nhà” không được rỗng quá lâu. Placeholder silhouettes có thể tồn tại trước khi LOD chi tiết tải.
- Không dispose shared geometry/material được nhiều room dùng khi chỉ ẩn một room.
- `ResizeObserver` chỉ cài một lần; clean observer, controls, RAF, event handlers, textures, render targets và renderer lúc destroy.
- Khi đổi quality tier, chỉ đổi pixelRatio/shadows/bloom/LOD có kiểm soát; không tạo WebGL context thứ hai.
- **Dev overlay** có toggles `showPortals`, `showLightVolumes`, `showRoomBounds`, `showWallOwners`, `showAnchors`, `freezeTime`, `referenceMode`, `forceLowQuality`. Không ship debug UI hiển thị với Quỳnh.

---
# PHẦN VIII — KẾ HOẠCH THỰC THI TỪNG PHASE CHO CODEX 6 LUNA

## 21. Luật vận hành agent — áp dụng cho TẤT CẢ PHASE

**Mỗi phase phải theo trình tự:** đọc yêu cầu → `git status --short` → mở source liên quan → báo hiện trạng/bất đồng với plan → thực thi giới hạn phase → ảnh/screenshot/measurement → test → `git diff --check` → báo cáo bằng Markdown.

```bash
# Chạy ở root repository
node --version                 # >=22.22.3
git status --short
git branch --show-current
git rev-parse HEAD
npm ci                         # nếu node_modules chưa có; không cập nhật lockfile tùy tiện
npm run check:scripts
```

- **Không reset, stash, clean, checkout đè** thay đổi của người dùng. Chỉ tạo branch khi đã bảo toàn trạng thái working tree; không giả định clean tree.
- **Không sửa** `LOVE_LETTER_ORIGINAL.md`, `public/content/love-letter-miss-you.md`, generated memory TypeScript, các ảnh ký ức nguồn, 5 lá thư Our Home và nội dung approved.
- **Không thêm backend/DB/cloud**; đây là static Angular GitHub Pages. Phải giữ đường dẫn project base `/hung-quynh-our-story/`.
- `npm test` và `npm run build:pages` chạy prepare media và có thể ghi output generated; luôn kiểm tra `git status` sau khi chạy.
- **Không commit/push/deploy** tự động chỉ vì đã đọc plan. Chỉ commit khi workflow/quyền hiện hành cho phép và có sự đồng ý rõ cho bước xuất bản. Tài liệu này chỉ cấp phép **lập kế hoạch**, không trao lệnh xuất bản.
- Nếu asset crop/Blender không có công cụ tương ứng: tạo issue/blocker cụ thể, làm phần độc lập trước; **không giả báo đã dựng 100%**.

### 21.1 Các checkpoint quan trọng không được vượt qua khi fail

| Checkpoint | Điều kiện đạt | Khi fail |
|---|---|---|
| **GATE A — Reference Audit** | 6 ảnh mở được, 6 manifest, light roster có chứng cứ, crop đủ vật thể chính | Dừng high-fidelity asset build; không đoán số lượng. |
| **GATE B — Spatial Integrity** | 1 houseRoot, all zones graph connected, shared walls một owner, cửa nhìn xuyên, mặt sàn liền | Không chuyển sang decor/phát sáng để che lỗi. |
| **GATE C — Interior Fidelity** | 5 zone room + entrance có object list QA, hero item đúng vị trí, room reference pose | Không tự nhận hoàn tất room. |
| **GATE D — Lighting** | 9 fixture chính nhìn được từ pose chuẩn, candle/fairy đúng loại, toggle đúng room, shadows phù hợp | Không dùng CSS global fake light fix. |
| **GATE E — UX/Performance** | Mobile/tablet/desktop, keyboard, fallback, no 404, budgets và QA | Giảm quality tier có lý do, không xóa đồ chính. |
| **GATE F — Release** | Test pass và **Hùng duyệt ảnh before/after** + lệnh deploy riêng | Chỉ giữ branch/sản phẩm local. |

## 22. PHASE 0 — NẠP NGỮ CẢNH VÀ CHỐT BASELINE

**Mục tiêu:** Codex biết chính xác code mới nhất khác gì với tài liệu này.

**Công việc:**

1. Mở `AGENTS.md`, `.agent/CONTEXT.md`, `.agent/TASK_ROUTING.md`, `.agent/PROJECT_MAP.md`, `.agent/GITHUB_PAGES.md`.
2. Đọc `package.json`, `angular.json`, `src/app/app.routes.ts`, `src/app/features/our-home/our-home.page.ts`.
3. Đọc toàn bộ `house-scene.component.ts`, `house-3d-room.ts`, `room-map.content.ts`, `our-home.model.ts`, `house-scene.component.scss`, relevant tests.
4. Xác định `HEAD SHA`, branch, dirty files; lưu tên changed files **không thay đổi**.
5. Chạy ứng dụng local, kiểm trạng thái WebGL cho 6 zone, chụp **baseline** 390×844 và 1440×900; kiểm tra thao tác 18 hotspots. Nếu môi trường chạy bị lỗi, ghi blocker rõ.
6. Nếu truy cập được Pages bằng browser thật, đối chiếu live version với local HEAD; ghi khác biệt; đừng mặc định cùng version.

**Đầu ra:** `docs/our-home-v2/BASELINE_AUDIT.md`: commit, deps, assets, 6 screenshot hiện trạng, bug list, test snapshot, live/local divergence.

**DoD:** có bảng current feature, known regressions, dirty tree; không file production nào bị sửa ngoài tài liệu audit.

## 23. PHASE 1 — 6 ẢNH: CROP, KIỂM KÊ VẬT THỂ ĐẾN CHI TIẾT NHỎ NHẤT

**Mục tiêu:** chuyển quan sát ảnh trong PHẦN II thành **catalog có thể kiểm chứng**, không phải prompt tả mơ hồ.

**Công việc:**

1. Dùng `sharp` (repo đã có) để đọc `metadata`, xác nhận kích thước, color space và ảnh có đọc được.
2. Tạo script `scripts/our-home/extract-reference-details.mjs`; đọc `docs/our-home-v2/reference-regions.json` chứa `referenceFile`, crop ROI, labels; crop có padding 24–48 px không ra khỏi boundary, xuất `png/webp` lossless/quality cao vào `docs/our-home-v2/screenshots/crops/` hoặc ignored output.
3. Tạo contact sheet **mỗi room một trang**: ảnh full + các crop đánh số + table; từng asset hero và từng đèn có ít nhất một crop.
4. Zoom 200–400% lần lượt từng ảnh; đi **theo thứ tự top-left→top-right→bottom-left→bottom-right** và ghi đủ vật thể kể cả nắp hộp, giọt sáng, nến, cửa sổ, sách, chậu, núm cửa, đồng hồ, thảm, viền gỗ.
5. Đếm fixture chắc chắn/ước lượng riêng, không cộng plant leaves làm “cây mới”. Đối chiếu với phần 3–9 tài liệu này, sửa bằng chứng nếu phát hiện nhầm.
6. Đối với vùng đèn, tạo emissive mask và falloff guide **không làm thay file gốc**. Ghi nhận `sourceEstimate`, `maskMethod`, `manualQA`. Những đèn khuất chưa xác nhận phải đánh `uncertain`.
7. Tạo `object-manifest.json`, `light-manifest.json` với schema validation; ID deterministic và unique.
8. Add contract test: 6 refs, all main inventory sections, all observed major light IDs and exact hotspot mapping; every bbox nằm trong `0..1024`.

**Script CLI đề xuất:**

```bash
node scripts/our-home/extract-reference-details.mjs \
  --input public/our-home/rooms \
  --regions docs/our-home-v2/reference-regions.json \
  --output docs/our-home-v2/screenshots/crops
node scripts/our-home/validate-house-manifest.mjs
```

**Ví dụ record chuẩn:**

```json
{
  "id": "living.floor-lamp.01",
  "room": "living",
  "reference": "public/our-home/rooms/living-isometric.webp",
  "referenceBbox": [755, 254, 863, 562],
  "count": 1,
  "countEvidence": "visually_observed",
  "assetType": "floor-lamp",
  "isInteractive": false,
  "materialLayers": ["fabric_shade", "oak_tripod", "emissive_diffuser"],
  "lightId": "LIV-L01",
  "confidence": "high",
  "position3dStatus": "to_calibrate",
  "qaCrop": "crops/living-floor-lamp-01.png"
}
```

**DoD GATE A:** sáu ảnh có contact sheet; mọi fixture được chốt số + bằng chứng hay marked uncertain; 100% vật thể hero có bbox; không còn `unknown` không giải trình trên nhóm nội thất lớn. **Mục tiêu ≥95% đồ vật nhận dạng được bằng mắt tại độ phân giải gốc có dòng manifest**, phần còn lại báo lý do.

## 24. PHASE 2 — DỰNG FOOTPRINT, HOUSE GRAPH VÀ WALLS CHUNG

**Mục tiêu:** kiến trúc vững trước khi decor.

**Công việc:**

1. Tạo `house-layout.content.ts` với centers/footprints như mục 10; xuất diagram cho docs.
2. Tạo `portals` có đầy đủ 6 edges E-L, S-L, L-K, S-B, B-A, L-A; kiểm shared wall owner/door orientation. Thực tế room nào không thể có cửa ở vị trí dự kiến phải trình bày phương án điều chỉnh bằng ảnh.
3. Dựng `house-foundation`, `house-walls`, `house-portals`, `house-roof`; mái/cửa/sàn tổng thể chưa cần đẹp, chỉ blockout.
4. Bỏ `addShell` khỏi **interior factories mới**, không xóa source legacy vội. Nếu phải di chuyển đồ cũ thì transform `roomGroup` theo zone center.
5. Tạo debug overlays cho room bounds, wall IDs, portal openings, door sweep, floor seam.
6. Dựng exterior entrance như **porch áp vào living façade**, không tạo cottage con đứng riêng.
7. Test camera full orbit và roof cutaway, chụp overhead/facade/side/back 4 góc.

**DoD GATE B:**

- Single continuous houseRoot, **không dispose** khi focus room; full 360 độ thấy 1 kết cấu.
- Graph connectivity 6/6; **không tồn tại double shared walls**, doorway hole đúng.
- Tất cả phòng có sàn nối, không có đường nứt lớn/đường xuyên mặt sàn.
- Tối thiểu 2 góc nhìn chứng minh door xuyên phòng thật; roof không che nội thất trong mode cutaway.

## 25. PHASE 3 — SCENE ENGINE PERSISTENT + CAMERA + RAYCAST

1. Viết `create-unified-house.ts` trả `UnifiedHouseRuntime`; instantiate **một lần** vào route.
2. Tách camera controller khỏi Angular template; maintain `overview/focus/reference`, controls save/reset per mode, smooth movement.
3. Raycaster chạy trên `interactiveObjects` của tất cả zone, kiểm ancestor `hotspotId/roomId`; raycast không đưa floor mesh vào selection priority.
4. `room()` hiện tại chuyển thành **focus state**; gọi `camera.focus(roomId)`, `highlightRoom(roomId)`; KHÔNG gọi builder mới/dispose mỗi lần.
5. `room navigation` vẫn giữ các nút; 18 IDs và action payloads giữ nguyên.
6. OnDestroy/unload WebGL context clean, hỗ trợ `webglcontextlost`, no memory leak sau 20 lần vào/ra route.
7. Vì render có thể nặng, integrate on-demand rendering + activity invalidation; clock hands update at minute boundary, not RAF liên tục.

**DoD:** 360° overview, 6 room camera focus, rotation controls, screenshot test, no lost actions, fallback WebP hoạt động.

## 26. PHASE 4 — EXTERIOR COTTAGE/HIÊN NHÀ TRUNG THỰC

Thực hiện **từ ảnh `entrance-isometric.webp`**:

1. Mái terracotta 2 dốc, từng dòng ngói có khe và sắc độ ngẫu nhiên có kiểm soát; mái chung theo toàn bộ footprint (roof junctions không lộ seam thô).
2. Ống khói gạch với mạch và miệng khói, không tạo khói vĩnh viễn nếu không có trong reference.
3. Tường trát kem có subtle texture; dầm gỗ; cửa chính có ô kính phía trên và then/khóa, cánh mở đúng bản lề.
4. Hai cửa sổ có khung, song, rèm và **đèn từ bên trong visible**; một đèn treo ngoài hiên đúng vị trí nhìn thấy ở ảnh.
5. Biển tên H♡Q hoặc approved copy trên đúng vị trí; giữ hotspot `nameplate`.
6. Hộp thư hồng có chân và cờ đúng bên phải; giữ `mailbox`.
7. Sân gỗ hai bậc, thảm, đá lát bước, hàng rào, chậu cây, luống hoa, dây hoa phủ mái, bóng hoa/chân cây.
8. Chụp ảnh exterior reference angle và kiểm bóng đèn/đường mái, không ghép ảnh phẳng.

**DoD:** vật thể quan sát ở mục 3 kiểm đủ; các vùng sáng ENT-L01/02/03 hiện rõ, cửa dẫn vào living 3D.

## 27. PHASE 5 — LIVING & KITCHEN: HAI PHÒNG TRỌNG TÂM

### 27.1 Living

- Dựng **5 khung tranh tường** theo tỷ lệ bố cục, 1 khung trên console; sofa có gối hoa/nếp throw; armchair kem + chăn hồng; pouf len; carpet hoa văn; ≥5 cây/chậu phân biệt.
- **Di chuyển player lên bàn trà** theo ảnh; record groove, spindle, tonearm, nắp mở; sách, cốc, nến, bình hoa đúng vị trí.
- Dựng **2 đèn điện + 2 candle lights** và shelf orb. Không để `LIV-L01` che mất hoặc trùng `LIV-L02`.
- Cửa living nối entrance/study/kitchen/balcony đúng mặt tường; điều chỉnh bố cục để không đè tranh/hotspot.

### 27.2 Kitchen

- Chữ L rõ qua tủ gỗ, sink, vòi, khăn, 4 burner, oven, chimney hood, chảo treo, spice shelves, thớt, fruit bowl, cây.
- Tủ lạnh **kem** (theo ảnh), hai cánh, note trắng; giữ hotspot `fridge-note`.
- Bàn ăn có **đúng 2 ghế, 2 bộ đĩa, 2 cốc**, bình hoa nhỏ, 2 placemats.
- Đèn thả **đồng hồng** có chụp, bóng emissive, đường sáng xuống mặt bếp; nắng qua cửa sổ tạo **hình khung kính trên sàn gạch**. Giữ tea hotspot (có thể gắn vào ấm trên bếp hoặc bộ trà trên mặt bàn theo tương tác).

**DoD GATE C một phần:** 2 rooms có 8+ landmarks matching, 3 hotspots/room hoạt động và ảnh ref 1024×1024 được capture.

## 28. PHASE 6 — STUDY & BEDROOM: HAI PHÒNG ẤM ÁP CÓ TÍNH RIÊNG TƯ

### 28.1 Study

- Bàn gỗ có **3 drawer trước bên phải** giống ảnh, notebook mở, bút, khung ghim 4 note, chồng sách, kệ sách phía trên, 1 chair học, 1 chair đọc, bàn nhỏ và cốc, basket cuộn giấy, pouf, thảm.
- Lamp brass chân uốn và shade chuông; cắt vùng nhận sáng lên mặt vở; toggle existing `desk-lamp` thay cả emissive+light.
- Window với curtain drape; full moon trong reference mode, tối ngoài cửa, bóng cây trên tường.

### 28.2 Bedroom

- Giường lớn với gối/đệm/duvet nhiều lớp, chăn knitted rose rủ, gối hoa, thảm. **Không dùng ba khối hộp giả bốn gối reference**.
- Chest drawers đúng tủ lớn sau giường, **hộp hồng trên dresser**, tủ nhỏ nightstand cạnh lamp và sách; đừng gắn hộp thư vào nightstand làm ảnh sai. Cho hotspot `letter-box` bám **hộp hồng ở dresser**.
- Giữ `pillow` = hug, `night-lamp` = toggle; 5 thư giữ nguyên nội dung.
- Cửa sổ với trăng sáng, curtains, 3 tranh tường, tranh/kệ, macrame, greenery, pouf.

**DoD:** mỗi room có screenshot reference match, đúng bố trí đồ chính; giảm/tắt đèn tác động đúng tường/sàn/chăn/sổ.

## 29. PHASE 7 — BALCONY & OUTDOOR SKYLINE

- Ban công có rail hai mặt và 1 vách, **1 ghế** cushion/throw, 1 bàn tròn, 2 đồng hồ có kim, bình hoa nhỏ, thảm cói, chậu cây leo/giỏ treo, hoa lan can.
- Lantern vàng 1 fixture, fairy bulbs trên cây theo số visible/source, 1–2 clustered fill lights (không 15 point lights).
- Skyline 2–3 lớp với độ sâu khi xoay, water reflection, sao và moon; không đặt plane skyline sát lưng khiến lộ như bìa carton khi camera quay 90°.
- Tạo cửa living→balcony, bedroom→balcony có frame và opening geometry thật; không để lan can chắn cửa.
- Đồng hồ VN/JP: giữ logic thời gian thật từ `HouseTimeService`/timezone utility, điều khiển kim 3D và dialog UI cùng một nguồn dữ liệu; timestamp theo timezone, không xài UTC+offset thủ công.

**DoD:** camera full-room, balcony rail không xuyên/đứt, click moon/two-clocks/empty-chair hoạt động, city parallax và ánh sáng dịu.

## 30. PHASE 8 — LIGHT EXTRACTION + LIGHTING + ART DIRECTION PASS

1. Dựa trên `light-manifest.json` GATE A, tạo/đặt chính xác **9 fixture chính** (đến khi audit thay đổi bằng chứng); giữ separate source candles/fairy/moon/daylight.
2. Build `HouseLightRegistry`, gắn emissive, falloff, shadow, world transform; chạy local demo toggle từng light và whole-house lamp switch.
3. **Thực hiện gần đúng ảnh sáng:** đối chiếu crop fixture, vùng tường sáng, bóng dưới vật, saturation ở góc ảnh.
4. Dùng một directional sun, environment light, proxy bounce và selective local points. Mọi room ảnh ngày/đêm được preset `reference`, còn whole house dùng uniform world time mode.
5. Lấy screenshot `lamp-on` và `lamp-off` cùng camera/exposure: ảnh difference phải tập trung khu vực dự kiến; không chỉ làm đậm cả scene.
6. Giảm glow chói, bloom không làm cháy chữ UI; kiểm `prefers-reduced-motion` ảnh hưởng flicker/particle.
7. Performance fallback tiers: tắt realtime shadows/bloom trước khi giảm visibility đồ vật.

**DoD GATE D:** danh sách light IDs đầy đủ, screenshot before/after của từng fixture chính, các toggle trúng ID, không có nguồn sáng xuyên qua vách kín, không xuất hiện lights trôi giữa không khí.

## 31. PHASE 9 — UI/UX, HÀNH TRÌNH VÀ GIỮ LOGIC TÌNH CẢM

1. Lắp overview/focus button + minimap tương tác thực; đảm bảo `selected` focus đúng và `Back to house` trở về camera tổng thể.
2. Thiết kế header và panel gọn, mobile bottom sheet theo mục 14–16; typography/token phải thống nhất website.
3. Mọi hotspot cũ vẫn phát đúng action: `door`, `nameplate`, `mailbox`, `photo-wall`, `sofa`, `record-player`, `tea`, `fridge-note`, `two-plates`, `desk-lamp`, `notebook`, `window`, `letter-box`, `pillow`, `night-lamp`, `moon`, `two-clocks`, `empty-chair`.
4. Giữ 5 lá thư, album ảnh, nhạc, quà cuối/stamps, intro, reset progress, clocks, reduced motion; QA contents **không sai một chữ** các nội dung đã duyệt.
5. Nút `Tắt nhạc` và `Tắt chuyển động`/system preference; gesture audio policy đúng; fallback WebP có action list để tất cả nội dung vẫn dùng được.
6. Screen reader, tab focus, modal Escape, keyboard interactions, 200% zoom, mobile safe-area và touch-action xung đột camera.
7. Các cuộc gọi 3D không phụ thuộc vào service backend mới.

**DoD:** trải nghiệm sản phẩm ấm cúng, sắc nét, không chỉ demo tech; hành trình mở thư và quà cuối hoàn chỉnh cả mouse/touch/keyboard.

## 32. PHASE 10 — TỐI ƯU RENDERING, NETWORK VÀ THIẾT BỊ

### 32.1 Performance targets **định hướng**, đo thật để chốt

| Hạng mục | Target sơ bộ (không phải số đã đo) | Phép đo |
|---|---|---|
| Tương tác desktop mid-range | 50–60 FPS khi orbit | Chrome Performance / stats debug |
| Thiết bị mobile trung bình | ≥30 FPS khi orbit ở tier Low | Test điện thoại thật nếu có, không chỉ giả lập |
| First meaningful 3D | Không chặn UI trong quá trình tải; skeleton/2D fallback nhanh | LCP/network throttle + custom scene-ready mark |
| GLB/texture truyền ban đầu | Ưu tiên tổng tải 3D đầu ≤~3–5 MB nén, sau đó lazy assets; điều chỉnh theo visual | Build report/network |
| Draw calls | Ưu tiên ≤100–150 trong overview desktop; mobile thấp hơn | `renderer.info.render.calls` |
| Triangles | Ưu tiên ≤~100–150k overview desktop, mobile LOD giảm; không phá hero close-up | `renderer.info.render.triangles` |
| Real shadow maps | 1–3 chủ đạo, theo tier | GPU profiling |
| Canvas DPR | Desktop ≤1.5, mobile dynamic ~1–1.5 | Screenshot + FPS |
| UI/Visual | Không overflow ở 320–1440px; các tương tác đạt minimum touch target | Playwright matrix |
| Leak | 20 lượt chuyển room/route không tăng mãi geometry/texture/active listener | `renderer.info`, heap/perf smoke |

Các con số budget này chỉ là **điểm xuất phát để benchmark**, không thành tiêu chuẩn cứng nếu chất lượng ảnh tham chiếu hoặc thiết bị đòi hỏi điều chỉnh. Có thể báo trade-off kèm measurement.

### 32.2 Tối ưu thực thi

- Instancing: lá/hoa/đốm fairy/chi tiết ngói/chốt hàng rào lặp; tránh hàng trăm mesh draw calls riêng.
- Texture atlas, compressed textures (`KTX2` nếu có toolchain), mipmaps, WebP cho UI/fallback; image-space crop QA không tải runtime.
- LOD theo khoảng cách và visibility, frustum culling, cull hidden interior props trong whole-house nếu nhỏ đến mức không có đóng góp pixel.
- Static environment/house geometry `matrixAutoUpdate = false` sau khi freeze transforms, bật tạm thời khi animation mở cửa; cân nhắc batch static geometry cùng vật liệu.
- Render demand/dirty-frame loop; stop khi tab hidden, modals che toàn bộ scene; limit animation decorative.
- Tier `High/Medium/Low`: chất lượng bóng, AO, texture resolution, HDR/bloom, DPR; đèn/chức năng chính không biến mất ở Low.
- Preserve original static WebP as safe fallback; không để người dùng nhìn canvas đen khi WebGL unavailable.

## 33. PHASE 11 — TESTS, VISUAL REGRESSION VÀ NGHIỆM THU CHÉO

### 33.1 Unit/contract tests mới

- `house zones` có 6 ID unique; map nối có đủ 6 zone; **BFS từ entrance** tới mọi room.
- Portal endpoints hợp lệ và **mỗi edge tạo đúng 1 shared wall**; portal box nằm trong bounds shared wall; minimum opening width.
- No duplicate asset IDs; `sourceReference` đều tồn tại; `object.manifest` có major props theo ảnh và liên kết hotspot cần thiết.
- 18 hotspots gốc giữ đủ ID/payload; không mất gallery/letters/stamp links.
- Light registry có fixture count sau audit, tất cả spec color/room hợp lệ; toggle riêng không đổi room khác; ngoài window không count as electric fixture.
- Data progress V1 cũ vẫn đọc được; nếu nâng V2 có migration test và storage disabled fallback.
- Material/mesh dispose chỉ chạy khi teardown, không khi focus; renderer context lost fallback.
- Các trường `referenceBbox` trong 0..1024, crop path QA còn tồn tại nếu manifest đánh `verified`.

### 33.2 Playwright/E2E bắt buộc

| Test | Động tác | Điều kiện đạt |
|---|---|---|
| Direct route | Mở URL `/our-home`, lặp trên Pages-style 404 fallback | Angular hydrate/render đúng, no missing static asset |
| Unified world | Focus living→kitchen→bedroom→whole house | Same canvas/context/houseRoot; không rebuild 6 scene tách rời |
| Door navigation | Click door/portal hoặc minimap | Đúng zone; thấy cửa thông mesh thật |
| Orbit 360° | Quay liên tục bằng drag và 45° buttons | Góc 0..360/720 không jump, house không bị rỗng backside |
| Camera preset | Overview/focus/reset/roof-toggle | camera framing và cutaway đúng |
| Raycast all 18 | Click objects tương ứng | Dialog/navigation/action đúng; drag không click nhầm |
| Lights | Study lamp, bedroom lamp, selected whole-house | Emissive + illumination thay đổi đúng fixture, room khác giữ trạng thái |
| Balcony clocks | Truy cập 2 đồng hồ | VN/JP có 2 múi giờ và cập nhật chính xác |
| Fallback | Mock WebGL constructor/context loss và block WebP | SVG/CSS + HTML action có thể dùng |
| Accessibility | keyboard, Enter/Space, Escape, focus, reduced motion | Không trap sai/click không thể với bàn phím |
| Devices | 320, 360, 390, 768, 1024, 1366, 1440 | UI usable, không overflow, buttons trong viewport |
| Resource lifecycle | Navigate home→events→home ×20 | Listeners/render targets giải phóng, no runaway memory |
| Existing regression | Our Home + Miss You + Museum + Events + Treasure + Fight | Không thay đổi behavior các route ngoài phạm vi |

**Lưu ý:** test cũ một số giả định `data-room-model="living"` khi canvas chỉ có một room — cần **cập nhật test minh bạch** theo `data-world-model="connected-house"` và `data-focus-room="living"`. **Không sửa test để luôn pass mà không kiểm real behavior**.

### 33.3 Visual QA — tiêu chí hơn cả pixel-perfect mù quáng

1. Chụp reference camera **mỗi room 1024×1024**, render với `referenceMood` khớp ảnh gốc.
2. Ghép **side-by-side** [original WebP / 3D render] và **50% opacity overlay**; đánh dấu vật thể missing/extra/misaligned.
3. Tạo **saliency landmark score**: những điểm chính (roof peak, cánh cửa, sofa, player, pendant, notebook, bed, lantern) có relative pixel error trong ngưỡng được team chốt, ban đầu thử **~5–8% chiều cạnh ảnh** rồi siết dần nếu khả thi. Ngưỡng là đề xuất điều chỉnh, không phải chứng nhận fidelity 100%.
4. Tính metrics hỗ trợ như **SSIM / LPIPS** nếu có tool/hệ phụ trợ, nhưng **không dùng metrics đơn lẻ** vì WebP 2.5D và 3D PBR có khác biệt bề mặt/AA/composition.
5. So danh sách vật thể: `observedVisible` so với `renderedAtPose`, tạo diff `missing / added / displaced / color mismatch / lighting mismatch`. Các vật thể ưu tiên cao phải **100% accounted for** (có trong mesh hoặc có reason cho occluded).
6. Kiểm 9 fixture chính theo **cặp crop source + 3D screenshot**, không phải bằng lời cam kết.
7. Quay full 360° và check các mặt **không được biết từ reference** vẫn đẹp/tự nhiên, không lộ model thiếu backside.
8. Với whole house, chụp 8 góc camera cách nhau 45°, 1 top-down, 1 exterior roof-on, 1 exterior roof-off, 1 night mode, 1 low quality mode.
9. Gửi Hùng duyệt before/after cho 6 phòng + overview trước GATE F.

**Thư mục báo cáo QA đề xuất:**

```text
docs/our-home-v2/screenshots/
  reference/REF-ENT.webp ... REF-BAL.webp  # có thể chỉ giữ pointer tránh duplicate assets
  render/entrance-ref.png ... balcony-ref.png
  compare/entrance-side-by-side.png ... balcony-side-by-side.png
  compare/entrance-overlay.png ... balcony-overlay.png
  light/ENT-L01-on.png ... BED-L01-off.png
  overview/0deg.png 45deg.png ... 315deg.png
  mobile/320x780.png 390x844.png
```

### 33.4 Lệnh kiểm thử cuối

```bash
npm run check:scripts
npm test
npx playwright test e2e/our-home.spec.ts --reporter=line
npm run build:pages
npm run verify:artifact
git diff --check
git status --short
```

Nếu full test suite có fail **đã tồn tại trước task** ở các feature khác, so baseline commit và isolated rerun, phân loại rõ **pre-existing / flaky / introduced**, đừng che hoặc vội sửa route ngoài phạm vi. Log test phải ghi `PASS/FAIL/SKIPPED/NOT RUN` trung thực.

## 34. PHASE 12 — DOCUMENTATION, REVIEW, RELEASE GATE

**Deliverables:**

- `docs/our-home-v2/REFERENCE_ASSET_AUDIT.md` kiểm kê thực tế 6 ảnh (chốt số đèn/đồ vật).
- `object-manifest.json`, `light-manifest.json`, `camera-calibration.json` + crop contact sheets.
- `floorplan.md` đồ thị room + tọa độ, cửa thực tế và video/screenshots overview.
- Module Three.js world + assets `.glb`/procedural + UI Angular.
- 6 screenshot reference vs 3D, 6 overlays + ảnh 8 góc overview, on/off light screenshots.
- `QA_REPORT.md` với test matrix, performance, network/Pages base path, known differences, leak test và browser version.
- Changelog các file sửa, package changes (nếu có), known risk, rollback instructions.
- Duyệt riêng những thay đổi về **copy cá nhân** nếu có đề xuất sửa (mặc định không sửa).

**Không push/deploy trừ khi nhận phép.** Khi được phép:

1. Kiểm `git status`, commit scope đúng, docs artifact ảnh QA không quá lớn; branch/protection được tôn trọng.
2. Tạo PR để chủ dự án review nếu workflow yêu cầu; không force-push.
3. Test Pages artifact dưới base `/hung-quynh-our-story/`, mock direct route fallback như production; verify `.glb`, textures, fonts, hashes nếu có.
4. Sau deploy mới kiểm **địa chỉ thực**, WebGL/mobile/touch/no 404; local pass ≠ prod pass.
5. Có phương án rollback commit/PR và fallback WebP để Quỳnh luôn còn đường đọc thư.

---

# PHẦN IX — PRIORITY, ĐIỀU KIỆN CHẤP NHẬN & RỦI RO

## 35. Phân cấp ưu tiên

| Priority | Tính năng | Lý do |
|---|---|---|
| **P0 bắt buộc** | 1 houseRoot; room adjacency, cửa thông, foundation/mái chung; 360° overview | Đáp ứng yêu cầu “ngôi nhà liền khối”. |
| **P0 bắt buộc** | Asset audit đủ 6 ảnh; 9 fixture baseline và light mask audit; nội thất chính matching | Đáp ứng yêu cầu tái hiện 3D từ ảnh. |
| **P0 bắt buộc** | 18 interactions, album/thư/nhạc/progress vẫn nguyên | Tránh nâng visual nhưng phá cảm xúc cốt lõi. |
| **P0 bắt buộc** | Mobile + keyboard + fallback + Pages build | Vợ có thể mở ở mọi thiết bị. |
| **P1 rất nên làm** | High-fidelity GLB, knit/wood/weave normals, city parallax, rich light bounce | Đưa visual từ low-poly thành artwork. |
| **P1 rất nên làm** | Light on/off ảnh hưởng thật tới tường/vật, minimap, camera presets | Cảm giác ở chung một nhà. |
| **P2 tùy chọn** | Đồng bộ chế độ ngày/đêm tinh tế, câu chuyện mở cửa theo mùa, seasonal flower | Nâng cảm xúc sau khi đã ổn định. |
| **KHÔNG thuộc task** | Backend realtime, tài khoản chat, GPS, tích hợp camera, thanh toán, thương mại | Không liên quan bản thiết kế hiện tại. |

## 36. Acceptance Criteria cuối cùng

- [ ] Một scene/canvas/house root; không có 6 room modules bị dispose/recreate lúc focus.
- [ ] Tất cả 6 khu vực được nối qua **cửa/arch/sliding door có lỗ thực**, graph từ entrance traversable 6/6.
- [ ] Mái/trụ/tường/sàn mặt tiền thực sự thuộc cùng building, exterior cottage style được giữ; không ngôi nhà con detached.
- [ ] Camera overview có thể xoay **trọn 360°** và zoom, không mất mesh mặt sau; camera focus tất cả 6 zone.
- [ ] Mỗi ảnh WebP 1024 có asset/object audit manifest, 8+ landmarks hero/room, full reference camera screenshot, side-by-side và overlay.
- [ ] Đủ **9 fixture chính nhận dạng ở khảo sát sơ bộ**, và số cuối cùng được sửa theo crop/evidence; 2 candle living, shelf orb, fairy-light clusters được kiểm kê riêng; không lẫn trăng/nắng với đèn điện.
- [ ] Các quầng đèn và vùng sáng chính xuất từ ảnh ở dạng crop + emissive mask + falloff guide; render 3D tương ứng on/off ở tường/sàn/vật thể đúng vị trí.
- [ ] Nội thất phân biệt vật liệu: gỗ thật cảm nhận, chăn len có weave/drape, nệm/gối bo mềm, chậu cây có lá, sàn/thảm/tủ có chi tiết, glass/metal có phản xạ tinh tế.
- [ ] Living vinyl **trên bàn trà**, entrance **1 sconce ngoài hiên**, kitchen **1 pendant copper**, study **desk lamp brass**, bedroom **bedside globe**, balcony **1 lantern + fairy lights** theo ảnh.
- [ ] 18 action IDs không mất; thư giữ nguyên; 5 stamps/quà cuối; album/nhạc/clocks hoàn chỉnh.
- [ ] UI ấm cúng, tinh tế, sắc nét trên desktop/mobile, có minimap, whole/focus switch, controls 44px+, không che scene hero.
- [ ] Reduced motion, audio gesture, keyboard/dialog accessibility, WebGL-failure fallback hoạt động.
- [ ] Unit + E2E + build Pages + artifact verification chạy và báo cáo trung thực; không introduce regressions.
- [ ] Hùng duyệt **6 ảnh so sánh + ít nhất 1 ảnh toàn nhà** trước khi xuất bản.

## 37. Những rủi ro lớn và cách xử lý

| Rủi ro | Hậu quả | Mitigation |
|---|---|---|
| Ảnh 2D một góc bị yêu cầu 100% 3D mọi góc | Kỳ vọng bất khả thi, Codex bịa kết quả | Ghi observed/inferred, reference camera matching, đối chiếu visual, duyệt những góc không có tham chiếu. |
| Scene cũ dùng 6 room detached và `addShell` riêng | Double wall, sàn đè, camera nhảy | Tách `furniture factory` khỏi shared structure, house graph tests trước asset detailing. |
| Lighting baked trong ảnh không thể tách vật lý | Sai số đèn, đổ sáng/đổ bóng giả | Crops, annotated masks, plausible PBR + proxy/baked GI, QA before/after. |
| Indoor day/night reference không nhất quán | Ban công đêm cạnh bếp nắng làm world vô lý | `auto world mood` nhất quán, `referenceMode` cho matching độc lập. |
| GLB high-fidelity làm chậm điện thoại | Loading, tụt FPS, context loss | LOD, atlas, instances, lazy, low tier, 2D fallback. |
| Raycast xuyên walls hoặc drag bị click | Mở nhầm thư/hotspot | Raycast layer, first valid hit, drag threshold, fallback HTML actions. |
| Hình nền thành phố phẳng lộ cạnh khi orbit | Vỡ ảo giác 3D | Panoramic/distant cylindrical depth layers, parallax, world environment. |
| Chạm asset thật/album/thư hiện hữu | Mất dữ liệu/kỷ niệm, wrong hash | Không sửa approved copy; test contract; backup/rollback. |
| GitHub Pages static/base path | Asset 404 khi direct route | Base-aware URLs, `build:pages`, verifier, Pages-style 404 test. |
| Worklog cũ vs deployed live khác nhau | Sửa dựa bản giả định | Baseline local + published comparison, ghi version/commit rõ. |

---

# PHẦN X — PROMPT TRIỂN KHAI DÀNH RIÊNG CHO CODEX 6 LUNA

## 38. MASTER PROMPT — DÁN NGUYÊN ĐOẠN SAU VÀO CODEX

> **Bạn là Principal 3D Graphics Engineer + Angular Architect + Technical Artist + QA Lead đang được giao nâng cấp “Ngôi nhà nhỏ của Hùng & Quỳnh”.**  
> Repository: `https://github.com/daovanhung-dev/hung-quynh-our-story.git`. Route: `/our-home`. Source reference: sáu WebP trong `public/our-home/rooms/`.  
> **Đọc toàn bộ** file `OUR_HOME_3D_UNIFIED_HOUSE_CODEX_LUNA_PLAN.md` này như source requirement. Sau đó đọc `AGENTS.md`, `.agent/CONTEXT.md`, tài liệu routing/Pages, source Three.js thật và tests trước khi sửa. Ưu tiên source/config/tests hiện thời nếu khác lịch sử.  
>
> **Mục tiêu không thể thỏa hiệp:** tái thiết kế từ **sáu 3D diorama riêng lẻ** thành **một ngôi nhà 3D liền khối** có mặt bằng, sàn, shared wall/roof, cửa thông thật, camera overview/focus và xoay 360°. Một ngôi nhà, một `THREE.Scene`, một `houseRoot`, không đổi phòng bằng cách xóa model đang xem rồi tạo model khác.  
>
> **Art fidelity:** Đọc **từng pixel vùng quan trọng** của sáu ảnh 1024×1024, tạo contact sheet/crops và manifest toàn bộ vật thể từ đồ lớn tới núm kéo, sách, nến, hoa, vật trang trí. Nêu count có bằng chứng. Tái hiện geometry/material 3D nhìn gần giống ảnh ở camera reference. Ảnh 2D không xác định được mặt khuất; không được tuyên bố khớp 100% từ mọi góc. Phải ghi `observed`, `estimated`, `inferred` và dùng screenshots overlay/side-by-side để kiểm chứng. Không dựng nền ảnh phẳng rồi tuyên bố đó là 3D.  
>
> **Đèn/ánh sáng:** Baseline audit có 9 fixture chính (entrance 1 sconce + 2 lamp sau cửa sổ; living 2; kitchen 1 pendant; study 1 task lamp; bedroom 1 bedside lamp; balcony 1 lantern); phân loại riêng 2 candle, 1 shelf glow orb, fairy-light clusters, mặt trời và mặt trăng. Xác minh lại số bằng crops. Trích vùng phát sáng, vùng tường/sàn nhận sáng, mask emissive/falloff *xấp xỉ* (ánh sáng baked không có light pass vật lý riêng), tái hiện 3D theo từng đèn và kiểm ON/OFF bằng screenshot. Không hack bằng overlay CSS toàn scene.  
>
> **Tôn trọng sản phẩm:** Giữ nguyên 18 hotspot IDs/actions, 5 thư, album ảnh thật, music gesture gate, clocks VN/JP, stamps/quà cuối, intro, local progress, reduced motion, keyboard, WebGL fallback. Không sửa approved love copy, file generated memories, các route khác. Không thêm backend hoặc dùng third-party API runtime.  
>
> **Trình tự làm:** Thực hiện **PHASE 0 → 12** trong tài liệu. Hoàn thành phase nào phải tạo artifacts và chạy tests thích hợp phase đó. Nếu Gate A/B/C/D fail, không đi tiếp và không khoe hoàn thành giả. Báo công việc hoàn thành/chưa hoàn thành, file thay đổi, ảnh QA, test executed/not-run, perf, risk, trade-offs. **Không tự ý push, tạo release, deploy**; chờ tôi duyệt gate cuối.  
>
> **Hiện trạng source cần đặc biệt chú ý:** `house-3d-room.ts` có 6 builders và `addShell` riêng; `house-scene.component.ts` thay `roomModel` theo `roomId` và chỉ có `activeLamp`. Tách cấu trúc toàn nhà ra khỏi room furniture, map local positions → shared world, thay selection bằng focus camera, dùng LightRegistry. Keep SVG/WebP fallback.  
>
> **Bây giờ chỉ bắt đầu PHASE 0 + PHASE 1**: kiểm tra `git status`/HEAD, rà source, tạo inventory có crop và baseline screenshots + audit JSON/MD, xác nhận số đèn và mọi bất đồng source. Trình bày bảng work done và hỏi tôi duyệt GATE A trước khi triển khai thay đổi lớn về architecture.

## 39. PROMPT THỰC THI PHASE TIẾP THEO (sau GATE A)

> Tôi đã duyệt GATE A. Đọc tiếp **PHASE 2 và PHASE 3** trong `OUR_HOME_3D_UNIFIED_HOUSE_CODEX_LUNA_PLAN.md`. Dựng **One Connected House** theo floorplan L-House với 6 zones và portal graph E-L, S-L, L-K, S-B, B-A, L-A. Tạo một scene persistent; wall có opening thật, roof cutaway, shared floor, camera overview/focus và 360°, giữ 18 hotspots bằng interaction group. **Chưa làm high-fidelity interior/lighting ở lượt này**. Xuất screenshot từ toàn cảnh và kết quả BFS/shared wall tests trước khi hỏi tôi duyệt GATE B.

## 40. PROMPT TRIỂN KHAI CHI TIẾT VISUAL (sau GATE B)

> Tôi đã duyệt GATE B. Tiến hành **PHASE 4–8** từng phần. Dùng inventory và crops đã chốt để tái hiện exterior/living/kitchen/study/bedroom/balcony high-fidelity. Tuân thủ material bible, vị trí máy đĩa than ở bàn trà, chụp đèn kitchen, gối hoa ở sofa/bed, hộp hồng trên tủ dresser, 2 đồng hồ ban công. Ánh sáng on/off dùng registry thật. Khi hoàn thành mỗi phòng, render ảnh **1024×1024** ở camera reference và đặt cạnh WebP nguồn. Báo danh sách đồ thiếu, sai kích thước, sai ánh sáng và cách sửa; không bỏ qua chi tiết nhỏ để chạy tiến độ.

## 41. PROMPT HOÀN THIỆN + QA (sau GATE C/D)

> Tôi đã duyệt GATE C/D. Tiếp tục **PHASE 9–12**: responsive cozy UI, minimap, cinematic transitions, complete accessibility/gesture/audio/fallback, FPS/texture optimization, unit/E2E/visual/performance tests, Pages build verification. Chụp 6 đôi ảnh reference/render và 8 ảnh overview 360°, light on/off, mobile captures; xuất `QA_REPORT.md` phân loại chính xác PASS/FAIL/BLOCKED/NOT RUN và risk. Không sửa ngoài feature tùy tiện. Dừng trước push/deploy để tôi duyệt bản cuối.

---

# 42. TÓM TẮT QUYẾT ĐỊNH & ĐỊNH NGHĨA “LÀM XONG”

**Không được coi là hoàn thành** chỉ vì camera xoay 360° quanh một phòng, sáu bức ảnh đẹp, hoặc sáu phòng 3D độc lập. **Hoàn thành** nghĩa là khi mở `/our-home`, Quỳnh thấy **một ngôi nhà duy nhất**, có hiên/cửa/mái/sàn chung, đi hoặc nhìn xuyên được các phòng thông nhau, ánh đèn dịu có nguồn thật trong 3D, đồ vật được tái hiện tinh tế sát sáu hình gốc, và vẫn đọc được **tất cả lời Hùng gửi gắm**.

**Chất lượng sẽ được chứng minh bằng** code + floorplan tests + asset/light manifests + reference renders + screenshots trên thiết bị + test kết quả; không phải bằng tuyên bố “giống 100%”.

**Thứ tự ưu tiên:** **liền khối thật → đúng nội thất/đèn theo ảnh → vẻ đẹp ấm cúng và chi tiết → camera/UI/animation → hiệu năng/QA → duyệt → xuất bản**.

---

## PHỤ LỤC A — Quick reference cho 18 hotspot không được đánh mất

| Phòng | 3 IDs / actions |
|---|---|
| `entrance` | `door → navigate living`, `nameplate → dialog`, `mailbox → dialog` |
| `living` | `photo-wall → photo-gallery`, `sofa → dialog`, `record-player → audio` |
| `kitchen` | `tea → reveal`, `fridge-note → dialog`, `two-plates → dialog` |
| `study` | `desk-lamp → toggle-light`, `notebook → dialog`, `window → dialog` |
| `bedroom` | `letter-box → letter-box`, `pillow → reveal`, `night-lamp → toggle-light` |
| `balcony` | `moon → reveal`, `two-clocks → clocks`, `empty-chair → dialog` |

## PHỤ LỤC B — Các lệnh chạy nhanh cho owner

```bash
git clone https://github.com/daovanhung-dev/hung-quynh-our-story.git
cd hung-quynh-our-story
npm ci
npm start
# Trên local: kiểm route /our-home theo cấu hình dev server thực tế.
# Sau khi Codex tạo script mới:
node scripts/our-home/validate-house-manifest.mjs
npm test
npx playwright test e2e/our-home.spec.ts --reporter=line
npm run build:pages
```

**Chú ý:** Các script mới `scripts/our-home/...` là **deliverable Codex cần viết**, **không phải** file đã có trong repository tại thời điểm khảo sát. Không chạy chúng trước PHASE 1.

## PHỤ LỤC C — Source kiểm chứng của khảo sát

- Repo source: <https://github.com/daovanhung-dev/hung-quynh-our-story/tree/main/src/app/features/our-home>
- Current Three.js scene controller: <https://github.com/daovanhung-dev/hung-quynh-our-story/blob/main/src/app/features/our-home/components/house-scene.component.ts>
- Current procedural room builder: <https://github.com/daovanhung-dev/hung-quynh-our-story/blob/main/src/app/features/our-home/components/house-3d-room.ts>
- Room actions: <https://github.com/daovanhung-dev/hung-quynh-our-story/blob/main/src/app/features/our-home/content/room-map.content.ts>
- Implementation history: <https://github.com/daovanhung-dev/hung-quynh-our-story/blob/main/docs/worklog/our-home-implementation.md>
- Original artwork inventory: <https://github.com/daovanhung-dev/hung-quynh-our-story/blob/main/public/our-home/README-assets.md>
- Live route to verify at **release gate**: <https://daovanhung-dev.github.io/hung-quynh-our-story/our-home>

**End of master implementation plan.**
