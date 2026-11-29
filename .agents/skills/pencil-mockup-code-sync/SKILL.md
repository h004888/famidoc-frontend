---
name: pencil-mockup-code-sync
description: Đồng bộ, đối chiếu và sửa mockup/wireframe trên canvas Pencil (.pen) sao cho khớp chính xác 100% với màn hình và component thực tế trong dự án frontend (React/Next.js/Tailwind/Shadcn). Tự động đọc file code (page.tsx, components, hooks, api), trích xuất layout, KPI cards, form, table columns, modal, tabs và tiến hành cập nhật/tái tạo màn hình wireframe tương ứng trên Pencil MCP.
---

# Pencil Mockup Code Sync Skill (Pencil MCP ↔ React/Next.js)

Skill này cung cấp quy trình tự động hóa chuyên sâu để **đọc mã nguồn frontend thực tế trong dự án** và **sửa/đồng bộ màn hình Wireframe Mockup trên canvas pen.dev (`.pen`)**, đảm bảo mỗi màn hình mockup phản ánh trung thực 100% cấu trúc layout, nhãn nút, cột bảng dữ liệu, trường form và luồng nghiệp vụ thực tế.

---

## 🎯 Triết lý Cốt lõi: "Code is the Single Source of Truth"

1. **Không bịa đặt UI**: Mọi bảng dữ liệu, trường nhập liệu, nút bấm, thẻ thống kê (KPI) trên mockup phải xuất phát trực tiếp từ các file `.tsx` (page, view, component, schema form) trong dự án.
2. **Bảo tồn Phong cách Low-Fi Balsamiq**: Giữ nguyên quy chuẩn công thái học quốc tế (**ISO 9241-110**), bảng màu viền đen `#000000`, xám `#929292`, `#dcdcdc`, nền trắng `#ffffff`, ảnh placeholder gạch chéo (`createCrossedBox`), và quy tắc 1-Detailed + Black Skeleton lines.
3. **Zero-Artifact Protocol**: Tuyệt đối không tạo file script trung gian (`.py`, `.sh`, `.bat`) trong workspace người dùng. Mọi thao tác cập nhật canvas bắt buộc gửi trực tiếp qua công cụ `pencil.execute` với chuỗi JavaScript tự chứa.

---

## 🚀 Quy Trình 5 Bước Đồng Bộ Mockup Khớp Code Thực Tế

```mermaid
flowchart TD
    S1["Bước 1: Quét & Phân tích Code TSX thực tế<br/>(page.tsx, feature view, schemas, types)"] --> S2["Bước 2: Định vị Frame mục tiêu trên Canvas<br/>(Get app state, tìm nodeId, tọa độ x, y)"]
    S2 --> S3["Bước 3: Lập ma trận đối chiếu (Diff Analysis)<br/>(So sánh cột bảng, thẻ KPI, form inputs, actions)"]
    S3 --> S4["Bước 4: Soạn Payload JS & Chạy pencil.execute<br/>(Delete node cũ + Insert 'document' node mới chuẩn)"]
    S4 --> S5["Bước 5: Lưu Document & Báo cáo kết quả<br/>(pencil.save + Xác minh app state)"]
```

---

### BƯỚC 1: QUÉT VÀ PHÂN TÍCH CODE FRONTEND THỰC TẾ (Source Extraction)

Khi được yêu cầu sửa/đồng bộ một màn hình cụ thể:
1. **Tìm file route**: Mở file `src/app/.../page.tsx` tương ứng với URL của màn hình đó.
2. **Truy vết Component View**: Tìm component chính được import (thường nằm ở `src/features/<feature>/components/*-view.tsx` hoặc `src/components/...`).
3. **Trích xuất 6 thành phần kiến trúc thông tin (IA)**:
   - **Header & Title**: Tiêu đề trang (`h1`), breadcrumbs, nhãn phụ (subtitle), các nút action trên cùng (Primary CTA như `+ Đặt lịch khám`, `Xuất báo cáo`).
   - **Metric / KPI Cards**: Số lượng thẻ tóm tắt, tiêu đề thẻ (vd: *Tổng số ca khám, Chờ ký số HSM, Tỷ lệ hài lòng*), giá trị mẫu, nhãn xu hướng.
   - **Tabs & Filters**: Danh sách tab (vd: *Tất cả, Chờ khám, Đã khám, Hủy*), ô tìm kiếm (`Input search placeholder`), các dropdown lọc chuyên khoa, ngày tháng (`Select`, `DatePicker`).
   - **Main Content Component**:
     - *Dạng Bảng (DataTable)*: Đọc định nghĩa `columns` — ghi nhận chính xác 100% tên các cột (vd: `Mã cuộc hẹn`, `Bệnh nhân`, `Thời gian`, `Loại dịch vụ`, `Bác sĩ`, `Trạng thái`, `Thao tác`).
     - *Dạng Lưới Thẻ (Card Grid)*: Xem bố cục 1 thẻ chi tiết (avatar, họ tên, chuyên khoa, số sao, giá dịch vụ, nút đặt hẹn).
     - *Dạng Form*: Xem các trường nhập liệu (`FormField`, `FormLabel`, `Input`, `Select`, `Textarea`), nhãn bắt buộc (`*`), nút Submit (`Lưu`, `Hủy`).
     - *Dạng Lịch (Timetable/Calendar)*: Lưới phân giờ (8h - 17h), các slot khám bệnh.
   - **Badge & Status Labels**: Các trạng thái thực tế trong code (vd: `CONFIRMED`, `PENDING_DOCTOR`, `COMPLETED`, `CANCELLED`).
   - **Modals / Dialogs**: Các nút bấm mở Drawer/Dialog (vd: `Xem hồ sơ EHR`, `Ký đơn thuốc`, `Đổi lịch hẹn`).

---

### BƯỚC 2: ĐỊNH VỊ FRAME MỤC TIÊU TRÊN CANVAS PENCIL (Target Identification)

1. Gọi `pencil.get_app_state` để kiểm tra danh sách các top-level node đang có trong file `.pen`.
2. Dùng đoạn code sau trong `pencil.execute` để tìm chính xác `nodeId`, tiêu đề và tọa độ `(x, y)` của màn hình cần sửa:
   ```javascript
   (() => {
     const target = Get(n => n.name && n.name.includes("<tên_hoặc_route_màn_hình>") ? { id: n.id, name: n.name, x: n.x, y: n.y, width: n.width, height: n.height } : null);
     return target.filter(Boolean);
   })()
   ```
3. Lưu lại tọa độ gốc `(x, y)` của màn hình đó để khi vẽ lại, màn hình mới được đặt vào **đúng vị trí cũ trong Swimlane Grid**, không làm lệch bố cục tổng thể.

---

### BƯỚC 3: LẬP MA TRẬN ĐỐI CHIẾU (Diff Analysis)

Lập nhanh bảng so sánh nhẩm giữa Mockup cũ và Code thực tế:
- **Cột/Trường thừa**: Loại bỏ những phần mockup cũ tự nghĩ ra mà code không hề có.
- **Cột/Trường thiếu**: Bổ sung đầy đủ các cột dữ liệu hoặc nút chức năng quan trọng có trong code.
- **Nhãn hiển thị (Labels)**: Chuyển toàn bộ text sang đúng từ ngữ nghiệp vụ đang dùng trong code tiếng Việt (vd: thay `Status` bằng `Trạng thái`, `Doctor` bằng `Bác sĩ gia đình phụ trách`).

---

### BƯỚC 4: THỰC THI SOẠN PAYLOAD JS & CẬP NHẬT QUA PENCIL MCP (Execute Replacement)

Để cập nhật một màn hình sạch sẽ, không bị đè node hay rác DOM:
1. **Xóa Frame cũ**: `Delete(oldFrameId)`
2. **Tạo lại Frame mới vào Root**: `Insert("document", newScreenFrameSpec)` tại đúng tọa độ `(x, y)` cũ.

#### Khung Payload Chuẩn (Self-Contained Bundle Template):

```javascript
(() => {
  // 1. Theme Tokens Chuẩn Balsamiq
  const WF_THEME = {
    fontFamily: "Comic Sans MS, cursive, sans-serif",
    borderWidth: 1.5,
    borderColor: "#000000",
    primaryFill: "#929292",
    lightFill: "#dcdcdc",
    bgWhite: "#ffffff",
    textColor: "#000000",
    secondaryText: "#4a4a4a",
    cornerRadius: 4,
    badgeRadius: 999
  };

  // 2. Helper Insert An Toàn
  const safeInsert = (parent, spec) => {
    const parentId = typeof parent === "string" ? parent : (parent && parent.id ? parent.id : parent);
    return Insert(parentId, spec);
  };

  // 3. Helper Tạo Khung Ảnh / Placeholder Gạch Chéo
  const createCrossedBox = (parent, { width = 120, height = 80, label = "IMAGE" } = {}) => {
    const box = safeInsert(parent, {
      type: "frame",
      width,
      height,
      layout: "vertical",
      alignItems: "center",
      justifyContent: "center",
      fill: WF_THEME.lightFill,
      stroke: { fill: WF_THEME.borderColor, thickness: WF_THEME.borderWidth },
      cornerRadius: WF_THEME.cornerRadius,
      clipContent: true
    });
    safeInsert(box, {
      type: "path",
      width,
      height,
      viewBox: `0 0 ${width} ${height}`,
      geometry: `M0,0 L${width},${height} M${width},0 L0,${height}`,
      stroke: { fill: WF_THEME.borderColor, thickness: 1 }
    });
    safeInsert(box, {
      type: "text",
      content: `[ ${label} ]`,
      fontFamily: WF_THEME.fontFamily,
      fontSize: 10,
      fontWeight: "bold",
      fill: WF_THEME.textColor
    });
    return box;
  };

  // 4. Helper Tạo Đường Skeleton Đen (Quy tắc 1-Detailed + Black Skeleton)
  const createSkeletonLine = (parent, { width = "100%", height = 8, opacity = 0.25 } = {}) => {
    return safeInsert(parent, {
      type: "rectangle",
      width,
      height,
      fill: WF_THEME.borderColor,
      opacity,
      cornerRadius: 2
    });
  };

  // 5. Helper Tạo Nút Bấm
  const createPillButton = (parent, { label = "Button", isPrimary = false, height = 30 } = {}) => {
    const btn = safeInsert(parent, {
      type: "frame",
      height,
      layout: "horizontal",
      alignItems: "center",
      justifyContent: "center",
      padding: [6, 14, 6, 14],
      fill: isPrimary ? WF_THEME.primaryFill : WF_THEME.bgWhite,
      stroke: { fill: WF_THEME.borderColor, thickness: WF_THEME.borderWidth },
      cornerRadius: WF_THEME.cornerRadius
    });
    safeInsert(btn, {
      type: "text",
      content: label,
      fontFamily: WF_THEME.fontFamily,
      fontSize: 11,
      fontWeight: "bold",
      fill: isPrimary ? WF_THEME.bgWhite : WF_THEME.textColor
    });
    return btn;
  };

  // 6. Xóa node cũ nếu có
  const OLD_ID = "<OLD_FRAME_ID>";
  try { Delete(OLD_ID); } catch(e) {}

  // 7. Tạo Root Frame Mới tại Document
  const root = safeInsert("document", {
    type: "frame",
    name: "<STT>. <Tên Màn Hình> (<Route>)",
    x: <X_COORD>,
    y: <Y_COORD>,
    width: 780,
    height: 800,
    layout: "vertical",
    fill: WF_THEME.bgWhite,
    stroke: { fill: WF_THEME.borderColor, thickness: WF_THEME.borderWidth },
    cornerRadius: WF_THEME.cornerRadius,
    clipContent: true
  });

  // Topbar
  const topbar = safeInsert(root, {
    type: "frame",
    width: "100%",
    height: 48,
    layout: "horizontal",
    alignItems: "center",
    justifyContent: "space_between",
    padding: [8, 16, 8, 16],
    fill: WF_THEME.lightFill,
    stroke: { fill: WF_THEME.borderColor, thickness: 1 }
  });
  // ... dựng nội dung topbar, breadcrumb, user profile ...

  // Body: Sidebar + Main Content Slot
  const body = safeInsert(root, {
    type: "frame",
    width: "100%",
    height: 752,
    layout: "horizontal"
  });

  // Sidebar Menu (đúng các mục sidebar trong layout code)
  const sidebar = safeInsert(body, {
    type: "frame",
    width: 160,
    height: "100%",
    layout: "vertical",
    padding: [16, 10, 16, 10],
    gap: 6,
    fill: WF_THEME.lightFill,
    stroke: { fill: WF_THEME.borderColor, thickness: 1 }
  });
  // ... render các nav item theo đúng route ...

  // Main Content Container
  const content = safeInsert(body, {
    type: "frame",
    width: 620,
    height: "100%",
    layout: "vertical",
    padding: [16, 18, 16, 18],
    gap: 12,
    fill: WF_THEME.bgWhite
  });

  // === DỰNG NỘI DUNG CHÍNH KHỚP 100% VỚI CODE ===
  // (Header, Cards KPI, Filter Tabs, Table columns, Badges, Action buttons)
  // ...

  return root.id;
})()
```

---

### BƯỚC 5: LƯU TÀI LIỆU VÀ XÁC MINH (Save & Verify)

1. Gọi lệnh lưu canvas:
   ```javascript
   call_mcp_tool(ServerName="pencil", ToolName="save", Arguments={ uri: "file:///d%3A/DO_AN/famidoc-frontend/famidoc_wireframes.pen" })
   ```
2. Gọi `pencil.get_app_state` để xác nhận ID mới đã thay thế ID cũ thành công.
3. Báo cáo ngắn gọn cho người dùng:
   - File code nguồn đã tham chiếu (`src/features/...`).
   - Các điểm cải tiến/sửa đổi cụ thể trên mockup để khớp với code (tên cột, nút, badge, KPI).
   - Tọa độ và node ID mới trên canvas.

---

## ⚠️ Danh Sách Cạm Bẫy Cần Tuyệt Đối Tránh Khi Sửa Mockup (Schema Traps)

| Cạm bẫy | Triệu chứng lỗi | Quy tắc xử lý chuẩn |
| :--- | :--- | :--- |
| **`parentId` không phải string** | `First argument of Insert operation must be a string!` | Luôn truyền chuỗi ID hoặc `"document"` làm parentId gốc: `safeInsert("document", spec)`. Không bao giờ truyền object `document`. |
| **Dùng `alignSelf`** | `unexpected property, got "alignSelf"` | Xóa `alignSelf`. Căn chỉnh vị trí thông qua `alignItems` và `justifyContent` của Frame cha. |
| **Dùng `d` cho thẻ `path`** | `unexpected property, got "d"` | Dùng `geometry: "M 0 0 L ..."` kết hợp `viewBox: [minX, minY, width, height]`. |
| **Gọi `console.log`** | `ReferenceError: console is not defined` | Dùng return object ở cuối snippet hoặc `throw new Error(JSON.stringify(...))` để debug. |
| **Quên `layout: "horizontal"` / `"vertical"`** | Con bị xếp chồng lên nhau tại góc (0,0) | Bất kỳ frame nào chứa con theo luồng tự động đều phải khai báo rõ `layout: "horizontal"` hoặc `layout: "vertical"`. |
| **Làm mất tọa độ Swimlane** | Màn hình mới bị nhảy vị trí, đè lên màn hình khác | Luôn đọc `(x, y)` của frame cũ trước khi xóa để gán lại chính xác cho frame mới. |
