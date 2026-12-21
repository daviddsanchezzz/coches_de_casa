create table if not exists public.parking (
  car text primary key,
  status text not null default 'driving' check (status in ('parked', 'driving')),
  lat double precision,
  lng double precision,
  in_garage boolean not null default false,
  place text,
  updated_at timestamptz not null default now()
);

-- Sin politicas: solo las rutas /api (service_role) leen y escriben.
alter table public.parking enable row level security;
