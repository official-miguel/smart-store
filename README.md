# Smart Store

Track what your store buys and keeps (item, quantity, unit price, total), separated by day.
Uses the Chapa Biz design and logo. React + Vite front end, Supabase back end.

## Roles
- **Owner**: adds items, sees every day, edits/deletes entries, sees Analysis, downloads receipts, invites and removes people.
- **Admin**: invited by the owner (or another admin) and has the owner's powers. Cannot remove the owner.
- **Worker**: adds items (today) and sees entries from previous days. Nothing else.

These rules are enforced in the database (row-level security), not just hidden in the app.
Deleting or editing an entry never erases it: the old row stays, crossed out, and is not counted.

## Joining with an invite code
People invited by the owner tap **Join with invite code** on the first page; no email or password.
The edge function `ss-code-login` (source in `supabase/functions/ss-code-login`, deployed with
verify_jwt off because it checks the code itself) makes a hidden account on the reserved
`join.smartstore.invalid` domain the first time, and signs the same person back in with the same
code later, until they are removed. Anyone who has the code can sign in as that person, so it
should be kept private.

## Run it
```
cd app
npm install
npm run dev
```

## Put it online
`cd app && npm run build`, then deploy the `app/dist` folder to Vercel / Netlify / Cloudflare Pages
(set it to serve `index.html` for all routes). Copy `app/.env.example` to `app/.env` and fill in your Supabase URL and publishable key (public by design).

## Database
Supabase project "trillionaire company" (shared with other apps). All Smart Store tables start with `ss_`:
`ss_stores`, `ss_members`, `ss_invites`, `ss_entries`.
