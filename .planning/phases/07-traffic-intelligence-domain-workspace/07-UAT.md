---
status: testing
phase: 07-traffic-intelligence-domain-workspace
source: [07-VERIFICATION.md]
started: 2026-12-02
updated: 2026-12-02
---

## Current Test

number: 1
name: Gemini với nguồn công khai
expected: |
  Với GEMINI_API_KEY trên server, Thêm & chạy một domain có trang affiliate công khai.
  Overview có chính sách và link nguồn. Đối chiếu Min Pay, hoa hồng và PPC với điều khoản gốc.
awaiting: user response

## Tests

### 1. Gemini với nguồn công khai
expected: Quét một domain có chương trình và một domain không tìm được điều khoản. Kiểm tra các trường và nguồn so với văn bản gốc. Nguồn thiếu hiển thị Chưa xác minh. Category và Payment Method đồng bộ giữa bảng và Overview.
result: [pending]

### 2. Dữ liệu TabAPI và làm mới
expected: Mở một domain đã lưu. Tab Traffic hiển thị xu hướng, quốc gia và ngày cập nhật có thể đối chiếu với TabAPI. Làm mới thành công cập nhật báo cáo cho đúng domain.
result: [pending]

### 3. Mẫu Google Ads Transparency
expected: Với SerpApi đã cấu hình, mở Ads cho một domain có nhiều nhà quảng cáo. Kiểm tra số mẫu, bộ lọc, ảnh nếu nguồn có, liên kết creative và thời điểm mẫu sau khi làm mới.
result: [pending]

## Summary

total: 3
passed: 0
issues: 0
pending: 3
skipped: 0
blocked: 0

## Gaps
