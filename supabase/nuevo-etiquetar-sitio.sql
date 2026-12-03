-- 123bottles — ETIQUETAR: compartir el sitio (opcional). Pegar en Supabase → SQL Editor → New query → Run.
-- Se puede ejecutar más de una vez sin romper nada. Las notas (puntuación y comentario) nunca se comparten.
alter table public.invitaciones add column if not exists place text check (char_length(place) <= 120);

create or replace view public.invitaciones_mias as
  select i.id, i.name, i.kind, i.ref_id, i.drunk_on, i.created_at,
         p.username as de_usuario, nullif(p.display_name, '') as de_nombre,
         i.place
  from public.invitaciones i join public.profiles p on p.id = i.de
  where i.para = auth.uid();
revoke all on public.invitaciones_mias from anon, authenticated;
grant select on public.invitaciones_mias to authenticated;
