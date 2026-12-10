import { googleScopes } from '@/lib/google/scopes';

export type Language = 'en' | 'vi';
export type LocalText = readonly [english: string, vietnamese: string];
type Reference = readonly [label: string, url: string];

export const reviewed = '2026-12-10';
export const canonicalSettingsHref = '/admin?tab=settings&field=canonical-url';

export const resources = {
  personal: ['Open Personal mode onboarding', 'https://console.cloud.google.com/auth/overview/personal'],
  overview: ['Open Google Auth Platform', 'https://console.developers.google.com/auth/overview'],
  clients: ['Open Google Auth Platform Clients', 'https://console.cloud.google.com/auth/clients'],
  auth: ['Google Auth Platform setup', 'https://support.google.com/cloud/answer/15544987'],
  manageClients: ['Manage OAuth clients and secrets', 'https://support.google.com/cloud/answer/15549257'],
  webOAuth: ['OAuth for web servers', 'https://developers.google.com/identity/protocols/oauth2/web-server'],
  policies: ['OAuth policies', 'https://developers.google.com/identity/protocols/oauth2/policies'],
  workspace: ['Create access credentials', 'https://developers.google.com/workspace/guides/create-credentials'],
  projects: ['Manage Google Cloud projects', 'https://console.cloud.google.com/cloud-resource-manager?start_index=1&walkthrough_id=resource-manager--create-project'],
  audience: ['Manage App Audience', 'https://support.google.com/cloud/answer/15549945'],
  branding: ['Manage OAuth App Branding', 'https://support.google.com/cloud/answer/15549049'],
  dataAccess: ['Manage App Data Access', 'https://support.google.com/cloud/answer/15549135'],
  verificationExceptions: ['When OAuth verification is unnecessary', 'https://support.google.com/cloud/answer/13464323'],
  analytics: ['Open Google Analytics', 'https://analytics.google.com/'],
  gaSetup: ['Set up Google Analytics 4', 'https://support.google.com/analytics/answer/14183469'],
  gaAccess: ['Manage Analytics access', 'https://support.google.com/analytics/answer/9305587'],
  gaAdmin: ['Google Analytics Admin API', 'https://developers.google.com/analytics/devguides/config/admin/v1'],
  gaData: ['Google Analytics Data API', 'https://developers.google.com/analytics/devguides/reporting/data/v1'],
  gaProperty: ['Find a GA4 Property ID', 'https://developers.google.com/analytics/devguides/reporting/data/v1/property-id'],
  search: ['Open Google Search Console', 'https://search.google.com/search-console'],
  searchSetup: ['Add a Search Console property', 'https://support.google.com/webmasters/answer/34592'],
  searchAccess: ['Manage Search Console access', 'https://support.google.com/webmasters/answer/7687615'],
  searchApi: ['Google Search Console API', 'https://developers.google.com/webmaster-tools'],
  ownership: ['Verify site ownership', 'https://support.google.com/webmasters/answer/9008080'],
  verifyApi: ['Google Site Verification API', 'https://developers.google.com/site-verification'],
  cfDashboard: ['Open Cloudflare', 'https://dash.cloudflare.com/'],
  cfTokens: ['Create a Cloudflare API token', 'https://developers.cloudflare.com/fundamentals/api/get-started/create-token/'],
  cfZone: ['Find the Cloudflare Zone ID', 'https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/'],
  cfRecords: ['Create DNS records', 'https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/create/'],
  cfTtl: ['Cloudflare DNS TTL', 'https://developers.cloudflare.com/dns/manage-dns-records/reference/ttl/'],
  serviceKeys: ['Create a service account key', 'https://docs.cloud.google.com/iam/docs/keys-create-delete'],
} as const satisfies Record<string, Reference>;

type Resource = keyof typeof resources;
type Part = {
  title: LocalText;
  steps: readonly LocalText[];
  links?: Resource[];
  values?: GuideValue[];
};
export type GuideValue = 'name' | 'canonical' | 'base' | 'redirect' | 'domain' | 'property' | 'measurement' | 'searchUrl';
export type Guide = {
  title: LocalText;
  intro?: LocalText;
  parts?: Part[];
  values?: GuideValue[];
  sources: Resource[];
};

const searchParts: Part[] = [
  {
    title: ['Use an existing verified property', 'Dùng property đã xác minh'],
    steps: [
      ['Connect a Google account that can open the property in Search Console. A property owner can add your account under Settings → Users and permissions.', 'Kết nối tài khoản Google có quyền mở property trong Search Console. Chủ sở hữu có thể cấp quyền tại Settings → Users and permissions.'],
      ['In the dashboard, click Refresh properties, choose the matching property, then click Test Search Console connection. Enable reporting and save when ready.', 'Trong bảng quản trị, bấm Refresh properties, chọn đúng property rồi bấm Test Search Console connection. Bật Enable reporting và lưu khi sẵn sàng.'],
    ],
  },
  {
    title: ['Verify a new domain', 'Xác minh tên miền mới'],
    links: ['search'],
    values: ['domain'],
    steps: [
      ['In Search Console, open the property selector, choose Add property → Domain, paste the domain shown here, and continue to DNS verification.', 'Trong Search Console, mở danh sách property, chọn Add property → Domain, dán tên miền hiển thị ở đây và tiếp tục tới bước xác minh DNS.'],
      ['If Google offers Cloudflare as the domain provider, you can choose Start verification and approve access in Cloudflare. Finish in Google and refresh properties here.', 'Nếu Google liệt kê Cloudflare là nhà cung cấp tên miền, bạn có thể chọn Start verification và cấp quyền trong Cloudflare. Hoàn tất trong Google rồi làm mới danh sách property tại đây.'],
      ['To use the dashboard, connect your Google account, allow Search Console access, then click Verify & connect. Grant ownership verification permission when prompted. Review and confirm the proposed Cloudflare TXT record.', 'Để dùng bảng quản trị, kết nối tài khoản Google, cấp quyền Search Console rồi bấm Verify & connect. Cấp quyền xác minh khi được hỏi. Kiểm tra và xác nhận bản ghi TXT đề xuất.'],
      ['If DNS is still updating, use Retry verification. If Google asks for permission to register the property, grant it. Then refresh properties and test reporting.', 'Nếu DNS đang cập nhật, bấm Retry verification. Nếu Google yêu cầu quyền đăng ký property, hãy cấp quyền. Sau đó làm mới danh sách property và kiểm tra báo cáo.'],
    ],
  },
  {
    title: ['Use the TXT value from Google', 'Dùng giá trị TXT do Google cung cấp'],
    steps: [
      ['In Search Console, select the manual TXT option and copy the whole value beginning with google-site-verification=.', 'Trong Search Console, chọn tùy chọn TXT thủ công và sao chép toàn bộ giá trị bắt đầu bằng google-site-verification=.'],
      ['In Advanced Search Console settings, paste it into Manual DNS TXT value. Click Preview manual TXT record, review the change, and click Confirm TXT record.', 'Trong Advanced Search Console settings, dán vào Manual DNS TXT value. Bấm Preview manual TXT record, kiểm tra thay đổi rồi bấm Confirm TXT record.'],
      ['The TXT record proves control of the DNS zone. Wait for it to become visible, then click Verify in Google Search Console to finish ownership verification. Return here to refresh properties. With a Service Account, grant it access and enter the property URL manually.', 'Bản ghi TXT chứng minh bạn kiểm soát vùng DNS. Chờ bản ghi xuất hiện rồi bấm Verify trong Google Search Console để hoàn tất xác minh. Quay lại đây để làm mới danh sách. Nếu dùng Service Account, cấp quyền và nhập URL property thủ công.'],
    ],
  },
];

export const guides = {
  account: {
    title: ['Google account', 'Tài khoản Google'],
    intro: ['Use the Google account with access to the GA4 and Search Console properties you want to report on. With Personal mode, use the account that created the Google Cloud application. The dashboard stores one shared Google connection for this website.', 'Dùng tài khoản Google có quyền truy cập property GA4 và Search Console cần báo cáo. Với Personal mode, dùng tài khoản đã tạo ứng dụng Google Cloud. Bảng quản trị lưu một kết nối Google chung cho website.'],
    sources: ['auth', 'gaAccess', 'searchAccess'],
  },
  method: {
    title: ['Connection method', 'Phương thức kết nối'],
    intro: ['Google account (OAuth) uses Google consent and can discover properties. Service Account uses a Google Cloud identity and manually selected properties. Personal and External control who can authorize your Google OAuth client. Your website admin sign-in is separate.', 'Google account (OAuth) dùng màn hình cấp quyền của Google và có thể tìm property tự động. Service Account dùng danh tính Google Cloud và chọn property thủ công. Personal và External xác định ai có thể cấp quyền cho ứng dụng OAuth. Đăng nhập quản trị website là bước riêng.'],
    sources: ['auth', 'workspace'],
  },
  oauth: {
    title: ['Google OAuth credentials', 'Thông tin OAuth của Google'],
    intro: ['Use your own Google Cloud project to connect this website. Keep using any working client you already have. The setup mode you select here only changes these instructions.', 'Dùng dự án Google Cloud của bạn để kết nối website. Nếu OAuth đang hoạt động, hãy tiếp tục dùng client hiện tại. Lựa chọn tại đây chỉ thay đổi nội dung hướng dẫn.'],
    sources: ['auth', 'manageClients', 'webOAuth', 'policies', 'workspace', 'audience', 'branding', 'dataAccess', 'verificationExceptions'],
  },
  clientId: {
    title: ['Client ID', 'Client ID'],
    intro: ['Copy the Client ID from the Google Auth Platform Web application client you created. Paste it into Client ID and save the Google settings.', 'Sao chép Client ID từ client loại Web application trong Google Auth Platform. Dán vào Client ID rồi lưu cài đặt Google.'],
    sources: ['manageClients'],
  },
  secret: {
    title: ['Client Secret', 'Client Secret'],
    intro: ['Copy or download the full secret when Google creates it and store it securely. Google only shows a masked value afterward. Paste the secret for the same Web application client here. Leave the field blank to keep the saved value.', 'Sao chép hoặc tải xuống toàn bộ secret ngay khi Google tạo và lưu giữ an toàn. Sau đó Google chỉ hiển thị giá trị đã che. Dán secret của cùng client loại Web application vào đây. Để trống để giữ giá trị đã lưu.'],
    sources: ['manageClients', 'policies'],
  },
  redirect: {
    title: ['Authorized redirect URI', 'URI chuyển hướng được phép'],
    intro: ['Google sends its authorization response to this exact server endpoint. Copy it into Authorized redirect URIs for your Web application client. The server then opens the Integrations tab in the Admin Dashboard.', 'Google gửi phản hồi cấp quyền tới đúng điểm cuối máy chủ này. Sao chép vào Authorized redirect URIs của client Web application. Máy chủ sau đó mở tab Integrations trong bảng quản trị.'],
    values: ['redirect', 'base', 'canonical'],
    sources: ['manageClients', 'webOAuth'],
  },
  canonical: {
    title: ['Canonical Website URL', 'URL chính thức của website'],
    intro: ['This is the public website address used for SEO, GA4 web stream matching, and Search Console discovery. Set it in Settings (Website Configuration) → SEO and Structured Data → Canonical Domain URL, then save. Keep the public URL when working on localhost.', 'Đây là địa chỉ công khai dùng cho SEO, tìm luồng web GA4 và tìm property Search Console. Đặt tại Settings (cấu hình website) → SEO and Structured Data → Canonical Domain URL rồi lưu. Giữ nguyên địa chỉ công khai khi làm việc trên localhost.'],
    values: ['canonical'],
    sources: ['gaSetup', 'searchSetup'],
  },
  analytics: {
    title: ['Google Analytics 4', 'Google Analytics 4'],
    intro: ['A GA4 property stores Analytics data. A Web data stream receives visits from your website. Reporting permission lets the dashboard read GA4. Website tracking sends new visits through the Google tag.', 'Property GA4 lưu dữ liệu Analytics. Luồng dữ liệu Web nhận lượt truy cập từ website. Quyền báo cáo cho phép bảng quản trị đọc GA4. Tính năng theo dõi gửi lượt truy cập mới qua thẻ Google.'],
    parts: [
      {
        title: ['Create anything you are missing', 'Tạo những mục còn thiếu'],
        values: ['canonical'],
        links: ['analytics'],
        steps: [
          ['Open Google Analytics. If this is your first Analytics account, click Start Measuring or choose Admin → Create → Account. Otherwise use your existing account.', 'Mở Google Analytics. Nếu chưa có tài khoản Analytics, bấm Start Measuring hoặc chọn Admin → Create → Account. Nếu đã có, dùng tài khoản hiện tại.'],
          ['If you need a property, choose Admin → Create → Property. Enter a property name, reporting time zone, and currency, then complete the setup.', 'Nếu cần tạo property, chọn Admin → Create → Property. Nhập tên property, múi giờ báo cáo và đơn vị tiền tệ rồi hoàn tất thiết lập.'],
          ['If you need a web stream, choose Admin → Data collection and modification → Data streams → Add stream → Web. Use the website URL above and give the stream a name.', 'Nếu chưa có luồng web, chọn Admin → Data collection and modification → Data streams → Add stream → Web. Dùng URL website ở trên và đặt tên cho luồng.'],
        ],
      },
      {
        title: ['Select the stream and start tracking', 'Chọn luồng và bật theo dõi'],
        values: ['property', 'measurement'],
        steps: [
          ['In this dashboard, connect Google, allow GA4 access if prompted, and click Refresh properties. Select the web stream if more than one matches. Discovery fills the numeric Property ID for reports and the G- Measurement ID for tracking.', 'Trong bảng quản trị, kết nối Google, cấp quyền GA4 nếu được hỏi rồi bấm Refresh properties. Chọn luồng web nếu có nhiều luồng phù hợp. Hệ thống tự điền Property ID dạng số cho báo cáo và Measurement ID bắt đầu bằng G- cho theo dõi.'],
          ['Enable reporting and Enable website tracking as needed, then click Save all Google settings. Open your public site and check Reports → Realtime in Google Analytics. First events can take up to 30 minutes to appear.', 'Bật Enable reporting và Enable website tracking theo nhu cầu rồi bấm Save all Google settings. Mở website công khai và kiểm tra Reports → Realtime trong Google Analytics. Sự kiện đầu tiên có thể mất tới 30 phút để xuất hiện.'],
        ],
      },
      {
        title: ['Manual fallback', 'Nhập thủ công khi cần'],
        steps: [
          ['If discovery is unavailable, copy the numeric Property ID from Admin → Property details and the Measurement ID from Admin → Data streams → your Web stream. Paste them into Advanced Analytics settings and save.', 'Nếu không dùng được tính năng tự tìm, sao chép Property ID dạng số tại Admin → Property details và Measurement ID tại Admin → Data streams → luồng Web. Dán vào Advanced Analytics settings và lưu.'],
        ],
      },
    ],
    sources: ['gaSetup', 'gaAdmin', 'gaData', 'gaAccess'],
  },
  property: {
    title: ['GA4 Property ID', 'GA4 Property ID'],
    intro: ['The numeric ID identifies the property used for reporting. Refresh properties and select your website’s Web data stream to fill it automatically. For manual setup, open Admin → Property details in Google Analytics.', 'Mã số xác định property dùng cho báo cáo. Bấm Refresh properties và chọn luồng dữ liệu Web của website để tự điền. Nếu nhập thủ công, mở Admin → Property details trong Google Analytics.'],
    values: ['property'],
    sources: ['gaSetup', 'gaProperty'],
  },
  measurement: {
    title: ['GA4 Measurement ID', 'GA4 Measurement ID'],
    intro: ['The G- ID tells the Google tag where to send website visits. Refresh properties and select the Web data stream to fill it automatically. For manual setup, open Admin → Data streams → your Web data stream.', 'Mã bắt đầu bằng G- cho thẻ Google biết nơi gửi lượt truy cập. Bấm Refresh properties rồi chọn luồng dữ liệu Web để tự điền. Nếu nhập thủ công, mở Admin → Data streams → luồng dữ liệu Web.'],
    values: ['measurement'],
    sources: ['gaSetup'],
  },
  search: {
    title: ['Google Search Console', 'Google Search Console'],
    intro: ['A Domain property covers all protocols and subdomains of the entered domain and uses DNS verification. A URL-prefix property covers the exact protocol, host, and path prefix you enter.', 'Property Domain bao gồm mọi giao thức và tên miền phụ của miền đã nhập, dùng xác minh DNS. Property URL-prefix chỉ bao gồm giao thức, máy chủ và tiền tố đường dẫn đã nhập.'],
    parts: searchParts,
    sources: ['searchSetup', 'ownership', 'searchAccess', 'searchApi', 'verifyApi'],
  },
  searchUrl: {
    title: ['GSC Site URL', 'URL property Search Console'],
    intro: ['Refresh properties and select the one that covers your site. If entering it manually, copy the exact URL prefix from Search Console, or use sc-domain: followed by the domain for a Domain property.', 'Bấm Refresh properties và chọn property bao phủ website. Nếu nhập thủ công, sao chép chính xác URL prefix từ Search Console hoặc nhập sc-domain: kèm tên miền cho property Domain.'],
    values: ['searchUrl'],
    sources: ['searchSetup', 'searchApi'],
  },
  ownership: {
    title: ['Domain ownership verification', 'Xác minh quyền sở hữu tên miền'],
    intro: ['Use your existing property if your Google account already has reporting access. For a new Domain property, Google verifies ownership after it finds the required DNS record. Keep existing verification records in place.', 'Dùng property hiện tại nếu tài khoản Google đã có quyền báo cáo. Với property Domain mới, Google xác minh quyền sở hữu sau khi tìm thấy bản ghi DNS cần thiết. Giữ lại các bản ghi xác minh hiện có.'],
    parts: searchParts.slice(1),
    sources: ['searchSetup', 'ownership', 'verifyApi'],
  },
  cloudflare: {
    title: ['Cloudflare DNS verification', 'Xác minh DNS qua Cloudflare'],
    parts: [{
      title: ['Use the DNS zone that serves your domain', 'Dùng vùng DNS đang phục vụ tên miền'],
      links: ['cfDashboard'],
      values: ['domain'],
      steps: [
        ['The website needs DNS access to publish the TXT value Google checks. Reuse the API token saved under Resend and Cloudflare, or the token already configured by your deployment.', 'Website cần quyền DNS để công bố giá trị TXT mà Google kiểm tra. Dùng lại API token đã lưu trong Resend and Cloudflare hoặc token đã được cấu hình khi triển khai.'],
        ['In Cloudflare, select the active zone covering your domain. Its Cloudflare nameservers must serve the domain. For an API token, grant Zone → Zone → Read and Zone → DNS → Edit, scoped to that zone. Find the Zone ID in the zone’s Overview if needed.', 'Trong Cloudflare, chọn vùng đang hoạt động bao phủ tên miền. Máy chủ tên Cloudflare của vùng phải phục vụ miền này. Cấp Zone → Zone → Read và Zone → DNS → Edit cho API token, giới hạn trong vùng đó. Khi cần, lấy Zone ID tại Overview của vùng.'],
        ['Review the proposed record in the Integrations tab. Confirming the preview adds only the required TXT record or reuses an identical record. Keep existing DNS and verification records so live services and previous ownership checks keep working.', 'Kiểm tra bản ghi đề xuất trong tab Integrations. Xác nhận chỉ thêm bản ghi TXT cần thiết hoặc dùng lại bản ghi trùng khớp. Giữ các bản ghi DNS và xác minh hiện có để dịch vụ và quyền sở hữu đã xác minh tiếp tục hoạt động.'],
        ['DNS resolvers may return older cached answers until their TTL expires. Wait, then click Retry verification. If a record conflicts, check the selected zone and record name before preparing a fresh preview.', 'Máy chủ phân giải DNS có thể trả về dữ liệu cũ cho tới khi hết TTL. Chờ rồi bấm Retry verification. Nếu bản ghi xung đột, kiểm tra vùng và tên bản ghi trước khi tạo bản xem trước mới.'],
      ],
    }],
    sources: ['cfTokens', 'cfZone', 'cfRecords', 'cfTtl', 'ownership'],
  },
  service: {
    title: ['Service Account authentication', 'Xác thực bằng Service Account'],
    intro: ['Use this method if you already manage a Google Cloud service account for reporting. Property discovery and automatic Google ownership verification use a Google account connection. A service account can report on properties it has been granted access to.', 'Dùng phương thức này nếu bạn đã quản lý service account trong Google Cloud để báo cáo. Tìm property tự động và tự động xác minh quyền sở hữu qua Google dùng kết nối tài khoản Google. Service account đọc báo cáo của property đã được cấp quyền.'],
    parts: [{
      title: ['Grant property access and save', 'Cấp quyền cho property và lưu'],
      steps: [
        ['In Google Cloud, open IAM & Admin → Service Accounts. Select or create the account, enable the reporting APIs in its project, and, if your organization allows keys, choose Keys → Add key → Create new key → JSON.', 'Trong Google Cloud, mở IAM & Admin → Service Accounts. Chọn hoặc tạo tài khoản, bật API báo cáo trong dự án và nếu tổ chức cho phép khóa, chọn Keys → Add key → Create new key → JSON.'],
        ['Add the service account email as a Viewer in GA4 Admin → Property access management. In Search Console, ask an owner to add it via Settings → Users and permissions.', 'Thêm email service account với vai trò Viewer tại GA4 Admin → Property access management. Trong Search Console, nhờ chủ sở hữu thêm email tại Settings → Users and permissions.'],
        ['Choose Service Account under Connection method. In the advanced settings for each service, paste the JSON or its Base64 encoding, enter the Property ID or Site URL, and save. Test each reporting connection. Store the key securely.', 'Chọn Service Account tại Connection method. Trong cài đặt nâng cao của từng dịch vụ, dán JSON hoặc chuỗi Base64, nhập Property ID hoặc Site URL rồi lưu. Kiểm tra từng kết nối báo cáo và lưu giữ khóa an toàn.'],
      ],
    }],
    sources: ['workspace', 'serviceKeys', 'gaData', 'searchApi', 'gaAccess', 'searchAccess'],
  },
} satisfies Record<string, Guide>;

export type GuideId = keyof typeof guides;

export const oauthCopy = {
  choose: ['Choose a Google OAuth application mode', 'Chọn chế độ ứng dụng Google OAuth'],
  personal: ['Personal mode (recommended)', 'Personal mode (khuyên dùng)'],
  external: ['External mode', 'External mode'],
  personalIntro: ['For a single owner using their own Google account. Only the creator can authorize. Google skips OAuth app verification and test users, and the seven-day Testing expiration does not apply. Google or a Workspace administrator can still restrict access, and tokens can expire or be revoked.', 'Dành cho một chủ website dùng tài khoản Google của mình. Chỉ người tạo được cấp quyền. Google không yêu cầu xét duyệt OAuth hay danh sách người thử nghiệm, và giới hạn bảy ngày của Testing không áp dụng. Google hoặc quản trị viên Workspace vẫn có thể giới hạn quyền, và token có thể hết hạn hoặc bị thu hồi.'],
  personalProject: ['Open the simplified onboarding page with the Google account you will connect. Select an existing Personal project or create one. A Personal project cannot switch to or from External or Internal.', 'Mở trang thiết lập nhanh bằng tài khoản Google bạn sẽ kết nối. Chọn dự án Personal có sẵn hoặc tạo mới. Không thể chuyển đổi giữa Personal và External hoặc Internal.'],
  externalIntro: ['Choose External if several Google accounts need to be able to authorize this client. The website keeps a single active OAuth connection at a time.', 'Chọn External nếu nhiều tài khoản Google cần có thể cấp quyền cho client này. Website giữ một kết nối OAuth đang hoạt động tại một thời điểm.'],
  externalSteps: [
    ['Create or select a Google Cloud project. Open Google Auth Platform → Overview → Get started. Enter App information, choose External in Audience, and add your contact email.', 'Tạo hoặc chọn dự án Google Cloud. Mở Google Auth Platform → Overview → Get started. Nhập App information, chọn External ở Audience và thêm email liên hệ.'],
    ['In Branding, review your app name and support email. For production, supply your homepage, privacy and terms links and any required Authorized domains.', 'Trong Branding, kiểm tra tên ứng dụng và email hỗ trợ. Khi đưa vào sử dụng, điền liên kết trang chủ, chính sách riêng tư, điều khoản và các Authorized domains được yêu cầu.'],
    ['In Audience, add authorizing accounts under Test users while Testing. These reporting scopes cause Testing refresh tokens to expire after seven days. To move beyond testing, use Publish app and follow Verification Center requirements for your branding and sensitive or restricted scopes where applicable.', 'Trong Audience, thêm tài khoản cấp quyền tại Test users khi ở trạng thái Testing. Với các quyền báo cáo này, refresh token của Testing hết hạn sau bảy ngày. Để đưa vào sử dụng, dùng Publish app và làm theo yêu cầu của Verification Center về thương hiệu và quyền nhạy cảm hoặc hạn chế nếu áp dụng.'],
  ] satisfies LocalText[],
  apis: ['Enable the APIs for your features', 'Bật API cho các tính năng cần dùng'],
  apisIntro: ['Enable each needed API in the same Cloud project as the OAuth client. If Personal onboarding creates the project, return to these links afterward and select that project.', 'Bật từng API cần dùng trong cùng dự án Cloud với client OAuth. Nếu Personal tạo dự án, quay lại các liên kết này sau khi tạo và chọn đúng dự án.'],
  dataAccess: ['After enabling the relevant APIs, open Data Access → Add or remove scopes. Add openid and the email scope, then add the permissions for your features. The dashboard requests extra verification permissions only when needed.', 'Sau khi bật các API cần thiết, mở Data Access → Add or remove scopes. Thêm openid và quyền email, rồi thêm quyền theo tính năng. Bảng quản trị chỉ yêu cầu quyền xác minh bổ sung khi cần.'],
  credentials: ['Create a Web application client', 'Tạo client loại Web application'],
  personalClient: ['In Personal mode onboarding select Web application, enter the redirect URI below, accept the Terms of Service and click Continue. To manage an existing client, open Clients.', 'Trong trang thiết lập Personal, chọn Web application, nhập URI chuyển hướng bên dưới, chấp nhận Điều khoản dịch vụ và bấm Continue. Để quản lý client có sẵn, mở Clients.'],
  externalClient: ['In Clients, click Create client and choose Web application. Use your website name for Name and paste the URI below under Authorized redirect URIs. Click Create.', 'Trong Clients, bấm Create client và chọn Web application. Dùng tên website cho Name và dán URI bên dưới vào Authorized redirect URIs. Bấm Create.'],
  origins: ['Leave Authorized JavaScript origins blank for this server-side connection. Copy the Client ID and Client Secret from the creation dialog, or download the JSON immediately and store it securely. Google masks the secret after the dialog closes.', 'Để trống Authorized JavaScript origins cho kết nối qua máy chủ. Sao chép Client ID và Client Secret trong hộp thoại tạo client hoặc tải JSON ngay và lưu giữ an toàn. Google che secret sau khi đóng hộp thoại.'],
  save: ['Save the credentials in this dashboard', 'Lưu thông tin OAuth trong bảng quản trị'],
  saveBody: ['Paste the Client ID and Client Secret into their fields. Click Save all Google settings before connecting. Leaving the secret blank keeps the saved secret. Replacing OAuth credentials clears the active Google connection.', 'Dán Client ID và Client Secret vào hai ô tương ứng. Bấm Save all Google settings trước khi kết nối. Để trống secret sẽ giữ secret đã lưu. Thay thông tin OAuth sẽ xóa kết nối Google hiện tại.'],
  connect: ['Connect and discover your properties', 'Kết nối và tìm property'],
  connectBody: ['Click Connect Google account. Choose the account with access to GA4 or Search Console, review the permissions, then grant access. When the dashboard reopens, click Refresh properties and select the matching property or web stream.', 'Bấm Connect Google account. Chọn tài khoản có quyền truy cập GA4 hoặc Search Console, kiểm tra các quyền rồi cấp quyền. Khi bảng quản trị mở lại, bấm Refresh properties và chọn property hoặc luồng web phù hợp.'],
  connectPersonal: ['Use the same Google account that created the Personal application.', 'Dùng đúng tài khoản Google đã tạo ứng dụng Personal.'],
} satisfies Record<string, LocalText | LocalText[]>;

export const apiCards = [
  { id: 'analyticsdata', title: 'Google Analytics Data API', feature: 'gaReporting', detail: ['Reads GA4 reports in the dashboard. The Google tag can collect visits without this API.', 'Đọc báo cáo GA4 trong bảng quản trị. Thẻ Google có thể thu thập lượt truy cập mà không cần API này.'] },
  { id: 'analyticsadmin', title: 'Google Analytics Admin API', feature: 'gaDiscovery', detail: ['Finds GA4 properties and web streams when you click Refresh properties.', 'Tìm các property và luồng web GA4 khi bấm Refresh properties.'] },
  { id: 'searchconsole', title: 'Google Search Console API', feature: 'search', detail: ['Discovers properties and reads search performance. Automatic verification also uses it to register a new property when needed.', 'Tìm property và đọc hiệu suất tìm kiếm. Quy trình xác minh tự động cũng dùng API này để đăng ký property mới khi cần.'] },
  { id: 'siteverification', title: 'Google Site Verification API', feature: 'verification', detail: ['Required only for Verify & connect automation. You can skip it for an already verified property or if you finish verification in Search Console.', 'Chỉ cần cho Verify & connect tự động. Có thể bỏ qua nếu property đã xác minh hoặc bạn hoàn tất xác minh trong Search Console.'] },
] as const;

export const scopeRows = [
  ['openid', ['Google account identity', 'Danh tính tài khoản Google']],
  ['https://www.googleapis.com/auth/userinfo.email', ['Google account email', 'Email tài khoản Google']],
  [googleScopes.analytics, ['GA4 discovery and reports', 'Tìm property và đọc báo cáo GA4']],
  [googleScopes['search-console'], ['Search Console discovery and reports', 'Tìm property và đọc báo cáo Search Console']],
  [googleScopes.verify, ['Automatic DNS ownership verification', 'Tự động xác minh quyền sở hữu qua DNS']],
  [googleScopes.register, ['Register a newly verified property when necessary', 'Đăng ký property mới xác minh khi cần']],
] as const;
