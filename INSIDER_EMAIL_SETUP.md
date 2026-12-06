# AIDEALSUK Insider email setup

## Production requirements

1. Configure sending under **Admin → Integrations → Resend and Cloudflare**. Receiving and the open-event webhook are optional. Follow the [setup and migration guide](docs/integrations/SETUP.md).
2. Set the Insider infrastructure variables in [DEPLOY.md](DEPLOY.md). Preserve the current `INSIDER_TOKEN_SECRET` during an upgrade so previously issued confirmation and unsubscribe links remain valid.
3. For a fresh deployment, generate independent link-signing and cron secrets with `openssl rand -hex 32` for each value.

## Daily schedule

The digest endpoint is:

```text
POST /api/v1/cron/insider-digest
Authorization: Bearer <INSIDER_CRON_SECRET>
```

It sends the summary for the GMT+12 calendar day that just ended. The production
PM2 configuration starts `websiteafiliate-insider-cron` automatically on every
deploy. The worker performs one idempotent catch-up run after deployment, then
runs daily at 12:00 UTC (midnight GMT+12). No server crontab setup is required.

Check scheduler output with:

```bash
pm2 logs websiteafiliate-insider-cron
```

The application sends through Resend's batch API in groups of 100 recipients. A per-day marker on each subscriber and a Resend idempotency key prevent ordinary cron retries from sending duplicate digests.
