-- Estado del aparcamiento
create table if not exists public.parking (
  car text primary key,
  status text not null default 'driving' check (status in ('parked', 'driving')),
  lat double precision,
  lng double precision,
  in_garage boolean not null default false,
  place text,
  who text,
  updated_at timestamptz not null default now()
);

-- Coches (los gestiona el administrador en /admin)
create table if not exists public.parking_cars (
  id text primary key,
  name text not null,
  sort int not null default 0,
  brand text,
  model text,
  color text,
  plate text,
  logo text,
  created_at timestamptz not null default now()
);
-- Si la tabla ya existía:
alter table public.parking_cars add column if not exists brand text, add column if not exists model text, add column if not exists color text, add column if not exists plate text, add column if not exists logo text;

-- Familia: cada persona tiene un token secreto que va en su enlace personal
create table if not exists public.parking_people (
  id text primary key,
  name text not null,
  token text not null unique,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Ajustes (ubicacion del garaje)
create table if not exists public.parking_settings (
  key text primary key,
  value jsonb not null
);

-- Sin politicas: solo las rutas /api (service_role) leen y escriben.
alter table public.parking enable row level security;
alter table public.parking_cars enable row level security;
alter table public.parking_people enable row level security;
alter table public.parking_settings enable row level security;

-- Primer administrador: cambia el token por uno largo y aleatorio (openssl rand -hex 24)
-- insert into public.parking_people (id, name, token, is_admin) values ('admin', 'Tu nombre', 'TOKEN_LARGO_ALEATORIO', true);

-- Repostajes
create table if not exists public.parking_fuel (
  id uuid primary key default gen_random_uuid(),
  car text not null references public.parking_cars(id) on delete cascade,
  person text references public.parking_people(id) on delete set null,
  liters numeric(6,2),
  euros numeric(7,2),
  km integer,
  created_at timestamptz not null default now()
);
create index if not exists parking_fuel_car_created on public.parking_fuel (car, created_at desc);
alter table public.parking_fuel enable row level security;

-- Gastos y calendario por coche (seguro, revisión, ITV, reparaciones…)
create table if not exists public.parking_events (
  id uuid primary key default gen_random_uuid(),
  car text not null references public.parking_cars(id) on delete cascade,
  person text references public.parking_people(id) on delete set null,
  kind text not null default 'otro',
  title text not null,
  date date not null,
  amount numeric(9,2),
  done boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists parking_events_car_date on public.parking_events (car, date);
alter table public.parking_events enable row level security;
