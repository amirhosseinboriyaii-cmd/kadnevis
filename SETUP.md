# KodNevis × KodMusic publishing setup

## GitHub Pages

The deployment workflow is ready for <https://amirhosseinboriyaii-cmd.github.io/kadnevis/>. Before its first successful deployment, open the repository **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**, and save. The current GitHub App integration was denied permission to enable Pages or change this repository setting. After enabling Pages, pushes to `main` deploy automatically. The workflow publishes both the root page and the existing `kodnevis-kodmusic-fixed.html` URL, plus the Google Search Console verification file, `robots.txt`, and `sitemap.xml`. Set the repository homepage to the Pages URL in **Settings → General** after Pages is enabled. The `netlify.app` hostname belongs to Netlify and cannot be assigned to GitHub Pages.

## Supabase uploads

GitHub Pages serves static files and cannot store visitor uploads. Supabase provides shared file storage and the database used by this site. No service-role key is needed or accepted by the frontend.

1. In Supabase, open **Project Settings → API**. Copy the **Project URL** and the **Publishable key** (or legacy `anon` key).
2. Put those two public values in `supabase-config.js` as `url` and `publishableKey`. Never put a `service_role` or `sb_secret_` key in that file, GitHub, or the browser.
3. Open **SQL Editor**, run [`supabase/setup.sql`](supabase/setup.sql), then open **Authentication → Users** and create the administrator account.
4. Copy that user’s UUID and run this in the SQL Editor, replacing the placeholder:

   ```sql
   insert into public.knkm_admins (user_id)
   values ('PASTE-ADMIN-USER-UUID-HERE')
   on conflict (user_id) do nothing;
   ```

5. Commit and push `supabase-config.js`. The Pages workflow will publish the configuration with the site. It contains only the public key; database and Storage RLS policies enforce administrator-only writes.
6. Verify public reads with the website, then sign in through the footer admin control and publish a small test file. Check its public URL in a signed-out/private browser. To test permissions, attempt a database insert and Storage upload with only the public key; both must be rejected. Remove test content using the authenticated admin panel.

The SQL script creates a public-read `knkm-public` bucket (200 MiB maximum per object), public read-only content access, and authenticated administrator-only insert/update/delete policies for both content records and Storage objects. If the project’s plan caps uploads below that limit, reduce the bucket limit to the plan’s allowed value.

Older uploads remain in their original browser storage. After Supabase is configured, an administrator can use **انتقال به انتشار عمومی** in the admin panel to copy those items to shared storage; the local copies are retained.
