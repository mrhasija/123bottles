-- 123bottles — base de datos de usuarios, diario y ranking (Supabase / Postgres)
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo este archivo → Run.
-- Se puede ejecutar más de una vez sin romper nada.

-- ───────────── Perfiles (uno por usuario) ─────────────
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) <= 60),
  bio          text check (char_length(bio) <= 280),
  is_public    boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Número de socio: fijo, por orden de registro (1, 2, 3…). Nadie puede cambiarlo desde la web.
create sequence if not exists public.socio_seq;
alter table public.profiles add column if not exists member_no bigint unique;
update public.profiles p set member_no = o.n
  from (select id, (select coalesce(max(member_no), 0) from public.profiles)
                   + row_number() over (order by created_at) as n
        from public.profiles where member_no is null) o
  where p.id = o.id;
select setval('public.socio_seq', greatest((select coalesce(max(member_no), 0) from public.profiles), 1),
              (select count(*) > 0 from public.profiles where member_no is not null));
alter table public.profiles alter column member_no set default nextval('public.socio_seq');
alter table public.profiles alter column member_no set not null;

alter table public.profiles enable row level security;

drop policy if exists "perfil: ver públicos o el mío" on public.profiles;
create policy "perfil: ver públicos o el mío" on public.profiles
  for select using (is_public or id = auth.uid());

drop policy if exists "perfil: editar el mío" on public.profiles;
create policy "perfil: editar el mío" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- El perfil se crea solo al registrarse (con el nombre de usuario elegido, si está libre).
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  wanted text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  final  text;
begin
  if wanted ~ '^[a-z0-9_]{3,20}$' and not exists (select 1 from public.profiles where username = wanted) then
    final := wanted;
  else
    final := 'user_' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, final, left(coalesce(new.raw_user_meta_data->>'display_name', ''), 60));
  return new;
end $$;

drop trigger if exists al_registrarse on auth.users;
create trigger al_registrarse after insert on auth.users
  for each row execute function public.crear_perfil();

-- ¿Está libre un nombre de usuario? (para avisar en el registro)
create or replace function public.usuario_libre(nombre text)
returns boolean language sql stable security definer set search_path = public as $$
  select lower(nombre) ~ '^[a-z0-9_]{3,20}$'
     and not exists (select 1 from public.profiles where username = lower(nombre));
$$;
grant execute on function public.usuario_libre(text) to anon, authenticated;

-- ───────────── Diario de botellas ─────────────
create table if not exists public.bottles (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  kind       text not null default 'otro'
             check (kind in ('vino tinto','vino blanco','rosado','espumoso','whisky','ron','ginebra','cerveza','otro')),
  score      numeric(3,1) not null check (score between 0.5 and 10 and score * 2 = trunc(score * 2)),  -- de 0,5 en 0,5
  drunk_on   date not null default current_date,
  with_whom  text check (char_length(with_whom) <= 120),
  place      text check (char_length(place) <= 120),
  notes      text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists bottles_user_idx on public.bottles (user_id, drunk_on desc);

alter table public.bottles enable row level security;

-- Cada usuario solo ve y toca SUS botellas. Con quién, dónde y comentarios nunca son públicos.
drop policy if exists "diario: solo el mío" on public.bottles;
create policy "diario: solo el mío" on public.bottles
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────── Lo que se ve en un perfil público ─────────────
-- Solo nombre de la botella, tipo, nota y fecha; y solo si el perfil es público.
create or replace view public.diario_publico as
  select b.id, p.username, b.name, b.kind, b.score, b.drunk_on
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public;

-- ───────────── Ranking de la comunidad ─────────────
-- Puesto según el número de botellas puntuadas (empate: quien llegó antes).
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

revoke all on public.diario_publico, public.ranking from anon, authenticated;
grant select on public.diario_publico, public.ranking to anon, authenticated;

-- ───────────── Permisos de acceso desde la web ─────────────
-- Los proyectos nuevos de Supabase no los dan solos. Las reglas de arriba (RLS) siguen
-- decidiendo QUÉ filas ve cada uno: aquí solo se abre la puerta a la tabla.
grant select on public.profiles to anon, authenticated;
grant update (display_name, username, bio, is_public) on public.profiles to authenticated;
grant select, insert, update, delete on public.bottles to authenticated;

-- ───────────── «Mi bar» (la «Mi lista» de cada socio; la tabla conserva el nombre por_descorchar) ─────────────
-- Botellas de La Carta (web/referencias.json) que el socio quiere probar. ref_id = el «id» de esa ficha.
create table if not exists public.por_descorchar (
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  ref_id     text not null check (ref_id ~ '^[a-z0-9-]{1,60}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, ref_id)
);

alter table public.por_descorchar enable row level security;

drop policy if exists "por descorchar: solo la mía" on public.por_descorchar;
create policy "por descorchar: solo la mía" on public.por_descorchar
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Lo que se ve en un perfil público: qué botellas tiene en su lista.
create or replace view public.por_descorchar_publico as
  select p.username, d.ref_id, d.created_at
  from public.por_descorchar d join public.profiles p on p.id = d.user_id
  where p.is_public;

revoke all on public.por_descorchar_publico from anon, authenticated;
grant select on public.por_descorchar_publico to anon, authenticated;
grant select, insert, delete on public.por_descorchar to authenticated;

-- ───────────── Fotos de las botellas (privadas: solo las ve su dueño) ─────────────
alter table public.bottles add column if not exists photo_path text
  check (photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, '{image/jpeg}')
on conflict (id) do nothing;

-- Cada socio solo puede subir, ver y borrar fotos dentro de su propia carpeta (su id).
drop policy if exists "fotos: subir las mías" on storage.objects;
create policy "fotos: subir las mías" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and split_part(name, '/', 1) = auth.uid()::text);

drop policy if exists "fotos: ver las mías" on storage.objects;
create policy "fotos: ver las mías" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and split_part(name, '/', 1) = auth.uid()::text);

drop policy if exists "fotos: borrar las mías" on storage.objects;
create policy "fotos: borrar las mías" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and split_part(name, '/', 1) = auth.uid()::text);

-- ═════════════ Comunidad (estilo Vivino): nota media, reseñas, perfil de sabor y seguir a socios ═════════════
-- Cada botella del diario puede ir enlazada a una ficha de La Biblioteca (ref_id) y llevar su perfil de sabor.
alter table public.bottles add column if not exists ref_id text check (ref_id ~ '^[a-z0-9-]{1,60}$');
alter table public.bottles add column if not exists resena_publica boolean not null default false;
alter table public.bottles add column if not exists cuerpo smallint check (cuerpo between 1 and 5);
alter table public.bottles add column if not exists dulzor smallint check (dulzor between 1 and 5);
alter table public.bottles add column if not exists acidez smallint check (acidez between 1 and 5);
alter table public.bottles add column if not exists precio numeric(8,2) check (precio >= 0 and precio < 100000);  -- solo lo ve el socio (no sale en ninguna vista pública)
alter table public.bottles add column if not exists anada smallint check (anada between 1900 and 2100);
alter table public.bottles add column if not exists maridaje text check (char_length(maridaje) <= 200 and maridaje ~ '^[a-záéíóúñ ]+(,[a-záéíóúñ ]+){0,5}$');
alter table public.bottles add column if not exists aromas text check (char_length(aromas) <= 200 and aromas ~ '^[a-záéíóúñ ]+(,[a-záéíóúñ ]+){0,7}$');
create index if not exists bottles_ref_idx on public.bottles (ref_id);

-- Lo que se ve en un perfil público: se añaden ref_id y la fecha en la que se apuntó (al final, para no romper la vista).
create or replace view public.diario_publico as
  select b.id, p.username, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at, b.anada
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
  select t.ref_id, t.aroma, count(*)::int as veces
  from (select b.ref_id, regexp_split_to_table(b.aromas, ',') as aroma
        from public.bottles b join public.profiles p on p.id = b.user_id
        where p.is_public and b.ref_id is not null and b.aromas is not null) t
  group by t.ref_id, t.aroma;

-- Reseñas: solo los comentarios que el socio ha marcado como públicos.
create or replace view public.resenas as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.ref_id, b.name, b.kind,
         b.score, b.notes, b.drunk_on, b.aromas, b.created_at, b.anada, b.maridaje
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

-- «¡Salud!»: el «me gusta» de 123bottles (solo se ven en «Tus amigos», que solo muestra perfiles públicos).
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
create policy "brindis: brindar yo" on public.brindis for insert with check (user_id = auth.uid());
drop policy if exists "brindis: quitar el mío" on public.brindis;
create policy "brindis: quitar el mío" on public.brindis for delete using (user_id = auth.uid());
grant select, insert, delete on public.brindis to authenticated;

-- Mi muro: lo último que han apuntado los socios que sigo, con sus «¡Salud!».
create or replace view public.muro as
  select b.id, p.username, nullif(p.display_name, '') as display_name, b.name, b.kind, b.score, b.drunk_on, b.ref_id, b.created_at,
         case when b.resena_publica then b.notes end as resena,
         (select count(*) from public.brindis x where x.bottle_id = b.id)::int as salud,
         exists (select 1 from public.brindis x where x.bottle_id = b.id and x.user_id = auth.uid()) as mio,
         b.anada, b.maridaje
  from public.bottles b join public.profiles p on p.id = b.user_id
  where p.is_public
    and b.user_id in (select s.seguido from public.seguimientos s where s.seguidor = auth.uid());
revoke all on public.muro from anon, authenticated;
grant select on public.muro to authenticated;

-- ═════════════ Etiquetar socios en «Con quién» ═════════════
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
-- El sitio solo se comparte si quien etiqueta marca la casilla. La nota y el comentario nunca.
alter table public.invitaciones add column if not exists place text check (char_length(place) <= 120);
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
         p.username as de_usuario, nullif(p.display_name, '') as de_nombre,
         i.place
  from public.invitaciones i join public.profiles p on p.id = i.de
  where i.para = auth.uid();
revoke all on public.invitaciones_mias from anon, authenticated;
grant select on public.invitaciones_mias to authenticated;

-- Con qué maridan los socios cada botella de La Biblioteca (solo perfiles públicos).
create or replace view public.maridajes_comunidad as
  select t.ref_id, t.plato, count(*)::int as veces
  from (select b.ref_id, regexp_split_to_table(b.maridaje, ',') as plato
        from public.bottles b join public.profiles p on p.id = b.user_id
        where p.is_public and b.ref_id is not null and b.maridaje is not null) t
  group by t.ref_id, t.plato;
revoke all on public.maridajes_comunidad from anon, authenticated;
grant select on public.maridajes_comunidad to anon, authenticated;

-- Notas de 0,5 en 0,5 en bases de datos creadas antes: ver supabase/nuevo-medios-puntos.sql.
