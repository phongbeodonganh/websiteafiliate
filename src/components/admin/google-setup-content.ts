import { googleScopes } from '@/lib/google/scopes';

export type Language = 'en' | 'vi';
export type LocalText = readonly [english: string, vietnamese: string];
type Reference = readonly [label: string, url: string];

export const reviewed = '2026-12-11';
export const canonicalSettingsHref = '/admin?tab=settings&field=canonical-url';

export const resources = {
  personal: ['Open Personal mode onboarding', 'https://console.cloud.google.com/auth/overview/personal'],
  overview: ['Open Google Auth Platform', 'https://console.developers.google.com/auth/overview'],
  clients: ['Open Google Auth Platform Clients', 'https://console.cloud.google.com/auth/clients'],
  auth: ['Google Auth Platform setup', 'https://support.google.com/cloud/answer/15544987'],
  manageClients: ['Manage OAuth clients and secrets', 'https://support.google.com/cloud/answer/15549257'],
  webOAuth: ['OAuth for web servers', 'https://developers.google.com/identity/protocols/oauth2/web-server'],
  policies: ['OAuth policies', 'https://developers.google.com/identity/protocols/oauth2/policies'],
  productionOAuth: ['Google OAuth policies for production apps', 'https://developers.google.com/identity/verification/authentication-policy-compliance'],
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
  cfDns: ['Manage DNS records in Cloudflare', 'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/'],
  cfTtl: ['Cloudflare DNS TTL', 'https://developers.cloudflare.com/dns/manage-dns-records/reference/ttl/'],
  serviceKeys: ['Create a service account key', 'https://docs.cloud.google.com/iam/docs/keys-create-delete'],
  keySafety: ['Manage service account keys safely', 'https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys'],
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
  requires?: LocalText;
  parts?: Part[];
  values?: GuideValue[];
  sources: Resource[];
};

export const oauthAddress = {
  title: ['Prepare the dashboard address and callback', 'Chuẩn bị địa chỉ quản trị và URI chuyển hướng'],
  purpose: [
    'APP_BASE_URL tells the server which address to use for OAuth. The dashboard adds /api/v1/integrations/google/callback to that address. Google returns the browser to this callback after consent, then the server opens Admin → Integrations.',
    'APP_BASE_URL cho máy chủ biết dùng địa chỉ nào khi kết nối OAuth. Bảng quản trị nối /api/v1/integrations/google/callback vào địa chỉ đó. Sau khi cấp quyền, Google đưa trình duyệt về URI này để máy chủ xử lý rồi mở lại Admin → Integrations.',
  ],
  requires: [
    'You need the browser address of this dashboard and access to the server environment settings. Ask the hosting administrator to set the variable if you only have website admin access.',
    'Bạn cần địa chỉ đang mở bảng quản trị và quyền sửa biến môi trường của máy chủ. Nếu chỉ có quyền quản trị website, nhờ người quản lý hosting đặt biến.',
  ],
  steps: [
    ['Production: If you open https://admin.example.com/admin, set APP_BASE_URL to https://admin.example.com in the hosting environment. Include HTTPS and the actual host. Omit /admin, the query string, and any fragment.', 'Bản chạy thật. Nếu bạn mở https://admin.example.com/admin, đặt APP_BASE_URL thành https://admin.example.com trong biến môi trường của hosting. Giữ HTTPS và đúng tên miền. Bỏ /admin, tham số và phần sau dấu #.'],
    ['Local: With npm run dev, set APP_BASE_URL=http://localhost:3000 in .env.local at the project root, using the host and port you actually open. npm run dev:local already sets http://localhost:3000.', 'Chạy trên máy. Với npm run dev, đặt APP_BASE_URL=http://localhost:3000 trong .env.local ở thư mục gốc dự án. Dùng đúng địa chỉ và cổng bạn đang mở. npm run dev:local đã đặt sẵn http://localhost:3000.'],
    ['Restart or redeploy after changing the environment. Reopen Admin → Integrations → Google Insights through that address and copy the full Authorized redirect URI for use in Google’s Web application client. For localhost on port 3000, the URI is http://localhost:3000/api/v1/integrations/google/callback.', 'Khởi động lại máy chủ hoặc triển khai lại sau khi đổi biến. Mở lại Admin → Integrations → Google Insights bằng đúng địa chỉ đó và sao chép toàn bộ Authorized redirect URI để điền khi cấu hình client Web application trên Google. Ví dụ ở cổng 3000, URI là http://localhost:3000/api/v1/integrations/google/callback.'],
  ] satisfies LocalText[],
  canonical: ['Set Canonical Domain URL in Website Configuration to the public website address. SEO and property discovery use that address even when your dashboard runs on localhost. A production deployment can use a valid public site origin as a fallback when APP_BASE_URL is unset.', 'Đặt Canonical Domain URL trong phần cấu hình website thành địa chỉ công khai. SEO và chức năng tìm tài sản Google vẫn dùng địa chỉ này khi bảng quản trị chạy ở localhost. Nếu chưa đặt APP_BASE_URL, bản chạy thật có thể dùng địa chỉ gốc của website công khai nếu hợp lệ.'],
} satisfies { title: LocalText; purpose: LocalText; requires: LocalText; steps: LocalText[]; canonical: LocalText };

const searchParts: Part[] = [
  {
    title: ['Use an existing verified property', 'Dùng property đã xác minh'],
    steps: [
      ['Connect a Google account that can open the property in Search Console. A property owner can add your account under Settings → Users and permissions.', 'Kết nối tài khoản Google có quyền mở property trong Search Console. Chủ sở hữu có thể cấp quyền tại Settings → Users and permissions.'],
      ['In the dashboard, click Refresh properties, choose the matching property, then click Test Search Console connection. Enable reporting and save when ready.', 'Trong bảng quản trị, bấm Refresh properties, chọn đúng property rồi bấm Test Search Console connection. Bật Enable reporting và lưu khi sẵn sàng.'],
    ],
  },
  {
    title: ['Add a property in Search Console', 'Thêm tài sản trong Search Console'],
    links: ['search'],
    values: ['domain'],
    steps: [
      ['In Search Console, open the property selector, choose Add property → Domain, paste the domain shown here, and continue to DNS verification.', 'Trong Search Console, mở danh sách property, chọn Add property → Domain, dán tên miền hiển thị ở đây và tiếp tục tới bước xác minh DNS.'],
      ['If Google offers your DNS provider, you can authorize the provider through Search Console. Otherwise copy the TXT value for manual verification below.', 'Nếu Google hiển thị nhà cung cấp DNS của bạn, có thể cấp quyền cho nhà cung cấp ngay từ Search Console. Nếu không, sao chép giá trị TXT để xác minh thủ công theo mục bên dưới.'],
    ],
  },
  {
    title: ['Publish a Google TXT record manually', 'Đăng bản ghi TXT của Google thủ công'],
    links: ['cfDns'],
    steps: [
      ['In Search Console, select the manual TXT option and copy the whole value beginning with google-site-verification=.', 'Trong Search Console, chọn tùy chọn TXT thủ công và sao chép toàn bộ giá trị bắt đầu bằng google-site-verification=.'],
      ['At the active DNS provider, add a TXT record. Use the name Google specifies (usually @ for the root of the zone in Cloudflare), paste the complete value into Content, and leave TTL on Auto if available. If Cloudflare is connected to this dashboard, you can use Advanced Search Console settings → Manual DNS TXT value → Preview manual TXT record → Confirm TXT record.', 'Tại nhà cung cấp DNS đang phục vụ tên miền, thêm bản ghi loại TXT. Nhập tên Google yêu cầu (thường là @ cho miền gốc trong Cloudflare), dán toàn bộ giá trị vào Content và để TTL là Auto nếu có. Nếu đã kết nối Cloudflare với bảng quản trị, có thể dùng Advanced Search Console settings → Manual DNS TXT value → Preview manual TXT record → Confirm TXT record.'],
      ['Check that the record name in the dashboard preview matches the name Google requires. If Google expects another name, publish it directly at the DNS provider.', 'Kiểm tra tên bản ghi trong bản xem trước có khớp tên Google yêu cầu. Nếu Google yêu cầu tên khác, hãy đăng trực tiếp tại nhà cung cấp DNS.'],
      ['Once public DNS shows the record, click Verify in Search Console. Keep the TXT so Google can recheck ownership. Return here and refresh properties. With a Service Account, grant it access and enter the property ID for Search Console manually.', 'Khi bản ghi xuất hiện trên DNS công khai, bấm Verify trong Search Console. Giữ bản ghi TXT để Google có thể kiểm tra lại quyền sở hữu. Quay lại đây và làm mới danh sách. Nếu dùng Service Account, cấp quyền cho email của tài khoản đó và nhập định danh tài sản Search Console thủ công.'],
    ],
  },
  {
    title: ['Verify and connect from the dashboard', 'Xác minh và kết nối từ bảng quản trị'],
    steps: [
      ['Prepare the public Canonical Domain URL, a connected Google account with Search Console access, the Search Console and Site Verification APIs, and a Cloudflare token for the active DNS zone.', 'Chuẩn bị Canonical Domain URL công khai, tài khoản Google đã kết nối và cấp quyền Search Console, hai API Search Console và Site Verification, cùng API token Cloudflare cho vùng DNS đang hoạt động.'],
      ['Click Verify & connect. If prompted, click Allow ownership verification and use the connected Google account. Review the TXT name and value, then click Confirm TXT record and verify.', 'Bấm Verify & connect. Nếu có yêu cầu, bấm Allow ownership verification rồi chọn tài khoản Google đã kết nối. Kiểm tra tên và giá trị TXT, sau đó bấm Confirm TXT record and verify.'],
      ['Use Retry verification if DNS is still updating. If Google needs permission to add the verified property, click Allow Search Console registration. When the property appears, refresh the list, test the connection, enable reporting, and save.', 'Bấm Retry verification nếu DNS đang cập nhật. Nếu Google cần quyền thêm tài sản đã xác minh, bấm Allow Search Console registration. Khi tài sản xuất hiện, làm mới danh sách, kiểm tra kết nối, bật báo cáo rồi lưu.'],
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
    intro: ['OAuth lets this website read Google data you authorize. Google handles sign-in and consent. Your Google password stays with Google.', 'OAuth cho phép website đọc dữ liệu Google mà bạn cấp quyền. Google xử lý đăng nhập và màn hình cấp quyền. Mật khẩu Google ở lại với Google.'],
    requires: ['A website admin account, access to a Google Cloud project or permission to create one, and a Google account with access to the resources you want to connect. The deployment also needs INTEGRATIONS_MASTER_KEY to store OAuth credentials securely.', 'Bạn cần quyền quản trị website, quyền dùng hoặc tạo dự án Google Cloud, và tài khoản Google có quyền truy cập tài sản muốn kết nối. Máy chủ cần INTEGRATIONS_MASTER_KEY để mã hóa thông tin OAuth khi lưu.'],
    sources: ['auth', 'manageClients', 'webOAuth', 'policies', 'productionOAuth', 'audience', 'branding', 'dataAccess', 'verificationExceptions'],
  },
  clientId: {
    title: ['Client ID', 'Client ID'],
    intro: ['The Client ID identifies your OAuth application to Google. Open Google Auth Platform → Clients, select the Web application, and copy its Client ID into this field.', 'Client ID định danh ứng dụng OAuth của bạn với Google. Mở Google Auth Platform → Clients, chọn ứng dụng loại Web application rồi sao chép Client ID vào ô này.'],
    sources: ['manageClients'],
  },
  secret: {
    title: ['Client Secret', 'Client Secret'],
    intro: ['The Client Secret authenticates the server when it exchanges Google’s authorization code for tokens. Copy or download the full secret when Google creates it for the same Web application client. Leave the field blank to keep a saved secret. If you lost it, create a new secret in Clients, save it here, and reconnect.', 'Client Secret xác thực máy chủ khi đổi mã cấp quyền của Google lấy token. Sao chép hoặc tải secret đầy đủ lúc Google tạo cho đúng Web application đã lấy Client ID. Để trống ô này để giữ secret đã lưu. Nếu mất secret, tạo secret mới trong Clients, lưu tại đây rồi kết nối lại.'],
    sources: ['manageClients', 'policies'],
  },
  redirect: {
    title: ['Authorized redirect URI', 'URI chuyển hướng được phép'],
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
    requires: ['Use a GA4 property and Web stream for the public site. For dashboard reports, the connected account needs at least Viewer access and the Analytics Data API. Automatic discovery also needs the Analytics Admin API. Ask an Analytics administrator to grant access.', 'Bạn cần một tài sản GA4 và luồng Web cho website công khai. Để đọc báo cáo trong bảng quản trị, tài khoản kết nối cần ít nhất quyền Viewer và dự án cần bật Analytics Data API. Muốn tự tìm tài sản và luồng Web, bật thêm Analytics Admin API. Nhờ quản trị viên Analytics cấp quyền nếu cần.'],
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
          ['Turn on Enable reporting to read existing GA4 data. Turn on Enable website tracking to publish the Google tag if it is not already installed by another integration. Click Save all Google settings.', 'Bật Enable reporting để đọc dữ liệu GA4. Bật Enable website tracking để website gắn thẻ Google nếu chưa có tích hợp khác gắn thẻ. Bấm Save all Google settings.'],
          ['Use Test Analytics connection to check access to the numeric Property ID. To check tracking, visit the public site and open Reports → Realtime in Google Analytics.', 'Bấm Test Analytics connection để kiểm tra quyền đọc tài sản theo Property ID dạng số. Để kiểm tra thẻ theo dõi, truy cập website công khai rồi mở Reports → Realtime trong Google Analytics.'],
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
    requires: ['For reports, enable the Search Console API and use a Google identity that can view the property. If you are creating a Domain property, you also need permission to edit DNS or help from the domain owner.', 'Để đọc báo cáo, bật Search Console API và dùng tài khoản Google được cấp quyền xem tài sản. Nếu tạo tài sản loại Domain, bạn cần thêm quyền sửa DNS hoặc nhờ chủ tên miền xác minh.'],
    parts: [...searchParts, {
      title: ['Verify a URL-prefix property with an HTML tag', 'Xác minh tài sản URL-prefix bằng thẻ HTML'],
      steps: [
        ['In Search Console, choose HTML tag. Copy the value inside the content attribute of Google’s meta tag.', 'Trong Search Console, chọn HTML tag. Sao chép giá trị bên trong thuộc tính content của thẻ meta Google cung cấp.'],
        ['Under Advanced Search Console settings, fill HTML verification URL prefix with the exact property prefix and HTML verification token with the copied value. Enable Publish HTML verification tag and save.', 'Trong Advanced Search Console settings, điền đúng tiền tố tài sản vào HTML verification URL prefix và giá trị đã sao chép vào HTML verification token. Bật Publish HTML verification tag rồi lưu.'],
        ['Open the public website to make sure it is reachable. Return to Search Console and click Verify so Google checks the tag.', 'Mở website công khai để kiểm tra trang có thể truy cập. Quay lại Search Console và bấm Verify để Google kiểm tra thẻ.'],
      ],
    }],
    sources: ['searchSetup', 'ownership', 'searchAccess', 'searchApi', 'verifyApi'],
  },
  searchUrl: {
    title: ['GSC Site URL', 'URL property Search Console'],
    intro: ['GSC Site URL identifies the property used for reporting. Select it after Refresh properties. For manual entry, use the exact URL-prefix value such as https://www.example.com/ or use sc-domain:example.com for a Domain property.', 'GSC Site URL xác định tài sản dùng để đọc báo cáo. Chọn tài sản sau khi bấm Refresh properties. Nếu nhập thủ công, dùng đúng URL prefix như https://www.example.com/ hoặc nhập sc-domain:example.com cho tài sản loại Domain.'],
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
    intro: ['Google checks a public TXT record to confirm control of the domain. A Cloudflare API token lets the dashboard publish that record after you approve the preview.', 'Google kiểm tra bản ghi TXT trên DNS công khai để xác nhận quyền kiểm soát tên miền. API token Cloudflare cho phép bảng quản trị đăng bản ghi sau khi bạn duyệt bản xem trước.'],
    requires: ['The domain must use an active Cloudflare DNS zone for dashboard publishing. You need permission to create a token with DNS access to that zone. For another DNS provider, add the TXT there and finish verification in Search Console.', 'Tên miền cần dùng vùng DNS Cloudflare đang hoạt động để bảng quản trị đăng bản ghi. Bạn cần quyền tạo token có quyền DNS trên vùng đó. Nếu dùng nhà cung cấp khác, thêm TXT tại đó rồi hoàn tất xác minh trong Search Console.'],
    parts: [{
      title: ['Use the DNS zone that serves your domain', 'Dùng vùng DNS đang phục vụ tên miền'],
      links: ['cfDashboard'],
      values: ['domain'],
      steps: [
        ['In Cloudflare, open My Profile → API Tokens, or User settings → API credentials → API tokens in the new Settings view. Select Create token → Edit zone DNS to grant DNS Write (also shown as DNS Edit) and add Zone Read so the dashboard can find the zone. Include only the zone serving your domain.', 'Trong Cloudflare, mở My Profile → API Tokens. Nếu giao diện có Settings mới, vào User settings → API credentials → API tokens. Chọn Create token → Edit zone DNS để có quyền DNS Write (cũng có thể hiện là DNS Edit), rồi thêm Zone Read để bảng quản trị tìm được vùng. Chỉ chọn vùng đang phục vụ tên miền của bạn.'],
        ['Save the API token under Resend and Cloudflare, or use the existing deployment token. Zone ID is the identifier of the Cloudflare zone. It is optional if the dashboard can find the zone. Copy it from the zone’s Overview if needed.', 'Lưu API token trong Resend and Cloudflare hoặc dùng token đã cấu hình trên máy chủ. Zone ID là mã định danh vùng Cloudflare. Có thể bỏ trống nếu bảng quản trị tự tìm được vùng. Khi cần, lấy mã tại Overview của vùng.'],
        ['Review the proposed record in the Integrations tab. Confirming the preview adds only the required TXT record or reuses an identical record. Keep existing DNS and verification records so live services and previous ownership checks keep working.', 'Kiểm tra bản ghi đề xuất trong tab Integrations. Xác nhận chỉ thêm bản ghi TXT cần thiết hoặc dùng lại bản ghi trùng khớp. Giữ các bản ghi DNS và xác minh hiện có để dịch vụ và quyền sở hữu đã xác minh tiếp tục hoạt động.'],
        ['DNS resolvers may return older cached answers until their TTL expires. Wait, then click Retry verification. If a record conflicts, check the selected zone and record name before preparing a fresh preview.', 'Máy chủ phân giải DNS có thể trả về dữ liệu cũ cho tới khi hết TTL. Chờ rồi bấm Retry verification. Nếu bản ghi xung đột, kiểm tra vùng và tên bản ghi trước khi tạo bản xem trước mới.'],
      ],
    }],
    sources: ['cfTokens', 'cfZone', 'cfRecords', 'cfDns', 'cfTtl', 'ownership'],
  },
  service: {
    title: ['Service Account authentication', 'Xác thực bằng Service Account'],
    intro: ['A Service Account is a Google Cloud identity that the server can use to read reports. Its JSON key has type service_account, a client_email, and a private_key. With this method, enter the reporting properties manually. OAuth supports discovery and automatic ownership verification.', 'Service Account là danh tính Google Cloud để máy chủ đọc báo cáo. Khóa JSON có type là service_account và chứa client_email cùng private_key. Khi dùng cách này, nhập tài sản báo cáo thủ công. Luồng OAuth hỗ trợ tự tìm tài sản và xác minh quyền sở hữu tự động.'],
    requires: ['A service account, permission to use a JSON key under your Cloud organization policy, and an owner or administrator who can grant it access to the Google properties.', 'Bạn cần một Service Account, quyền dùng khóa JSON theo chính sách của tổ chức Google Cloud, và người có quyền cấp quyền truy cập cho tài khoản này trong GA4 hoặc Search Console.'],
    parts: [{
      title: ['Grant property access and save', 'Cấp quyền cho property và lưu'],
      steps: [
        ['In Google Cloud, open IAM & Admin → Service Accounts. Select or create the account, enable the reporting APIs in its project, and, if your organization allows keys, choose Keys → Add key → Create new key → JSON.', 'Trong Google Cloud, mở IAM & Admin → Service Accounts. Chọn hoặc tạo tài khoản, bật API báo cáo trong dự án và nếu tổ chức cho phép khóa, chọn Keys → Add key → Create new key → JSON.'],
        ['Add the service account email as a Viewer in GA4 Admin → Property access management. In Search Console, ask an owner to add it via Settings → Users and permissions.', 'Thêm email service account với vai trò Viewer tại GA4 Admin → Property access management. Trong Search Console, nhờ chủ sở hữu thêm email tại Settings → Users and permissions.'],
        ['Choose Service Account under Connection method. In the advanced settings for each service, paste the JSON or its Base64 encoding, enter the Property ID or Site URL, and save. Test each reporting connection. Store the key securely.', 'Chọn Service Account tại Connection method. Trong cài đặt nâng cao của từng dịch vụ, dán JSON hoặc chuỗi Base64, nhập Property ID hoặc Site URL rồi lưu. Kiểm tra từng kết nối báo cáo và lưu giữ khóa an toàn.'],
      ],
    }],
    sources: ['workspace', 'serviceKeys', 'keySafety', 'gaData', 'searchApi', 'gaAccess', 'searchAccess'],
  },
} satisfies Record<string, Guide>;

export type GuideId = keyof typeof guides;

export const oauthCopy = {
  choose: ['Choose a Google OAuth application mode', 'Chọn chế độ ứng dụng Google OAuth'],
  personal: ['Personal mode (recommended)', 'Personal mode (khuyên dùng)'],
  external: ['External mode', 'External mode'],
  personalIntro: ['For a single owner using their own Google account. Only the creator can authorize. Google skips OAuth app verification and test users, and the seven-day Testing expiration does not apply. Google or a Workspace administrator can still restrict access, and tokens can expire or be revoked.', 'Dành cho một chủ website dùng tài khoản Google của mình. Chỉ người tạo được cấp quyền. Google không yêu cầu xét duyệt OAuth hay danh sách người thử nghiệm, và giới hạn bảy ngày của Testing không áp dụng. Google hoặc quản trị viên Workspace vẫn có thể giới hạn quyền, và token có thể hết hạn hoặc bị thu hồi.'],
  personalProject: ['Open Personal mode onboarding with the Google account you will connect. Select a Personal project or create one. Google fixes the audience when a Personal project is created. If you later need External or Internal, use a separate project.', 'Mở Personal mode onboarding bằng tài khoản Google sẽ kết nối. Chọn dự án Personal hoặc tạo mới. Google cố định loại đối tượng khi tạo dự án Personal. Nếu sau này cần External hoặc Internal, dùng dự án riêng.'],
  externalIntro: ['Choose External when more than one account, or an account other than the project creator, needs to be able to authorize. The website stores one active OAuth connection at a time. The guide selection only changes the instructions. Set the actual audience in Google Cloud.', 'Chọn External khi nhiều tài khoản, hoặc tài khoản khác người tạo dự án, cần được phép cấp quyền. Website lưu một kết nối OAuth đang hoạt động tại một thời điểm. Lựa chọn trong hướng dẫn chỉ đổi nội dung hiển thị. Hãy cấu hình đối tượng thực tế trong Google Cloud.'],
  externalSteps: [
    ['Select a Cloud project and open Google Auth Platform → Overview → Get started. Fill in the app name shown on the consent screen, user support email, and developer contact email where Google sends project notices. Select External in Audience.', 'Chọn dự án Cloud và mở Google Auth Platform → Overview → Get started. Điền tên ứng dụng hiển thị khi cấp quyền, email hỗ trợ người dùng và email liên hệ để nhận thông báo dự án từ Google. Chọn External tại Audience.'],
    ['In Branding, review the homepage and privacy policy for live use. Enter the Terms of Service URL if applicable. Authorized domains are the domains you control that Google uses to validate the app’s web addresses.', 'Trong Branding, kiểm tra URL trang chủ và chính sách quyền riêng tư khi đưa vào sử dụng. Điền URL điều khoản nếu áp dụng. Authorized domains là các tên miền bạn kiểm soát để Google kiểm tra các địa chỉ web của ứng dụng.'],
    ['While Testing, add each account under Audience → Test users. With reporting permissions, the Testing refresh token expires after seven days. For live use, use Publish app and follow any applicable Branding and scope verification requirements in Verification Center. Keep development callbacks in a separate test project and client.', 'Khi ở Testing, thêm từng tài khoản tại Audience → Test users. Với quyền báo cáo, refresh token của Testing hết hạn sau bảy ngày. Khi đưa vào sử dụng, bấm Publish app và làm theo yêu cầu xét duyệt thương hiệu hoặc quyền tại Verification Center nếu áp dụng. Dùng dự án và OAuth client thử nghiệm riêng cho URI localhost.'],
  ] satisfies LocalText[],
  apis: ['Enable the APIs for your features', 'Bật API cho các tính năng cần dùng'],
  apisIntro: ['Open the API links below, select the same Cloud project that owns the OAuth client, and click Enable on each API you need. The choices below help you identify API requirements.', 'Mở các liên kết API bên dưới, chọn đúng dự án Cloud chứa OAuth client rồi bấm Enable cho các API cần dùng. Chọn tính năng bên dưới để xem API tương ứng.'],
  dataAccess: ['In Google Auth Platform → Data Access → Add or remove scopes, declare the identity and reporting permissions you will use. Scopes describe what the user can authorize. The initial connection can ask for both reporting permissions when neither report is enabled. Automatic verification requests its extra permissions as needed.', 'Trong Google Auth Platform → Data Access → Add or remove scopes, khai báo quyền nhận diện và đọc báo cáo cần dùng. Scope là phạm vi quyền người dùng có thể cấp. Lần kết nối đầu có thể hỏi cả hai quyền đọc nếu chưa bật báo cáo nào. Luồng xác minh tự động chỉ hỏi quyền bổ sung khi cần.'],
  credentials: ['Create a Web application client', 'Tạo client loại Web application'],
  personalClient: ['In Personal mode onboarding select Web application, enter the redirect URI below, accept the Terms of Service and click Continue. To manage an existing client, open Clients.', 'Trong trang thiết lập Personal, chọn Web application, nhập URI chuyển hướng bên dưới, chấp nhận Điều khoản dịch vụ và bấm Continue. Để quản lý client có sẵn, mở Clients.'],
  externalClient: ['In Clients, click Create client → Web application. Name is your label for the client in Google Cloud. Under Authorized redirect URIs, click Add URI and paste the full callback below. Click Create.', 'Trong Clients, bấm Create client → Web application. Name là tên để bạn nhận ra client trong Google Cloud. Tại Authorized redirect URIs, bấm Add URI rồi dán toàn bộ URI bên dưới. Bấm Create.'],
  origins: ['Authorized JavaScript origins lists websites that call Google directly from JavaScript. Leave it blank for this server-side flow. Copy the Client ID and the full Client Secret or download the OAuth JSON when Google creates the client. Store the secret securely at that point, while Google still displays it in full.', 'Authorized JavaScript origins liệt kê địa chỉ website gọi Google trực tiếp từ JavaScript. Để trống cho luồng xử lý qua máy chủ. Sao chép Client ID và Client Secret đầy đủ hoặc tải JSON OAuth ngay khi Google tạo client. Lưu secret an toàn khi Google còn hiển thị đầy đủ.'],
  save: ['Save the credentials in this dashboard', 'Lưu thông tin OAuth trong bảng quản trị'],
  saveBody: ['Under Connection method, choose Google account (OAuth). Paste the Client ID that identifies the app and the Client Secret that authenticates the server, both from the same Web application client. Click Save all Google settings. Leaving the secret blank keeps a saved secret. After changing credentials, connect again.', 'Ở Connection method, chọn Google account (OAuth). Dán Client ID để định danh ứng dụng và Client Secret để xác thực máy chủ. Cả hai phải thuộc cùng OAuth client loại Web application. Bấm Save all Google settings. Để trống secret để giữ giá trị đã lưu. Sau khi thay thông tin OAuth, hãy kết nối lại.'],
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
