-- OAuth initiation nonces are stored only as hashes and consumed atomically
-- by callback. Expired rows are pruned on new OAuth initiations.
create table if not exists public.oauth_states (
  id         uuid primary key default gen_random_uuid(),
  provider   text not null check (provider in ('google', 'github')),
  nonce_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint oauth_states_provider_nonce_hash_key unique (provider, nonce_hash)
);

create index if not exists oauth_states_expires_at_idx
  on public.oauth_states (expires_at);
