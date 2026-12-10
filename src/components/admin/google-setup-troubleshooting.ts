import type { GuideId, LocalText } from './google-setup-content';

export const issues = {
  redirect: {
    guide: 'redirect', title: ['Redirect URI mismatch (redirect_uri_mismatch)', 'URI chuyển hướng không khớp (redirect_uri_mismatch)'],
    body: ['Open the Web application client that matches the saved Client ID. Under Authorized redirect URIs, paste the exact URI shown here and save. Open this dashboard on the configured application address and retry.', 'Mở client Web application khớp với Client ID đã lưu. Trong Authorized redirect URIs, dán đúng URI ở đây rồi lưu. Mở bảng quản trị tại địa chỉ ứng dụng đã cấu hình rồi thử lại.'],
  },
  client: {
    guide: 'oauth', title: ['OAuth client rejected (invalid_client)', 'Client OAuth bị từ chối (invalid_client)'],
    body: ['Check that the Client ID and enabled Client Secret belong to the same Web application. If you lost the full secret, add a new secret in Clients, save it here, then reconnect.', 'Kiểm tra Client ID và Client Secret đang bật thuộc cùng Web application. Nếu mất secret đầy đủ, thêm secret mới trong Clients, lưu tại đây rồi kết nối lại.'],
  },
  denied: {
    guide: 'oauth', title: ['Access declined or blocked (access_denied)', 'Quyền bị từ chối hoặc chặn (access_denied)'],
    body: ['Read the message Google shows. If the app is External and Testing, add the account under Audience → Test users. If Google or your organization blocks access, resolve the indicated audience, policy, or verification requirement before trying again.', 'Đọc thông báo của Google. Nếu ứng dụng là External và Testing, thêm tài khoản ở Audience → Test users. Nếu Google hoặc tổ chức chặn truy cập, xử lý yêu cầu về đối tượng, chính sách hoặc xác minh trước khi thử lại.'],
  },
  revoked: {
    guide: 'oauth', title: ['Authorization expired or revoked (invalid_grant)', 'Quyền hết hạn hoặc bị thu hồi (invalid_grant)'],
    body: ['Start a new connection from Integrations. External apps in Testing that request reporting permissions have seven-day refresh tokens. For longer use, follow the External publishing guide. Personal mode is exempt from that Testing limit, and its tokens can still expire or be revoked.', 'Bắt đầu kết nối mới từ Integrations. Với ứng dụng External ở Testing yêu cầu quyền báo cáo, refresh token hết hạn sau bảy ngày. Để dùng lâu hơn, xem hướng dẫn xuất bản External. Personal không chịu giới hạn Testing này, nhưng token vẫn có thể hết hạn hoặc bị thu hồi.'],
  },
  account: {
    guide: 'account', title: ['Personal mode account mismatch (client_user_mismatch)', 'Sai tài khoản Personal mode (client_user_mismatch)'],
    body: ['Select the Google account that originally created the Personal application. For additional ownership permissions, choose the same account you connected in this dashboard.', 'Chọn tài khoản Google đã tạo ứng dụng Personal. Khi cấp thêm quyền xác minh, dùng cùng tài khoản đã kết nối trong bảng quản trị.'],
  },
  scopes: {
    guide: 'oauth', title: ['Missing Google permissions', 'Thiếu quyền Google'],
    body: ['Use Allow GA4 access, Allow Search Console access, or the verification permission button for the feature you need. On the consent screen, grant its requested access. For External apps, check the scopes under Data Access.', 'Bấm Allow GA4 access, Allow Search Console access hoặc nút cấp quyền xác minh cho tính năng cần dùng. Cấp quyền được yêu cầu trên màn hình Google. Với External, kiểm tra phạm vi quyền tại Data Access.'],
  },
  api: {
    guide: 'oauth', title: ['A Google API is disabled', 'API Google chưa bật'],
    body: ['Enable the API named in the message in the Cloud project that owns your Web application client or service account. Then retry the dashboard action.', 'Bật API được nêu trong thông báo tại dự án Cloud chứa client Web application hoặc service account. Sau đó thử lại thao tác trong bảng quản trị.'],
  },
  canonical: {
    guide: 'canonical', title: ['Missing or invalid public website URL', 'Thiếu URL công khai hoặc URL không hợp lệ'],
    body: ['Open the Canonical Domain URL field and save your public HTTPS website address. Then return to Integrations and refresh properties or retry verification.', 'Mở ô Canonical Domain URL rồi lưu địa chỉ công khai HTTPS. Sau đó quay lại Integrations và làm mới property hoặc thử xác minh lại.'],
  },
  base: {
    guide: 'redirect', title: ['Application Base URL needs attention', 'Cần kiểm tra URL gốc của ứng dụng'],
    body: ['Set APP_BASE_URL in your hosting provider’s environment settings to the origin where you open the dashboard. Use HTTPS for production or your HTTP localhost address and port for development. Enter just the origin, with no path or query. Restart the deployment, then copy its new redirect URI.', 'Đặt APP_BASE_URL trong cấu hình môi trường của nơi lưu trữ bằng địa chỉ gốc dùng để mở bảng quản trị. Dùng HTTPS ở production hoặc địa chỉ và cổng HTTP localhost khi phát triển. Chỉ nhập địa chỉ gốc, bỏ đường dẫn và tham số. Khởi động lại rồi sao chép URI chuyển hướng mới.'],
  },
  gaAccess: {
    guide: 'analytics', title: ['GA4 property missing or access denied', 'Thiếu property GA4 hoặc quyền truy cập'],
    body: ['Check the account listed under Google account. Open the property in Analytics using that account. Ask an administrator to grant at least Viewer access in Admin → Property access management, then refresh properties.', 'Kiểm tra tài khoản ở mục Google account. Dùng tài khoản đó mở property trong Analytics. Nhờ quản trị viên cấp tối thiểu quyền Viewer tại Admin → Property access management, rồi làm mới property.'],
  },
  stream: {
    guide: 'analytics', title: ['No matching GA4 web data stream', 'Không tìm thấy luồng dữ liệu web GA4 phù hợp'],
    body: ['Check you can open the GA4 property. Under Admin → Data streams, create or check its Web stream for the configured public website. Refresh properties here. If discovery remains unavailable, enter the IDs manually under Advanced Analytics settings.', 'Kiểm tra bạn mở được property GA4. Tại Admin → Data streams, tạo hoặc kiểm tra luồng Web cho URL công khai đã cấu hình. Làm mới property tại đây. Nếu vẫn không tự tìm được, nhập các ID tại Advanced Analytics settings.'],
  },
  searchAccess: {
    guide: 'search', title: ['Search Console property missing or inaccessible', 'Thiếu property Search Console hoặc quyền truy cập'],
    body: ['Open Search Console with the connected Google account. Ask a property owner to grant access if the property is already verified. If you own an unverified domain, complete DNS verification first, then refresh properties.', 'Mở Search Console bằng tài khoản đã kết nối. Nếu property đã xác minh, nhờ chủ sở hữu cấp quyền. Nếu bạn sở hữu miền chưa xác minh, hoàn tất xác minh DNS trước rồi làm mới property.'],
  },
  cloudflare: {
    guide: 'cloudflare', title: ['Cloudflare access or zone problem', 'Lỗi quyền Cloudflare hoặc vùng DNS'],
    body: ['Check that the token is active and has Zone Read and DNS Edit for the active zone serving this domain. Update the existing Cloudflare configuration and prepare a fresh preview.', 'Kiểm tra token còn hiệu lực, có Zone Read và DNS Edit cho vùng đang phục vụ miền. Cập nhật cấu hình Cloudflare hiện có rồi tạo bản xem trước mới.'],
  },
  dns: {
    guide: 'cloudflare', title: ['DNS verification pending', 'Đang chờ xác minh DNS'],
    body: ['Allow time for the TXT record to appear in public DNS, then use Retry verification. For a manual Google token, click Verify in Search Console first and refresh the property here.', 'Chờ bản ghi TXT xuất hiện trên DNS công khai rồi bấm Retry verification. Nếu dùng token thủ công, bấm Verify trong Search Console trước rồi làm mới property tại đây.'],
  },
  gaData: {
    guide: 'analytics', title: ['Reporting works and GA4 returned no data', 'Báo cáo hoạt động nhưng GA4 chưa có dữ liệu'],
    body: ['Check tracking is enabled and the Measurement ID matches your public Web stream. Visit the live site and open Reports → Realtime in Google Analytics. Historical reporting can lag behind Realtime.', 'Kiểm tra đã bật theo dõi và Measurement ID khớp với luồng Web công khai. Truy cập website rồi mở Reports → Realtime trong Google Analytics. Báo cáo lịch sử có thể cập nhật chậm hơn Realtime.'],
  },
  searchData: {
    guide: 'search', title: ['Reporting works and Search Console returned no data', 'Báo cáo hoạt động nhưng Search Console chưa có dữ liệu'],
    body: ['Check the matching property and date range in Search Console → Performance. New or low-traffic properties may have no data yet.', 'Kiểm tra đúng property và khoảng ngày tại Search Console → Performance. Property mới hoặc ít lượt truy cập có thể chưa có dữ liệu.'],
  },
} satisfies Record<string, { guide: GuideId; title: LocalText; body: LocalText }>;

export type Issue = keyof typeof issues;

export const callbackHelp: Record<string, Issue> = {
  redirect: 'redirect', client: 'client', denied: 'denied', revoked: 'revoked',
  'client-user': 'account', identity: 'account', scope: 'scopes',
};

// Messages here are the app's sanitized responses. Never render OAuth error_description
// or use a provider response body as help content.
export function googleIssue(message: string, service?: 'analytics' | 'search-console'): Issue | undefined {
  if (/redirect_uri_mismatch|exact callback URL/i.test(message)) return 'redirect';
  if (/client_user_mismatch|Personal mode only allows/i.test(message)) return 'account';
  if (/invalid_client|rejected these OAuth credentials/i.test(message)) return 'client';
  if (/access_denied|declined or blocked/i.test(message)) return 'denied';
  if (/invalid_grant|authorization expired|seven days/i.test(message)) return 'revoked';
  if (/did not grant|required permission|insufficient scope/i.test(message)) return 'scopes';
  if (/enable the .* API/i.test(message)) return 'api';
  if (/canonical (?:website |domain )?URL|canonical domain/i.test(message)) return 'canonical';
  if (/APP_BASE_URL|application base URL/i.test(message)) return 'base';
  if (/propagat|DNS is still updating|TXT record is visible|waiting for verification/i.test(message)) return 'dns';
  if (/Cloudflare.*(?:denied|reject|fail|token|could not be reached|zone changed)|active Cloudflare zone|selected Cloudflare zone|conflicting DNS record/i.test(message)) return 'cloudflare';
  if (/no (?:matching )?GA4 web stream|GA4 web stream is unavailable|do not match a discovered stream/i.test(message)) return 'stream';
  if (/no page views|no data/i.test(message)) return service === 'search-console' ? 'searchData' : 'gaData';
  if (/no accessible Search Console|insufficient access|verify the website first/i.test(message)) return 'searchAccess';
  if (/no GA4 property|denied access|could not find|select a GA4 property/i.test(message)) {
    return service === 'analytics' ? 'gaAccess' : service === 'search-console' ? 'searchAccess' : undefined;
  }
  return undefined;
}
