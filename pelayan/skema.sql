-- Tempahan Baju: jadual dan fungsi. Semua tertutup kepada orang luar (RLS hidup, tiada polisi).
-- Hanya Edge Function "panggil" (service_role) boleh baca atau tulis.

create table public.tb_tetapan (
  kunci text primary key,
  nilai jsonb not null,
  versi int not null default 1
);
create table public.tb_pusingan (
  id bigint generated always as identity primary key,
  nama text not null unique,
  mula timestamptz not null default now(),
  buka boolean not null default false,
  bil int not null default 0,
  kini boolean not null default false,
  barang jsonb
);
create unique index tb_pusingan_satu_kini on public.tb_pusingan (kini) where kini;
create table public.tb_order (
  id bigint generated always as identity primary key,
  pusingan_id bigint not null references public.tb_pusingan (id),
  no text not null,
  hantar_id text unique,
  tarikh timestamptz not null default now(),
  penjaga text not null,
  tel text not null,
  anak text not null,
  kelas text not null,
  status text not null default 'Belum bayar' check (status in ('Belum bayar', 'Semak resit', 'Dah bayar', 'Batal')),
  resit text not null default '',
  dibayar timestamptz,
  jumlah numeric(10, 2) not null,
  cara text not null default '',
  oleh text not null default '',
  murid_id bigint, -- pilihan admin: id dalam tb_murid, 0 = bukan dalam senarai, null = padan ikut nama
  unique (pusingan_id, no)
);
create table public.tb_item (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.tb_order (id) on delete cascade,
  barang_id text not null,
  nama text not null,
  saiz text not null default '',
  n int not null check (n between 1 and 20),
  harga numeric(10, 2) not null
);
create index tb_item_order on public.tb_item (order_id);
create table public.tb_sesi (token text primary key, tamat timestamptz not null);
create table public.tb_cubaan (kunci text primary key, bil int not null, tamat timestamptz not null);

alter table public.tb_tetapan enable row level security;
alter table public.tb_pusingan enable row level security;
alter table public.tb_order enable row level security;
alter table public.tb_item enable row level security;
alter table public.tb_sesi enable row level security;
alter table public.tb_cubaan enable row level security;

-- semua yang server perlu tahu, dalam satu panggilan
create function public.tb_muat() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'set', coalesce((select jsonb_object_agg(kunci, jsonb_build_object('nilai', nilai, 'versi', versi)) from public.tb_tetapan where kunci <> 'kod'), '{}'),
    'kini', (select jsonb_build_object('id', id, 'nama', nama, 'buka', buka) from public.tb_pusingan where kini),
    'hari', to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD'))
$$;

-- simpan hanya kalau tiada orang lain ubah dulu (versi sama)
create function public.tb_simpan(p_kunci text, p_nilai jsonb, p_versi int) returns boolean language plpgsql set search_path = '' as $$
begin
  if p_versi = 0 then
    insert into public.tb_tetapan (kunci, nilai) values (p_kunci, p_nilai) on conflict do nothing;
  else
    update public.tb_tetapan set nilai = p_nilai, versi = versi + 1 where kunci = p_kunci and versi = p_versi;
  end if;
  return found;
end $$;

create function public.tb_hantar(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare k public.tb_pusingan; o public.tb_order; id_hantar text := nullif(p ->> 'id', '');
begin
  select * into k from public.tb_pusingan where kini for update;
  if id_hantar is not null then
    select * into o from public.tb_order where hantar_id = id_hantar;
    if found then return jsonb_build_object('no', o.no, 'jumlah', o.jumlah, 'status', o.status, 'resit', o.resit <> ''); end if;
  end if;
  if k.id is null or not k.buka then return null; end if;
  update public.tb_pusingan set bil = bil + 1 where id = k.id returning * into k;
  insert into public.tb_order (pusingan_id, no, hantar_id, penjaga, tel, anak, kelas, jumlah)
    values (k.id, 'B' || lpad(k.bil::text, greatest(3, length(k.bil::text)), '0'), id_hantar, p ->> 'penjaga', p ->> 'tel', p ->> 'anak', p ->> 'kelas',
      (select sum((x ->> 'n')::int * (x ->> 'harga')::numeric) from jsonb_array_elements(p -> 'item') x))
    returning * into o;
  insert into public.tb_item (order_id, barang_id, nama, saiz, n, harga)
    select o.id, x ->> 'id', x ->> 'nama', x ->> 'saiz', (x ->> 'n')::int, (x ->> 'harga')::numeric
    from jsonb_array_elements(p -> 'item') with ordinality t (x, i) order by i;
  return jsonb_build_object('no', o.no, 'jumlah', o.jumlah, 'status', o.status, 'resit', false);
end $$;

-- p_pusingan kosong = pusingan sekarang; p_no kosong = semua order
create function public.tb_senarai(p_pusingan bigint default null, p_no text default null) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'no', o.no, 'tarikh', to_char(o.tarikh at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD HH24:MI'), 'penjaga', o.penjaga, 'tel', o.tel,
    'anak', o.anak, 'kelas', o.kelas, 'status', o.status, 'resit', o.resit,
    'dibayar', coalesce(to_char(o.dibayar at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD HH24:MI'), ''), 'jumlah', o.jumlah, 'cara', o.cara, 'oleh', o.oleh,
    'item', (select coalesce(jsonb_agg(jsonb_build_object('id', i.barang_id, 'nama', i.nama, 'saiz', i.saiz, 'n', i.n, 'harga', i.harga) order by i.id), '[]') from public.tb_item i where i.order_id = o.id)
  ) order by o.id), '[]')
  from public.tb_order o join public.tb_pusingan k on k.id = o.pusingan_id
  where (case when p_pusingan is null then k.kini else k.id = p_pusingan end) and (p_no is null or o.no = p_no)
$$;

-- tukar status hanya kalau status sekarang masih salah satu daripada p_lama
create function public.tb_status(p_no text, p_lama text[], p_status text, p_cara text default '', p_oleh text default '', p_resit text default null) returns boolean language plpgsql set search_path = '' as $$
begin
  update public.tb_order o set status = p_status,
    dibayar = case when p_status = 'Dah bayar' then now() end,
    cara = case when p_status = 'Dah bayar' then p_cara else '' end,
    oleh = case when p_status = 'Dah bayar' then p_oleh else '' end,
    resit = coalesce(p_resit, o.resit)
  from public.tb_pusingan k where k.id = o.pusingan_id and k.kini and o.no = p_no and o.status = any (p_lama);
  return found;
end $$;

create function public.tb_rumah(p_no text, p_belum text, p_rumah text) returns void language sql set search_path = '' as $$
  update public.tb_item i set saiz = p_rumah || substr(i.saiz, length(p_belum) + 1)
  from public.tb_order o join public.tb_pusingan k on k.id = o.pusingan_id
  where i.order_id = o.id and k.kini and o.no = p_no and starts_with(i.saiz, p_belum || ' ')
$$;

-- padam order yang dah dibatalkan sahaja (barangnya ikut terpadam). Pulangkan laluan resit supaya failnya boleh dibuang.
create function public.tb_padam(p_no text[]) returns jsonb language sql set search_path = '' as $$
  with b as (
    delete from public.tb_order o using public.tb_pusingan k
    where k.id = o.pusingan_id and k.kini and o.status = 'Batal' and o.no = any (p_no) returning o.resit
  ) select jsonb_build_object('bil', count(*), 'resit', coalesce(jsonb_agg(resit) filter (where resit <> ''), '[]')) from b
$$;

create function public.tb_buka(p_buka boolean) returns void language sql set search_path = '' as $$
  update public.tb_pusingan set buka = p_buka where kini
$$;

-- pusingan baru; yang lama kekal bersama ordernya, dan harga serta modal masa itu dibekukan
create function public.tb_baru(p_nama text, p_barang jsonb) returns void language plpgsql set search_path = '' as $$
declare n text := p_nama; i int := 2;
begin
  update public.tb_pusingan set kini = false, buka = false, barang = p_barang where kini;
  while exists (select 1 from public.tb_pusingan where nama = n) loop n := p_nama || ' (' || i || ')'; i := i + 1; end loop;
  insert into public.tb_pusingan (nama, kini) values (n, true);
end $$;

create function public.tb_lama() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'nama', k.nama, 'bil', (select count(*) from public.tb_order o where o.pusingan_id = k.id), 'barang', k.barang) order by k.id desc), '[]')
  from public.tb_pusingan k where not k.kini
$$;

create function public.tb_sesi(p_buat text default null, p_sah text default null, p_buang text default null, p_kecuali text default null) returns boolean language plpgsql set search_path = '' as $$
begin
  if p_buat is not null then
    delete from public.tb_sesi where tamat < now();
    insert into public.tb_sesi values (p_buat, now() + interval '6 hours');
  elsif p_sah is not null then
    update public.tb_sesi set tamat = now() + interval '6 hours' where token = p_sah and tamat > now();
  elsif p_buang is not null then
    delete from public.tb_sesi where token = p_buang;
  else
    delete from public.tb_sesi where token is distinct from p_kecuali;
  end if;
  return found;
end $$;

-- kira cubaan dalam 15 minit. p_tambah -1 bila cubaan itu betul, supaya yang salah sahaja dikira
create function public.tb_cuba(p_kunci text, p_tambah int default 1) returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  if p_tambah < 0 then
    update public.tb_cubaan set bil = greatest(0, bil + p_tambah) where kunci = p_kunci returning bil into n;
    return coalesce(n, 0);
  end if;
  delete from public.tb_cubaan where tamat < now() and kunci <> p_kunci;
  insert into public.tb_cubaan as c values (p_kunci, p_tambah, now() + interval '15 minutes')
    on conflict (kunci) do update set bil = case when c.tamat < now() then p_tambah else c.bil + p_tambah end,
      tamat = case when c.tamat < now() then now() + interval '15 minutes' else c.tamat end
    returning bil into n;
  return n;
end $$;

-- KALI PERTAMA ATAU LUPA KATA LALUAN: jalankan "select tb_kod_baru();" di SQL Editor Supabase.
-- Kod itu sah 48 jam dan sekali guna, untuk pilih kata laluan baru di halaman admin.
create function public.tb_kod_baru() returns text language plpgsql set search_path = '' as $$
declare k text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  insert into public.tb_tetapan (kunci, nilai) values ('kod', jsonb_build_object('c', encode(sha256(convert_to(k, 'UTF8')), 'hex'), 'tamat', now() + interval '48 hours'))
    on conflict (kunci) do update set nilai = excluded.nilai;
  return substr(k, 1, 4) || '-' || substr(k, 5, 4) || '-' || substr(k, 9, 4);
end $$;
create function public.tb_guna_kod(p_c text) returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.tb_tetapan where kunci = 'kod' and nilai ->> 'c' = p_c and (nilai ->> 'tamat')::timestamptz > now();
  return found;
end $$;

-- senarai murid semasa: nama sahaja; ibu bapa hanya nampak nama yang sepadan dengan apa yang ditaip
create table public.tb_murid (
  id bigint generated always as identity primary key,
  nama text not null unique check (nama <> '')
);
alter table public.tb_murid enable row level security;
-- tambah (nama yang dah ada dilangkau), buang seorang, atau padankan satu order dengan murid; kemudian pulangkan semuanya
create function public.tb_murid_ubah(p_tambah text[] default '{}', p_buang bigint default null, p_no text default null, p_padan bigint default null) returns jsonb language plpgsql set search_path = '' as $$
declare b int;
begin
  update public.tb_order set murid_id = null where murid_id = p_buang and p_buang > 0;
  delete from public.tb_murid where id = p_buang;
  insert into public.tb_murid (nama) select distinct x from unnest(p_tambah) x on conflict (nama) do nothing;
  get diagnostics b = row_count;
  update public.tb_order o set murid_id = p_padan from public.tb_pusingan k where k.id = o.pusingan_id and k.kini and o.no = p_no;
  return jsonb_build_object('baru', b,
    'murid', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nama', m.nama) order by m.nama), '[]') from public.tb_murid m),
    'padan', (select coalesce(jsonb_object_agg(o.no, o.murid_id), '{}') from public.tb_order o join public.tb_pusingan k on k.id = o.pusingan_id where k.kini and o.murid_id is not null));
end $$;

-- tutup kepada orang luar, buka kepada server sahaja
revoke all on public.tb_tetapan, public.tb_pusingan, public.tb_order, public.tb_item, public.tb_sesi, public.tb_cubaan, public.tb_murid from anon, authenticated;
grant select, insert, update, delete on public.tb_tetapan, public.tb_pusingan, public.tb_order, public.tb_item, public.tb_sesi, public.tb_cubaan, public.tb_murid to service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'tb\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text not like '%tb_kod_baru%' then execute format('grant execute on function %s to service_role', f); else execute format('revoke all on function %s from service_role', f); end if;
  end loop;
end $$;
