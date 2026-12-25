-- Bảng đồng bộ cho app Kenyawashed second brain.
-- Cách dùng: mở Supabase > SQL Editor > dán toàn bộ file này > Run.
-- Mỗi người chỉ đọc và sửa được dòng của chính mình (RLS), nên anon key để trong app vẫn an toàn.

create table if not exists public.brain_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  kind       text        not null check (kind in ('branch', 'group', 'node', 'news')),
  data       jsonb       not null,
  updated_at bigint      not null,              -- lúc sửa trên máy (mili giây), bản mới hơn thắng
  deleted    boolean     not null default false,
  synced_at  timestamptz not null default now(), -- lúc máy chủ nhận, app kéo về theo cột này
  primary key (user_id, id)
);

create index if not exists brain_items_user_synced on public.brain_items (user_id, synced_at);

-- Mỗi lần thêm hoặc sửa thì cập nhật synced_at theo giờ máy chủ.
create or replace function public.brain_items_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.synced_at := now();
  return new;
end;
$$;

drop trigger if exists brain_items_touch on public.brain_items;
create trigger brain_items_touch before insert or update on public.brain_items
  for each row execute function public.brain_items_touch();

alter table public.brain_items enable row level security;

drop policy if exists "doc dong cua minh" on public.brain_items;
create policy "doc dong cua minh" on public.brain_items
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "them dong cua minh" on public.brain_items;
create policy "them dong cua minh" on public.brain_items
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "sua dong cua minh" on public.brain_items;
create policy "sua dong cua minh" on public.brain_items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
