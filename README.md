# kairo

Vite starter with React, TypeScript, Tailwind CSS, Lucide icons, and React Spring.

```sh
npm ci
npm run dev:api
```

In a second terminal, start Vite and open the address it prints.

```sh
npm run dev
```

Run `npm run build` to type-check and build for production.

## Supabase accounts and saved runs

1. Copy `.env.example` to `.env`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`
   from your Supabase project's Connect dialog. Set `DATABASE_URL` to a PostgreSQL connection
   string for a role that can create the private schema, table, and index on first startup.
   Keep the database connection string in `DATABASE_URL`, which is server-only.
2. In Supabase Auth, enable email/password sign-ups and email confirmation. Keep the default
   signup confirmation email link. Set the app's Site URL and allow both the root URL
   and `/reset-password` for each app origin, including `http://localhost:5173` for Vite.
3. In the Supabase **Reset password** email template, set the recovery link's `href`
   to `{{ .RedirectTo }}#token_hash={{ .TokenHash }}`. Configure
   [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) to deliver auth emails to
   people outside the project team.
4. Restart both development servers. With a test email, sign up, follow the confirmation link,
   and sign in. Request a password reset, open the emailed link, set a new password, then
   sign in with it. To check saved runs, start as a guest, complete a simulation, click
   **Save run**, and sign in. Open that snapshot from **History**.

Without Supabase settings, the UI uses its local account and saved-run demo. Guest simulation
is available with or without Supabase. Set `KAIRO_TEST_DATABASE_URL` to a test database
before running `npm test` to exercise PostgreSQL persistence.
