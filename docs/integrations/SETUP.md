# Thiết lập Google Insights

Đối chiếu tài liệu Google và Cloudflare ngày 11/12/2026. Các bước trên website nằm ở **Admin → Integrations → Google Insights**. Tên mục và nút trong bài giữ theo giao diện tiếng Anh để bạn dễ tìm.

## Chọn phần phù hợp với mục đích

| Bạn muốn | Chuẩn bị |
| --- | --- |
| Chỉ gắn thẻ GA4 để thu thập lượt truy cập mới | Một luồng Web GA4 và Measurement ID dạng `G-…`. Nhập ID và bật theo dõi ở bước 5. |
| Đọc báo cáo GA4 hoặc Search Console bằng tài khoản Google | Quyền quản trị website, quyền cấu hình Google Cloud, tài khoản Google có quyền đọc tài sản và OAuth client loại Web application. Làm bước 1–4 rồi chọn bước 5 hoặc 6. |
| Đọc báo cáo bằng Service Account | Tài khoản dịch vụ, khóa JSON được tổ chức cho phép và quyền đọc trên từng tài sản. Làm bước 7 rồi kiểm tra kết nối ở bước 5 hoặc 6. |
| Xác minh một tên miền mới trong Search Console | Quyền sửa DNS tại nơi đang quản lý DNS công khai. Dùng bước 6 để chọn xác minh trong Search Console, ghi TXT thủ công hoặc tự động qua Cloudflare. |

## 1. Chuẩn bị địa chỉ website và địa chỉ quản trị

1. Trên website, mở **Settings → SEO and Structured Data → Canonical Domain URL**. Nhập URL HTTPS công khai, ví dụ `https://www.example.com`, rồi lưu. Đây là địa chỉ website dùng cho SEO và để Google Insights tìm luồng Web GA4 và tài sản Search Console tương ứng.
2. Đặt `APP_BASE_URL` bằng địa chỉ gốc bạn thực sự dùng để mở bảng quản trị. Biến này gồm giao thức, tên miền và cổng nếu dùng localhost. Bỏ `/admin`, tham số sau `?` và phần sau `#`. Nếu quản trị và website công khai ở hai tên miền khác nhau, dùng tên miền quản trị cho `APP_BASE_URL`.
3. Khởi động hoặc triển khai lại máy chủ, mở lại bảng quản trị ở địa chỉ vừa đặt, rồi vào **Google OAuth credentials**. Sao chép toàn bộ **Authorized redirect URI**. URI này là điểm nhận mã cấp quyền của Google. Sau khi máy chủ xử lý mã, trình duyệt quay về tab **Integrations**.

| Nếu mở bảng quản trị tại | Đặt `APP_BASE_URL` ở đâu và bằng gì | URI chuyển hướng được tạo |
| --- | --- | --- |
| `https://admin.example.com/admin` | Biến môi trường của hosting → `https://admin.example.com` | `https://admin.example.com/api/v1/integrations/google/callback` |
| `http://localhost:3000/admin` | Với `npm run dev`, đặt `APP_BASE_URL=http://localhost:3000` trong `.env.local` ở thư mục gốc. Lệnh `npm run dev:local` đã đặt sẵn giá trị này. | `http://localhost:3000/api/v1/integrations/google/callback` |

Khi thử trên localhost, giữ Canonical Domain URL trỏ đến website công khai. Bản chạy thật có thể dùng địa chỉ gốc của URL công khai làm giá trị dự phòng khi `APP_BASE_URL` chưa được đặt. Google so khớp nguyên URI đã đăng ký, kể cả giao thức, `www`, cổng, đường dẫn và dấu gạch chéo cuối. Dùng dự án và client OAuth thử nghiệm riêng cho localhost. [OAuth cho máy chủ](https://developers.google.com/identity/protocols/oauth2/web-server) · [Chính sách cấu hình OAuth của Google](https://developers.google.com/identity/verification/authentication-policy-compliance)

**Để lưu thông tin xác thực**, máy chủ cần `INTEGRATIONS_MASTER_KEY`, khóa ngẫu nhiên 32 byte biểu diễn thành 64 ký tự hex. Người quản lý hosting có thể tạo bằng lệnh sau rồi lưu trong biến môi trường của máy chủ. Giữ một bản sao trong kho bí mật và dùng cùng khóa cho mọi phiên bản ứng dụng truy cập cùng cơ sở dữ liệu. Nếu hệ thống đã có thông tin xác thực lưu, dùng lại khóa hiện hành để đọc chúng.

```bash
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
```

## 2. Thiết lập Google Auth Platform

Chọn dự án trong Google Cloud. Dự án là nơi quản lý cấu hình OAuth, client và API. Bạn cần có quyền tạo hoặc cập nhật ứng dụng OAuth và bật các API. Nếu nút **Enable** không dùng được, nhờ người quản lý dự án có quyền `serviceusage.services.enable` thực hiện. [Google Auth Platform](https://support.google.com/cloud/answer/15544987) · [Quyền bật API](https://docs.cloud.google.com/service-usage/docs/enable-disable)

### Chỉ một người cấp quyền · Personal mode

1. Đăng nhập Google bằng đúng tài khoản sẽ kết nối ở website. Tài khoản này cần có quyền với GA4 hoặc Search Console. Mở trang thiết lập Personal và chọn dự án Personal hiện có hoặc tạo dự án mới. [Trang thiết lập Personal](https://console.cloud.google.com/auth/overview/personal)
2. Google cố định loại đối tượng khi tạo dự án Personal. Chỉ tài khoản tạo ứng dụng mới cấp quyền được, kể cả khi người khác có quyền quản lý dự án Cloud. Google miễn xét duyệt OAuth và giới hạn refresh token bảy ngày của Testing cho Personal. Chính sách của tổ chức Workspace vẫn có thể giới hạn quyền.
3. Thực hiện bước 3 ngay trong form Personal. Nếu sau này cần người khác có thể cấp quyền, dùng một dự án External riêng. [Điều kiện của Personal mode](https://support.google.com/cloud/answer/15544987)

### Nhiều người có thể cấp quyền · External

1. Trong **Google Auth Platform → Overview → Get started**, điền **App name** là tên người dùng thấy khi Google hỏi cấp quyền, **User support email** là địa chỉ liên hệ hỗ trợ và **Developer contact information** là địa chỉ nhận thông báo từ Google. Ở **Audience**, chọn **External**. Với ứng dụng Workspace chỉ dành cho người trong tổ chức, Google cũng cung cấp **Internal** cho dự án phù hợp.
2. Mở **Branding**. Khi đưa vào sử dụng, cung cấp URL trang chủ, chính sách quyền riêng tư và điều khoản nếu áp dụng. **Authorized domains** là những tên miền bạn kiểm soát để Google kiểm tra các địa chỉ web liên quan đến ứng dụng. [Cấu hình Branding](https://support.google.com/cloud/answer/15549049)
3. Khi **Publishing status** là **Testing**, thêm tài khoản sẽ cấp quyền tại **Audience → Test users**. Với quyền báo cáo GA4 hoặc Search Console, refresh token trong Testing hết hạn sau bảy ngày. Khi sẵn sàng dùng lâu dài, bấm **Publish app** và thực hiện các yêu cầu về thương hiệu hoặc xét duyệt quyền trong **Verification Center** nếu Google yêu cầu. Sau đó kết nối lại để cấp quyền theo trạng thái mới. Website lưu một tài khoản Google đang kết nối tại mỗi thời điểm. [Audience và Testing](https://support.google.com/cloud/answer/15549945) · [Trường hợp miễn xét duyệt](https://support.google.com/cloud/answer/13464323)

## 3. Tạo OAuth client và bật API

1. **Personal:** trong form thiết lập, chọn **Web application**, nhập URI chuyển hướng ở bước 1, chấp nhận Điều khoản dịch vụ rồi bấm **Continue**. **External:** mở **Google Auth Platform → Clients → Create client → Web application**. Nhập **Name** để nhận ra client trong Google Cloud. Tại **Authorized redirect URIs**, bấm **Add URI**, dán toàn bộ URI chuyển hướng, rồi bấm **Create**.
2. **Authorized JavaScript origins** dành cho ứng dụng gọi Google trực tiếp từ JavaScript trong trình duyệt. Để trống trường này cho luồng OAuth qua máy chủ của website. Sao chép **Client ID** và **Client Secret** hoặc tải JSON OAuth ngay khi tạo. Client ID cho Google biết ứng dụng nào đang yêu cầu quyền. Client Secret xác thực máy chủ khi đổi mã cấp quyền lấy token. Nếu mất secret đầy đủ, tạo secret mới trong cùng client, lưu vào website và kết nối lại. [Quản lý client và secret của Google](https://support.google.com/cloud/answer/15549257)
3. Trong **APIs & Services → Library**, chọn đúng dự án chứa OAuth client. Mở từng API cần dùng và bấm **Enable**.

| API | Mục đích |
| --- | --- |
| [Google Analytics Admin API](https://console.cloud.google.com/apis/library/analyticsadmin.googleapis.com) | Tìm tài sản GA4 và luồng Web khi bấm **Refresh properties**. |
| [Google Analytics Data API](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com) | Đọc báo cáo GA4 và kiểm tra kết nối. |
| [Google Search Console API](https://console.cloud.google.com/apis/library/searchconsole.googleapis.com) | Liệt kê tài sản, đọc hiệu suất tìm kiếm và hỗ trợ đăng ký tài sản sau khi xác minh tự động. |
| [Google Site Verification API](https://console.cloud.google.com/apis/library/siteverification.googleapis.com) | Lấy giá trị TXT và xác minh quyền sở hữu bằng **Verify & connect** trong bảng quản trị. Có thể bỏ qua nếu đã xác minh hoặc hoàn tất xác minh trong Search Console. |

Với **External**, mở **Data Access → Add or remove scopes** để khai báo các phạm vi quyền ứng dụng dùng. **Scope** mô tả dữ liệu hoặc thao tác mà người dùng cho phép. Google Insights có thể hỏi cả hai quyền báo cáo ở lần kết nối đầu nếu chưa bật báo cáo nào. Luồng tự động xin thêm từng quyền khi cần xác minh hoặc đăng ký tài sản. [Quản lý phạm vi quyền OAuth](https://support.google.com/cloud/answer/15549135) · [Google Site Verification API](https://developers.google.com/site-verification/v1/getting_started)

| Scope | Mục đích |
| --- | --- |
| `openid`, `https://www.googleapis.com/auth/userinfo.email` | Nhận diện tài khoản Google và lấy email để hiển thị tài khoản đã kết nối. |
| `https://www.googleapis.com/auth/analytics.readonly` | Tìm tài sản GA4 và đọc báo cáo. |
| `https://www.googleapis.com/auth/webmasters.readonly` | Liệt kê tài sản Search Console và đọc báo cáo. |
| `https://www.googleapis.com/auth/siteverification.verify_only` | Xin mã xác minh và xác nhận quyền sở hữu khi dùng luồng tự động. |
| `https://www.googleapis.com/auth/webmasters` | Quyền đọc và ghi rộng hơn. Website chỉ yêu cầu quyền này nếu cần đăng ký tài sản mới trong luồng xác minh tự động. |

## 4. Lưu và cấp quyền từ bảng quản trị

1. Ở **Google Insights → Connection method**, chọn **Google account (OAuth)**. Mở **Google OAuth credentials** và dán Client ID, Client Secret của cùng Web application vào hai ô tương ứng. Bấm **Save all Google settings**. Để trống ô Client Secret khi muốn giữ secret đã lưu. Nếu thay thông tin xác thực, kết nối lại.
2. Bấm **Connect Google account**. Chọn tài khoản có quyền với tài sản cần dùng. Với Personal, dùng đúng tài khoản đã tạo ứng dụng. Kiểm tra và chấp thuận quyền cần dùng trên màn hình Google.
3. Khi quay về **Integrations**, nếu dịch vụ còn nút **Allow GA4 access** hoặc **Allow Search Console access**, bấm nút tương ứng để cấp quyền. Bấm **Refresh properties** trong dịch vụ cần dùng để tìm tài sản.

## 5. Thiết lập theo dõi và báo cáo GA4

1. Mở Google Analytics. Nếu đã có tài sản GA4 và luồng Web cho website, dùng lại. Nếu cần tạo mới, vào **Admin → Create → Property** và nhập tên, múi giờ báo cáo và đơn vị tiền tệ. Sau đó vào **Admin → Data collection and modification → Data streams → Add stream → Web**. Nhập URL website công khai và đặt tên luồng. Bạn cần quyền quản lý phù hợp để tạo tài sản và luồng. Để đọc báo cáo, nhờ quản trị viên cấp ít nhất **Viewer** tại **Admin → Property access management**. [Thiết lập GA4](https://support.google.com/analytics/answer/14183469) · [Quyền Analytics](https://support.google.com/analytics/answer/9305587)
2. Trong **Google Insights → Google Analytics 4**, bấm **Refresh properties** và chọn luồng của website. Nếu nhập tay, mở **Advanced Analytics settings** rồi dùng hai trường sau.

   | Trường | Dùng để làm gì | Lấy ở đâu |
   | --- | --- | --- |
   | **GA4 Property ID** | Mã số của tài sản chứa dữ liệu. Bảng quản trị dùng mã này để đọc báo cáo. | Google Analytics → **Admin → Property details**. [Tìm Property ID](https://developers.google.com/analytics/devguides/reporting/data/v1/property-id) |
   | **GA4 Measurement ID** | Mã dạng `G-…` của luồng Web. Thẻ Google gửi lượt truy cập vào luồng này. | **Admin → Data streams → luồng Web → Stream details**. [Tìm Measurement ID](https://support.google.com/analytics/answer/14183469) |

3. Bật **Enable reporting** để đọc dữ liệu trong **SEO Insights**. Bật **Enable website tracking** để website gắn thẻ Google nếu chưa có tích hợp khác gắn thẻ cho cùng luồng. Hai lựa chọn hoạt động độc lập. Bấm **Save all Google settings** rồi xác nhận nếu được hỏi.
4. Bấm **Test Analytics connection** để kiểm tra quyền đọc báo cáo. Để kiểm tra thẻ, truy cập trang công khai và mở **Reports → Realtime** trong Analytics. Kết nối thành công vẫn có thể trả về báo cáo trống nếu tài sản mới hoặc khoảng ngày chưa có dữ liệu.

## 6. Kết nối Search Console và xác minh DNS khi cần

### Dùng tài sản đã xác minh

1. Mở Search Console bằng tài khoản sẽ kết nối. Nếu không thấy tài sản, nhờ chủ sở hữu thêm tài khoản ở **Settings → Users and permissions** với quyền phù hợp để đọc dữ liệu. **Full user** có thể xem toàn bộ dữ liệu. [Quyền Search Console](https://support.google.com/webmasters/answer/7687615)
2. Trong **Google Insights → Google Search Console**, bấm **Refresh properties** và chọn đúng tài sản. Với **GSC Site URL** nhập tay, dùng `sc-domain:example.com` cho tài sản **Domain**, hoặc đúng tiền tố như `https://www.example.com/` cho tài sản **URL-prefix**.
3. Bấm **Test Search Console connection**, bật **Enable reporting** rồi lưu. Mở **SEO Insights → Refresh** để lấy dữ liệu mới. Nếu báo cáo trống, đối chiếu đúng tài sản và khoảng ngày trong **Search Console → Performance**.

### Chọn loại tài sản mới

Trong bộ chọn tài sản của Search Console, bấm **Add property**. Chọn **Domain** và nhập tên miền trần như `example.com` để bao phủ các giao thức và tên miền phụ, rồi xác minh qua DNS. Chọn **URL prefix** và nhập đầy đủ tiền tố như `https://www.example.com/` nếu chỉ cần theo dõi đúng phạm vi đó. URL prefix hỗ trợ thêm các phương thức như thẻ HTML. [Các loại tài sản Search Console](https://support.google.com/webmasters/answer/34592)

### Xác minh trong Search Console bằng TXT thủ công

1. Trong màn hình xác minh của Google, chọn DNS và sao chép toàn bộ giá trị bắt đầu bằng `google-site-verification=`. Nếu Google có tích hợp với nhà cung cấp DNS của bạn, có thể làm theo hướng dẫn cấp quyền của Google ngay tại đó.
2. Tại nhà cung cấp DNS đang phục vụ tên miền, tạo bản ghi **Type** = `TXT`. Nếu dùng Cloudflare, mở **DNS → Records → Add record**. **Name** là tên mà Google yêu cầu. Với miền gốc ở Cloudflare, thường nhập `@`. **Content** là toàn bộ chuỗi Google cấp. **TTL** là thời gian bộ phân giải DNS được phép lưu bản ghi, có thể để **Auto** ở Cloudflare. Với Cloudflare đã kết nối website, bạn cũng có thể dán giá trị tại **Advanced Search Console settings → Manual DNS TXT value**, rồi bấm **Preview manual TXT record → Confirm TXT record**.
3. Nếu dùng bảng quản trị để đăng TXT, kiểm tra tên bản ghi trong bản xem trước. Nếu Google yêu cầu tên khác, đăng trực tiếp tại nhà cung cấp DNS. Khi bản ghi xuất hiện trên DNS công khai, quay lại Google và bấm **Verify**. Giữ bản ghi TXT để Google có thể kiểm tra lại quyền sở hữu. Sau đó làm mới danh sách tài sản trong bảng quản trị. [Xác minh quyền sở hữu với Google](https://support.google.com/webmasters/answer/9008080) · [Thêm bản ghi Cloudflare](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/)

Với tài sản **URL prefix**, nếu dùng thẻ HTML của Google, nhập URL prefix và giá trị trong thuộc tính `content` của thẻ meta vào **HTML verification URL prefix** và **HTML verification token**. Bật **Publish HTML verification tag**, lưu, rồi bấm **Verify** trong Search Console. [Xác minh bằng thẻ HTML](https://support.google.com/webmasters/answer/9008080)

### Xác minh tự động từ dashboard qua Cloudflare

1. Chuẩn bị URL công khai, tài khoản Google đã kết nối và cấp quyền Search Console, hai API **Search Console** và **Site Verification**, cùng quyền quản lý DNS của vùng Cloudflare đang phục vụ tên miền. **Zone** là vùng DNS quản lý tên miền. **Nameserver** là máy chủ công khai trả lời truy vấn DNS cho vùng đó.
2. Trong Cloudflare, mở **My Profile → API Tokens**. Nếu dùng giao diện Settings mới, mở **User settings → API credentials → API tokens**. Chọn **Create token → Edit zone DNS** để có quyền **DNS Write** (cũng có thể hiện là **DNS Edit**) dùng để ghi TXT. Thêm **Zone Read** để bảng quản trị tra cứu vùng. Chỉ chọn vùng của tên miền cần xác minh. Xem lại quyền, bấm **Create token** và sao chép token khi Cloudflare hiển thị. **Zone ID** là mã của vùng, lấy ở trang **Overview** khi cần. [Mẫu token Cloudflare](https://developers.cloudflare.com/fundamentals/api/reference/template/) · [Danh sách quyền Cloudflare](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)
3. Trong **Admin → Integrations → Resend and Cloudflare**, nhập **Cloudflare API token** và bấm **Save configuration**. Có thể dùng token đã lưu hoặc token được cấu hình qua `CLOUDFLARE_API_TOKEN` trên máy chủ. Zone ID có thể bỏ trống nếu hệ thống tìm được vùng. Các trường Resend chỉ cần khi thiết lập email. [Tạo API token Cloudflare](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) · [Tìm Zone ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)
4. Trong **Google Search Console** của bảng quản trị, bấm **Verify & connect**. Nếu được hỏi, bấm **Allow ownership verification** và chọn tài khoản Google đã kết nối. Kiểm tra tên và nội dung TXT trong bản xem trước, rồi bấm **Confirm TXT record and verify**.
5. Nếu DNS đang cập nhật, bấm **Retry verification** sau khi TXT xuất hiện công khai. Nếu bảng quản trị cần đăng ký tài sản mới, bấm **Allow Search Console registration**. Khi thấy tài sản trong danh sách, làm mới, kiểm tra kết nối, bật báo cáo và lưu.

## 7. Đọc báo cáo bằng Service Account

1. Trong Google Cloud, mở **IAM & Admin → Service Accounts** và chọn hoặc tạo tài khoản dịch vụ. Bật **Analytics Data API** hoặc **Search Console API** trong cùng dự án. Nếu tổ chức cho phép khóa JSON và bạn có quyền tạo, vào **Keys → Add key → Create new key → JSON**. Tệp có `type: service_account`, `client_email` và `private_key`. Dùng tệp này tại các ô Service Account. [Quyền, chính sách và cách tạo khóa](https://docs.cloud.google.com/iam/docs/keys-create-delete)
2. Thêm `client_email` làm **Viewer** tại **GA4 → Admin → Property access management**. Với Search Console, nhờ chủ sở hữu tài sản đã xác minh thêm email tại **Settings → Users and permissions**.
3. Trong bảng quản trị, chọn **Connection method → Service Account**. Mở **Advanced Analytics settings** hoặc **Advanced Search Console settings**, dán vào **Service Account JSON or Base64** và nhập **GA4 Property ID** hoặc **GSC Site URL** tương ứng. Bấm **Save all Google settings** và chạy nút kiểm tra của từng dịch vụ.
4. Giữ khóa trong kho bí mật. Nếu private key đã xuất hiện trong chat, repo hoặc nơi chia sẻ, vô hiệu hóa khóa đó tại **Service Accounts → Keys** và thay khóa ở nơi còn sử dụng. [Quản lý khóa Service Account](https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys)

Bản triển khai cũ có thể đọc `GA4_PROPERTY_ID`, `GSC_SITE_URL` và thông tin thẻ từ cấu hình cũ nếu chưa có bản ghi tương ứng. Khi dùng Service Account, `GOOGLE_SERVICE_ACCOUNT_JSON` là khóa dự phòng nếu dịch vụ chưa có khóa riêng. **Remove Service Account credential** xóa khóa đã lưu và tắt dự phòng cho dịch vụ đó.

## Xử lý lỗi thường gặp

| Triệu chứng | Việc cần kiểm tra |
| --- | --- |
| Cần kiểm tra URL gốc hoặc chưa có URI chuyển hướng | Chỉnh `APP_BASE_URL` ở bước 1, khởi động lại máy chủ rồi mở lại bảng quản trị qua địa chỉ đó. |
| `redirect_uri_mismatch` | Mở Web application client khớp với Client ID đã lưu. Dán lại URI đầy đủ từ bảng quản trị vào **Authorized redirect URIs**. Google có thể cần thời gian để áp dụng thay đổi. |
| `client_user_mismatch` | Dùng đúng tài khoản Google đã tạo ứng dụng Personal. |
| `invalid_client` | Kiểm tra Client ID và Client Secret cùng thuộc một Web application và secret còn hiệu lực. Nếu mất secret đầy đủ, tạo secret mới. |
| `access_denied` hoặc `invalid_grant` | Kiểm tra **Test users**, chính sách Workspace và trạng thái xét duyệt nếu áp dụng. Với quyền hết hạn hoặc đã bị thu hồi, bấm **Reconnect Google account**. |
| API chưa bật hoặc chưa có quyền | Bật đúng API trong dự án chứa OAuth client hoặc Service Account. Kiểm tra quyền trực tiếp trên tài sản và cấp scope khi Google hỏi. |
| Không thấy GA4 Web stream hoặc tài sản Search Console | Kiểm tra URL công khai, tài khoản và quyền truy cập, sau đó bấm **Refresh properties**. So sánh ID và tiền tố trên Google nếu cần nhập tay. |
| Cloudflare không ghi được TXT hoặc Google chưa xác minh | Kiểm tra nameserver công khai, vùng DNS, phạm vi token và bản ghi TXT. Với luồng tự động, dùng **Retry verification** khi TXT đã xuất hiện. Với luồng thủ công, bấm **Verify** tại Search Console. |
| Hết hạn mức hoặc lỗi tạm thời | Thử lại sau. Nếu có dữ liệu lưu trước đó, SEO Insights có thể hiển thị dữ liệu này kèm trạng thái. |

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
