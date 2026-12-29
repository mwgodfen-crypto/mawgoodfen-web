# Mawgood Fen website

The complete Mawgood Fen platform in a browser: buyers, stores, bookings, messages and accounts. It uses the same Supabase backend and the same accounts as the mobile app. Anything done in one shows up in the other.

It lives entirely in this folder. The Flutter app, the Admin, the landing page and the database are not changed by it.

Needs Node.js 24 or newer. Copy `.env.example` to `.env.local` and fill in the Supabase address and publishable key; every value there is public.

```
npm install
npm run dev      # http://127.0.0.1:3300
npm run check    # types
npm test         # end to end, needs the local backend
npm run build
```

The website is live at https://mawgoodfen-app.pages.dev since 28 December 2026. The folder `cloudflare/` builds and checks the copy that is published there.
