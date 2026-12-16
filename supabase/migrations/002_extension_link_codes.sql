-- One-time codes that connect the Chrome extension to a signed-in mobile user.
-- The plaintext code is never stored. Edge Functions use the service role;
-- anon and authenticated clients have no access.

create table if not exists public.extension_link_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint extension_link_codes_hash_unique unique (code_hash),
  constraint extension_link_codes_hash_check check (code_hash ~ '^[0-9a-f]{64}$')
);

create index if not exists extension_link_codes_user_idx
  on public.extension_link_codes (user_id, created_at desc);
create index if not exists extension_link_codes_expires_idx
  on public.extension_link_codes (expires_at);

create table if not exists public.extension_link_attempts (
  id bigint generated always as identity primary key,
  subject text not null,
  kind text not null,
  created_at timestamptz not null default now(),
  constraint extension_link_attempts_kind_check check (kind in ('redeem_fail', 'create')),
  constraint extension_link_attempts_subject_check check (char_length(subject) between 8 and 128)
);

create index if not exists extension_link_attempts_lookup_idx
  on public.extension_link_attempts (kind, subject, created_at desc);

alter table public.extension_link_codes enable row level security;
alter table public.extension_link_attempts enable row level security;

revoke all on public.extension_link_codes from public, anon, authenticated;
revoke all on public.extension_link_attempts from public, anon, authenticated;
grant all on public.extension_link_codes to service_role;
grant all on public.extension_link_attempts to service_role;
