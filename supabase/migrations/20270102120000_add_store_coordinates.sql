alter table public.stores
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

alter table public.stores
  drop constraint if exists stores_latitude_range_check,
  drop constraint if exists stores_longitude_range_check,
  drop constraint if exists stores_coordinates_pair_check;

alter table public.stores
  add constraint stores_latitude_range_check
    check (latitude is null or latitude between -90 and 90),
  add constraint stores_longitude_range_check
    check (longitude is null or longitude between -180 and 180),
  add constraint stores_coordinates_pair_check
    check ((latitude is null) = (longitude is null));

create index if not exists stores_active_coordinates_idx
  on public.stores (status, latitude, longitude)
  where latitude is not null and longitude is not null;
