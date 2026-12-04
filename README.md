# Sri Harsha Ruchiram

A React and Vite owner portal for a food-making and distribution company. The owner can add products, manage employees, and view the product catalog.

## Run locally

```sh
npm install
npm run setup:owner
npm run dev
```

`npm run setup:owner` prompts for the owner username and password. Password input is masked; only a salted password hash is written to the ignored `.env.local` file. The default username is `Prabhu`.

Run the SQL files in `supabase/migrations/` in filename order in the Supabase SQL Editor to create and update the items, employees, and employee payments tables. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `.env.example` to `.env.local`. Keep the service-role key server-side; never add it to a `VITE_` variable or browser code.

The development server provides the authentication API and protects Supabase requests behind an HTTP-only owner session cookie. Items store name, weight in kg, total rate, and date added. Employees store a name and role; payment entries store amount and payment date in INR.

Use `npm run build` to create a production build and `npm test` to run the API tests. For deployment, use HTTPS and set `NODE_ENV=production` so session cookies are marked secure.
