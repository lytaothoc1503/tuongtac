# Dự án Tương Tác Mạng Xã Hội (tuongtac)

Trang web dịch vụ Marketing & Seeding đa kênh mang thương hiệu **Nhật Tinh Ngao**.

## Tính năng mới
- Chế độ tối giản (nút thu gọn trên topbar, mặc định bật)
- Lưu / mở / xoá đơn nháp (`localStorage`)
- Đặt lại nhanh từ lịch sử đơn hàng
- **Đăng nhập / Đăng ký qua Supabase Auth** (project `webmoi`) + bảng `ntn_profiles` lưu số dư

## Supabase
- URL: `https://hkfprewiprdztmdcoxzz.supabase.co`
- Client: `js/supabase-auth.js` (anon key công khai)
- Bảng: `public.ntn_profiles` (RLS theo `auth.uid()`)
- Đăng nhập chỉ qua Supabase Auth (đã bỏ tài khoản demo offline)
- Role quản trị lấy từ `app_metadata.role = admin`

## Danh sách file
- `index.html`: Trang chủ, Các tính năng, Đặt đơn chọn cảm xúc (Thích, Yêu thích, Thương thương, Haha, Wow, Buồn, Phẫn nộ, Mix), Hồ sơ & Thống kê 9 loại tiền tệ, Quản lý đơn hàng & Lịch sử nạp tiền, Đăng nhập/Đăng ký lưu `localStorage` (mật khẩu chỉ lưu dạng hash).
- `tang-like.html`: Trang chi tiết dịch vụ Tăng Like Bài Viết Facebook.
- `assets/hero-bg.jpg`: Ảnh chính / nền hero.
- `README.md`: Hướng dẫn dự án.
- `.gitignore`: Cấu hình loại trừ file hệ thống cho Git.

## Cách đẩy lên GitHub (https://github.com/lytaothoc1503/tuongtac)
Mở Terminal ngay trong VS Code (phím tắt `Ctrl + ~`) và chạy lần lượt:

```bash
git init -b main
git add .
git commit -m "feat: upload tuongtac web source"
git remote add origin https://github.com/lytaothoc1503/tuongtac.git
git push -u origin main
```
