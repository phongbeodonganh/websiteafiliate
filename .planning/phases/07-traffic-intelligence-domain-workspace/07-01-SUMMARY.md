---
phase: 07-traffic-intelligence-domain-workspace
plan: 01
status: complete
completed: 2026-12-02
requirements-completed: [TRF-06, TRF-07, TRF-08]
key-files:
  created:
    - src/lib/traffic/affiliate-policy.ts
    - src/types/traffic/affiliate-policy.ts
    - src/app/api/v1/cms/traffic/domains/[id]/affiliate/route.ts
    - src/components/admin/traffic/TrafficDomainDetail.tsx
    - src/components/admin/traffic/panels/AffiliateOverview.tsx
    - tests/api/cms-traffic-affiliate.test.ts
  modified:
    - src/app/admin/page.tsx
    - src/lib/db/models.ts
    - src/components/admin/traffic/TrafficDomainsTable.tsx
    - src/components/admin/traffic/traffic-helpers.ts
    - tests/api/cms-auth-401.test.ts
    - tests/components/admin-traffic-tab.test.tsx
---

# Plan 07-01 · Quét chính sách và Overview

- Lưu kết quả quét theo domain trong MongoDB. API admin dùng một `GEMINI_API_KEY`, giới hạn theo người dùng và so sánh phiên bản trước khi ghi. Khi nguồn đã lưu tạm thời không đọc được, hiển thị lỗi và giữ kết quả trước.
- Gemini dùng system prompt và URL Context để tìm trang điều khoản từ domain, đọc bằng chứng và trích xuất JSON có cấu trúc. Overview hiển thị nguồn, thời điểm, dữ liệu chưa rõ và mâu thuẫn. Data cho bảng lấy từ snapshot của Overview.
- Bảng bỏ Điểm sơ bộ và thay cột affiliate giữ chỗ bằng Category và Payment Method. Thêm & chạy một domain khởi động quét sau khi lưu. Domain cũ có nút quét trong Overview.
- Tên domain và Xem chi tiết đều mở workspace thông qua URL của CMS. Tách ba tab Overview, Traffic và Ads. Đồng bộ làm mới report vào đúng bản ghi hiện tại.

## Kiểm tra

TypeScript, Vitest theo fixture, production build và Chromium smoke đã kiểm tra bình thường. Chromium bao phủ thêm domain, hai lối mở chi tiết, trường chính sách, nguồn và chế độ tải lại/Back. Lượt Gemini thật cần môi trường có key.

## Điều chỉnh

URL Context đọc trang chủ, đường dẫn affiliate phổ biến và liên kết được phát hiện. Các kết quả Gemini có liên kết nguồn để admin đối chiếu. Trích dẫn vẫn là nội dung mô hình trả về và không bảo đảm mọi chương trình công khai đều được tìm thấy.
