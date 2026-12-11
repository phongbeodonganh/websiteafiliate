This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

To test the admin with an isolated local database, run `npm run dev:local` and
open [http://localhost:3000/admin](http://localhost:3000/admin). The command prints
the local admin credentials, stored in the ignored `.local/credentials.json`.
Database contents persist in `.local/mongodb` between runs. The first run
downloads a MongoDB binary; no separately installed MongoDB is needed.

With that server running and Google Chrome installed, run
`npm run test:admin-inputs` to check continuous typing, focus, and article state
after validation. The browser checks leave form edits unsaved.

### Google OAuth callback

Open **Admin → Integrations → Google Reporting Credentials (Advanced) → Reporting credentials → Google OAuth credentials** to copy the callback for the running deployment. Add the copied value under **Authorized redirect URIs** in Google Auth Platform → Clients.

- **Local development.** `npm run dev:local` sets the application origin to `http://localhost:3000`. For `npm run dev`, set `APP_BASE_URL=http://localhost:3000` in `.env.local` or use the exact loopback hostname and port you open in the browser. The standard local callback is `http://localhost:3000/api/v1/integrations/google/callback`.
- **Production.** Set `APP_BASE_URL` in your hosting environment to the HTTPS origin where you open the dashboard. The callback is that origin followed by `/api/v1/integrations/google/callback`. Existing deployments without `APP_BASE_URL` use the validated canonical site's origin.

Keep the public website address in **Settings → SEO and Structured Data → Canonical Domain URL**. The Google guides use it for Analytics and Search Console property matching independently of the OAuth callback.

See the [integration setup guide (Tiếng Việt)](docs/integrations/SETUP.md) for GA4 tracking, Search Console ownership verification, optional Google reporting, shared Cloudflare DNS, and Resend.

First, run the development server: 

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
