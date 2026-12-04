-- 123bottles — NUEVO: notas de 0,5 en 0,5, precio (solo lo ve el socio) y, si aún no estaban, la añada y «con qué la maridaste».
-- Pégalo entero en Supabase → SQL Editor (icono >_) y pulsa «Run». Se puede ejecutar más de una vez.
alter table public.bottles add column if not exists anada smallint check (anada between 1900 and 2100);
alter table public.bottles add column if not exists precio numeric(8,2) check (precio >= 0 and precio < 100000);  -- solo lo ve el socio
alter table public.bottles add column if not exists maridaje text check (char_length(maridaje) <= 200 and maridaje ~ '^[a-záéíóúñ ]+(,[a-záéíóúñ ]+){0,5}$');

-- Las vistas que usan la nota se quitan un momento para poder cambiar el tipo de la columna.
drop view if exists public.diario_publico, public.ranking, public.notas_comunidad, public.resenas, public.muro;

alter table public.bottles drop constraint if exists bottles_score_check;
alter table public.bottles alter column score type numeric(3,1) using score::numeric(3,1);
alter table public.bottles add constraint bottles_score_check check (score between 0.5 and 10 and score * 2 = trunc(score * 2));

create or replace view public.diario_publico as
  select b.id, p.username, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at, b.anada
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public;

create or replace view public.ranking as
  select p.username,
         nullif(p.display_name, '') as display_name,
         count(b.id)::int                     as botellas,
         round(avg(b.score)::numeric, 1)      as nota_media,
         rank() over (order by count(b.id) desc) as puesto,
         p.member_no
  from public.profiles p
  left join public.bottles b on b.user_id = p.id
  where p.is_public
  group by p.id
  order by botellas desc, p.created_at asc;

create or replace view public.notas_comunidad as
  select b.ref_id,
         round(avg(b.score)::numeric, 1)  as media,
         count(*)::int                    as votos,
         round(avg(b.cuerpo)::numeric, 1) as cuerpo,
         round(avg(b.dulzor)::numeric, 1) as dulzor,
         round(avg(b.acidez)::numeric, 1) as acidez
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public and b.ref_id is not null
  group by b.ref_id;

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

revoke all on public.diario_publico, public.ranking, public.notas_comunidad, public.resenas from anon, authenticated;
grant select on public.diario_publico, public.ranking, public.notas_comunidad, public.resenas to anon, authenticated;
revoke all on public.muro from anon, authenticated;
grant select on public.muro to authenticated;

create or replace view public.maridajes_comunidad as
  select t.ref_id, t.plato, count(*)::int as veces
  from (select b.ref_id, regexp_split_to_table(b.maridaje, ',') as plato
        from public.bottles b join public.profiles p on p.id = b.user_id
        where p.is_public and b.ref_id is not null and b.maridaje is not null) t
  group by t.ref_id, t.plato;
revoke all on public.maridajes_comunidad from anon, authenticated;
grant select on public.maridajes_comunidad to anon, authenticated;
