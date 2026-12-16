-- Atualizações pelo ar (expo-updates): arquivos públicos de leitura, gravação só pela função
insert into storage.buckets (id, name, public) values ('updates', 'updates', true)
on conflict (id) do nothing;

-- Hash (SHA-256) dos tokens autorizados a publicar atualizações. RLS sem políticas: só a service role lê.
create table if not exists public.ota_publish_tokens (
  token_hash text primary key,
  label text not null,
  created_at timestamptz not null default now()
);
alter table public.ota_publish_tokens enable row level security;
revoke all on public.ota_publish_tokens from anon, authenticated;
