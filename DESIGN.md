# AgriCircle Design System (`DESIGN.md` — Xã Xuân Đường Edition)

Thiết kế tham chiếu từ **awesome-design-md** (Airbnb Marketplace & Basecamp High-Clarity Sheets), **taste-skill 2.5**, và **open-design-review** để phục vụ trực tiếp nông dân xã Xuân Đường (Đồng Nai) sử dụng ngoài trời nắng.

## 1. Visual North Star & Principles
- **Plain-Spoken Utility First:** Không nhồi nhiều tầng banner, nhãn nhấp nháy hay "card lồng trong card lồng trong card". Mọi màn hình ưu tiên hành động chính rõ ràng ngay trong khung nhìn đầu tiên.
- **Outdoor Sunlight Readability:** Nền giấy ấm dịu mắt (`#F8F7F2`) kết hợp thẻ trắng tinh (`#FFFFFF`) viền mảnh sắc nét (`#D8E2D9`) và chữ đen xanh đậm (`#112015`, độ tương phản $\ge 10:1$ ngoài nắng).
- **Strict Restraint on Pills & Borders:** Mỗi thẻ tin tối đa 2 nhãn thực dụng (*Đường xe vào* + *Độ ẩm*), bỏ nhãn trang trí thừa. Mép trái–phải căn thẳng hàng tuyệt đối (`max-width: 1040px`, `equal edges`).
- **Tactile Touch Targets:** Tất cả nút bấm chính, nút lọc nhanh, nút chọn đơn vị (`Sào`, `Xe ba gác`, `Tấn`) và nút gọi điện có chiều cao tối thiểu `48px–52px`, khoảng cách giữa các nút $\ge 10px$ để ngón tay to ngoài ruộng bấm không nhầm.
- **Quiet Micro-Interactions:** Thẻ có hover nhẹ (`translateY(-2px)`), nút có phản hồi nhấn (`scale(0.985)`), không chuyển động giật hay carousel tự chạy.

## 2. Color Tokens
- `canvas`: `#F8F7F2` (Warm Field Paper)
- `surface`: `#FFFFFF` (Crisp Card Sheet)
- `surface-subtle`: `#EEF3EC` (Soft Sage Tint)
- `surface-warm`: `#FFFBF0` (Highlight Strip)
- `ink-primary`: `#112015` (Deep Pine Ink)
- `ink-secondary`: `#374A3B`
- `ink-muted`: `#5B6D5E`
- `border-hairline`: `#D7E2D8`
- `border-strong`: `#9EB8A2`
- `brand-primary`: `#14532D` (Forest Green — nút chính, trạng thái tốt)
- `brand-primary-hover`: `#0F3F22`
- `brand-tint`: `#E7F4EB`
- `accent-harvest`: `#B45309` (Warm Harvest Amber — Flash Deal 0đ / Cảnh báo mức Vàng)
- `danger-red`: `#B91C1C` (Mức Đỏ `< 40%` / Đẩy sang Sàn Phụ phẩm)

## 3. Typography & Spacing Scale
- **Font:** System sans-serif (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) tối ưu dung lượng nhẹ (< 500 KB) và hiển thị tiếng Việt có dấu sắc nét.
- **Scale:**
  - Page H1: `clamp(22px, 3vw, 28px)`, weight `700`, `line-height: 1.25`
  - Section H2: `19px–20px`, weight `700`
  - Card Title: `17px–18px`, weight `700`
  - Body / Input: `16px` (`--text-base`), `line-height: 1.5` (không dùng font nhỏ hơn `14px` cho thông tin hành động)
  - Helper / Badge: `13px`, weight `600`
- **Radii & Elevation:** Card radius `14px`, button radius `12px`, pill search/chip radius `9999px`; bóng đổ nhẹ thay cho viền dày (`0 2px 6px rgba(17, 32, 21, 0.05)`).

## 4. Địa bàn & Ngôn ngữ thực địa (Xã Xuân Đường, Đồng Nai)
- **Đơn vị chuẩn:** Chỉ dùng 6 đơn vị quen thuộc tại địa phương (`kg`, `tạ`, `tấn`, `bao tải`, `xe ba gác`, `sào 1.000 m²`). Loại bỏ hoàn toàn `Công Nam Bộ`, `Sào Bắc/Trung Bộ`, và vùng ngoài Xuân Đường khỏi UI.
- **Phương tiện vào ruộng/rẫy:** Chỉ dùng 3 loại đường thực tế tại Xuân Đường: `🚛 Xe tải`, `🛺 Xe ba gác / Đường đan`, `🚜 Xe máy cày / Đường đất`. Không có `Ghe xuồng`.
- **Viewports chuẩn kiểm tra:** `1440px`, `1280px` (Desktop), `768px` (Tablet), `390px` (Mobile). Zero horizontal overflow.
