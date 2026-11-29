-- Fix stale column references in the studio information audit trigger.
-- Missing/removed columns are read safely from the OLD/NEW row JSON.
-- This preserves the existing audit payload and log insert behavior.

CREATE OR REPLACE FUNCTION public.log_studio_information_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  old_row jsonb := to_jsonb(OLD);
  new_row jsonb := to_jsonb(NEW);
  before_values jsonb;
  after_values jsonb;
  differences jsonb;
BEGIN
  before_values := jsonb_build_object(
    'name', old_row -> 'name',
    'latitude', old_row -> 'latitude',
    'longitude', old_row -> 'longitude',
    'district', old_row -> 'district',
    'address', old_row -> 'address',
    'phone', old_row -> 'phone',
    'website_url', old_row -> 'website_url',
    'source_url', old_row -> 'source_url',
    'source_name', old_row -> 'source_name',
    'verified_at', old_row -> 'verified_at',
    'image_urls', old_row -> 'image_urls',
    'image_source_name', old_row -> 'image_source_name',
    'image_usage_note', old_row -> 'image_usage_note',
    'price_per_class', old_row -> 'price_per_class',
    'adult_classes', old_row -> 'adult_classes',
    'kids_classes', old_row -> 'kids_classes',
    'is_active', old_row -> 'is_active'
  );

  after_values := jsonb_build_object(
    'name', new_row -> 'name',
    'latitude', new_row -> 'latitude',
    'longitude', new_row -> 'longitude',
    'district', new_row -> 'district',
    'address', new_row -> 'address',
    'phone', new_row -> 'phone',
    'website_url', new_row -> 'website_url',
    'source_url', new_row -> 'source_url',
    'source_name', new_row -> 'source_name',
    'verified_at', new_row -> 'verified_at',
    'image_urls', new_row -> 'image_urls',
    'image_source_name', new_row -> 'image_source_name',
    'image_usage_note', new_row -> 'image_usage_note',
    'price_per_class', new_row -> 'price_per_class',
    'adult_classes', new_row -> 'adult_classes',
    'kids_classes', new_row -> 'kids_classes',
    'is_active', new_row -> 'is_active'
  );

  SELECT jsonb_object_agg(
    old_entry.key,
    jsonb_build_object('before', old_entry.value, 'after', new_entry.value)
  )
  INTO differences
  FROM jsonb_each(before_values) AS old_entry
  JOIN jsonb_each(after_values) AS new_entry USING (key)
  WHERE old_entry.value IS DISTINCT FROM new_entry.value;

  IF differences IS NOT NULL THEN
    INSERT INTO public.studio_information_change_logs(studio_id, actor_id, changed_fields)
    VALUES (NEW.id, auth.uid(), differences);
  END IF;

  RETURN NEW;
END;
$function$;
