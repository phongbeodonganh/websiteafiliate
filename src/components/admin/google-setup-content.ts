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
  gaSetup: ['Set up Google Analytics 4', 'https://support.google.com/analytics/answer/9304153'],
  gaMeasurement: ['Find the web Measurement ID', 'https://support.google.com/analytics/answer/12270356'],
  gaRealtime: ['Check the Realtime report', 'https://support.google.com/analytics/answer/9271392'],
  gaDebug: ['Monitor events in DebugView', 'https://support.google.com/analytics/answer/7201382'],
  gaPageViews: ['Configure GA4 page views', 'https://developers.google.com/analytics/devguides/collection/ga4/views'],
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
  cfPermissions: ['Cloudflare API token permissions', 'https://developers.cloudflare.com/fundamentals/api/reference/permissions/'],
  cfNameservers: ['Set up Cloudflare authoritative DNS', 'https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/'],
  cfZone: ['Find the Cloudflare Zone ID', 'https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/'],
  cfRecords: ['Create DNS records', 'https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/create/'],
  cfDns: ['Manage DNS records in Cloudflare', 'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/'],
  cfTtl: ['Cloudflare DNS TTL', 'https://developers.cloudflare.com/dns/manage-dns-records/reference/ttl/'],
  serviceKeys: ['Create a service account key', 'https://docs.cloud.google.com/iam/docs/keys-create-delete'],
  keySafety: ['Manage service account keys safely', 'https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys'],
  resendDomains: ['Verify domains in Resend', 'https://resend.com/docs/dashboard/domains/introduction'],
  resendKeys: ['Resend API key permissions', 'https://resend.com/docs/api-reference/api-keys/create-api-key'],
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

const domainProperty: Part = {
  title: ['Create and verify a Domain property', 'Tạo và xác minh property Domain'],
  values: ['domain'],
  links: ['search', 'searchSetup'],
  steps: [
    ['Sign in, open the property selector, and choose Add property. Under Domain, enter the domain without a protocol or path, such as example.com, and continue.', 'Đăng nhập, mở danh sách property rồi chọn Add property. Chọn Domain, nhập tên miền không có giao thức hay đường dẫn, ví dụ example.com, rồi tiếp tục.'],
    ['In the DNS ownership prompt, copy the record type, name and value Google provides. If Google offers a provider sign-in, look for the option to add the DNS record yourself.', 'Trong phần xác minh DNS, sao chép loại, tên và giá trị bản ghi Google hiển thị. Nếu Google đề xuất đăng nhập nhà cung cấp, chọn cách tự thêm bản ghi DNS.'],
    ['In Admin → Integrations → Google Search Console, choose Domain Property. Review the suggested domain, enter the record fields, and choose Save ownership verification.', 'Vào Admin → Integrations → Google Search Console, chọn Domain Property. Kiểm tra tên miền được gợi ý, nhập bản ghi rồi chọn Save ownership verification.'],
    ['With Cloudflare connected, choose Preview Cloudflare change, review the zone and fields, then Confirm DNS change. Otherwise expand Add the DNS record manually and copy the fields to your DNS provider.', 'Khi đã kết nối Cloudflare, chọn Preview Cloudflare change, kiểm tra vùng và trường rồi chọn Confirm DNS change. Nếu tự thêm, mở Add the DNS record manually và sao chép từng trường sang nhà cung cấp DNS.'],
    ['Allow DNS time to propagate. Use Check verification record to see whether public DNS can resolve the entry, then select Verify on the same property in Search Console. Confirm the property opens from the property selector.', 'Chờ DNS cập nhật. Dùng Check verification record để xem bản ghi đã hiện công khai rồi chọn Verify trên đúng property trong Search Console. Kiểm tra có thể mở property từ danh sách.'],
    ['If it fails, check that the record is in the authoritative zone, the DNS provider did not append the domain twice, and the selected type and value match Google. Keep previous verification records.', 'Nếu lỗi, kiểm tra đúng vùng DNS có thẩm quyền, tên miền không bị nối hai lần và loại cùng giá trị khớp với Google. Giữ các bản ghi xác minh cũ.'],
  ],
};

const prefixProperty: Part = {
  title: ['Create and verify a URL Prefix property', 'Tạo và xác minh property URL Prefix'],
  links: ['search', 'ownership'],
  steps: [
    ['In Search Console, open the property selector and choose Add property → URL prefix. Copy the exact prefix, such as https://www.example.com/blog/. Protocol, hostname and path determine which pages Google includes.', 'Trong Search Console, mở danh sách property rồi chọn Add property → URL prefix. Sao chép đúng tiền tố, ví dụ https://www.example.com/blog/. Giao thức, tên máy chủ và đường dẫn quyết định phạm vi.'],
    ['In ownership verification, select HTML tag and copy the complete meta tag or its content value. In Admin, choose URL Prefix Property and HTML meta tag, enter the exact URL and tag, then choose Save ownership verification.', 'Trong phần xác minh, chọn HTML tag và sao chép toàn bộ thẻ meta hoặc giá trị content. Trong Admin, chọn URL Prefix Property và HTML meta tag, nhập đúng URL và thẻ rồi chọn Save ownership verification.'],
    ['Click Check verification record. Once the tag is detected in the public HTML, return to Search Console and click Verify. If the public page redirects, check that the destination can be opened anonymously and serves the same tag.', 'Bấm Check verification record. Khi phát hiện thẻ trong HTML công khai, quay lại Search Console và bấm Verify. Nếu trang chuyển hướng, kiểm tra trang đích mở được khi chưa đăng nhập và có thẻ đó.'],
    ['To use DNS instead, choose Domain name provider in Google’s verification methods. Copy the supplied DNS fields, select DNS record in Admin, and follow the same preview or manual DNS steps as for a Domain property.', 'Nếu dùng DNS, chọn Domain name provider trong các phương thức của Google. Sao chép các trường DNS, chọn DNS record trong Admin rồi thực hiện các bước xem trước hoặc cấu hình thủ công như với Domain.'],
  ],
};

const manualDns: Part = {
  title: ['Add a DNS record manually in Cloudflare', 'Thêm bản ghi DNS thủ công trong Cloudflare'],
  links: ['cfDashboard', 'cfDns'],
  steps: [
    ['Sign in to Cloudflare and open the zone currently serving the record’s domain. In DNS → Records, choose Add record.', 'Đăng nhập Cloudflare và mở vùng đang phục vụ tên miền của bản ghi. Trong DNS → Records, chọn Add record.'],
    ['Use the exact Type, Name, and Content or Target supplied by Google. The root name @ is only correct when Google specifies the root of that zone. For a CNAME, choose DNS only. Use Auto TTL if Google gives no other instruction.', 'Nhập đúng Type, Name và Content hoặc Target theo Google. Chỉ dùng @ khi Google chỉ định miền gốc của vùng. Với CNAME, chọn DNS only. Dùng TTL Auto nếu Google không chỉ dẫn khác.'],
    ['Save the record. Keep email, website and existing verification records. If a CNAME conflicts, review what the existing record does before changing anything. Wait for propagation, check the record in Admin, and select Verify in Search Console.', 'Lưu bản ghi. Giữ nguyên bản ghi email, website và bản ghi xác minh hiện có. Nếu CNAME xung đột, kiểm tra chức năng của bản ghi hiện hữu trước khi thay đổi. Chờ DNS cập nhật, kiểm tra trong Admin và chọn Verify tại Search Console.'],
  ],
};

const searchReporting: Part = {
  title: ['Connect optional Search Performance Reporting', 'Kết nối báo cáo hiệu suất tìm kiếm tùy chọn'],
  links: ['searchApi', 'searchAccess'],
  steps: [
    ['Enable Google Search Console API in the Google Cloud project used by your reporting credentials. In Search Console, a property owner can open Settings → Users and permissions to grant your Google account or Service Account access. Full access is a practical starting point for search reporting.', 'Bật Google Search Console API trong dự án Google Cloud của thông tin báo cáo. Chủ sở hữu property có thể vào Settings → Users and permissions để cấp quyền cho tài khoản Google hoặc Service Account. Quyền Full là lựa chọn phù hợp để bắt đầu.'],
    ['For OAuth, open Google Reporting Credentials, save a Web application client with the displayed callback URI, and connect the Google account. Under Search Performance Reporting, allow Search Console access and refresh properties if needed.', 'Với OAuth, mở Google Reporting Credentials, lưu ứng dụng Web với URI chuyển hướng hiển thị rồi kết nối tài khoản Google. Trong Search Performance Reporting, cấp quyền Search Console và làm mới danh sách property nếu cần.'],
    ['For Service Account, save one shared key under Google Reporting Credentials and grant the displayed email property access. Use a property from ownership setup or enter the exact override. Examples are sc-domain:example.com and https://www.example.com/blog/.', 'Với Service Account, lưu một khóa dùng chung tại Google Reporting Credentials và cấp quyền property cho email hiển thị. Dùng property đã xác minh hoặc nhập mã thay thế chính xác, ví dụ sc-domain:example.com và https://www.example.com/blog/.'],
    ['Enable search performance reporting, save, then choose Test Search Console connection. Disabling reporting keeps your ownership records in place.', 'Bật báo cáo hiệu suất tìm kiếm, lưu rồi chọn Test Search Console connection. Tắt báo cáo vẫn giữ bản ghi xác minh.'],
  ],
};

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
        title: ['Enable website tracking and check a visit', 'Bật theo dõi và kiểm tra lượt truy cập'],
        values: ['property', 'measurement'],
        links: ['gaMeasurement', 'gaRealtime', 'gaDebug'],
        steps: [
          ['Open Admin → Data collection and modification → Data streams → Web and select the stream for this site. Copy the Measurement ID shown in its details, such as G-XXXXXXXXXX.', 'Vào Admin → Data collection and modification → Data streams → Web rồi chọn luồng của website. Sao chép Measurement ID trong phần chi tiết, ví dụ G-XXXXXXXXXX.'],
          ['In the stream’s Enhanced measurement settings, open Page views → Show advanced settings and turn off Page changes based on browser history events. This site sends its own page views during navigation.', 'Trong Enhanced measurement của luồng, mở Page views → Show advanced settings rồi tắt Page changes based on browser history events. Website tự gửi lượt xem khi chuyển trang.'],
          ['In Admin → Integrations → Google Analytics 4, paste the Measurement ID, switch on Enable website tracking, and choose Save tracking. The website loads the Google tag for public visits. Remove any other Google tag for the same stream.', 'Trong Admin → Integrations → Google Analytics 4, dán Measurement ID, bật Enable website tracking rồi chọn Save tracking. Website tự tải thẻ Google cho trang công khai. Gỡ thẻ Google trùng cho cùng luồng.'],
          ['Use Check tracking tag to check publication. Visit the public website with analytics allowed and navigate to another page. In the correct GA4 property, open Reports → Realtime or use DebugView with a debug session to confirm events arrived.', 'Dùng Check tracking tag để kiểm tra đã đăng thẻ. Mở website công khai với quyền theo dõi được cho phép rồi chuyển trang. Trong đúng property GA4, mở Reports → Realtime hoặc dùng DebugView trong phiên gỡ lỗi để xác nhận sự kiện.'],
          ['If data is missing, compare the saved G- ID with the Web stream, check your browser’s tracking protection, consent and extensions, and allow time for processing. A script on the page confirms publication only.', 'Nếu thiếu dữ liệu, đối chiếu mã G- đã lưu với luồng Web, kiểm tra chế độ chống theo dõi, quyền và tiện ích trình duyệt, rồi chờ hệ thống xử lý. Có thẻ trên trang chỉ xác nhận việc xuất bản.'],
        ],
      },
      {
        title: ['Find the Property ID and connect reporting', 'Tìm Property ID và kết nối báo cáo'],
        links: ['gaProperty', 'gaAccess', 'gaData'],
        steps: [
          ['In Google Analytics, select the property and open Admin → Property settings → Property details. Copy the numeric Property ID. The numeric Stream ID shown in Data streams identifies just the stream. The G- Measurement ID is for website tracking.', 'Trong Google Analytics, chọn property rồi mở Admin → Property settings → Property details. Sao chép Property ID dạng số. Stream ID dạng số trong Data streams chỉ xác định luồng. Measurement ID bắt đầu bằng G- dùng để theo dõi website.'],
          ['Enable the Google Analytics Data API in the Cloud project for the shared OAuth client or Service Account. If you use OAuth discovery, also enable Google Analytics Admin API. Grant Viewer on the property in Property access management.', 'Bật Google Analytics Data API trong dự án Cloud của OAuth client hoặc Service Account. Nếu dùng OAuth để tìm property, bật thêm Google Analytics Admin API. Cấp quyền Viewer tại Property access management.'],
          ['Configure one credential under Google Reporting Credentials. Enter the Property ID under Analytics Reporting or select a discovered property. Enable reporting, save, and choose Test Analytics connection.', 'Cấu hình một thông tin xác thực tại Google Reporting Credentials. Nhập Property ID trong Analytics Reporting hoặc chọn property tìm được. Bật báo cáo, lưu rồi chọn Test Analytics connection.'],
        ],
      },
    ],
    sources: ['gaSetup', 'gaPageViews', 'gaAdmin', 'gaData', 'gaAccess'],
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
    sources: ['gaMeasurement'],
  },
  search: {
    title: ['Google Search Console', 'Google Search Console'],
    intro: ['A Domain property covers all protocols and subdomains of the entered domain and uses DNS verification. A URL-prefix property covers the exact protocol, host, and path prefix you enter.', 'Property Domain bao gồm mọi giao thức và tên miền phụ của miền đã nhập, dùng xác minh DNS. Property URL-prefix chỉ bao gồm giao thức, máy chủ và tiền tố đường dẫn đã nhập.'],
    requires: ['For reports, enable the Search Console API and use a Google identity that can view the property. If you are creating a Domain property, you also need permission to edit DNS or help from the domain owner.', 'Để đọc báo cáo, bật Search Console API và dùng tài khoản Google được cấp quyền xem tài sản. Nếu tạo tài sản loại Domain, bạn cần thêm quyền sửa DNS hoặc nhờ chủ tên miền xác minh.'],
    parts: [domainProperty, prefixProperty, manualDns, searchReporting],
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
    parts: [domainProperty],
    sources: ['searchSetup', 'ownership', 'verifyApi'],
  },
  propertyType: {
    title: ['Search Console property type', 'Loại property Search Console'],
    intro: ['In Google Search Console, open the property selector and choose Add property. Use Domain for all protocols and subdomains of example.com. Use URL prefix for an exact scope such as https://www.example.com/blog/. Select the same type here.', 'Trong Google Search Console, mở danh sách property rồi chọn Add property. Dùng Domain cho mọi giao thức và tên miền phụ của example.com. Dùng URL prefix cho phạm vi chính xác, ví dụ https://www.example.com/blog/. Chọn cùng loại tại đây.'],
    sources: ['searchSetup', 'ownership'],
  },
  urlPrefix: {
    title: ['URL Prefix and HTML verification', 'URL Prefix và xác minh bằng HTML'],
    intro: ['Use the exact public URL shown by Google, for example https://www.example.com/blog/. Copy the HTML tag from Settings → Ownership verification → HTML tag.', 'Dùng đúng URL công khai của Google, ví dụ https://www.example.com/blog/. Sao chép thẻ HTML từ Settings → Ownership verification → HTML tag.'],
    parts: [prefixProperty],
    sources: ['searchSetup', 'ownership'],
  },
  dnsRecord: {
    title: ['DNS verification record', 'Bản ghi DNS xác minh'],
    intro: ['Copy Google’s Type, Name and Value from the Domain name provider verification screen. For example, select TXT, use @ only if Google says to use the property root, and paste google-site-verification= followed by the supplied value.', 'Sao chép Type, Name và Value trong phần xác minh Domain name provider của Google. Ví dụ chọn TXT, chỉ dùng @ khi Google yêu cầu miền gốc của property, rồi dán google-site-verification= cùng giá trị đã cấp.'],
    parts: [manualDns],
    sources: ['ownership', 'cfDns'],
  },
  cloudflare: {
    title: ['Cloudflare setup', 'Thiết lập Cloudflare'],
    intro: ['One Cloudflare API token can manage DNS for Resend and Search Console. Scope it to the zones those integrations use.', 'Một API token Cloudflare có thể quản lý DNS cho Resend và Search Console. Giới hạn token vào những vùng hai tích hợp sử dụng.'],
    parts: [
      {
        title: ['Prepare the authoritative DNS zone', 'Chuẩn bị vùng DNS có thẩm quyền'],
        values: ['domain'],
        links: ['cfDashboard', 'cfNameservers'],
        steps: [
          ['In Cloudflare, select your account and add your domain if it is missing. Review imported DNS records before switching nameservers.', 'Trong Cloudflare, chọn tài khoản và thêm tên miền nếu chưa có. Kiểm tra bản ghi DNS được nhập trước khi đổi máy chủ tên miền.'],
          ['For a full Cloudflare setup, assign the nameservers shown by Cloudflare at the domain registrar. Wait until the zone is active and verify the public nameservers match.', 'Nếu dùng Cloudflare toàn phần, đặt máy chủ tên miền Cloudflare cung cấp tại đơn vị đăng ký tên miền. Chờ vùng hoạt động và kiểm tra máy chủ tên miền công khai khớp.'],
        ],
      },
      {
        title: ['Create and test a scoped API token', 'Tạo và kiểm tra API token có giới hạn'],
        links: ['cfTokens', 'cfPermissions'],
        steps: [
          ['Open My Profile → API Tokens. In the new Settings view, use User settings → API credentials → API tokens. Choose Create token → Edit zone DNS, grant Zone Read and DNS Edit (DNS Write), and limit Zone Resources to the required zones.', 'Mở My Profile → API Tokens. Trong giao diện Settings mới, vào User settings → API credentials → API tokens. Chọn Create token → Edit zone DNS, cấp Zone Read và DNS Edit (DNS Write), rồi giới hạn Zone Resources vào các vùng cần thiết.'],
          ['Copy the token when Cloudflare displays it. In Admin → Integrations → Cloudflare, paste it into Cloudflare API token, save, and choose Test Cloudflare connection.', 'Sao chép token khi Cloudflare hiển thị. Trong Admin → Integrations → Cloudflare, dán vào Cloudflare API token, lưu rồi chọn Test Cloudflare connection.'],
          ['Use List accessible zones in an integration’s zone selector to confirm which zones are accessible. The connection test checks token status, Zone Read and DNS Read. DNS Edit is checked when you approve and apply a change.', 'Dùng List accessible zones trong phần chọn vùng của tích hợp để kiểm tra quyền truy cập. Kiểm tra kết nối xác nhận token, Zone Read và DNS Read. Quyền DNS Edit được kiểm tra khi bạn xác nhận và áp dụng thay đổi.'],
        ],
      },
      {
        title: ['Fix connection and DNS problems', 'Xử lý lỗi kết nối và DNS'],
        links: ['cfTtl'],
        steps: [
          ['For an invalid or expired token, create or rotate it in Cloudflare and choose Replace API token in Admin. If a zone is missing, check Zone Read, Zone Resources, account and zone activation.', 'Nếu token không hợp lệ hoặc đã hết hạn, tạo hoặc xoay token trong Cloudflare và chọn Replace API token trong Admin. Nếu thiếu vùng, kiểm tra Zone Read, Zone Resources, tài khoản và trạng thái kích hoạt vùng.'],
          ['If publishing is denied, confirm DNS Edit for the selected zone. If the record is published but missing from public DNS, check nameservers and allow time for resolver caches to expire. Generate a new preview after changing the token or zone.', 'Nếu không đăng được, kiểm tra DNS Edit cho vùng đã chọn. Nếu đã đăng nhưng chưa có trong DNS công khai, kiểm tra máy chủ tên miền và chờ bộ nhớ đệm hết hạn. Tạo bản xem trước mới sau khi đổi token hoặc vùng.'],
        ],
      },
      manualDns,
    ],
    sources: ['cfTokens', 'cfPermissions', 'cfRecords', 'cfDns', 'cfNameservers'],
  },
  resend: {
    title: ['Resend setup', 'Thiết lập Resend'],
    intro: ['Choose the domain that will send Insider email and use a sender address on that domain.', 'Chọn tên miền gửi thư Insider và dùng địa chỉ gửi thuộc tên miền đó.'],
    parts: [{
      title: ['Save and verify the email domain', 'Lưu và xác minh tên miền email'],
      steps: [
        ['Create a Full access API key in Resend. Save the key and sending domain in Admin → Integrations → Resend. Add a receiving domain only if you intend to receive email.', 'Tạo API key quyền Full access trong Resend. Lưu khóa và tên miền gửi tại Admin → Integrations → Resend. Chỉ thêm tên miền nhận nếu cần nhận thư.'],
        ['Choose Validate, then Preview DNS changes. Review and confirm using the shared Cloudflare connection, or copy the records into your DNS provider and choose I added the records. Verify in Resend.', 'Chọn Validate rồi Preview DNS changes. Xem trước và xác nhận qua Cloudflare dùng chung, hoặc sao chép bản ghi sang nhà cung cấp DNS rồi chọn I added the records. Verify in Resend.'],
        ['Once DNS has propagated, choose Check verification. Enable Resend after verification succeeds.', 'Khi DNS đã cập nhật, chọn Check verification. Bật Resend sau khi xác minh thành công.'],
      ],
    }],
    sources: ['resendDomains', 'resendKeys'],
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
        ['Choose Service Account under Google Reporting Credentials. Upload the JSON file or paste its raw JSON or Base64 text, then save once. Use the displayed email to grant access. Add each reporting property and test it separately.', 'Chọn Service Account trong Google Reporting Credentials. Tải tệp JSON hoặc dán JSON hay Base64 rồi lưu một lần. Dùng email hiển thị để cấp quyền. Chọn property và kiểm tra báo cáo từng dịch vụ.'],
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
  saveBody: ['Under Connection method, choose Google account (OAuth). Paste the Client ID that identifies the app and the Client Secret that authenticates the server, both from the same Web application client. Click Save reporting credentials. Leaving the secret blank keeps a saved secret. After changing credentials, connect again.', 'Ở Connection method, chọn Google account (OAuth). Dán Client ID để định danh ứng dụng và Client Secret để xác thực máy chủ. Cả hai phải thuộc cùng OAuth client loại Web application. Bấm Save reporting credentials. Để trống secret để giữ giá trị đã lưu. Sau khi thay thông tin OAuth, hãy kết nối lại.'],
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
