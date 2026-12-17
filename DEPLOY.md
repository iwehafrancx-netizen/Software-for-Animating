# Putting Blocky Animator online (Cloudflare Pages + Supabase)

The app is just files (HTML, CSS, JavaScript). There is nothing to build. You need two free accounts:

- **Cloudflare Pages** shows the website to the world.
- **Supabase** keeps people's accounts and their saved projects.

Do Supabase first, because you paste two of its values into `config.js`.

---

## Part 1: Supabase (accounts and saved projects)

1. Go to https://supabase.com, sign up, and press **New project**. Pick any name and a database password (keep it somewhere safe). Pick the region closest to you.
2. Wait a minute while it gets ready.
3. On the left, open **SQL Editor** → **New query**. Open the file `supabase/schema.sql` from this repository, copy all of it, paste it in, and press **Run**. It should say "Success". This makes:
   - a table called `projects` (the list of saved projects), and
   - a private storage folder called `projects` (the project files themselves),
   - with rules so each person can only see and change their own projects.
4. Open **Project Settings** → **API** (sometimes called **Data API** / **API Keys**). Copy two things:
   - the **Project URL** (looks like `https://abcdefghijkl.supabase.co`)
   - the **anon public** key (a long text starting with `eyJ…`, or `sb_publishable_…` on newer projects)
5. Open `config.js` in this repository and paste them in:

   ```js
   window.BLOCKY_CONFIG = {
     supabaseUrl: 'https://abcdefghijkl.supabase.co',
     supabaseAnonKey: 'eyJ…your anon key…',
   };
   ```

   The anon key is meant to be public, so it is fine on a website. **Never** paste the `service_role` (or "secret") key anywhere in this project.
6. Commit and push `config.js` to GitHub.

## Part 2: Cloudflare Pages (the website)

1. Go to https://dash.cloudflare.com and sign up.
2. Open **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Connect your GitHub account and pick the repository **Software-for-Animating**.
4. Settings:
   - **Production branch:** `main`
   - **Framework preset:** None
   - **Build command:** leave empty
   - **Build output directory:** `/` (just a slash)
5. Press **Save and Deploy**. After a minute you get an address like `https://blocky-animator.pages.dev`.

From now on, every time you push to `main`, Cloudflare puts the new version online by itself.

(Other way, from a computer with Node.js: `npx wrangler pages deploy . --project-name blocky-animator`.)

## Part 3: tell Supabase your website's address

So the "confirm your email" and "reset password" links lead back to your site:

1. In Supabase open **Authentication** → **URL Configuration**.
2. Set **Site URL** to your Cloudflare address, for example `https://blocky-animator.pages.dev`.
3. Under **Redirect URLs**, add the same address (and your own domain, if you add one later).

## Part 4 (optional): "Continue with Google" and "Continue with Apple"

The sign-in box has these two buttons. They only work after you switch them on in Supabase. Until then, pressing one shows a short note and people use their email instead.

**Google (free):**
1. Go to https://console.cloud.google.com, make a project, and open **APIs & Services** → **OAuth consent screen**. Pick **External**, give the app a name and your email, and save.
2. Open **Credentials** → **Create credentials** → **OAuth client ID** → type **Web application**.
3. Under **Authorized redirect URIs**, add `https://YOUR-PROJECT.supabase.co/auth/v1/callback` (Supabase shows this exact address on its Google page).
4. Copy the **Client ID** and **Client secret** that Google gives you.
5. In Supabase open **Authentication** → **Sign In / Providers** → **Google**, switch it on, paste the two values, and save.

**Apple:** this needs a paid Apple Developer account (99 US dollars a year). In Supabase open **Authentication** → **Sign In / Providers** → **Apple** and follow the steps it shows.

Your website's address must be in **Redirect URLs** (Part 3), or Google and Apple cannot send people back to the app.

## Check it works

1. Open your Cloudflare address.
2. Press **☁️ Sign in** at the top right → type an email and a password → **Create account**.
3. If Supabase asks people to confirm their email (it does by default), open the email and click the link. You come back to the app, signed in.
4. Press **☁️** → type a name → **Save online**. The project appears in the list, and on the start screen under **Online projects**.
5. Open the site on another computer, sign in, and open the project from the list.

## Good to know

- Supabase's free plan gives 1 GB of file storage and pauses a project after a week with no visits (you can wake it up in the dashboard).
- Projects with many uploaded models or long music can be several MB each. The storage rules allow up to 50 MB per project file.
- If online saving is not set up (empty `config.js`), the app still works: work is kept in the browser, and 💾 Save downloads a file.
