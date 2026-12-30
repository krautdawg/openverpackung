-- OpenVerpackung quantities. App migrations start at 1000; chassis files 0001–0999 stay untouched.
-- No table points at person. HMM1 matches the saved XSD pattern H[PMJNA]M1. Version 1 does not store it.
-- That check is a product limit, not a claim that the schema rejects HMM1.

create or replace function ov_seed_builtin_roles(org uuid) returns void language sql as $ov$
  insert into role (organization_id, builtin_key, name, permissions, restricted_fields) values
  (org, 'admin', 'Admin',
    '{"persons":"write","communication":"write","documents":"write","settings":"write","audit":"read","exports":"write","api":"write","packaging":"write","reports":"write"}', '{}'),
  (org, 'staff', 'Mitarbeit',
    '{"persons":"write","communication":"write","documents":"write","settings":"none","audit":"none","exports":"none","api":"none","packaging":"write","reports":"write"}', '{}'),
  (org, 'reader', 'Lesezugriff',
    '{"persons":"read","communication":"none","documents":"read","settings":"none","audit":"none","exports":"none","api":"none","packaging":"read","reports":"read"}', '{note,birth_date}')
  on conflict (organization_id, builtin_key) do nothing;
$ov$;

alter table role disable trigger role_builtin_immutable;
update role set permissions = permissions || '{"packaging":"write","reports":"write"}'::jsonb where builtin_key in ('admin', 'staff');
update role set permissions = permissions || '{"packaging":"read","reports":"read"}'::jsonb where builtin_key = 'reader';
alter table role enable trigger role_builtin_immutable;

create table packaging_profile (
  id uuid primary key default uuidv7(),
  organization_id uuid not null unique references organization(id),
  producer_status text not null default 'unknown' check (producer_status in ('recorded_yes', 'recorded_no', 'unknown')),
  manufacturer_status text not null default 'unknown' check (manufacturer_status in ('recorded_yes', 'recorded_no', 'unknown')),
  lucid_registration_number text,
  previous_year_mass_mg bigint,
  service_pack_only boolean not null default false,
  default_shipping_pack_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger zz_bump_updated_at before update on packaging_profile for each row execute function ov_bump_updated_at();

create table packaging_system (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  operator_id text not null check (operator_id ~ '^[A-Z]{2}[0-9]{13}$'),
  registration_number text,
  valid_from date not null,
  valid_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, operator_id)
);
create trigger zz_bump_updated_at before update on packaging_system for each row execute function ov_bump_updated_at();

create table pack (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  name text not null check (char_length(name) between 1 and 200),
  kind text not null check (kind in ('product', 'shipping')),
  sku text,
  valid_from date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pack_org_idx on pack (organization_id);
create trigger zz_bump_updated_at before update on pack for each row execute function ov_bump_updated_at();

alter table packaging_profile
  add constraint packaging_profile_default_shipping_pack_fk
  foreign key (default_shipping_pack_id) references pack(id);

create table pack_component (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  pack_id uuid not null references pack(id),
  name text not null check (char_length(name) between 1 and 200),
  material_code text not null,
  milligrams bigint,
  source text not null check (source in ('weighed', 'supplier_sheet', 'none')),
  valid_from date not null,
  superseded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pack_component_pack_idx on pack_component (pack_id);
create trigger zz_bump_updated_at before update on pack_component for each row execute function ov_bump_updated_at();

create function ov_pack_component_weight_immutable() returns trigger language plpgsql as $$
begin
  if new.milligrams is distinct from old.milligrams
     or new.material_code is distinct from old.material_code
     or new.source is distinct from old.source then
    raise exception 'a new weight is a new component row' using errcode = 'check_violation', constraint = 'pack_component_weight_immutable';
  end if;
  return new;
end $$;
create trigger pack_component_weight_immutable before update on pack_component for each row execute function ov_pack_component_weight_immutable();

create table pack_file (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  pack_id uuid not null references pack(id),
  file_id uuid not null references file(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pack_id, file_id)
);
create trigger zz_bump_updated_at before update on pack_file for each row execute function ov_bump_updated_at();

create table shop_order (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  external_number text,
  ordered_on date,
  destination_country text,
  financial_status text,
  fulfillment_status text,
  import_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shop_order_org_idx on shop_order (organization_id);
create trigger zz_bump_updated_at before update on shop_order for each row execute function ov_bump_updated_at();

create table order_line (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  order_id uuid not null references shop_order(id),
  sku text,
  quantity int not null check (quantity > 0),
  requires_shipping boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index order_line_order_idx on order_line (order_id);
create trigger zz_bump_updated_at before update on order_line for each row execute function ov_bump_updated_at();

create table shipment (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  order_id uuid not null references shop_order(id),
  shipped_on date,
  pack_id uuid references pack(id),
  counted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shipment_order_idx on shipment (order_id);
create trigger zz_bump_updated_at before update on shipment for each row execute function ov_bump_updated_at();

create table order_import (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  file_name text not null,
  content_hash text not null,
  row_count int not null check (row_count >= 0),
  undone_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger zz_bump_updated_at before update on order_import for each row execute function ov_bump_updated_at();

alter table shop_order
  add constraint shop_order_import_fk foreign key (import_id) references order_import(id);

create table import_row (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  import_id uuid not null references order_import(id),
  row_number int not null check (row_number > 0),
  cleaned jsonb not null,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger zz_bump_updated_at before update on import_row for each row execute function ov_bump_updated_at();

create table booking (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  year int not null,
  system_id uuid references packaging_system(id),
  material_code text not null,
  milligrams bigint not null check (milligrams <> 0),
  source_kind text not null check (source_kind in ('order_line', 'shipment', 'piece', 'credit')),
  order_line_id uuid references order_line(id),
  shipment_id uuid references shipment(id),
  pack_component_id uuid not null references pack_component(id),
  count int,
  import_id uuid references order_import(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (source_kind = 'order_line' and order_line_id is not null and shipment_id is null and count is null)
    or (source_kind = 'shipment' and shipment_id is not null and order_line_id is null and count is null)
    or (source_kind = 'piece' and order_line_id is null and shipment_id is null and count is not null and count > 0)
    or (source_kind = 'credit' and count is null and ((order_line_id is not null and shipment_id is null) or (shipment_id is not null and order_line_id is null)))
  )
);
create index booking_org_year_idx on booking (organization_id, year, material_code);
create trigger zz_bump_updated_at before update on booking for each row execute function ov_bump_updated_at();

create function ov_booking_milligrams_immutable() returns trigger language plpgsql as $$
begin
  if new.milligrams is distinct from old.milligrams then
    raise exception 'booking milligrams are immutable' using errcode = 'check_violation', constraint = 'booking_milligrams_immutable';
  end if;
  return new;
end $$;
create trigger booking_milligrams_immutable before update of milligrams on booking for each row execute function ov_booking_milligrams_immutable();

create function ov_pack_component_bookable() returns trigger language plpgsql as $$
declare
  src text;
  mg bigint;
begin
  select source, milligrams into src, mg from pack_component where id = new.pack_component_id;
  if src is null or src = 'none' or mg is null then
    raise exception 'component % cannot be booked', new.pack_component_id using errcode = 'check_violation', constraint = 'pack_component_unbookable';
  end if;
  return new;
end $$;
create trigger booking_component_bookable before insert or update of pack_component_id on booking for each row execute function ov_pack_component_bookable();

create table open_point (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  kind text not null check (kind in ('missing_weight', 'refund', 'foreign', 'mismatch', 'year_unclear', 'second_system', 'intra_year', 'code')),
  blocks_export boolean not null default true,
  status text not null default 'open' check (status in ('open', 'decided')),
  reason text,
  year int,
  material_code text,
  order_id uuid references shop_order(id),
  order_line_id uuid references order_line(id),
  shipment_id uuid references shipment(id),
  pack_component_id uuid references pack_component(id),
  system_id uuid references packaging_system(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index open_point_open_idx on open_point (organization_id) where status = 'open';
create trigger zz_bump_updated_at before update on open_point for each row execute function ov_bump_updated_at();

create table typed_quantity (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  system_id uuid not null references packaging_system(id),
  year int not null,
  material_code text not null,
  mass_text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, system_id, year, material_code)
);
create trigger zz_bump_updated_at before update on typed_quantity for each row execute function ov_bump_updated_at();

create table report (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  year int not null,
  type_code text not null check (type_code in ('HPM1', 'HJM1', 'HNM1', 'HAM1')),
  period_from date not null,
  period_to date not null,
  system_id uuid not null references packaging_system(id),
  status text not null default 'draft' check (status in ('draft', 'exported')),
  exported_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid references app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_from <= period_to),
  check (extract(year from period_from) = extract(year from period_to)),
  check (year = extract(year from period_from))
);
create trigger zz_bump_updated_at before update on report for each row execute function ov_bump_updated_at();

create table report_line (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  report_id uuid not null references report(id),
  material_code text not null,
  milligrams_raw bigint not null,
  milligrams_rounded bigint not null,
  mass_text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_id, material_code)
);
create trigger zz_bump_updated_at before update on report_line for each row execute function ov_bump_updated_at();

create table report_booking (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  report_id uuid not null references report(id),
  booking_id uuid not null references booking(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_id, booking_id)
);
create trigger zz_bump_updated_at before update on report_booking for each row execute function ov_bump_updated_at();

create function ov_booking_exported_frozen() returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from report_booking rb
    join report r on r.id = rb.report_id
    where rb.booking_id = old.id and r.status = 'exported'
  ) then
    raise exception 'exported booking cannot be deleted' using errcode = 'check_violation', constraint = 'booking_exported_frozen';
  end if;
  return old;
end $$;
create trigger booking_exported_frozen before delete on booking for each row execute function ov_booking_exported_frozen();

create function ov_import_undo_frozen() returns trigger language plpgsql as $$
begin
  if new.undone_at is not null and old.undone_at is null and exists (
    select 1 from booking b
    join report_booking rb on rb.booking_id = b.id
    join report r on r.id = rb.report_id
    where b.import_id = new.id and r.status = 'exported'
  ) then
    raise exception 'import of an exported booking cannot be undone' using errcode = 'check_violation', constraint = 'import_undo_frozen';
  end if;
  return new;
end $$;
create trigger import_undo_frozen before update of undone_at on order_import for each row execute function ov_import_undo_frozen();

create table report_blob (
  id uuid primary key default uuidv7(),
  organization_id uuid not null references organization(id),
  report_id uuid not null references report(id),
  kind text not null check (kind in ('xml', 'sheet')),
  body bytea not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_id, kind)
);
create trigger zz_bump_updated_at before update on report_blob for each row execute function ov_bump_updated_at();
