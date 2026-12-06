# AgriCircle Design System (`DESIGN.md` — "Sổ tay hợp tác xã")

Giao diện phục vụ bà con xã Xuân Đường (Đồng Nai), phần lớn dùng điện thoại ngoài ruộng. Mục tiêu: nhìn vào thấy **như một cuốn sổ tay do người trong xã làm**, không giống bảng điều khiển do máy sinh ra. Tham khảo bộ quy tắc UX của *ui-ux-pro-max* (độ tương phản, vùng chạm, form, bản đồ, bảng màu "Agriculture / Farm Tech", font "Vietnamese Friendly").

## 1. Nguyên tắc
- **Nói như người với người.** Tiêu đề là câu hỏi hoặc câu nói đời thường ("Nhà mình có gì?", "Xe gì vào tới chỗ được?", "Hàng để mấy ngày thì bán giá nào?"). Tránh từ kỹ thuật như *sàn*, *tham chiếu*, *tiếp cận*, *tác động*, và tránh viết hoa toàn bộ.
- **Không dùng emoji làm icon giao diện.** Điều hướng và nút dùng icon SVG nét mảnh; loại phụ phẩm dùng chấm màu đất. Chỉ giữ emoji hình nông sản trên ô chọn loại hàng (giúp người ít đọc chữ nhận ra) và trên ghim bản đồ.
- **Một hành động chính mỗi thẻ.** Thẻ tin chỉ có một nút đậm "Gọi chủ ruộng"; "Chi tiết" và "Xem chỗ" là nút phụ.
- **Tìm & lọc nằm trước danh sách**, theo đúng thứ tự người dùng nghĩ: tìm → chọn loại → lọc nhanh → xếp → xem tin.
- **Trên máy tính, danh sách bên trái, bản đồ dính bên phải** (≥1080px). Trên điện thoại, danh sách trước, bản đồ sau.
- **Ít báo động.** Chỉ báo mạng chỉ hiện khi mất mạng. Chuyển động nhẹ, tôn trọng `prefers-reduced-motion`.

## 2. Màu (token trong `public/styles/app.css`)
| Token | Giá trị | Dùng cho |
|---|---|---|
| `--paper` | `#F5EFE3` | Nền trang (giấy ấm) |
| `--card` | `#FFFCF6` | Thẻ, khối nội dung |
| `--paper-sunken` | `#EDE4D2` | Nền phụ, nhãn nhỏ |
| `--ink` / `--ink-2` / `--ink-3` | `#25261E` / `#47473A` / `#6A6553` | Chữ chính / phụ / mờ (đều ≥ 4.5:1 trên nền giấy) |
| `--line` / `--line-strong` | `#E2D7C2` / `#CBBC9C` | Viền mảnh / viền ô nhập |
| `--leaf` / `--leaf-dark` / `--leaf-deep` | `#3B6B2F` / `#2D5323` / `#213F1A` | Nút chính, "Cho không", tiêu đề |
| `--straw` / `--straw-tint` | `#D9A441` / `#F6E7C3` | Viền focus, gạch chân, nút phụ ở lời chào |
| `--clay` | `#9E4A26` | Giá bán, dòng giới thiệu |
| `--red` | `#A3352B` | Lỗi, đang ghi âm |

Màu loại phụ phẩm (trong `src/shared/crops.js`) là tông đất: rơm `#B7832A`, bắp `#5A8530`, vỏ trấu/bưởi `#8A5D3B`, bã mía/sắn `#3F7A72`, rau củ `#B0503A`, khác `#6B6858`.

## 3. Chữ
- **Be Vietnam Pro** (do người Việt thiết kế, dấu rõ) cho toàn bộ chữ thường và số.
- **Lora** cho tiêu đề lớn — tạo cảm giác viết tay, ấm hơn sans-serif.
- Cỡ: nội dung 16px, ô nhập 16px (không bị iOS phóng to), nhãn ≥ 13.5px. Tiêu đề trang `clamp(26px, 4.2vw, 34px)`.
- Font tải từ Google Fonts với `display=swap`; khi không có mạng tự lùi về font hệ thống.

## 4. Kích thước & hình khối
- Nút và ô bấm cao tối thiểu 44–50px; nút gọi điện 50px.
- Bo góc: thẻ 18px, nút 12px, chip tròn hẳn.
- Bóng đổ ấm, rất nhẹ; nút chính có "gờ" 2px phía dưới cho cảm giác bấm được.
- Viền đứt nét (`dashed`) dùng cho phân cách bên trong thẻ — gợi giấy sổ tay.

## 5. Địa bàn & ngôn ngữ thực địa
- Đơn vị: `kg`, `tạ`, `tấn`, `bao tải`, `xe ba gác`, `sào 1.000 m²`.
- Đường vào: *Xe tải vào được*, *Ba gác vào được (đường đan)*, *Chỉ máy cày vào (đường đất)*.
- Kiểm tra ở các bề rộng `375px`, `768px`, `1280px`; không tràn ngang.
