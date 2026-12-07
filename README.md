# El Ranko

Shared, live ranking built with React, TypeScript, Vite, dnd-kit, Supabase, and Netlify.

## Setup

1. Create a free Supabase project. In **SQL Editor**, run `supabase/schema.sql`.
2. Run `supabase/seed.sql` once to load the supplied 119 names in their original order. For an empty ranking, skip this step.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from Supabase. Set `SUPABASE_SERVICE_ROLE_KEY` only for the server function. Keep that key out of client code and public files.
4. Install packages with `npm install`. Run `npx netlify dev` for local development, including the Netlify function. `npm run dev` serves only the frontend.
5. In Netlify, import this repository. Build command: `npm run build`; publish directory: `dist`. Add all three variables from `.env.example` to Netlify's environment settings. Deploy.

The Supabase service role key is used only by the Netlify function. The browser has read access to the ranking and receives changes through Supabase Realtime. SQL functions serialize mutations, enforce unique names and positions, and limit each client to 20 changes per minute. Netlify passes the client IP to the function. The function hashes it before sending it to Supabase.

To allow browser reads and Realtime, confirm the Supabase API and Realtime services are enabled for the project. The SQL script adds `ranking` to the `supabase_realtime` publication.

## Notes

The warning appears on every page load for visitors who have not chosen to leave. Choosing **Leave website** stores a browser-local block and shows a blocked screen on future visits from that browser. The block can be bypassed by clearing site storage or using another browser or device; there are no user accounts to enforce a global ban. Theme preference is also stored locally. The ranking lives in Supabase. Without Supabase credentials, the page shows a connection message and cannot display or change the ranking.
