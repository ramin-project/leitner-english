-- Leitner English vocabulary schema.
-- Run once in the Supabase SQL editor, or with `supabase db push`.

create extension if not exists pgcrypto;

create table if not exists public.leitner_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  num_boxes integer not null default 5,
  box_intervals_days jsonb not null default '[1, 3, 7, 14, 30]'::jsonb,
  daily_review_limit integer not null default 30,
  new_words_per_day integer not null default 10,
  wrong_answer_action text not null default 'reset_to_box_1',
  updated_at timestamptz not null default now(),
  constraint leitner_settings_num_boxes_check check (num_boxes between 3 and 7),
  constraint leitner_settings_daily_limit_check check (daily_review_limit between 1 and 500),
  constraint leitner_settings_new_words_check check (new_words_per_day between 0 and 200),
  constraint leitner_settings_wrong_action_check check (
    wrong_answer_action in ('reset_to_box_1', 'step_back_one')
  )
);

create table if not exists public.words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  word text not null,
  phonetic text,
  part_of_speech text,
  persian_meaning text not null,
  english_examples jsonb not null,
  persian_mixed_examples jsonb not null,
  source_url text,
  source_context text,
  box_number integer not null default 1,
  next_review_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  review_count integer not null default 0,
  correct_count integer not null default 0,
  wrong_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint words_user_word_unique unique (user_id, word),
  constraint words_word_normalized_check check (
    word = lower(btrim(word))
    and char_length(word) > 0
    and word !~ '\s{2,}'
  ),
  constraint words_meaning_check check (char_length(btrim(persian_meaning)) > 0),
  constraint words_box_check check (box_number between 1 and 7),
  constraint words_counts_check check (
    review_count >= 0 and correct_count >= 0 and wrong_count >= 0
  ),
  constraint words_english_examples_check check (
    jsonb_typeof(english_examples) = 'array'
    and jsonb_array_length(english_examples) = 3
  ),
  constraint words_persian_mixed_examples_check check (
    jsonb_typeof(persian_mixed_examples) = 'array'
    and jsonb_array_length(persian_mixed_examples) = 3
  )
);

create table if not exists public.daily_paragraphs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  english_paragraph text not null,
  persian_translation text not null,
  used_words jsonb not null,
  created_at timestamptz not null default now(),
  constraint daily_paragraphs_user_date_unique unique (user_id, date),
  constraint daily_paragraphs_used_words_check check (jsonb_typeof(used_words) = 'array')
);

create index if not exists words_user_review_idx on public.words (user_id, next_review_at);
create index if not exists words_user_box_idx on public.words (user_id, box_number);
create index if not exists words_user_created_idx on public.words (user_id, created_at desc);
create index if not exists daily_paragraphs_user_date_idx on public.daily_paragraphs (user_id, date desc);

create or replace function public.validate_leitner_settings()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  rec record;
begin
  if jsonb_typeof(new.box_intervals_days) <> 'array' then
    raise exception 'box_intervals_days must be a JSON array';
  end if;
  if jsonb_array_length(new.box_intervals_days) <> new.num_boxes then
    raise exception 'box_intervals_days length (%) must equal num_boxes (%)',
      jsonb_array_length(new.box_intervals_days), new.num_boxes;
  end if;

  for rec in
    select value from jsonb_array_elements(new.box_intervals_days) as t(value)
  loop
    if jsonb_typeof(rec.value) <> 'number' or rec.value::text !~ '^[0-9]+$' then
      raise exception 'each interval must be a whole number of days';
    end if;
    if (rec.value::text)::int < 1 or (rec.value::text)::int > 365 then
      raise exception 'each interval must be between 1 and 365 days';
    end if;
  end loop;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists leitner_settings_validate on public.leitner_settings;
create trigger leitner_settings_validate
  before insert or update on public.leitner_settings
  for each row execute function public.validate_leitner_settings();

create or replace function public.clamp_word_boxes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.words
  set box_number = new.num_boxes
  where user_id = new.user_id
    and box_number > new.num_boxes;
  return new;
end;
$$;

drop trigger if exists leitner_settings_clamp_boxes on public.leitner_settings;
create trigger leitner_settings_clamp_boxes
  after insert or update of num_boxes on public.leitner_settings
  for each row execute function public.clamp_word_boxes();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.leitner_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.ensure_leitner_settings()
returns public.leitner_settings
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.leitner_settings;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.leitner_settings (user_id)
  values (auth.uid())
  on conflict (user_id) do nothing;

  select * into result
  from public.leitner_settings
  where user_id = auth.uid();

  return result;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.validate_leitner_settings() from public, anon, authenticated;
revoke all on function public.clamp_word_boxes() from public, anon, authenticated;
revoke all on function public.ensure_leitner_settings() from public, anon;
grant execute on function public.ensure_leitner_settings() to authenticated;

alter table public.leitner_settings enable row level security;
alter table public.words enable row level security;
alter table public.daily_paragraphs enable row level security;

drop policy if exists leitner_settings_select_own on public.leitner_settings;
drop policy if exists leitner_settings_insert_own on public.leitner_settings;
drop policy if exists leitner_settings_update_own on public.leitner_settings;
drop policy if exists leitner_settings_delete_own on public.leitner_settings;
create policy leitner_settings_select_own on public.leitner_settings
  for select using (auth.uid() = user_id);
create policy leitner_settings_insert_own on public.leitner_settings
  for insert with check (auth.uid() = user_id);
create policy leitner_settings_update_own on public.leitner_settings
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy leitner_settings_delete_own on public.leitner_settings
  for delete using (auth.uid() = user_id);

drop policy if exists words_select_own on public.words;
drop policy if exists words_insert_own on public.words;
drop policy if exists words_update_own on public.words;
drop policy if exists words_delete_own on public.words;
create policy words_select_own on public.words
  for select using (auth.uid() = user_id);
create policy words_insert_own on public.words
  for insert with check (auth.uid() = user_id);
create policy words_update_own on public.words
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy words_delete_own on public.words
  for delete using (auth.uid() = user_id);

drop policy if exists daily_paragraphs_select_own on public.daily_paragraphs;
drop policy if exists daily_paragraphs_insert_own on public.daily_paragraphs;
drop policy if exists daily_paragraphs_update_own on public.daily_paragraphs;
drop policy if exists daily_paragraphs_delete_own on public.daily_paragraphs;
create policy daily_paragraphs_select_own on public.daily_paragraphs
  for select using (auth.uid() = user_id);
create policy daily_paragraphs_insert_own on public.daily_paragraphs
  for insert with check (auth.uid() = user_id);
create policy daily_paragraphs_update_own on public.daily_paragraphs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy daily_paragraphs_delete_own on public.daily_paragraphs
  for delete using (auth.uid() = user_id);

revoke all on public.leitner_settings from anon;
revoke all on public.words from anon;
revoke all on public.daily_paragraphs from anon;
grant select, insert, update, delete on public.leitner_settings to authenticated;
grant select, insert, update, delete on public.words to authenticated;
grant select, insert, update, delete on public.daily_paragraphs to authenticated;
