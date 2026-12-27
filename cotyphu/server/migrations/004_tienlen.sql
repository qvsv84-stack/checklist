-- Phòng của nhiều game nằm chung bảng; cột này cho biết phòng thuộc game nào.
alter table rooms add column game text not null default 'cotyphu';

-- Hồ sơ Tiến Lên của mỗi người chơi: xu, thành tích, đồ đã mua và đang dùng.
create table tienlen_players (
  user_id uuid primary key references users (id) on delete cascade,
  coins integer not null check (coins >= 0),
  games integer not null default 0,
  wins integer not null default 0,
  gift_on date,
  owned text[] not null default '{}',
  look jsonb not null default '{}'
);
create index tienlen_players_rank_idx on tienlen_players (coins desc, user_id) where games > 0;

-- Ván đã tính xu. `paid` là số xu thật sự đổi tay, để ghi lại lần hai không thưởng hai lần.
create table tienlen_matches (
  id uuid primary key,
  record jsonb not null,
  paid jsonb not null,
  finished_at timestamptz not null default now()
);
