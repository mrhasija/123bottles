-- 123bottles — ETIQUETAR SOCIOS en «Con quién». Pegar en Supabase → SQL Editor → New query → Run.
-- Se puede ejecutar más de una vez sin romper nada.
-- Cuando un socio etiqueta a otro, a este le llega una invitación para puntuar la misma botella en su diario.
create table if not exists public.invitaciones (
  id         bigint generated always as identity primary key,
  de         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  para       uuid not null references public.profiles(id) on delete cascade,
  bottle_id  bigint references public.bottles(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  kind       text not null default 'otro'
             check (kind in ('vino tinto','vino blanco','rosado','espumoso','whisky','ron','ginebra','cerveza','otro')),
  ref_id     text check (ref_id ~ '^[a-z0-9-]{1,60}$'),
  drunk_on   date not null default current_date,
  created_at timestamptz not null default now(),
  check (de <> para),
  unique (bottle_id, para)
);
alter table public.invitaciones enable row level security;
drop policy if exists "invitaciones: las mías" on public.invitaciones;
create policy "invitaciones: las mías" on public.invitaciones for select using (para = auth.uid() or de = auth.uid());
drop policy if exists "invitaciones: enviar yo" on public.invitaciones;
create policy "invitaciones: enviar yo" on public.invitaciones for insert with check (de = auth.uid());
drop policy if exists "invitaciones: borrar" on public.invitaciones;
create policy "invitaciones: borrar" on public.invitaciones for delete using (para = auth.uid() or de = auth.uid());
grant select, insert, delete on public.invitaciones to authenticated;

-- Las que me han llegado, con el usuario que me ha etiquetado.
create or replace view public.invitaciones_mias as
  select i.id, i.name, i.kind, i.ref_id, i.drunk_on, i.created_at,
         p.username as de_usuario, nullif(p.display_name, '') as de_nombre
  from public.invitaciones i join public.profiles p on p.id = i.de
  where i.para = auth.uid();
revoke all on public.invitaciones_mias from anon, authenticated;
grant select on public.invitaciones_mias to authenticated;
