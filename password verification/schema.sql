CREATE TABLE IF NOT EXISTS public.project_admin_sessions (
  token_hash text PRIMARY KEY, ip inet NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.project_admin_attempts (
  ip inet PRIMARY KEY, failures integer NOT NULL, window_end timestamptz NOT NULL
);
REVOKE ALL ON public.project_admin_sessions, public.project_admin_attempts FROM PUBLIC;
ALTER TABLE public.project_admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_admin_attempts ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.project_admin_login(client_ip inet, matched boolean, digest text)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('project-login:' || host(client_ip), 0));
  DELETE FROM public.project_admin_attempts WHERE window_end <= now();
  DELETE FROM public.project_admin_sessions WHERE expires_at <= now();
  IF EXISTS (SELECT 1 FROM public.project_admin_attempts WHERE ip = client_ip AND failures >= 5) THEN
    RETURN 429;
  END IF;
  IF NOT matched THEN
    INSERT INTO public.project_admin_attempts AS a VALUES (client_ip, 1, now() + interval '15 minutes')
    ON CONFLICT(ip) DO UPDATE SET failures = a.failures + 1;
    RETURN 401;
  END IF;
  DELETE FROM public.project_admin_attempts WHERE ip = client_ip;
  INSERT INTO public.project_admin_sessions VALUES (digest, client_ip, now() + interval '5 minutes');
  RETURN 200;
END;
$$;
REVOKE ALL ON FUNCTION public.project_admin_login(inet,boolean,text) FROM PUBLIC;
