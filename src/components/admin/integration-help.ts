export interface IntegrationHelp {
  text: string;
  link?: { href: string; label: string };
}

const serviceAccountKey = {
  href: 'https://docs.cloud.google.com/iam/docs/keys-create-delete',
  label: 'Hướng dẫn tạo khóa JSON trên Google Cloud',
};
const googleVerification = 'https://support.google.com/webmasters/answer/9008080';

export const fieldHelp = {
  resendKey: {
    text: 'Khóa dùng để gửi email và quản lý tên miền, webhook. Trong Resend, vào API Keys → Create API Key, chọn Full access rồi sao chép khóa. Để trống nếu muốn giữ khóa đã lưu.',
    link: { href: 'https://resend.com/changelog/new-api-key-permissions', label: 'Xem các quyền của khóa Resend' },
  },
  cloudflareToken: {
    text: 'Cho phép ứng dụng tìm zone và thêm bản ghi DNS. Trong Cloudflare, vào My Profile → API Tokens → Create Token. Cấp Zone Read và DNS Edit cho các zone cần cấu hình.',
    link: { href: 'https://developers.cloudflare.com/fundamentals/api/get-started/create-token/', label: 'Hướng dẫn tạo Cloudflare API token' },
  },
  sendingDomain: {
    text: 'Tên miền dùng sau dấu @ trong địa chỉ gửi. Vào Domains trong Resend để xem tên miền đã có, hoặc nhập tên miền bạn quản lý trên Cloudflare, ví dụ example.com.',
  },
  receivingDomain: {
    text: 'Chỉ điền nếu muốn Resend nhận email. Nếu miền chính đang nhận thư qua dịch vụ khác, dùng một tên miền phụ như inbound.example.com. Để trống nếu chỉ gửi email.',
    link: { href: 'https://resend.com/docs/dashboard/receiving/introduction', label: 'Hướng dẫn nhận email qua Resend' },
  },
  sender: {
    text: 'Thông tin người nhận nhìn thấy ở mục From. Chọn một địa chỉ thuộc Sending domain, ví dụ Insider <insider@example.com>.',
  },
  replyTo: {
    text: 'Địa chỉ nhận thư khi người đọc bấm Reply. Nhập một hộp thư bạn có thể đọc, ví dụ support@example.com. Có thể để trống.',
  },
  siteName: {
    text: 'Tên thương hiệu hiển thị trong email Insider. Để trống để dùng tên mặc định của website.',
  },
  zoneId: {
    text: 'Mã của vùng DNS. Mở tên miền trong Cloudflare, vào Overview và sao chép Zone ID. Để trống để hệ thống tự tìm zone phù hợp.',
    link: { href: 'https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/', label: 'Cách tìm Cloudflare Zone ID' },
  },
  webhookOrigin: {
    text: 'Chỉ điền nếu muốn nhận sự kiện mở email. Nhập địa chỉ HTTPS gốc, ví dụ https://example.com. Hệ thống tự thêm /api/v1/webhooks/resend. Bật Open Tracking cho miền gửi trong Resend để phát sinh sự kiện.',
    link: { href: 'https://resend.com/blog/open-and-click-tracking', label: 'Cách bật Open Tracking trong Resend' },
  },
  webhookSecret: {
    text: 'Khóa kiểm tra chữ ký sự kiện, thường bắt đầu bằng whsec_. Khi có Webhook site origin, dashboard tự lấy khóa lúc cấu hình webhook. Bạn cũng có thể xem Signing secret trong Resend → Webhooks của đúng endpoint.',
    link: { href: 'https://resend.com/docs/api-reference/webhooks/get-webhook', label: 'Tài liệu khóa ký webhook của Resend' },
  },
  propertyType: {
    text: 'Chọn đúng loại property đã tạo trong Search Console. URL prefix dùng thẻ HTML cho tiền tố đã chọn. Domain bao gồm các tên miền phụ và dùng bản ghi DNS TXT.',
    link: { href: 'https://support.google.com/webmasters/answer/34592', label: 'Các loại property trong Search Console' },
  },
  domain: {
    text: 'Sao chép tên miền từ bộ chọn property của Search Console. Nhập dạng example.com, bỏ https:// và đường dẫn.',
  },
  urlPrefix: {
    text: 'Sao chép URL prefix từ bộ chọn property của Search Console. Giữ nguyên giao thức và đường dẫn nếu có, ví dụ https://www.example.com/blog/.',
  },
  metaToken: {
    text: 'Trong Search Console, vào Settings → Ownership verification → HTML tag. Sao chép giá trị bên trong thuộc tính content của thẻ google-site-verification.',
    link: { href: googleVerification, label: 'Hướng dẫn xác minh bằng thẻ HTML' },
  },
  dnsToken: {
    text: 'Trong Search Console, mở Settings → Ownership verification và chọn bản ghi TXT của Domain property. Sao chép chuỗi google-site-verification=… mà Google cung cấp.',
    link: { href: googleVerification, label: 'Hướng dẫn xác minh bằng DNS' },
  },
  reportingProperty: {
    text: 'Điền khi báo cáo dùng property khác với property xác minh. Nhập URL prefix đầy đủ hoặc sc-domain:example.com cho Domain property. Để trống để dùng property ở trên.',
  },
  searchAccount: {
    text: 'Khóa đọc báo cáo Search Console. Trong Google Cloud, vào IAM & Admin → Service Accounts → Keys và tạo khóa JSON. Bật Search Console API và cấp quyền property cho email của service account trong Settings → Users and permissions. Dán nội dung JSON hoặc chuỗi base64 của tệp.',
    link: serviceAccountKey,
  },
  analyticsAccount: {
    text: 'Khóa đọc báo cáo GA4. Trong Google Cloud, vào IAM & Admin → Service Accounts → Keys và tạo khóa JSON. Bật Google Analytics Data API rồi cấp quyền Viewer cho email của service account trong GA4 → Admin → Property access management. Dán nội dung JSON hoặc chuỗi base64 của tệp.',
    link: serviceAccountKey,
  },
  removeAccount: {
    text: 'Khi bấm Save configuration, website sẽ xóa khóa báo cáo đang lưu. Muốn thu hồi khóa gốc, hãy xóa khóa đó trong Google Cloud.',
    link: serviceAccountKey,
  },
  measurementId: {
    text: 'Mã bắt đầu bằng G- dùng cho thẻ đo lượt truy cập. Trong GA4, vào Admin → Data streams, mở luồng Web của website và sao chép Measurement ID.',
    link: { href: 'https://support.google.com/analytics/answer/12270356', label: 'Cách tìm Measurement ID' },
  },
  analyticsProperty: {
    text: 'Mã chỉ gồm chữ số dùng để đọc báo cáo. Trong GA4, vào Admin → Property settings và sao chép Property ID. Điền cùng Reporting service account để bật báo cáo.',
    link: { href: 'https://developers.google.com/analytics/devguides/reporting/data/v1/property-id', label: 'Cách tìm GA4 Property ID' },
  },
} satisfies Record<string, IntegrationHelp>;

export const actionHelp = {
  refresh: { text: 'Tải lại cấu hình và trạng thái đã lưu. Dùng khi vừa chỉnh ở tab khác hoặc muốn xem kết quả kiểm tra gần nhất.' },
  save: { text: 'Lưu cấu hình. Để trống ô khóa để giữ khóa đã lưu. Sau khi đổi cấu hình đang hoạt động, hãy kiểm tra rồi bấm Enable để bật lại.' },
  validate: {
    resend: { text: 'Kiểm tra Resend API key, quyền truy cập zone Cloudflare và các trường bắt buộc. Khi kiểm tra thành công, chọn Preview DNS changes.' },
    'search-console': { text: 'Kiểm tra property, mã xác minh và các quyền đã cấu hình. Google xác nhận quyền sở hữu khi bạn bấm Verify trong Search Console.' },
    analytics: { text: 'Kiểm tra định dạng Measurement ID và thử quyền đọc báo cáo nếu đã nhập Property ID cùng service account.' },
  },
  preview: {
    resend: { text: 'Chuẩn bị tên miền trong Resend rồi so sánh các bản ghi bắt buộc với DNS trên Cloudflare. Xem các mục Add, Keep và Conflict trước khi xác nhận.' },
    'search-console': { text: 'So sánh bản ghi TXT của Google với DNS trên Cloudflare để xem bản ghi cần thêm hay đã có.' },
  },
  provision: {
    resend: { text: 'Thêm bản ghi DNS đã duyệt còn thiếu và yêu cầu Resend xác minh. Nếu đã điền Webhook site origin, hệ thống cũng cấu hình webhook. Xử lý xung đột trong Cloudflare rồi tạo lại bản xem trước.' },
    'search-console': { text: 'Thêm bản ghi TXT đã duyệt vào Cloudflare. Sau đó mở đúng property trong Google Search Console và bấm Verify.' },
  },
  check: {
    resend: { text: 'Kiểm tra DNS, trạng thái xác minh các tên miền đã khai báo và webhook nếu có. Dùng sau khi cấu hình DNS hoặc chờ bản ghi cập nhật.' },
    'search-console': { text: 'Kiểm tra bản ghi TXT đã hiện diện trong Cloudflare. Xem kết quả xác minh quyền sở hữu trong Google Search Console.' },
  },
  enable: {
    resend: { text: 'Bật gửi email Insider sau khi miền gửi được xác minh. Nếu đã chọn nhận email hoặc theo dõi lượt mở, hệ thống cũng kiểm tra phần cấu hình đó.' },
    'search-console': { text: 'Bật cấu hình xác minh và báo cáo. Với URL prefix, website hiển thị thẻ HTML để bạn xác minh quyền sở hữu trong Google Search Console.' },
    analytics: { text: 'Bật thẻ GA4 cho các lượt tải trang mới và kết nối báo cáo nếu đã nhập thông tin báo cáo.' },
  },
  disable: { text: 'Tạm ngừng tích hợp trên website. Cấu hình và các tài nguyên ở nhà cung cấp vẫn được giữ để bạn có thể bật lại.' },
};
