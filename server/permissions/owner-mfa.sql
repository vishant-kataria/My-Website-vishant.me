-- One-time, additive migration on the Projects database. V2 remains isolated.
DO $migration$
BEGIN
  IF to_regclass('public.project_admin_sessions') IS NULL THEN
    RAISE EXCEPTION 'Expected Projects database';
  END IF;
  CREATE TABLE public.owner_sessions (
    digest text PRIMARY KEY, issued timestamptz NOT NULL DEFAULT now(),
    idle_until timestamptz NOT NULL DEFAULT now()+interval '15 minutes'
  );
  CREATE TABLE public.owner_attempts (
    client inet, attempted timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.owner_factors (
    factor_key text PRIMARY KEY, last_step bigint NOT NULL
  );
  CREATE TABLE public.owner_history (
    occurred_at timestamptz NOT NULL DEFAULT now(), event text NOT NULL
  );
  REVOKE ALL ON public.owner_sessions, public.owner_attempts, public.owner_factors,
    public.owner_history FROM PUBLIC,site_projects_read,site_projects_admin;
  ALTER TABLE public.owner_sessions ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.owner_attempts ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.owner_factors ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.owner_history ENABLE ROW LEVEL SECURITY;
  CREATE POLICY owner_sessions_access ON public.owner_sessions TO site_projects_admin USING(true) WITH CHECK(true);
  CREATE POLICY owner_attempts_access ON public.owner_attempts TO site_projects_admin USING(true) WITH CHECK(true);
  CREATE POLICY owner_factors_access ON public.owner_factors TO site_projects_admin USING(true) WITH CHECK(true);
  CREATE POLICY owner_history_access ON public.owner_history TO site_projects_admin USING(true) WITH CHECK(true);
  GRANT SELECT, INSERT, UPDATE(idle_until), DELETE ON public.owner_sessions TO site_projects_admin;
  GRANT SELECT, INSERT, DELETE ON public.owner_attempts, public.owner_history TO site_projects_admin;
  GRANT UPDATE(client) ON public.owner_attempts TO site_projects_admin;
  GRANT SELECT, INSERT, UPDATE(last_step) ON public.owner_factors TO site_projects_admin;

  -- Reserve capacity across all serverless instances before running scrypt.
  CREATE FUNCTION public.owner_reserve(client_ip inet) RETURNS boolean
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $body$
  BEGIN
    PERFORM pg_advisory_xact_lock(4011401);
    DELETE FROM public.owner_attempts WHERE attempted <= now()-interval '15 minutes';
    IF (SELECT count(*) FROM public.owner_attempts WHERE attempted > now()-interval '5 minutes') >= 40
       OR (SELECT count(*) FROM public.owner_attempts WHERE client=client_ip) >= 5 THEN
      RETURN false;
    END IF;
    INSERT INTO public.owner_attempts(client) VALUES(client_ip);
    RETURN true;
  END;
  $body$;

  -- A successful factor can be consumed exactly once, including concurrent submissions.
  CREATE FUNCTION public.owner_accept(client_ip inet, key_id text, step_number bigint,
      session_hash text, recheck boolean, recovery boolean) RETURNS boolean
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $body$
  BEGIN
    PERFORM pg_advisory_xact_lock(4011401);
    DELETE FROM public.owner_sessions WHERE idle_until<=now() OR issued<=now()-interval '2 hours';
    IF recheck AND NOT EXISTS (SELECT 1 FROM public.owner_sessions WHERE digest=session_hash) THEN
      RETURN false;
    END IF;
    INSERT INTO public.owner_factors AS f(factor_key,last_step) VALUES(key_id,step_number)
      ON CONFLICT(factor_key) DO UPDATE SET last_step=excluded.last_step
      WHERE f.last_step<excluded.last_step;
    IF NOT FOUND THEN
      INSERT INTO public.owner_history(event) VALUES ('Rejected reused code');
      RETURN false;
    END IF;
    -- Preserve successful attempts for the global five-minute budget.
    UPDATE public.owner_attempts SET client=NULL WHERE client=client_ip;
    IF NOT recheck THEN
      DELETE FROM public.owner_sessions WHERE digest IN
        (SELECT digest FROM public.owner_sessions ORDER BY issued DESC,digest OFFSET 5);
      INSERT INTO public.owner_sessions(digest) VALUES(session_hash);
    END IF;
    INSERT INTO public.owner_history(event) VALUES
      (CASE WHEN recheck THEN 'Confirmed sensitive action' WHEN recovery THEN 'Recovery sign-in' ELSE 'Signed in' END);
    RETURN true;
  END;
  $body$;
  REVOKE ALL ON FUNCTION public.owner_reserve(inet), public.owner_accept(inet,text,bigint,text,boolean,boolean) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.owner_reserve(inet), public.owner_accept(inet,text,bigint,text,boolean,boolean) TO site_projects_admin;
END;
$migration$;
