-- Run atomically as database owner after creating the three plain login roles.
GRANT USAGE ON SCHEMA public TO site_contact, site_tracker, site_tracker_local;
GRANT INSERT (first_name,last_name,phone_number,favorite_decade,country,food,pets,message)
  ON public.contact_messages TO site_contact;
GRANT USAGE ON SEQUENCE public.contact_messages_id_seq TO site_contact;

GRANT SELECT (date,drinks,weights) ON public.daycount_entries TO site_tracker, site_tracker_local;
GRANT UPDATE (drinks,weights) ON public.daycount_entries TO site_tracker_local;

-- Hosted callers can append, but cannot overwrite or clear a date.
CREATE OR REPLACE FUNCTION public.site_append_day(day_key date, field_name text, entry text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $append$
BEGIN
  IF day_key IS NULL OR entry IS NULL OR btrim(entry) = '' OR length(entry) > 64 THEN
    RAISE EXCEPTION 'Invalid entry';
  END IF;
  IF field_name = 'drinks' THEN
    INSERT INTO public.daycount_entries AS d (date,drinks) VALUES (day_key,jsonb_build_array(entry))
      ON CONFLICT (date) DO UPDATE SET drinks = d.drinks || excluded.drinks;
  ELSIF field_name = 'weights' THEN
    INSERT INTO public.daycount_entries AS d (date,weights) VALUES (day_key,jsonb_build_array(entry))
      ON CONFLICT (date) DO UPDATE SET weights = d.weights || excluded.weights;
  ELSE
    RAISE EXCEPTION 'Invalid field';
  END IF;
END;
$append$;
REVOKE ALL ON FUNCTION public.site_append_day(date,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.site_append_day(date,text,text) TO site_tracker, site_tracker_local;
