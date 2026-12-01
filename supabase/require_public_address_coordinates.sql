-- Enforce the public address-data provenance marker for every studio coordinate.
-- Studios were cleared before the new 2,211-row import, so this can be validated safely.
-- The source_name value may also include other independent profile sources, but it
-- must retain the address-based public coordinate source marker.
begin;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.studios'::regclass
      and conname = 'studios_public_address_coordinate_source_check'
  ) then
    alter table public.studios
      add constraint studios_public_address_coordinate_source_check
      check (
        source_name is not null
        and source_name ilike '%주소기반산업지원서비스%'
      ) not valid;
  end if;
end
$$;

alter table public.studios
  validate constraint studios_public_address_coordinate_source_check;

-- Verification: this query must return 0.
select count(*) as studios_without_public_address_coordinate_source
from public.studios
where source_name is null
   or source_name not ilike '%주소기반산업지원서비스%';

commit;
