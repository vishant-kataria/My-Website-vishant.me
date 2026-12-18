-- Apply once after project-previews.sql and desktop-apps.sql.
DO $migration$
BEGIN
  ALTER TABLE public.projects
    ADD COLUMN status text NOT NULL DEFAULT 'active'
      CHECK (status IN ('active','development','archived','hidden')),
    ADD COLUMN featured boolean NOT NULL DEFAULT false CHECK (NOT featured OR status='active'),
    ADD COLUMN github_url text NOT NULL DEFAULT '' CHECK (length(github_url)<=2048),
    ADD COLUMN description text NOT NULL DEFAULT '' CHECK (length(description)<=1000),
    ADD COLUMN tags jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(tags)='array' AND jsonb_array_length(tags)<=12);
  GRANT SELECT(status,featured,github_url,description,tags) ON public.projects TO site_projects_read;
  GRANT SELECT(status,featured,github_url,description,tags),
        INSERT(status,featured,github_url,description,tags),
        UPDATE(status,featured,github_url,description,tags)
    ON public.projects TO site_projects_admin;
  ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
  CREATE POLICY visible_project_rows ON public.projects FOR SELECT TO site_projects_read USING (status <> 'hidden');
  CREATE POLICY exclude_hidden_projects ON public.projects AS RESTRICTIVE FOR SELECT TO site_projects_read USING (status <> 'hidden');
  CREATE POLICY manage_project_rows ON public.projects TO site_projects_admin USING (true) WITH CHECK (true);

  UPDATE public.projects SET status='archived',
    github_url='https://github.com/vishant-kataria/Yt_video_download',
    description='An early YouTube downloader. Currently discontinued.'
    WHERE id=11 AND type='local' AND name ILIKE '%downloader%';
  UPDATE public.projects SET featured=true
    WHERE (id=21 AND rtrim(deployed_url,'/')='https://vishant.me/link-tree')
       OR (id=24 AND rtrim(deployed_url,'/')='https://payments.vishant.me');
  INSERT INTO public.projects(name,type,deployed_url,local_url,project_path,start_cmd,drive_link,status,github_url,description,tags)
    SELECT 'HTML Lab','deployed','https://vishant.me/learnings/','','','','','archived',
      'https://github.com/vishant-kataria/My-Website-vishant.me',
      'My first HTML exercises and experiments. Kept as a record of where I started.', '["HTML","CSS","JavaScript"]'::jsonb
    WHERE NOT EXISTS (SELECT 1 FROM public.projects WHERE deployed_url='https://vishant.me/learnings/');
  UPDATE public.projects SET status='archived',featured=false WHERE deployed_url='https://vishant.me/learnings/';

  ALTER TABLE public.desktop_apps
    DROP CONSTRAINT desktop_apps_icon_check,
    DROP CONSTRAINT desktop_apps_check,
    ADD CONSTRAINT desktop_apps_icon_check CHECK (icon IN ('apps','projects','links','pay','lab','settings','about','resume','email','wall','bin')),
    ADD CONSTRAINT desktop_apps_check CHECK (CASE mode
      WHEN 'window' THEN destination IN ('apps','projects','settings','bin')
      WHEN 'page' THEN destination IN ('/learnings/','/portfolio/')
      WHEN 'external' THEN destination ~ '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
        AND position(chr(92) in destination) = 0
      WHEN 'email' THEN destination ~ '^mailto:[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}$'
      ELSE false END);
  UPDATE public.desktop_apps SET visible=false,pinned=false WHERE id='lab';
  INSERT INTO public.desktop_apps(id,name,icon,color,sort_order,visible,pinned,mode,destination)
    VALUES ('bin','Recycle Bin','bin','lav',40,true,true,'window','bin');
END;
$migration$;
