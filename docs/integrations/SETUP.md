# Thiết lập Google, Cloudflare và Resend

Đối chiếu tài liệu Google và Cloudflare ngày 11/12/2026. Các bước trên website nằm ở **Admin → Integrations → Google Insights**. Tên nút theo giao diện tiếng Anh. Các đường dẫn trong dịch vụ được đối chiếu với tài liệu chính thức. Nhãn có thể khác theo ngôn ngữ, quyền tài khoản và phiên bản giao diện.

## Chọn phần phù hợp với mục đích

| Bạn muốn | Chuẩn bị |
| --- | --- |
| Chỉ gắn thẻ GA4 để thu thập lượt truy cập mới | Một luồng Web GA4 và Measurement ID dạng `G-…`. Nhập ID và bật theo dõi ở bước 5. |
| Đọc báo cáo GA4 hoặc Search Console bằng tài khoản Google | Quyền quản trị website, quyền cấu hình Google Cloud, tài khoản Google có quyền đọc tài sản và OAuth client loại Web application. Làm bước 1–4 rồi chọn bước 5 hoặc 6. |
| Đọc báo cáo bằng Service Account | Tài khoản dịch vụ, khóa JSON được tổ chức cho phép và quyền đọc trên từng tài sản. Làm bước 7 rồi kiểm tra kết nối ở bước 5 hoặc 6. |
| Xác minh một tên miền mới trong Search Console | Quyền sửa DNS tại nơi đang quản lý DNS công khai. Dùng bước 6 để chọn xác minh trong Search Console, thêm bản ghi DNS thủ công hoặc qua Cloudflare. |

## 1. Chuẩn bị địa chỉ website và địa chỉ quản trị

1. Trên website, mở **Settings → SEO and Structured Data → Canonical Domain URL**. Nhập URL HTTPS công khai, ví dụ `https://www.example.com`, rồi lưu. Đây là địa chỉ website dùng cho SEO và để Google Insights tìm luồng Web GA4 và tài sản Search Console tương ứng.
2. Nếu thiết lập OAuth để đọc báo cáo, đặt `APP_BASE_URL` bằng địa chỉ gốc bạn thực sự dùng để mở bảng quản trị. Biến này gồm giao thức, tên miền và cổng nếu dùng localhost. Bỏ `/admin`, tham số sau `?` và phần sau `#`. Nếu quản trị và website công khai ở hai tên miền khác nhau, dùng tên miền quản trị cho `APP_BASE_URL`.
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

1. Ở **Google Reporting Credentials (Advanced) → Reporting credentials → Connection method**, chọn **Google account (OAuth)**. Mở **Google OAuth credentials** và dán Client ID, Client Secret của cùng Web application vào hai ô tương ứng. Bấm **Save reporting credentials**. Để trống ô Client Secret khi muốn giữ secret đã lưu. Nếu thay thông tin xác thực, kết nối lại.
2. Bấm **Connect Google account**. Chọn tài khoản có quyền với tài sản cần dùng. Với Personal, dùng đúng tài khoản đã tạo ứng dụng. Kiểm tra và chấp thuận quyền cần dùng trên màn hình Google.
3. Khi quay về **Integrations**, nếu dịch vụ còn nút **Allow GA4 access** hoặc **Allow Search Console access**, bấm nút tương ứng để cấp quyền. Bấm **Refresh properties** trong dịch vụ cần dùng để tìm tài sản.

## 5. Theo dõi lượt truy cập GA4 và bật báo cáo khi cần

1. Mở Google Analytics. Nếu mới dùng Analytics, chọn **Start Measuring** hoặc **Admin → Create → Account**. Tạo property trong **Admin → Create → Property**, chọn múi giờ báo cáo và đơn vị tiền tệ. Tạo luồng tại **Admin → Data collection and modification → Data streams → Add stream → Web** bằng URL công khai của website. [Thiết lập GA4](https://support.google.com/analytics/answer/9304153)
2. Mở luồng Web và sao chép **Measurement ID** dạng `G-…`. Trong **Enhanced measurement → Page views → Show advanced settings**, tắt **Page changes based on browser history events**. Website gửi một lượt xem cho mỗi lần chuyển trang nội bộ. Nếu cả Google và website cùng đếm lịch sử trình duyệt, GA4 có thể ghi nhận hai lượt xem. [Tìm Measurement ID](https://support.google.com/analytics/answer/12270356) · [Cách GA4 đếm lượt xem](https://developers.google.com/analytics/devguides/collection/ga4/views)
3. Trong **Admin → Integrations → Google Analytics 4**, nhập ID, bật **Enable website tracking**, chọn **Save tracking** rồi xác nhận. Website tự tải thẻ Google khi truy cập trang công khai. Gỡ thẻ trùng cho cùng luồng nếu trước đây đã gắn bằng cách khác.
4. Chọn **Check tracking tag** để kiểm tra script trong HTML công khai. Mở một trang công khai với quyền theo dõi được cho phép, chuyển sang trang thứ hai rồi kiểm tra **Reports → Realtime** trong đúng property. Với phiên gỡ lỗi, có thể kiểm tra từng sự kiện ở **DebugView**. [Realtime](https://support.google.com/analytics/answer/9271392) · [DebugView](https://support.google.com/analytics/answer/7201382)

Trình duyệt gửi Global Privacy Control hoặc Do Not Track sẽ bỏ qua GA4. Website gửi đường dẫn công khai để đếm lượt xem và bỏ tham số, phần sau dấu #, referrer và thông tin biểu mẫu. Nếu trình duyệt chặn thẻ hoặc người dùng từ chối theo dõi, có thể không thấy lượt truy cập trong Realtime.

| Giá trị | Ví dụ và nơi dùng |
| --- | --- |
| Measurement ID | `G-XXXXXXXXXX` lấy từ chi tiết luồng Web, dùng ở **Save tracking**. |
| Property ID | `123456789` lấy từ **Admin → Property details**, dùng ở **Analytics Reporting**. |
| Stream ID | Mã số của luồng tại **Data streams**, dùng để nhận diện luồng trong Google. |

Để đọc báo cáo, cấu hình thông tin xác thực dùng chung, cấp quyền **Viewer** trên property, nhập **GA4 Property ID** trong **Analytics Reporting**, bật và lưu báo cáo rồi bấm **Test Analytics connection**. Với OAuth, có thể cấp quyền và làm mới danh sách property. [Tìm Property ID](https://developers.google.com/analytics/devguides/reporting/data/v1/property-id) · [Quyền Analytics](https://support.google.com/analytics/answer/9305587)

## 6. Xác minh Search Console và bật báo cáo khi cần

1. Đăng nhập Search Console, mở danh sách property và chọn **Add property**. Chọn **Domain** với tên miền dạng `example.com` để bao phủ giao thức và tên miền phụ. Chọn **URL prefix** với tiền tố chính xác như `https://www.example.com/blog/` khi cần phạm vi nhỏ hơn. [Thêm property](https://support.google.com/webmasters/answer/34592)
2. Chọn đúng loại property ở **Admin → Integrations → Google Search Console**. Với Domain, sao chép loại, tên và giá trị bản ghi DNS mà Google cung cấp. Với URL Prefix, chọn **HTML tag** tại Google rồi sao chép toàn bộ thẻ hoặc giá trị `content`. Bạn cũng có thể chọn DNS cho URL Prefix nếu Google đưa ra phương thức này.
3. Lưu bằng **Save ownership verification**. Với DNS, nếu đã kết nối Cloudflare, chọn **Preview Cloudflare change**, kiểm tra bản ghi và chọn **Confirm DNS change**. Nếu tự quản lý DNS, mở **Add the DNS record manually** rồi sao chép từng trường vào nhà cung cấp DNS hiện tại. Với Cloudflare, vào **DNS → Records → Add record**. Chọn **DNS only** cho CNAME. Chỉ dùng `@` nếu Google chỉ định miền gốc của vùng. [Thêm bản ghi tại Cloudflare](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/)
4. Chờ DNS cập nhật hoặc mở URL Prefix ở cửa sổ ẩn danh. Chọn **Check verification record**, sau đó trở lại đúng property trong Search Console và bấm **Verify**. Trạng thái phát hiện bản ghi dựa trên DNS hoặc HTML công khai. Google trực tiếp xác nhận quyền sở hữu. [Xác minh quyền sở hữu](https://support.google.com/webmasters/answer/9008080)

Search Performance Reporting là tùy chọn. Sau khi cấp quyền tài sản cho tài khoản OAuth hoặc Service Account, mở **Search Performance Reporting** và dùng Site URL suy ra từ cấu hình xác minh. Có thể nhập **GSC Site URL override** để giữ hoặc chọn một property báo cáo khác. Dùng `sc-domain:example.com` cho Domain hoặc tiền tố đầy đủ cho URL Prefix. Bật báo cáo, lưu và thử **Test Search Console connection**. [Quyền Search Console](https://support.google.com/webmasters/answer/7687615) · [Search Console API](https://developers.google.com/webmaster-tools/v1/sites/get)

Luồng OAuth nâng cao **Verify & connect** vẫn có trong phần báo cáo. Luồng này dùng quyền và API bổ sung để Google xác minh TXT hoặc đăng ký property. Chỉ cần dùng khi muốn thực hiện các thao tác đó từ Admin.

## 7. Đọc báo cáo bằng Service Account

1. Trong Google Cloud, mở **IAM & Admin → Service Accounts**. Chọn hoặc tạo tài khoản, bật **Google Analytics Data API** và/hoặc **Google Search Console API** cho dự án. Khi chính sách tổ chức cho phép, chọn **Keys → Add key → Create new key → JSON**. [Tạo khóa JSON](https://docs.cloud.google.com/iam/docs/keys-create-delete)
2. Trong **Google Reporting Credentials (Advanced)**, chọn **Service Account**, tải tệp JSON hoặc dán nội dung JSON hay chuỗi Base64 vào ô khóa, rồi lưu một lần. Sao chép email đã được trích xuất.
3. Thêm email làm **Viewer** ở **GA4 → Admin → Property access management**. Trong Search Console, nhờ chủ sở hữu cấp quyền tại **Settings → Users and permissions**. Nhập property, lưu cấu hình báo cáo và kiểm tra từng kết nối.
4. Nếu các dịch vụ dùng hai danh tính khác nhau, giữ hoặc nhập khóa riêng trong phần báo cáo tương ứng. Khóa riêng được ưu tiên, sau đó đến khóa dùng chung, rồi tới `GOOGLE_SERVICE_ACCOUNT_JSON` nếu cấu hình còn cho phép dự phòng. [Quản lý khóa Service Account](https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys)

## 8. Kết nối Cloudflare dùng chung

1. Thêm tên miền vào Cloudflare nếu cần. Với thiết lập DNS toàn phần, cập nhật nameserver ở đơn vị đăng ký tên miền và chờ Cloudflare xác nhận vùng hoạt động. [Thiết lập Cloudflare DNS](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)
2. Trong phần API Tokens của hồ sơ, chọn **Create Token** rồi dùng mẫu **Edit zone DNS**. Cấp **Zone Read** và **DNS Edit** (DNS Write). Giới hạn **Zone Resources** vào các vùng Resend và Search Console thực sự dùng. [Tạo token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) · [Danh sách quyền](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)
3. Sao chép token, mở **Admin → Integrations → Cloudflare**, chọn **Save API token** rồi **Test Cloudflare connection**. Kiểm tra mặc định và danh sách vùng trong từng tích hợp. Khi có nhiều vùng, chọn vùng phù hợp với tên miền gửi, tên miền nhận hoặc tên bản ghi xác minh. Một token có thể dùng cho nhiều vùng.
4. Nếu không tìm thấy vùng, kiểm tra phạm vi token, **Zone Read** và trạng thái vùng. Nếu có thể xem trước nhưng chưa áp dụng được, kiểm tra **DNS Edit**. Kiểm tra kết nối chỉ đọc DNS. Việc áp dụng bản ghi đã xác nhận mới kiểm tra được quyền ghi.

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

### Resend

Tại **Resend**, nhập Resend API key có quyền Full access, tên miền gửi và địa chỉ gửi. Chỉ nhập tên miền nhận nếu cần nhận thư. Để theo dõi lượt mở, bật Open Tracking trong Resend và nhập địa chỉ HTTPS của website cho webhook.

Chọn **Validate** và **Preview DNS changes**. Nếu dùng Cloudflare, xác nhận bản xem trước. Nếu tự thêm DNS, dùng bảng sao chép từng trường, sau đó chọn **I added the records. Verify in Resend**. Kiểm tra xác minh trước khi bật Resend. Bước xem trước có thể chuẩn bị tên miền bên Resend. Webhook tùy chọn gửi sự kiện có chữ ký tới `/api/v1/webhooks/resend`. [Resend domains](https://resend.com/docs/api-reference/domains/create-domain) · [Resend webhooks](https://resend.com/docs/api-reference/webhooks/create-webhook)

### Tương thích và nhập cấu hình cũ

Cloudflare, Resend và Google tiếp tục dùng bộ sưu tập `RuntimeIntegration`. Không cần đổi bộ sưu tập hoặc dựng lại dữ liệu. Với một token Cloudflare cũ dùng chung, Admin sẽ tạo cấu hình tập trung khi mở Integrations. Nếu phát hiện các token khác nhau, cấu hình cũ tiếp tục phục vụ từng tích hợp trong khi quản trị viên chọn một nguồn hiện có hoặc lưu token bao phủ các vùng cần dùng. Kiểm tra thành công sẽ dọn các bản sao đã mã hóa trùng token đang dùng. Token khác biệt được giữ trong bản ghi cũ để có thể khôi phục. Cấu hình Cloudflare đã lưu có ưu tiên hơn biến môi trường và bản ghi cũ. Chế độ ngắt kết nối vẫn giữ các bản ghi DNS hiện có.

Tài sản báo cáo, quyền OAuth, khóa Service Account riêng và trạng thái tracking được giữ lại. Nếu chưa có bản ghi tương ứng, hệ thống vẫn đọc cấu hình và biến môi trường cũ. Các website GA4 đang hoạt động cần rà soát mục Enhanced measurement ở bước 5 để tránh đếm trùng lượt xem.

Với bản triển khai trước khi có Integrations, có thể xem trước rồi nhập các cấu hình cũ bằng công cụ sau trên MongoDB mục tiêu. Nếu bản cũ dùng `RESEND_API` để ký liên kết Insider, giữ cùng giá trị ký dưới `INSIDER_TOKEN_SECRET`.

```bash
npx tsx scripts/migrate-integrations.ts
npx tsx scripts/migrate-integrations.ts --apply
```

### Kiểm tra thực tế trước khi triển khai

Chỉ thực hiện thao tác ghi lên Google hoặc Cloudflare sau khi quản trị viên phê duyệt. Dùng môi trường thử nghiệm với tài khoản và DNS của bạn.

| Kịch bản | Kết quả cần kiểm tra |
| --- | --- |
| Website hiện có | Kết nối Gmail, tìm đúng thuộc tính và Measurement ID, dùng lại Search Console đã xác minh, đọc báo cáo thực tế và đối chiếu rằng DNS không đổi. |
| Website mới | Tạo GA4 và luồng web, bật theo dõi, chuẩn bị và duyệt TXT, đợi Google xác minh, đăng ký nếu cần và thử đọc báo cáo. |
| DNS thủ công | Dán token Google, duyệt TXT, bấm Verify ở Google và làm mới thuộc tính với quyền đọc. |
| Service Account cũ | Kiểm tra báo cáo hiện có, thẻ HTML, GA4 và bản ghi DNS sau khi nâng cấp. |
| Khôi phục | Kiểm tra làm mới access token, kết nối lại sau thu hồi, tiếp tục xác minh sau khi tải lại trang, từ chối trình chỉnh sửa, không tạo trùng TXT và vẫn mở được website khi Google gặp lỗi. |
