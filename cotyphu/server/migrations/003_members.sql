-- Thành viên app Đảo Mèo: app_id là mã tài khoản bên Supabase Auth. Khách chơi ở trang riêng thì để trống.
alter table users add column app_id uuid unique, add column avatar text;
