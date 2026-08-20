# Webhooks

Webhooks notify your server in real time when something happens in Acme Scheduler, so you can sync bookings to your own database, CRM, or chat tool.

## Setting up an endpoint

Go to **Settings → Developers → Webhooks** and add an HTTPS URL. Choose which events to receive and save. Each endpoint gets its own signing secret, shown once. Use **Send test event** to deliver a sample payload to your endpoint before going live.

## Events

- `booking.created` — a new booking was confirmed
- `booking.rescheduled` — the time of a booking changed
- `booking.cancelled` — a booking was cancelled by either side
- `invitee.no_show` — a host marked the invitee as a no-show

Every payload is JSON with `id`, `type`, `created_at`, and a `data` object containing the booking, the event type, and the invitee.

## Verifying signatures

Each request carries an `X-Acme-Signature` header: an HMAC-SHA256 of the raw request body, using your endpoint's signing secret, hex encoded, plus an `X-Acme-Timestamp` header with the Unix time of the delivery. Recompute the HMAC over `timestamp + "." + body`, compare it to the header with a constant-time comparison, and reject requests whose timestamp is more than five minutes old to prevent replays.

## Retries and timeouts

Your endpoint must respond with a 2xx status within 10 seconds. Any other response or a timeout is treated as a failure. Acme retries failed deliveries up to five times with exponential backoff (roughly 1 minute, 5 minutes, 30 minutes, 2 hours, 12 hours). After the last failed attempt the delivery is marked failed and can be resent manually from the dashboard. Deliveries are not guaranteed to arrive in order, so use the `created_at` field to order events.
