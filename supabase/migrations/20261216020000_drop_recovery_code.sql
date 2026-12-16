-- Backup protegido só pela senha: o código de recuperação deixou de existir.
alter table public.key_backups alter column wrapped_rc drop not null;
update public.key_backups set wrapped_rc = null;
