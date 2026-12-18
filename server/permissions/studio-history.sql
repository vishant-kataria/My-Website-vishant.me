-- Apply once after studio.sql. Store metadata only, never wallpaper bytes.
DO $migration$
BEGIN
  CREATE FUNCTION public.record_studio_change() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
  BEGIN
    INSERT INTO public.app_changes(operation,previous,published)
    VALUES ('STUDIO',to_jsonb(OLD),to_jsonb(NEW));
    RETURN NULL;
  END;
  $body$;
  REVOKE ALL ON FUNCTION public.record_studio_change() FROM PUBLIC;
  CREATE TRIGGER record_studio_change AFTER UPDATE ON public.desktop_studio
    FOR EACH ROW WHEN (OLD.settings IS DISTINCT FROM NEW.settings OR OLD.wallpapers IS DISTINCT FROM NEW.wallpapers)
    EXECUTE FUNCTION public.record_studio_change();
  INSERT INTO public.app_changes(operation,published)
    SELECT 'SNAPSHOT',to_jsonb(s) FROM public.desktop_studio s WHERE revision>1;
END;
$migration$;
