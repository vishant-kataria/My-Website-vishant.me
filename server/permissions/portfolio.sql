-- Apply once as the Projects database owner, after projects.sql.
BEGIN;
CREATE TABLE public.portfolio (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision bigint NOT NULL DEFAULT 1,
  draft jsonb, published jsonb,
  draft_images jsonb NOT NULL DEFAULT '[]',
  published_images jsonb NOT NULL DEFAULT '[]'
);
INSERT INTO public.portfolio DEFAULT VALUES;

-- Bytes stay private on Azure. Neon tracks visibility and cleanup.
CREATE TABLE public.portfolio_images (
  id uuid PRIMARY KEY,
  state text NOT NULL DEFAULT 'uploading' CHECK (state IN ('uploading','ready','deleting')),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.portfolio_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text text NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 280),
  status text NOT NULL CHECK (status IN ('pending','private','hidden','published')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX portfolio_letters_date ON public.portfolio_letters(created_at DESC);

-- No address or rate key is stored with a letter.
CREATE TABLE public.portfolio_limits (
  client text PRIMARY KEY,
  expires timestamptz NOT NULL,
  used int NOT NULL
);
CREATE INDEX portfolio_limits_expiry ON public.portfolio_limits(expires);

REVOKE ALL ON public.portfolio, public.portfolio_images, public.portfolio_letters,
  public.portfolio_limits FROM PUBLIC, site_projects_read, site_projects_admin;
GRANT SELECT, UPDATE (draft,published,draft_images,published_images,revision)
  ON public.portfolio TO site_projects_admin;
GRANT SELECT, INSERT, UPDATE (state), DELETE ON public.portfolio_images TO site_projects_admin;
GRANT SELECT, UPDATE (status), DELETE ON public.portfolio_letters TO site_projects_admin;

CREATE VIEW public.published_portfolio WITH (security_barrier=true) AS
  SELECT published AS data FROM public.portfolio;
CREATE VIEW public.published_portfolio_images WITH (security_barrier=true) AS
  SELECT i.id FROM public.portfolio_images i, public.portfolio p
  WHERE i.state='ready' AND p.published_images ? i.id::text;
CREATE VIEW public.published_letters WITH (security_barrier=true) AS
  SELECT id,text,created_at FROM public.portfolio_letters
  WHERE status='published' AND NOT EXISTS (
    SELECT 1 FROM public.portfolio WHERE published @> '{"sections":[{"id":"guestbook","hidden":true}]}'
  );
REVOKE ALL ON public.published_portfolio, public.published_portfolio_images, public.published_letters FROM PUBLIC;
GRANT SELECT ON public.published_portfolio, public.published_portfolio_images, public.published_letters TO site_projects_read;

-- Only the function can insert guestbook entries. Throttle atomically across instances.
CREATE FUNCTION public.submit_portfolio_letter(client_key text, message text, private_note boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF client_key IS NULL OR client_key !~ '^[a-f0-9]{64}$' OR private_note IS NULL OR
      message IS NULL OR length(trim(message)) NOT BETWEEN 1 AND 280 OR EXISTS (
        SELECT 1 FROM public.portfolio WHERE published @> '{"sections":[{"id":"guestbook","hidden":true}]}'
      ) THEN RETURN false;
  END IF;
  DELETE FROM public.portfolio_limits WHERE expires <= now();
  INSERT INTO public.portfolio_limits AS limits (client,expires,used)
    VALUES(client_key, now()+interval '15 minutes', 1)
    ON CONFLICT (client) DO UPDATE SET used=limits.used+1 WHERE limits.used<5;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.portfolio_letters(text,status)
    VALUES (message, CASE WHEN private_note THEN 'private' ELSE 'pending' END);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_portfolio_letter(text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_portfolio_letter(text,text,boolean) TO site_projects_read;
COMMIT;
