-- Run atomically after password verification/schema.sql and creation of plain login roles.
GRANT USAGE ON SCHEMA public TO site_projects_read, site_projects_admin;
GRANT SELECT (id,name,type,deployed_url) ON public.projects TO site_projects_read;
GRANT SELECT (id,name,type,deployed_url,local_url,project_path,start_cmd,drive_link),
      INSERT (name,type,deployed_url,local_url,project_path,start_cmd,drive_link),
      UPDATE (name,type,deployed_url,local_url,project_path,start_cmd,drive_link),
      DELETE ON public.projects TO site_projects_admin;
GRANT USAGE ON SEQUENCE public.projects_id_seq TO site_projects_admin;

-- The invoker login function needs these operations. Keep RLS enabled.
GRANT EXECUTE ON FUNCTION public.project_admin_login(inet,boolean,text) TO site_projects_admin;
GRANT SELECT (token_hash,expires_at), INSERT (token_hash,ip,expires_at), DELETE
  ON public.project_admin_sessions TO site_projects_admin;
GRANT SELECT (ip,failures,window_end), INSERT (ip,failures,window_end),
      UPDATE (failures,window_end), DELETE ON public.project_admin_attempts TO site_projects_admin;
DROP POLICY IF EXISTS site_admin_sessions ON public.project_admin_sessions;
CREATE POLICY site_admin_sessions ON public.project_admin_sessions
  TO site_projects_admin USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS site_admin_attempts ON public.project_admin_attempts;
CREATE POLICY site_admin_attempts ON public.project_admin_attempts
  TO site_projects_admin USING (true) WITH CHECK (true);
