# Thiết lập Google Insights

Mỗi website dùng tài khoản Gmail, dự án Google Cloud và thông tin OAuth của chính quản trị viên. Một tài khoản Google có thể dùng chung cho GA4 và Search Console. Các thao tác thiết lập bên dưới nằm ở **Admin → Integrations → Google Insights**.

## 1. Chuẩn bị trên Google

1. Tạo hoặc chọn một dự án Google Cloud. Bật API theo tính năng bạn dùng.

   | Tính năng | API cần bật |
   | --- | --- |
   | Tìm thuộc tính và luồng web GA4 | [Google Analytics Admin API](https://console.cloud.google.com/apis/library/analyticsadmin.googleapis.com) |
   | Đọc báo cáo GA4 | [Google Analytics Data API](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com) |
   | Tìm thuộc tính và đọc báo cáo Search Console | [Google Search Console API](https://console.cloud.google.com/apis/library/searchconsole.googleapis.com) |
   | Xác minh DNS tự động từ website | [Google Site Verification API](https://console.cloud.google.com/apis/library/siteverification.googleapis.com) |

   Bạn chỉ cần API Site Verification khi xác minh tự động. Với website đã xác minh hoặc xác minh thủ công, bật Search Console API là đủ cho Search Console. Thẻ đo lường GA4 trên trình duyệt hoạt động với Measurement ID.

2. Trong Google Auth Platform, điền tên ứng dụng và email liên hệ ở **Branding**. Ở **Audience**, chọn **External** để dùng Gmail cá nhân. Nếu đang ở **Testing**, thêm Gmail dùng để kết nối vào **Test users**. [Google Auth Platform](https://console.cloud.google.com/auth/overview)
3. Trong dashboard website, mở **Google OAuth credentials** và bấm nút sao chép đường dẫn chuyển hướng. Nếu đường dẫn chưa hiện, lưu địa chỉ chính thức của website trong **Website Configuration**. Trong Google Cloud, tạo một OAuth client loại **Web application**. Dán nguyên đường dẫn vào **Authorized redirect URIs**, lưu, rồi lấy **Client ID** và **Client Secret**. Mở dashboard qua đúng địa chỉ website đó khi kết nối. [OAuth Clients](https://console.cloud.google.com/auth/clients)
4. Nếu chưa có GA4, tự tạo thuộc tính và **Web data stream** trong Google Analytics. Dùng địa chỉ website khi tạo luồng để dashboard tìm đúng Measurement ID. [Google Analytics](https://analytics.google.com/)

Ứng dụng **External** ở trạng thái **Testing** cấp refresh token thường hết hạn sau **7 ngày** khi yêu cầu quyền GA4 hoặc Search Console. Để dùng lâu dài, xem xét chuyển sang **In production** và kết nối lại. **Publish app** đặt trạng thái phát hành. **OAuth verification** là quy trình Google xét duyệt ứng dụng và các quyền nhạy cảm hoặc hạn chế khi áp dụng. Hãy kiểm tra các yêu cầu dành cho đối tượng sử dụng của bạn. Quyền truy cập vẫn có thể hết hạn hoặc bị thu hồi. [Audience và trạng thái phát hành](https://support.google.com/cloud/answer/15549945), [ngoại lệ xác minh](https://support.google.com/cloud/answer/13464323), [vòng đời token](https://developers.google.com/identity/protocols/oauth2#expiration).

## 2. Kết nối website với Google và GA4

1. Chọn **Google account (OAuth)**, nhập Client ID và Client Secret, rồi bấm **Save all Google settings**. Dán bí mật trực tiếp vào dashboard. Cài đặt mới cần `INTEGRATIONS_MASTER_KEY` do người triển khai cấu hình ở máy chủ. Dùng một khóa 32 byte dạng 64 ký tự hex cho tất cả phiên bản chạy của cùng website và lưu bản sao trong kho bí mật. Có thể tạo khóa bằng `openssl rand -hex 32`.
2. Bấm **Connect Google account**, đăng nhập Gmail có quyền với các thuộc tính và chấp thuận quyền đọc được yêu cầu. Dashboard tìm các luồng web GA4 phù hợp. Chọn luồng nếu có nhiều kết quả. Mục GA4 hiển thị Property ID dùng để đọc báo cáo và Measurement ID dạng `G-…` dùng để gắn thẻ. Nếu vừa tạo luồng, bấm **Refresh properties**.
3. Chọn **Enable website tracking** nếu muốn gắn thẻ GA4 và xác nhận khi lưu. Chọn **Enable reporting** nếu muốn đưa GA4 vào SEO Insights. Hai công tắc dùng độc lập. Có thể nhập ID thủ công trong **Advanced Analytics settings**. **Test Analytics connection** kiểm tra quyền đọc và cho biết thuộc tính đã trả về lượt xem hay chưa.

## 3. Kết nối Search Console và xem báo cáo

- **Đã có thuộc tính**. Dashboard tìm các thuộc tính Domain và URL prefix có quyền đọc. Chọn thuộc tính khi cần. Nếu Google đã xác minh qua Cloudflare, dùng lại thuộc tính đó.
- **Xác minh tự động**. Lưu Cloudflare API token tại **Resend and Cloudflare** với **Zone Read** và **DNS Edit** cho zone chứa tên miền website. Dashboard có thể dùng token đã lưu cho Resend. Nếu chỉ dùng Cloudflare, bạn có thể lưu riêng token tại cùng mục, với Zone ID là tùy chọn. Bấm **Verify & connect**, cấp thêm quyền xác minh, kiểm tra bản ghi TXT rồi bấm xác nhận. Nếu DNS đang cập nhật, dùng **Retry verification** sau đó. Google chỉ yêu cầu thêm quyền ghi Search Console nếu cần đăng ký thuộc tính.
- **Xác minh thủ công**. Trong Google Search Console, chọn phương án xác minh DNS thủ công, sao chép nguyên giá trị `google-site-verification=…` và dán vào **Advanced Search Console settings**. Xem trước và xác nhận bản ghi Cloudflare, rồi quay lại Google bấm **Verify**. Dùng **Refresh properties** hoặc **Retry verification** để tìm thuộc tính sau khi Google xác minh. Luồng này dùng quyền đọc Search Console. Với thuộc tính URL prefix, mục nâng cao vẫn hỗ trợ thẻ HTML.

Bấm **Test Search Console connection**, bật **Enable reporting**, rồi lưu. Mở **SEO Insights** và bấm **Refresh** để lấy báo cáo mới. Báo cáo trống có thể xuất hiện khi thuộc tính còn mới hoặc chưa có dữ liệu trong khoảng ngày đã chọn.

Xác minh tự động xin riêng quyền `siteverification.verify_only`. Nếu Google chưa thêm thuộc tính, dashboard xin `webmasters`, quyền ghi rộng hơn thao tác đăng ký. Các báo cáo vẫn chỉ đọc. Google có thể giữ các quyền đã cấp trước đó. **Disconnect** xóa quyền truy cập đã lưu cho cả hai báo cáo tại website và giữ nguyên thẻ đo lường, thuộc tính và DNS. Nếu muốn thu hồi quyền ở phía Google, mở danh sách ứng dụng và dịch vụ đã kết nối, xóa quyền của ứng dụng rồi kết nối lại với các quyền bạn cần. [Kết nối tài khoản Google](https://myaccount.google.com/connections)

### Xử lý lỗi thường gặp

| Triệu chứng | Cách xử lý |
| --- | --- |
| `redirect_uri_mismatch` | Sao chép lại đường dẫn trong dashboard và dán nguyên văn vào **Authorized redirect URIs** của OAuth client loại Web application. |
| Google từ chối kết nối | Kiểm tra Client ID, Client Secret và **Test users**. Dùng **Reconnect** nếu quyền hết hạn hoặc đã bị thu hồi. |
| API bị tắt hoặc thiếu quyền | Bật API tương ứng trong cùng dự án OAuth. Kết nối bằng Gmail có quyền với đúng thuộc tính, rồi cho phép truy cập khi Google hỏi. |
| Không thấy luồng GA4 hoặc ID không khớp | Kiểm tra đúng hostname ở Web data stream. So sánh Property ID dạng số và Measurement ID dạng `G-…`, sau đó làm mới danh sách. |
| Cloudflare từ chối hoặc zone chưa hoạt động | Kiểm tra Zone Read, DNS Edit, tên miền và nameserver công khai. Dùng đúng token cho zone đó. |
| DNS đang cập nhật hoặc Google chưa xác minh | Giữ nguyên bản ghi đã duyệt, đợi DNS cập nhật và bấm **Retry verification**. Đối với luồng thủ công, bấm **Verify** ở Google trước. |
| Hết hạn mức hoặc lỗi tạm thời | Thử lại sau. SEO Insights có thể hiển thị báo cáo đã lưu kèm thông báo. |

### Nâng cao · Service Account và cấu hình cũ

Các website có Service Account tiếp tục dùng cấu hình hiện tại. Để thiết lập mới theo cách này, chọn **Service Account**, bật Analytics Data API hoặc Search Console API, cấp cho email của Service Account quyền đọc thuộc tính Google cần dùng, rồi dán khóa JSON hoặc Base64 vào mục nâng cao tương ứng. Điền Property ID cho GA4 hoặc URL thuộc tính cho Search Console, lưu và kiểm tra kết nối. Khi đổi cách kết nối, thông tin của cách kia vẫn được lưu. Website dùng OAuth sẽ báo lỗi của tài khoản đã chọn nếu có sự cố.

Dashboard ưu tiên cấu hình thuộc tính đã lưu trong MongoDB. Website chưa có bản ghi tương ứng có thể dùng `GA4_PROPERTY_ID`, `GSC_SITE_URL`, và các giá trị Measurement ID hoặc thẻ HTML cũ trong `Setting`. Khóa `GOOGLE_SERVICE_ACCOUNT_JSON` là phương án dự phòng khi dùng Service Account và chưa lưu khóa cho dịch vụ. Chọn **Remove Service Account credential** để bỏ khóa và tắt dự phòng của dịch vụ đó. Mọi cấu hình riêng cho website có thể nhập từ dashboard, không cần sửa `.env`.

### Resend và Cloudflare

Trong **Resend and Cloudflare**, nhập Resend API key có quyền Full access và Cloudflare token có **Zone Read** và **DNS Edit**. Điền tên miền gửi và địa chỉ gửi thuộc tên miền đó. Bỏ trống tên miền nhận và Webhook site origin nếu chỉ gửi thư. Dùng tên miền phụ để nhận nếu tên miền chính đã có nhà cung cấp thư. Để ghi nhận lượt mở, bật Open Tracking trong Resend và điền địa chỉ HTTPS của website cho webhook. Dashboard có thể lấy signing secret tự động.

Dùng **Validate**, xem trước DNS, bấm **Confirm and provision**, rồi kiểm tra xác minh trước khi bật Resend. Khi xem trước, Resend có thể tạo hoặc cập nhật khả năng gửi và nhận của tên miền. Webhook tùy chọn gửi sự kiện `email.opened` có chữ ký vào `/api/v1/webhooks/resend`. [Resend domains](https://resend.com/docs/api-reference/domains/create-domain), [Resend webhooks](https://resend.com/docs/api-reference/webhooks/create-webhook), [Cloudflare DNS](https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/create/).

### Nhập cấu hình từ bản triển khai cũ

Google Insights không cần chạy di trú cho các bản ghi tích hợp hiện có. Với bản triển khai trước khi có trang Integrations, vẫn có thể chạy công cụ nhập cũ từ mã nguồn đã cài dependencies, sử dụng cùng MongoDB và `INTEGRATIONS_MASTER_KEY` với máy chủ. Nếu bản cũ dùng `RESEND_API` để ký liên kết Insider, đặt cùng giá trị cũ cho `INSIDER_TOKEN_SECRET` để các liên kết đã gửi tiếp tục hoạt động.

```bash
npx tsx scripts/migrate-integrations.ts
npx tsx scripts/migrate-integrations.ts --apply
```

Lần chạy đầu xem trước kết quả. Công cụ giữ các bản ghi đã có. Sau khi nhập và kiểm tra thư, webhook, thẻ và báo cáo, có thể bỏ các biến cũ khi không còn cần để khôi phục phiên bản trước. Xóa HTML bài viết đã lưu trên CDN nếu bản sao cũ còn hiện thẻ khác.

### Kiểm tra thực tế trước khi triển khai

Chỉ thực hiện thao tác ghi lên Google hoặc Cloudflare sau khi quản trị viên phê duyệt. Dùng môi trường thử nghiệm với tài khoản và DNS của bạn.

| Kịch bản | Kết quả cần kiểm tra |
| --- | --- |
| Website hiện có | Kết nối Gmail, tìm đúng thuộc tính và Measurement ID, dùng lại Search Console đã xác minh, đọc báo cáo thực tế và đối chiếu rằng DNS không đổi. |
| Website mới | Tạo GA4 và luồng web, bật theo dõi, chuẩn bị và duyệt TXT, đợi Google xác minh, đăng ký nếu cần và thử đọc báo cáo. |
| DNS thủ công | Dán token Google, duyệt TXT, bấm Verify ở Google và làm mới thuộc tính với quyền đọc. |
| Service Account cũ | Kiểm tra báo cáo hiện có, thẻ HTML, GA4 và bản ghi DNS sau khi nâng cấp. |
| Khôi phục | Kiểm tra làm mới access token, kết nối lại sau thu hồi, tiếp tục xác minh sau khi tải lại trang, từ chối trình chỉnh sửa, không tạo trùng TXT và vẫn mở được website khi Google gặp lỗi. |
