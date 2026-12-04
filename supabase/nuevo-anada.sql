-- 123bottles — NUEVO: la añada de cada botella.
-- Pégalo entero en Supabase → SQL Editor (icono >_) y pulsa «Run».
alter table public.bottles add column if not exists anada smallint check (anada between 1900 and 2100);

create or replace view public.diario_publico as
  select b.id, p.username, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at, b.anada
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public;

create or replace view public.resenas as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.ref_id, b.name, b.kind,
         b.score, b.notes, b.drunk_on, b.aromas, b.created_at, b.anada
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public and b.resena_publica and b.notes is not null;

create or replace view public.muro as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at,
         case when b.resena_publica then b.notes end as resena,
         (select count(*) from public.brindis x where x.bottle_id = b.id)::int as salud,
         exists (select 1 from public.brindis x where x.bottle_id = b.id and x.user_id = auth.uid()) as mio,
         b.anada
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public
    and b.user_id in (select s.seguido from public.seguimientos s where s.seguidor = auth.uid());
