# Phase 7 · Traffic Intelligence Domain Workspace

<domain>
Nâng cấp Traffic Intelligence trong CMS. Hai ảnh tham chiếu xác định bố cục màn domain và cách tổ chức tab Ads. Dùng phong cách và thành phần của CMS.
</domain>

<decisions>

- **D-01:** Dùng một Gemini API key và system prompt để quét domain được nhập trong Traffic Intelligence.
- **D-02:** Bảng bỏ Điểm sơ bộ, thêm Category và Payment Method. Chính sách còn lại nằm trong chi tiết.
- **D-03:** Tên domain và Xem chi tiết mở cùng một màn hình trong Traffic Intelligence. Thứ tự tab là Overview, Traffic, Ads.
- **D-04:** Overview ưu tiên dữ liệu AI quét được, gồm khả năng tham gia chương trình, Min Pay, Category, Payment Method, hoa hồng và điều khoản đáng lưu ý.
- **D-05:** Traffic trình bày số liệu traffic. Ads ưu tiên bố cục danh sách nhà quảng cáo và gallery theo ảnh tham chiếu.

</decisions>

<specifics>

- Dùng URL của CMS để khôi phục domain/tab khi reload và duy trì Back/Forward.
- Xếp dữ liệu affiliate vào phần chính của Overview. Hiển thị chính sách paid traffic/brand bidding riêng khi có nguồn.
- Giữ tác vụ và báo cáo Traffic Intelligence đang hoạt động. Ads chỉ mở rộng payload đã có trong cùng mẫu SerpApi. Các chỉ số và bộ lọc dựa trên trường upstream thực sự có.

</specifics>
