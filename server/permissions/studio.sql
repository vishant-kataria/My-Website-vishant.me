-- Run once after desktop-apps.sql in the Projects database.
DO $migration$
BEGIN
  CREATE TABLE public.desktop_studio (
    singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
    settings jsonb NOT NULL, wallpapers jsonb NOT NULL DEFAULT '[]',
    revision bigint NOT NULL DEFAULT 1,
    CHECK(jsonb_array_length(wallpapers)<=12)
  );
  INSERT INTO public.desktop_studio(settings) VALUES
    ('{"wall":"island","fit":"cover","x":50,"y":50,"position":"bottom","size":64,"gap":24,"labels":false,"zoom":true,"dim":false,"floating":false}');
  REVOKE ALL ON public.desktop_studio FROM PUBLIC,site_projects_read,site_projects_admin;
  GRANT SELECT,UPDATE(settings,wallpapers,revision) ON public.desktop_studio TO site_projects_admin;
  CREATE VIEW public.published_studio WITH (security_barrier=true) AS
    SELECT settings, jsonb_path_query_array(wallpapers,'$[*] ? (@.visible == true)') AS wallpapers
    FROM public.desktop_studio;
  REVOKE ALL ON public.published_studio FROM PUBLIC;
  GRANT SELECT ON public.published_studio TO site_projects_read;
  ALTER TABLE public.desktop_apps ADD COLUMN icon_image text CHECK(length(icon_image)<=43715);
  GRANT SELECT(icon_image) ON public.desktop_apps TO site_projects_read;
  GRANT INSERT(icon_image), UPDATE(icon_image) ON public.desktop_apps TO site_projects_admin;
  CREATE TABLE public.wallpaper_files(id text PRIMARY KEY, image bytea NOT NULL CHECK(octet_length(image)<=512000));
  REVOKE ALL ON public.wallpaper_files FROM PUBLIC;
  GRANT SELECT, INSERT, DELETE ON public.wallpaper_files TO site_projects_admin;
  CREATE VIEW public.public_wallpaper_files WITH (security_barrier=true) AS
    SELECT f.* FROM public.wallpaper_files f, public.published_studio s
    WHERE s.wallpapers @> jsonb_build_array(jsonb_build_object('id',f.id));
  GRANT SELECT ON public.public_wallpaper_files TO site_projects_read;

  CREATE TABLE public.app_changes (
    change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    changed_at timestamptz NOT NULL DEFAULT now(),
    operation text NOT NULL, previous jsonb, published jsonb
  );
  REVOKE ALL ON public.app_changes FROM PUBLIC,site_projects_read,site_projects_admin;
  GRANT SELECT ON public.app_changes TO site_projects_admin;
  CREATE FUNCTION public.record_app_change() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
  BEGIN
    INSERT INTO public.app_changes(operation,previous,published) VALUES(TG_OP,to_jsonb(OLD),to_jsonb(NEW));
    RETURN NULL;
  END;
  $body$;
  REVOKE ALL ON FUNCTION public.record_app_change() FROM PUBLIC;
  CREATE TRIGGER record_app_change AFTER INSERT OR UPDATE OR DELETE ON public.desktop_apps
    FOR EACH ROW EXECUTE FUNCTION public.record_app_change();
END;
$migration$;
