-- Apply once as Projects owner. A single current document, independent of drafts.
CREATE TABLE public.portfolio_cv (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  pdf text NOT NULL CHECK (length(pdf) BETWEEN 1 AND 2796204)
);
GRANT SELECT ON public.portfolio_cv TO site_projects_read, site_projects_admin;
GRANT INSERT (pdf), UPDATE (pdf) ON public.portfolio_cv TO site_projects_admin;
