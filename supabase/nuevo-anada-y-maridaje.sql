-- 123bottles — NUEVO: añada y «con qué la maridaste» de cada botella.
-- Pégalo entero en Supabase → SQL Editor (icono >_) y pulsa «Run». Se puede ejecutar más de una vez sin problema.
alter table public.bottles add column if not exists anada smallint check (anada between 1900 and 2100);
alter table public.bottles add column if not exists maridaje text check (char_length(maridaje) <= 200 and maridaje ~ '^[a-záéíóúñ ]+(,[a-záéíóúñ ]+){0,5}$');

create or replace view public.diario_publico as
  select b.id, p.username, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at, b.anada
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public;

create or replace view public.resenas as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.ref_id, b.name, b.kind,
         b.score, b.notes, b.drunk_on, b.aromas, b.created_at, b.anada, b.maridaje
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public and b.resena_publica and b.notes is not null;

create or replace view public.muro as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at,
         case when b.resena_publica then b.notes end as resena,
         (select count(*) from public.brindis x where x.bottle_id = b.id)::int as salud,
         exists (select 1 from public.brindis x where x.bottle_id = b.id and x.user_id = auth.uid()) as mio,
         b.anada, b.maridaje
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public
    and b.user_id in (select s.seguido from public.seguimientos s where s.seguidor = auth.uid());

-- Con qué maridan los socios cada botella de La Biblioteca (solo perfiles públicos).
create or replace view public.maridajes_comunidad as
  select t.ref_id, t.plato, count(*)::int as veces
  from (select b.ref_id, regexp_split_to_table(b.maridaje, ',') as plato
        from public.bottles b join public.profiles p on p.id = b.user_id
        where p.is_public and b.ref_id is not null and b.maridaje is not null) t
  group by t.ref_id, t.plato;
revoke all on public.maridajes_comunidad from anon, authenticated;
grant select on public.maridajes_comunidad to anon, authenticated;
