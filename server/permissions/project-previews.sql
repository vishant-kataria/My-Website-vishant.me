DO $migration$
BEGIN
  ALTER TABLE public.projects ADD COLUMN screenshot text CHECK(length(screenshot)<=682700);
  GRANT SELECT(screenshot) ON public.projects TO site_projects_read;
  GRANT SELECT(screenshot), INSERT(screenshot), UPDATE(screenshot) ON public.projects TO site_projects_admin;
END;
$migration$;
