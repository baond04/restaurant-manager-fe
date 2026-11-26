// KHÔNG còn dùng: trang đăng nhập đã bỏ ô "Tài khoản demo" (B13 trong docs/plans/KE_HOACH_HOAN_THIEN_FE_BE.md). Mật khẩu demo nay là Nhahang@2026.
export const DEMO_PASSWORD = '123456'
export const DEMO_STAFF = import.meta.env.DEV ? [
  { email: 'thong.admin0@nhahang.vn', label: 'Admin Hệ Thống · Quản trị' },
  { email: 'quan.le1@nhahang.vn', label: 'Lê Minh Quân · Quản lý' },
  { email: 'linh.do3@nhahang.vn', label: 'Đỗ Khánh Linh · Nhân viên' },
] : []
export const DEMO_CUSTOMERS = import.meta.env.DEV ? [
  { email: 'anhnguyen0@gmail.com', label: 'Nguyễn Minh Anh' },
  { email: 'baotran1@gmail.com', label: 'Trần Quốc Bảo' },
  { email: 'trangle2@gmail.com', label: 'Lê Thu Trang' },
] : []
