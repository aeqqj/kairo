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

The API enables saved-run routes when started with a PostgreSQL `DATABASE_URL`.
Use a database account that can create the private schema, table, and index on first startup.
The routes also require a configured session verifier. Tests inject a verifier and
can exercise PostgreSQL by setting `KAIRO_TEST_DATABASE_URL` to a test database before
running `npm test`.
