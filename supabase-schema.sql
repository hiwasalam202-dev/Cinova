-- CINOVA database schema. Run this whole file in Supabase SQL Editor.
-- Movie catalogue rows are managed by you in the Supabase dashboard/server, never by public users.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.movies (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  year integer check (year is null or year between 1888 and 2200),
  runtime_minutes integer check (runtime_minutes is null or runtime_minutes > 0),
  genre text not null default 'Drama',
  rating numeric(3,1) check (rating is null or rating between 0 and 10),
  director text,
  poster_url text,
  video_url text,
  tagline text,
  featured boolean not null default false,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.watchlist (
  user_id uuid not null references auth.users(id) on delete cascade,
  movie_id uuid not null references public.movies(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, movie_id)
);

create index if not exists movies_published_featured_idx on public.movies (published, featured desc, created_at desc);
create index if not exists movies_genre_idx on public.movies (genre);
create index if not exists watchlist_user_idx on public.watchlist (user_id, created_at desc);

-- Create a profile automatically for every new account.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.movies enable row level security;
alter table public.watchlist enable row level security;

-- Profiles: a user can view and edit only their own profile.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Published catalogue is readable by everyone. No client-side insert/update/delete policies:
-- manage catalogue entries using the Supabase dashboard or a trusted server with service-role access.
drop policy if exists "Anyone can view published movies" on public.movies;
create policy "Anyone can view published movies" on public.movies for select to anon, authenticated using (published = true);

-- A signed-in user can manage only their own watchlist rows.
drop policy if exists "Users can view own watchlist" on public.watchlist;
create policy "Users can view own watchlist" on public.watchlist for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can add to own watchlist" on public.watchlist;
create policy "Users can add to own watchlist" on public.watchlist for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can remove from own watchlist" on public.watchlist;
create policy "Users can remove from own watchlist" on public.watchlist for delete to authenticated using (auth.uid() = user_id);

grant usage on schema public to anon, authenticated;
grant select on public.movies to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.watchlist to authenticated;

-- Optional sample catalogue row. It is a placeholder entry, not an actual licensed film stream.
insert into public.movies (title, description, year, runtime_minutes, genre, rating, director, tagline, featured, published)
values ('CINOVA Sample Feature', 'A sample catalogue entry. Replace this with a film you own, have licensed, or can legally distribute.', 2025, 90, 'Drama', 8.0, 'Your name', 'YOUR NEXT STORY STARTS HERE', true, true)
on conflict do nothing;
