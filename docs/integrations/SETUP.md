# Set up integrations

## Fresh installation

The public site starts with email, Search Console verification and GA4 disabled. Before storing provider credentials, set `INTEGRATIONS_MASTER_KEY` on every application instance. Generate a 32-byte hex key with `openssl rand -hex 32` and keep a recoverable copy outside MongoDB. All instances must use the same key. Keep the existing MongoDB, authentication, and cron settings.

Open **Admin → Integrations**.

- **Resend and Cloudflare**. Use a full-access Resend API key and a Cloudflare token with Zone Read and DNS Edit for the relevant zones. Enter a sending domain and a sender on that domain. Leave **Receiving domain** and **Webhook site origin** blank for a send-only setup. Enter a receiving domain if you want Resend to accept mail, and use a subdomain when another mail provider already serves the main domain. To record opens, enter the site's public HTTPS origin and turn on Open Tracking for the sending domain in Resend. The dashboard can obtain the webhook signing secret automatically.

  Validate the credentials, then preview DNS. Previewing may create or update domain capabilities in Resend. **Confirm and provision** adds the approved Cloudflare records and configures the webhook if selected. Review conflicts in Cloudflare before generating a fresh preview. Check verification for the configured domains, then enable. The optional webhook sends signed `email.opened` events to `/api/v1/webhooks/resend`.
- **Search Console**. Choose the property type shown in Google. For a URL prefix, paste the HTML tag's content value, validate, and enable. The site publishes the tag in the HTML head for the configured host. For a Domain property, enter the Google TXT value and a Cloudflare token scoped to the zone. Validate, review and confirm the DNS preview, then enable. Open the property in Google Search Console and select **Verify**. For reporting, enable the Search Console API and grant the service account property access. You can enter a separate reporting property when required.
- **Google Analytics 4**. Enter the Measurement ID from the web data stream for browser tracking. To add server-side reporting, enable the Analytics Data API and enter a numeric property ID and the JSON key for a service account with property access. Validate and enable. A Measurement ID by itself receives format validation.

The dashboard adds DNS records and preserves existing records. Disable stops the corresponding runtime integration. DNS records, webhook registration, and provider domains stay in place. A change to an enabled configuration requires enabling the updated settings again. Open a fresh page to verify browser changes.

## Existing deployment

Run the migration from a checkout of this release with its Node.js dependencies installed. The standalone production bundle excludes the migration CLI. Use the same MongoDB database and master key that the new application will use.

1. Keep the legacy variables available to the migration process. Set `INTEGRATIONS_MASTER_KEY` in the process and in the new deployment's infrastructure configuration.
2. Preserve `INSIDER_TOKEN_SECRET`. If the previous app derived its signing value from `RESEND_API`, use that previous value as `INSIDER_TOKEN_SECRET` to keep issued links valid. Treat it as an application signing secret going forward.
3. Run a dry run. Review the integration names and statuses, then apply.

   ```bash
   npx tsx scripts/migrate-integrations.ts
   npx tsx scripts/migrate-integrations.ts --apply
   ```

4. Deploy the new build after the import succeeds. Confirm email delivery, the signed open webhook, the verification tag and existing Google reports. Purge previously cached article HTML from any CDN before checking the new tags.
5. Remove legacy `RESEND_API`, `RESEND_WEBHOOK_SECRET`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_SITE_NAME`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GA4_PROPERTY_ID`, and `GSC_SITE_URL` once you no longer need to roll back to the earlier app. If supplied only for import, remove `RESEND_RECEIVING_DOMAIN`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID` too. Keep the infrastructure settings and any Cloudflare R2 credentials used for storage.

The importer keeps existing database integration rows and reports only names and results. It imports the previous GA4 ID and verification token from site settings along with the legacy environment configuration. Imported integrations can continue their former runtime behavior immediately. For Resend, add Cloudflare credentials before making dashboard changes that require reactivation. Add a receiving domain or webhook origin only if you intend to use those features.

## Manual acceptance

- Open **Integrations** as an administrator and confirm that an editor cannot read or update configuration.
- Preview the records in a staging Cloudflare zone. Confirm once, repeat with a fresh preview, and check that existing records are retained. Use Resend's status check before enabling.
- Subscribe with a staging address, confirm the message and exercise the scheduled digest. If you configured open tracking, open a tracked email and check the subscriber status after Resend delivers the signed webhook.
- View the raw public HTML for the matching host and confirm exactly one verification meta tag. Complete verification in Google. Confirm the GA4 tag in a fresh browser session and check that it disappears after disabling GA4.
- Check SEO Insights after enabling each reporting connection. Keep Google property/API access and provider credentials within the staging environment for these checks.

Provider references [Resend domain creation](https://resend.com/docs/api-reference/domains/create-domain), [Resend webhooks](https://resend.com/docs/api-reference/webhooks/create-webhook), [Cloudflare zone API](https://developers.cloudflare.com/api/resources/zones/methods/list/), [Cloudflare DNS record API](https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/create/), [Google ownership verification](https://support.google.com/webmasters/answer/9008080), and [Google Analytics tagging](https://developers.google.com/analytics/devguides/collection/ga4/tag-options).
