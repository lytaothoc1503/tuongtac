# Nhật Tinh Ngao — SMM Panel

Website Marketing & Seeding đa kênh + Backend Node.js (Express + SQLite) vận hành thực tế.

## Chạy nhanh (localhost)

```bash
cp .env.example .env
npm install
npm start
```

Mở http://localhost:3000

`JWT_SECRET` nên đặt ≥ 32 ký tự trong `.env`; nếu trống server tự tạo file riêng trong `var/` (không phục vụ qua HTTP).  
Admin (tuỳ chọn): đặt `SEED_ADMIN_USERNAME` + `SEED_ADMIN_PASSWORD` (≥ 12 ký tự) rồi `npm run seed` — mật khẩu không ghi trong repo.  
Static chỉ phục vụ `index.html` / `tang-like.html` / `js/` / `assets/` — không mở DB hay mã nguồn.

`SMM_MOCK_MODE=true` (mặc định trong `.env`) giả lập SMM API V2 để test đủ luồng mà không cần API Key nguồn sỉ.  
`ALLOW_DEMO_TOPUP` mặc định `false` và bị tắt khi `NODE_ENV=production`.

## Scripts

| Lệnh | Mô tả |
|------|--------|
| `npm start` | Chạy server production-like |
| `npm run dev` | Chạy với `--watch` |
| `npm run seed` | Xoá DB và seed lại dữ liệu mẫu |

## Cấu trúc Backend

```
server/
  index.js              # Express + static frontend + routes + cron
  db.js                 # SQLite schema + seed
  seed/services.js      # Catalog dịch vụ khớp UI
  middleware/auth.js    # JWT
  services/pricing.js   # Chiết khấu / thưởng mốc / từ khóa cấm
  services/smmProvider.js
  jobs/orderSyncCron.js # Đồng bộ trạng thái đơn mỗi 2 phút
  routes/
    auth.js account.js services.js orders.js
    payments.js resellerApiV2.js tickets.js
    affiliate.js admin.js
js/api-client.js        # Client JWT gọi REST API
```

## API chính

- `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me`
- `GET /api/services` · `POST /api/orders` · `POST /api/orders/:code/cancel` · `POST /api/orders/:code/refill`
- `GET /api/payments/vietqr-info` · `POST /api/payments/demo-topup` · `POST /api/webhooks/sepay`
- `POST /api/v2` (Reseller API V2: `services|add|status|balance|refill|cancel`)
- `GET/POST /api/tickets*` · `/api/affiliate*` · `/api/admin*` (cần `is_admin=1`)

## Cấu hình nguồn sỉ & SePay

Trong `.env`:

```env
SMM_MOCK_MODE=false
UPSTREAM_API_URL=https://your-provider.com/api/v2
UPSTREAM_API_KEY=your_upstream_key

BANK_ID=MB
BANK_ACCOUNT_NO=0123456789
BANK_ACCOUNT_NAME=NHAT TINH NGAO
SEPAY_WEBHOOK_SECRET=your_sepay_secret
ALLOW_DEMO_TOPUP=false
```

Webhook SePay: trỏ về `POST https://<domain>/api/webhooks/sepay`  
Header: `Authorization: Apikey <SEPAY_WEBHOOK_SECRET>`  
Nội dung CK cần có: `TUONGTAC <username>`

## Frontend

Giữ nguyên UI trong `index.html` (Sáng/Tối, cảm xúc, đặt nhiều link, responsive).  
Tầng dữ liệu dùng `js/api-client.js` (JWT). `localStorage` chỉ còn theme / currency / JWT.

## Files chính

- `index.html`, `tang-like.html`
- `js/api-client.js`, `js/supabase-auth.js` (tuỳ chọn)
- `assets/hero-bg.jpg`
- `server/*`, `package.json`, `.env.example`
