# Go-live: Stripe, Resend, GitHub secrets

Owner-only steps. The app already has the webhook route and senders.

## 1) Stripe (test mode first)

Webhook URL (POST, raw body):

- `https://careerspal.com/api/stripe/webhook`
- `https://www.careerspal.com/api/stripe/webhook`

Events:

- `checkout.session.completed`
- `checkout.session.expired`

Vercel / `.env.local`:

- `STRIPE_SECRET_KEY` — `sk_test_...` until you are ready for live
- `STRIPE_WEBHOOK_SECRET` — `whsec_...` for **that** endpoint (test and live have different secrets)
- `NEXT_PUBLIC_SITE_URL` — `https://www.careerspal.com`

Test checkout (no real card):

1. `cd nextjs && npm run verify:go-live` (only runs against `sk_test_`)
2. Post a job, pay with Stripe test card `4242 4242 4242 4242`, any future expiry, any CVC
3. Confirm the listing moves to `pending_review` after the webhook

Live keys (`sk_live_` / live `whsec_`) only after that path works. Do not reuse the test webhook secret on live.

### Candidate Premium

New memberships: **$14.99 USD / month**, **$34.99 USD / 3 months**, **$89.99 USD / year**. Do not edit Prices that existing subscriptions already use. Create new Price objects and point checkout at those ids.

Checkout uses a catalog Price only when that Price is active, USD, and the matching amount and interval. Live checkout then stops. It does not create a new Stripe Price. Test checkout can still use an inline price when no current test Price id is set. No new API key.

Live Prices on product `prod_VbyROEccDit0Jh`: monthly `price_1UtTdZJXVdCq90R9dKr0qvoI` ($14.99), quarterly `price_1UtTdaJXVdCq90R9piJqcX5T` ($34.99 every 3 months), yearly `price_1UtTdaJXVdCq90R9VkcB4jEk` ($89.99). Live checkout uses those ids when `STRIPE_PREMIUM_PRICE_ID`, `STRIPE_PREMIUM_QUARTERLY_PRICE_ID`, and `STRIPE_PREMIUM_YEARLY_PRICE_ID` are empty. Leave the old Price objects in place so current subscriptions keep renewing at their existing amounts.

Test mode uses `STRIPE_BOARD_PRICE_ID` (monthly, $14.99), `STRIPE_BOARD_QUARTERLY_PRICE_ID` (every 3 months, $34.99), and `STRIPE_BOARD_YEARLY_PRICE_ID` (yearly, $89.99). Live checkout also needs `PREMIUM_CHECKOUT=1`, `PREMIUM_LIVE=1`, and `STRIPE_PREMIUM_SECRET_KEY`.

## 2) Resend (custom domain)

Vercel / `.env.local`:

- `RESEND_API_KEY`
- `RESEND_FROM` — `CareersPal <no-reply@careerspal.com>` (or the verified sender you already use)
- `ADMIN_NOTIFICATION_EMAIL` — `info@careerspal.com`

In [Resend → Domains](https://resend.com/domains) add `careerspal.com` (or keep `send.careerspal-email.com` if that domain is already verified). DNS at the registrar:

- SPF `TXT` as Resend shows (`include:amazonses.com` / Resend include)
- DKIM `CNAME` records Resend shows
- Optional DMARC `TXT` on `_dmarc.careerspal.com`

Until the domain is **Verified** in Resend, mail may be rejected. Code falls back to `CareersPal <no-reply@careerspal.com>`.

## 3) GitHub Actions secrets

See `.github/SECRETS.md`. Set the four names there. This machine cannot write GitHub secrets (`gh` is not installed here).

Match Vercel:

- `ALERTS_CRON_SECRET`
- `SOURCING_CRON_SECRET`
- `RESEND_API_KEY` / `RESEND_FROM`
- `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET`
