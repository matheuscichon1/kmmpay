-- Backup cifrado de ponta a ponta: o servidor guarda só dados ilegíveis.
-- 1 arquivo por usuário (sobrescrito a cada backup) no bucket privado "backups/<uid>/backup.bin".
insert into storage.buckets (id, name, public, file_size_limit)
values ('backups', 'backups', false, 5242880)
on conflict (id) do nothing;

create policy "backup: dono lê" on storage.objects for select to authenticated
  using (bucket_id = 'backups' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "backup: dono grava" on storage.objects for insert to authenticated
  with check (bucket_id = 'backups' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "backup: dono atualiza" on storage.objects for update to authenticated
  using (bucket_id = 'backups' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "backup: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'backups' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Chave de dados do usuário embrulhada (cifrada) pela senha e pelo código de recuperação.
create table public.key_backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  wrapped_pw text not null check (length(wrapped_pw) < 1000),
  wrapped_rc text not null check (length(wrapped_rc) < 1000),
  updated_at timestamptz not null default now()
);
alter table public.key_backups enable row level security;
revoke all on public.key_backups from anon;
grant select, insert, update, delete on public.key_backups to authenticated;
create policy "chave: só o dono" on public.key_backups for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
