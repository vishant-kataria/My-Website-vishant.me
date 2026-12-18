import { assetStore } from './asset-store.mjs';

// Use the public database role for reads through views and the scoped letter function.
// Only authenticated owner routes use the admin role.
export function portfolioStore(sql, storage = assetStore()) {
  return {
    async cv() {
      return (await sql('SELECT pdf FROM public.portfolio_cv WHERE singleton'))[0]?.pdf;
    },
    async replaceCv(pdf) {
      await sql('INSERT INTO public.portfolio_cv (pdf) VALUES ($1) ON CONFLICT (singleton) DO UPDATE SET pdf=excluded.pdf',[pdf]);
    },
    async load(owner) {
      const [profile, letters] = await Promise.all([
        sql(owner
          ? 'SELECT draft AS data, revision::text AS revision FROM public.portfolio'
          : 'SELECT data FROM public.published_portfolio'),
        sql(owner
          ? 'SELECT id, text, status, created_at AS "createdAt" FROM public.portfolio_letters ORDER BY created_at DESC'
          : 'SELECT id, text FROM public.published_letters ORDER BY created_at DESC LIMIT 100')
      ]);
      if (!profile[0]) throw Error('Missing portfolio settings');
      return {...profile[0], letters};
    },

    async save(draft,published,revision,draftImages,publicImages) {
      const [row] = await sql(`
        WITH changed AS (
          UPDATE public.portfolio
          SET draft=$1::jsonb, published=coalesce($2::jsonb,published),
              draft_images=$4::jsonb, published_images=coalesce($5::jsonb,published_images),
              revision=revision+1
          WHERE revision=$3 AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements_text($4::jsonb) AS ids(id)
            WHERE NOT EXISTS (
              SELECT 1 FROM public.portfolio_images i WHERE i.id::text=ids.id AND i.state='ready'
            )
          )
          RETURNING revision::text, draft_images, published_images
        ), prune AS (
          UPDATE public.portfolio_images SET state='deleting' WHERE id IN (
            SELECT i.id FROM public.portfolio_images AS i CROSS JOIN changed AS c
            WHERE i.uploaded_at < now() - interval '24 hours'
              AND NOT (c.draft_images ? i.id::text OR c.published_images ? i.id::text)
            ORDER BY i.uploaded_at LIMIT 5
          ) RETURNING id
        ) SELECT revision, (SELECT json_agg(id) FROM prune) AS expired FROM changed`,
        [JSON.stringify(draft), published && JSON.stringify(published), revision,
          JSON.stringify(draftImages), published && JSON.stringify(publicImages)]);
      // A save is already committed. Cleanup failures leave tombstones for
      // the next save. No future draft can attach a tombstoned object.
      if (row?.expired?.length) {
        const results = await Promise.allSettled(row.expired.map(async id => {
          await storage.remove(id);
          await sql("DELETE FROM public.portfolio_images WHERE id=$1 AND state='deleting'",[id]);
        }));
        if (results.some(r=>r.status==='rejected')) console.warn('Portfolio image cleanup deferred');
      }
      return row?.revision;
    },

    async upload(id,image) {
      // Track interrupted uploads so they can be reclaimed by the same sweep.
      await sql('INSERT INTO public.portfolio_images(id) VALUES($1)',[id]);
      await storage.put(id,Buffer.from(image,'base64'));
      await sql("UPDATE public.portfolio_images SET state='ready' WHERE id=$1",[id]);
    },

    async image(id,owner) {
      const [row] = await sql(owner
        ? "SELECT id FROM public.portfolio_images WHERE id=$1 AND state='ready'"
        : 'SELECT id FROM public.published_portfolio_images WHERE id=$1',[id]);
      if (!row) return;
      return (await storage.get(row.id))?.toString('base64');
    },

    async submit(key,message,privateNote) {
      const [row] = await sql('SELECT public.submit_portfolio_letter($1,$2,$3) AS accepted',[key,message,privateNote]);
      return row?.accepted;
    },

    async moderate(id,status) {
      const rows = status === 'deleted'
        ? await sql('DELETE FROM public.portfolio_letters WHERE id=$1 RETURNING id',[id])
        : await sql("UPDATE public.portfolio_letters SET status=$2 WHERE id=$1 AND status <> 'private' RETURNING id",[id,status]);
      return rows.length > 0;
    }
  };
}
