-- 123bottles — SOLO LO NUEVO (fotos + comunidad). Pegar en Supabase → SQL Editor → New query → Run. Ejecutar UNA sola vez.
-- ───────────── Fotos de las botellas (privadas: solo las ve su dueño) ─────────────
alter table public.bottles add column photo_path text
  check (photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- Cada socio solo puede subir, ver y borrar fotos dentro de su propia carpeta (su id).
drop policy if exists "fotos: subir las mías" on storage.objects;
create policy "fotos: subir las mías" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "fotos: ver las mías" on storage.objects;
create policy "fotos: ver las mías" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "fotos: borrar las mías" on storage.objects;
create policy "fotos: borrar las mías" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ═════════════ Comunidad (estilo Vivino): nota media, reseñas, perfil de sabor y seguir a socios ═════════════
-- Cada botella del diario puede ir enlazada a una ficha de La Biblioteca (ref_id) y llevar su perfil de sabor.
alter table public.bottles add column ref_id text check (ref_id ~ '^[a-z0-9-]{1,60}$');
alter table public.bottles add column resena_publica boolean not null default false;
alter table public.bottles add column cuerpo smallint check (cuerpo between 1 and 5);
alter table public.bottles add column dulzor smallint check (dulzor between 1 and 5);
alter table public.bottles add column acidez smallint check (acidez between 1 and 5);
alter table public.bottles add column aromas text[] check (cardinality(aromas) <= 8 and aromas <@ array[
  'fruta roja','fruta negra','fruta blanca','cítricos','fruta tropical','frutos secos','flores','hierbas','especias',
  'madera','vainilla','tostado','café','chocolate','caramelo','miel','ahumado','turba','mineral','pan','lúpulo','malta']);
create index if not exists bottles_ref_idx on public.bottles (ref_id);

-- Lo que se ve en un perfil público: se añaden ref_id y la fecha en la que se apuntó (al final, para no romper la vista).
create or replace view public.diario_publico as
  select b.id, p.username, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public;

-- Nota de la comunidad por botella de La Biblioteca (solo cuentan los perfiles públicos).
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

-- Aromas que más citan los socios en cada botella.
create or replace view public.aromas_comunidad as
  select b.ref_id, a.aroma, count(*)::int as veces
  from public.bottles b join public.profiles p on p.id = b.user_id
  cross join lateral unnest(b.aromas) as a(aroma)
  where p.is_public and b.ref_id is not null
  group by b.ref_id, a.aroma;

-- Reseñas: solo los comentarios que el socio ha marcado como públicos.
create or replace view public.resenas as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.ref_id, b.name, b.kind,
         b.score, b.notes, b.drunk_on, b.aromas, b.created_at
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public and b.resena_publica and b.notes is not null;

revoke all on public.diario_publico, public.notas_comunidad, public.aromas_comunidad, public.resenas from anon, authenticated;
grant select on public.diario_publico, public.notas_comunidad, public.aromas_comunidad, public.resenas to anon, authenticated;

-- Seguir a socios
create table if not exists public.seguimientos (
  seguidor   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  seguido    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (seguidor, seguido),
  check (seguidor <> seguido)
);
alter table public.seguimientos enable row level security;
drop policy if exists "seguir: ver los míos" on public.seguimientos;
create policy "seguir: ver los míos" on public.seguimientos for select using (seguidor = auth.uid() or seguido = auth.uid());
drop policy if exists "seguir: seguir yo" on public.seguimientos;
create policy "seguir: seguir yo" on public.seguimientos for insert with check (seguidor = auth.uid());
drop policy if exists "seguir: dejar de seguir yo" on public.seguimientos;
create policy "seguir: dejar de seguir yo" on public.seguimientos for delete using (seguidor = auth.uid());
grant select, insert, delete on public.seguimientos to authenticated;

-- Cuántos le siguen y a cuántos sigue (perfiles públicos).
create or replace view public.seguidores_publico as
  select p.username,
         (select count(*) from public.seguimientos s where s.seguido = p.id)::int  as seguidores,
         (select count(*) from public.seguimientos s where s.seguidor = p.id)::int as siguiendo
  from public.profiles p where p.is_public;
revoke all on public.seguidores_publico from anon, authenticated;
grant select on public.seguidores_publico to anon, authenticated;

-- «¡Salud!»: el «me gusta» de 123bottles, sobre botellas de perfiles públicos.
create or replace function public.botella_publica(bid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bottles b join public.profiles p on p.id = b.user_id where b.id = bid and p.is_public);
$$;
create table if not exists public.brindis (
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  bottle_id  bigint not null references public.bottles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, bottle_id)
);
alter table public.brindis enable row level security;
drop policy if exists "brindis: los míos" on public.brindis;
create policy "brindis: los míos" on public.brindis for select using (user_id = auth.uid());
drop policy if exists "brindis: brindar yo" on public.brindis;
create policy "brindis: brindar yo" on public.brindis for insert with check (user_id = auth.uid() and public.botella_publica(bottle_id));
drop policy if exists "brindis: quitar el mío" on public.brindis;
create policy "brindis: quitar el mío" on public.brindis for delete using (user_id = auth.uid());
grant select, insert, delete on public.brindis to authenticated;

-- Mi muro: lo último que han apuntado los socios que sigo, con sus «¡Salud!».
create or replace view public.muro as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at,
         case when b.resena_publica then b.notes end as resena,
         (select count(*) from public.brindis x where x.bottle_id = b.id)::int as salud,
         exists (select 1 from public.brindis x where x.bottle_id = b.id and x.user_id = auth.uid()) as mio
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public
    and b.user_id in (select s.seguido from public.seguimientos s where s.seguidor = auth.uid());
revoke all on public.muro from anon, authenticated;
grant select on public.muro to authenticated;
