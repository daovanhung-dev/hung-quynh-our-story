# Blender MCP với OpenAI Codex

Tài liệu này ghi lại cấu hình cục bộ trên CachyOS và cách dùng Blender MCP cho các task 3D của repository. MCP for Blender là tích hợp cộng đồng bên thứ ba, không phải sản phẩm của Blender Foundation.

## Môi trường đã cấu hình

| Thành phần | Phiên bản / đường dẫn |
| --- | --- |
| Hệ điều hành | CachyOS Linux, x86_64 |
| Blender | 4.5.14 LTS, giải nén user-local tại `~/.local/opt/blender-4.5.14/` |
| Lệnh Blender | `~/.local/bin/blender` |
| Python hệ thống | 3.14.8; không thay đổi Python hệ thống |
| uv / uvx | uv 0.13.0, `~/.local/bin/uvx` |
| MCP for Blender | Gói PyPI `mcp-for-blender` 2.2.0; chạy qua `uvx` |
| Blender add-on | `~/.config/blender/4.5/scripts/addons/blender_mcp.py` |
| Codex MCP | Server `blender` trong `~/.codex/config.toml` |
| Blender socket | `localhost:9876` |

Blender được tải từ máy chủ chính thức và đối chiếu SHA-256 với manifest của Blender trước khi giải nén (`9ba871ff2ecd36526b77432745980b7e6664ecd0c7ca11c48849073dcfe06da3`). Quadro 2000M qua Nouveau báo OpenGL 4.3 nhưng Blender gặp lỗi kernel `nouveau: kernel rejected pushbuf` khi dựng UI bằng GPU. Lệnh `blender` hiện chạy qua wrapper user-local, bật Mesa llvmpipe (`LIBGL_ALWAYS_SOFTWARE=1`) và tắt kiểm tra cập nhật add-on lúc khởi động; render Cycles chạy CPU. Không cài driver hệ thống.

## Khởi động Blender và Codex

1. Mở Blender bằng lệnh `blender` hoặc `~/.local/bin/blender`. Wrapper đã cấu hình software renderer để giao diện khởi động ổn định trên máy này.
2. Nếu add-on chưa bật, vào **Edit → Preferences → Add-ons**, tìm **MCP for Blender** và bật **Interface: MCP for Blender**.
3. Trong 3D View, nhấn `N`, mở tab **MCP for Blender** và bấm **Start MCP Server** nếu server chưa chạy. Add-on được đặt để tự khởi động cùng Blender; giữ Blender mở trong lúc Codex thao tác.
4. Khởi động lại hoàn toàn Codex sau khi cấu hình MCP. Codex CLI, app và extension dùng chung cấu hình.
5. Kiểm tra cấu hình bằng `codex mcp list`; `blender` cần ở trạng thái `enabled`. Kiểm tra cổng cục bộ bằng `ss -ltnp '( sport = :9876 )'`.

Cấu hình chỉ dùng `uvx` với đường dẫn tuyệt đối và các biến môi trường sau:

```toml
[mcp_servers.blender]
command = "/home/daovh/.local/bin/uvx"
args = ["mcp-for-blender"]
env = {
  BLENDER_HOST = "localhost",
  BLENDER_PORT = "9876",
  BLENDER_MCP_SAFE_MODE = "1",
  DISABLE_TELEMETRY = "true",
}
```

Không cần OpenAI API key riêng. Không cấu hình khóa Meshy, Tripo, Rodin, Hunyuan3D hay API tạo model khác.

## Yêu cầu Codex dựng hình

Ví dụ prompt:

> Dùng Blender MCP. Trước tiên đọc trạng thái addon và scene hiện tại. Tạo mô hình procedural theo yêu cầu trong một file `.blend` riêng; không xóa hoặc ghi đè asset nguồn. Kiểm tra bằng `look`/render, sau đó xuất GLB vào thư mục đầu ra. Không gọi `generate_3d` hay dịch vụ cần API key/credits.

Codex có thể dùng `execute_blender_code` để tạo hình học, vật liệu, ánh sáng, camera, animation và xuất file. Safe mode cho phép thao tác Blender thông thường, gồm lưu `.blend`, render và import/export; nó chặn truy cập file trực tiếp, tiến trình ngoài, mạng và một số cơ chế Python động. Hãy dùng các operator Blender cho thao tác lưu/render/export.

## Scene nguồn, render và GLB

- Giữ `.blend` làm nguồn chỉnh sửa. Lưu một bản riêng trước khi thay đổi scene có sẵn.
- Dùng viewport hoặc render để xem hình thực tế; kiểm tra bố cục, vật liệu, ánh sáng và camera trước khi đánh giá hoàn tất.
- Xuất GLB qua **File → Export → glTF 2.0** với định dạng **glTF Binary (.glb)**, hoặc operator `bpy.ops.export_scene.gltf(..., export_format='GLB')`.
- Tối ưu mesh, texture và kích thước file cho mục tiêu web; xác minh lại GLB sau export.
- Asset tải về có thể gửi request tới nguồn bên ngoài. Ưu tiên hình học procedural hoặc Poly Haven CC0 khi cần asset; ghi lại attribution/giấy phép với nguồn khác.

## Giới hạn bảo mật và chi phí

- Chỉ chạy một Blender MCP server trên cổng 9876. Socket add-on không có xác thực hay mã hóa; chỉ kết nối `localhost`, không bind/mở cổng ra mạng.
- `BLENDER_MCP_SAFE_MODE=1` là bộ kiểm tra AST cho code gửi qua MCP; nó không phải sandbox hệ điều hành. Tiến trình Blender vẫn chạy với quyền của người dùng và một process cục bộ khác có thể tiếp cận socket.
- Không gọi `generate_3d` hoặc dịch vụ premium/AI bên ngoài. Các bước dựng hình trong quy trình này dùng CPU/GPU cục bộ và không yêu cầu credits.
- `DISABLE_TELEMETRY=true` tắt telemetry của MCP for Blender.

## Lỗi thường gặp

| Triệu chứng | Cách xử lý |
| --- | --- |
| Codex không thấy công cụ Blender | Chạy `codex mcp list`; thoát hẳn và mở lại Codex sau khi thêm MCP. |
| MCP không kết nối Blender | Mở Blender, bật add-on, bấm **Start MCP Server** trong tab; kiểm tra `localhost:9876`. |
| Không tìm thấy add-on | Xác nhận file tại `~/.config/blender/4.5/scripts/addons/blender_mcp.py`, khởi động lại Blender và kiểm tra mục Add-ons. |
| Cổng 9876 đã được dùng | Xác định process với `ss -ltnp '( sport = :9876 )'`; không dừng process lạ. Chỉ đổi port sau khi đồng bộ biến `BLENDER_PORT` với port trong panel add-on. |
| Safe mode từ chối script | Loại bỏ `open`, `os`, `subprocess`, network hoặc các lệnh Python động; dùng Blender API và operator cho lưu/render/export. Không tắt safe mode để né kiểm tra. |
| Blender không mở khi bật GPU | Trên máy này, Quadro/Nouveau làm Blender thoát với lỗi `kernel rejected pushbuf`; dùng lệnh `blender` (wrapper bật llvmpipe) và chọn Cycles CPU. Không chạy trực tiếp binary trong `~/.local/opt/` nếu không muốn thử lại backend GPU. |

## Nâng cấp hoặc gỡ cài đặt

- Xem trước bản MCP mới trước khi cập nhật: `uvx mcp-for-blender@latest --help`. Lệnh cập nhật upstream là `uvx mcp-for-blender@latest update`; khởi động lại Blender và Codex sau khi cập nhật.
- Xóa server Codex bằng `codex mcp remove blender`.
- Tắt add-on trong Blender Preferences trước khi gỡ file `~/.config/blender/4.5/scripts/addons/blender_mcp.py`.
- Bản Blender user-local có thể gỡ bằng cách xóa `~/.local/opt/blender-4.5.14/` và wrapper `~/.local/bin/blender`. Giữ lại `~/.config/blender/4.5/` nếu muốn bảo toàn preferences/add-on.
- Trước khi khôi phục cấu hình Codex, xem thay đổi mới nhất. Bản sao trước khi thêm Blender MCP được lưu tại `~/.codex/config.toml.pre-blender-mcp-20261019.bak`; không chép đè cấu hình mới hơn một cách mù quáng.

## Kết quả kiểm thử

Kiểm thử ngày 2026-10-19, trong thư mục riêng `~/BlenderMCP-SmokeTest-2026-10-19/`:

- `get_addon_status`: thành công; Blender 4.5.14 LTS, add-on 1.8, protocol 13/13, `up_to_date=true`. Các asset libraries và model generators đều `off`; `premium_generators` rỗng; telemetry consent `false`.
- `get_scene_info`: đọc được scene thử nghiệm mặc định trước khi thay đổi.
- `execute_blender_code`: sau khi safe mode từ chối hai cấu trúc không được phép (`import os`, rồi truy cập thuộc tính dunder), script được viết lại bằng Blender API và hoàn tất. Tạo procedural house, cây, vật liệu, đèn và camera; 17 objects, 10 materials. Cycles CPU, 640×480.
- `look(mode="camera", shading="solid")`: thành công; ảnh hiển thị nhà, cây và lối đá.
- `.blend`: 791,443 bytes; mở lại thành công trong Blender nền với 17 objects, 10 materials, Cycles CPU, 640×480 và camera orthographic.
- PNG: 337,088 bytes, chữ ký hợp lệ, kích thước 640×480; render đã được xem trực quan.
- GLB: 31,060 bytes; header glTF v2, độ dài khớp, JSON chunk hợp lệ với 15 nodes và 15 meshes.

Tệp kết quả:

- `~/BlenderMCP-SmokeTest-2026-10-19/OurStoryHouse.blend`
- `~/BlenderMCP-SmokeTest-2026-10-19/OurStoryHouse.png`
- `~/BlenderMCP-SmokeTest-2026-10-19/OurStoryHouse.glb`

Blender MCP đã được gọi bằng một phiên Codex CLI mới sau khi cấu hình. Phiên Blender giao diện dùng scene thử nghiệm riêng và đang để mở tại `localhost:9876`; scene/asset của website không bị chạm tới.
