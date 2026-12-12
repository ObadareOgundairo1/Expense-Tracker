# Daybook — Personal Expense Tracker

A responsive multi-page expense tracker backed by Supabase. It supports email/password accounts, private per-user transactions and budgets, expense charts, filtering, and CSV export.

## Project structure

```text
Expense Tracker/
├── index.html
├── transactions.html
├── insights.html
├── styles.css
├── app.js
├── supabase-config.example.js  # Copy to the ignored local supabase-config.js
└── supabase/
    └── schema.sql              # Tables, constraints, grants, and row-level security
```

## Supabase setup

1. Create a Supabase project.
2. Open the project's SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql). This creates the transactions and budgets tables, enables row-level security, and adds policies that restrict rows to their signed-in owner.
3. In the project settings, copy the project URL and **publishable key** (or legacy `anon` key). Do not use the `service_role` key in this browser app.
4. Copy `supabase-config.example.js` to `supabase-config.js`, then replace both example values:

   ```js
   window.DAYBOOK_SUPABASE_CONFIG = {
     url: 'https://YOUR_PROJECT_REF.supabase.co',
     publishableKey: 'YOUR_SUPABASE_PUBLISHABLE_KEY'
   };
   ```

   `supabase-config.js` is ignored by Git so local project settings are not committed.
5. In Supabase Authentication settings, configure email confirmation and allowed redirect URLs for the address where you host this app. When email confirmation is enabled, users confirm their address before signing in.
6. Serve the folder over HTTP. From this folder run:

   ```bash
   python -m http.server 8000
   ```

   Open [http://localhost:8000](http://localhost:8000). Use the shared navigation to move between Overview, Transactions, and Insights. Supabase's browser client is loaded from jsDelivr.

## Data and security

Transactions and each user's monthly budget are stored in Supabase Postgres. Supabase Auth keeps the browser session. Row-level security policies scope every database operation to `auth.uid()`, and the app only uses the browser-safe publishable/anon key. Never place a service-role key in frontend code. Existing browser local-storage data is not automatically migrated; export it to CSV before switching if it needs to be retained.
