# Canteen Management

A React and Vite portal for managing products, employees, and employee payments.

## Getting started

```sh
npm install
npm run setup:owner
npm run dev
```

Configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` using `.env.example`, then run the SQL migrations in `supabase/migrations/` in order. Keep the service-role key server-side.

Run `npm run build` to build and `npm test` to test.

## License

All rights reserved. See [license.md](license.md).
