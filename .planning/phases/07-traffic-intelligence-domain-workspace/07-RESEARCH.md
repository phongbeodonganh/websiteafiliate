# Phase 7 · Research

## Hiện trạng trong repo

- `src/app/admin/page.tsx` sở hữu điều hướng URL, danh sách và thao tác Thêm & chạy. `TrafficDomainsTable.tsx` đã có cột affiliate giữ chỗ, cột Điểm sơ bộ và nút Xem chi tiết. `TrafficDetailModal.tsx` đang chứa cả báo cáo TabAPI và các panel riêng.
- `TrafficDomainModel` và các route domains đã có dữ liệu bền vững, phân quyền và các trường work status/note. Bổ sung snapshot affiliate tùy chọn theo domain. Dùng cùng dữ liệu cho hai cột và Overview.
- `src/lib/gemini.ts` phục vụ luồng sinh bài viết. Luồng tra cứu cần prompt, schema và giới hạn riêng. Dùng một `GEMINI_API_KEY` phía server cho máy quét.
- `ads-transparency.ts` đang yêu cầu một mẫu tới 100 creative và trả tổng hợp theo nhà quảng cáo. SerpApi có thể cung cấp thêm ID, format, thumbnail, target domain và Google Transparency details link trong chính payload này. Phạm vi quốc gia không phải luôn có cho từng creative và link video có thể là JavaScript preview. Gallery chỉ hiển thị thumbnail hợp lệ và link Google công khai. [SerpApi response examples](https://serpapi.com/google-ads-transparency-center-api#api-examples)
- Next.js trong repo dùng App Router 16.2.12. Dùng các pattern trong `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` và `01-app/03-api-reference/04-functions/use-search-params.md`.

## Chiến lược quét

1. Dùng URL Context đọc trang chủ và các đường dẫn affiliate phổ biến của domain. Tiếp tục với trang điều khoản hoặc chương trình network được tìm thấy từ các trang đầu vào. Chiến lược ban đầu dùng Search grounding đã được thay thế khi triển khai do điều khoản hạn chế dùng link từ Grounded Results làm đầu vào thu thập dữ liệu. [Điều khoản Grounding with Google Search](https://aistudio.google.com/docs/terms#use-restrictions2)
2. Dùng URL Context cho danh sách URL cụ thể để thu bằng chứng. Tài liệu Google mô tả việc đọc URL đầu vào và không tự theo link lồng. Chọn model được hỗ trợ và kiểm tra thực tế cấu hình API. Luồng mặc định tách bước tìm nguồn và bước trích xuất khi tổ hợp tools và JSON Schema chưa có bằng chứng chạy được.
3. Structured output kiểm soát shape dữ liệu. Server kiểm tra giá trị, nguồn tương ứng và trạng thái thiếu/mâu thuẫn. Nguồn phải xuất hiện trong metadata/bằng chứng của lần quét. Một trang không đọc được hoặc không tìm được kết quả dẫn đến Chưa xác minh. Kết quả lỗi vận chuyển giữ nguyên snapshot thành công gần nhất.

Nguồn Google: [Search grounding](https://ai.google.dev/gemini-api/docs/google-search), [URL Context](https://ai.google.dev/gemini-api/docs/url-context), [Structured outputs](https://ai.google.dev/gemini-api/docs/structured-output), [API key](https://ai.google.dev/gemini-api/docs/api-key).

## Giới hạn cần kiểm chứng khi thực thi

- Quota thực, URL Context metadata và quyền sử dụng model cần một lượt smoke test trên môi trường cấu hình Gemini. Các trang có đường dẫn ít gặp và thiếu liên kết từ các trang đầu vào có thể nằm ngoài phạm vi tìm kiếm.
- Trạng thái quảng cáo là suy ra từ ngày gần nhất xuất hiện trong mẫu. Số creative mới 7 ngày dùng ngày đầu xuất hiện. Số tổng từ SerpApi là ước lượng. UI phải hiển thị rõ phạm vi và thời điểm mẫu.
- Dùng filter cục bộ trên mẫu. Quốc gia chỉ có filter khi có dữ liệu theo creative. Chủ sở hữu/đối thủ tiếp tục dùng logic phân nhóm hiện tại để tránh làm sai chỉ số bảng.
