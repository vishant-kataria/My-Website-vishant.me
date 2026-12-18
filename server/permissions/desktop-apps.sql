-- One-time, atomic migration for the Projects database. Existing tables are never replaced.
DO $migration$
BEGIN
  IF to_regclass('public.projects') IS NULL THEN
    RAISE EXCEPTION 'Expected Projects database';
  END IF;

  CREATE TABLE public.desktop_apps (
    id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_-]{0,47}$'),
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 48 AND name = btrim(name)),
    icon text NOT NULL CHECK (icon IN ('apps','projects','links','pay','lab','settings','about','resume','email','wall')),
    color text NOT NULL CHECK (color IN ('paper','yellow','pink','mint','lav','blue')),
    sort_order integer NOT NULL DEFAULT 100 CHECK (sort_order >= 0),
    visible boolean NOT NULL DEFAULT false,
    pinned boolean NOT NULL DEFAULT false,
    mode text NOT NULL,
    destination text NOT NULL CHECK (length(destination) BETWEEN 1 AND 2048),
    revision bigint NOT NULL DEFAULT 1,
    CHECK (CASE mode
      WHEN 'window' THEN destination IN ('apps','projects','settings')
      WHEN 'page' THEN destination IN ('/learnings/','/portfolio/')
      WHEN 'external' THEN destination ~ '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
        AND position(chr(92) in destination) = 0
      WHEN 'email' THEN destination ~ '^mailto:[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}$'
      ELSE false END)
  );

  INSERT INTO public.desktop_apps
    (id, name, icon, color, sort_order, visible, pinned, mode, destination)
  VALUES
    ('apps', 'All apps', 'apps', 'paper', 0, false, false, 'window', 'apps'),
    ('projects', 'Projects', 'projects', 'yellow', 10, true, true, 'window', 'projects'),
    ('links', 'My links', 'links', 'pink', 20, true, true, 'external', 'https://vishant.me/link-tree'),
    ('pay', 'Payments', 'pay', 'mint', 30, true, true, 'external', 'https://payments.vishant.me/'),
    ('lab', 'HTML lab', 'lab', 'lav', 40, true, true, 'page', '/learnings/'),
    ('settings', 'Customize', 'settings', 'blue', 50, true, false, 'window', 'settings'),
    ('about', 'About', 'about', 'pink', 60, true, false, 'page', '/portfolio/'),
    ('resume', 'Resume', 'resume', 'yellow', 70, true, false, 'external', 'https://drive.google.com/file/d/1NUjPWzxQkNzDd1rHjvXV_33o3D51pTnB/view?usp=sharing'),
    ('email', 'Email', 'email', 'mint', 80, true, false, 'email', 'mailto:vishantkataria161@gmail.com'),
    ('wall', 'Wallpaper', 'wall', 'blue', 90, true, false, 'window', 'settings');

  CREATE FUNCTION public.desktop_apps_revision() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog AS $body$
  BEGIN
    NEW.revision := OLD.revision + 1;
    RETURN NEW;
  END;
  $body$;
  REVOKE ALL ON FUNCTION public.desktop_apps_revision() FROM PUBLIC;
  CREATE TRIGGER bump_revision BEFORE UPDATE ON public.desktop_apps
    FOR EACH ROW EXECUTE FUNCTION public.desktop_apps_revision();

  REVOKE ALL ON public.desktop_apps FROM PUBLIC, site_projects_read, site_projects_admin;
  ALTER TABLE public.desktop_apps ENABLE ROW LEVEL SECURITY;
  CREATE POLICY published_apps ON public.desktop_apps FOR SELECT TO site_projects_read USING (visible);
  CREATE POLICY manage_apps ON public.desktop_apps TO site_projects_admin USING (true) WITH CHECK (true);
  GRANT SELECT (id,name,icon,color,sort_order,visible,pinned,mode,destination)
    ON public.desktop_apps TO site_projects_read;
  GRANT SELECT, DELETE,
    INSERT (id,name,icon,color,sort_order,visible,pinned,mode,destination),
    UPDATE (name,icon,color,sort_order,visible,pinned,mode,destination)
    ON public.desktop_apps TO site_projects_admin;
END;
$migration$;
