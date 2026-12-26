create table users (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 20),
  mmr integer not null default 1000,
  games integer not null default 0,
  wins integer not null default 0,
  created_at timestamptz not null default now()
);
create index users_rank_idx on users (mmr desc, id) where games > 0;

-- Ảnh chụp phòng đang mở, để ván đấu sống sót khi server khởi động lại.
create table rooms (
  code text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table matches (
  id uuid primary key,
  ranked boolean not null,
  record jsonb not null,
  finished_at timestamptz not null default now()
);
create table match_players (
  match_id uuid not null references matches (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  place smallint not null,
  mmr_delta integer not null default 0,
  primary key (match_id, user_id)
);
create index match_players_user_idx on match_players (user_id);
