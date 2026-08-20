# API keys

The Acme Scheduler REST API lets you read availability, create bookings, and manage event types from your own systems. Access is authenticated with API keys.

## Creating a key

Go to **Settings → Developers → API keys** and click **Create key**. Give the key a name and choose a scope: **Read** (list event types, bookings, and availability) or **Read & write** (also create, reschedule, and cancel bookings). The full key is shown exactly once — copy it to your secrets manager immediately. Keys prefixed `acme_live_` hit production data; keys prefixed `acme_test_` work against your workspace's sandbox.

## Using a key

Send the key in the `Authorization` header of every request:

```
curl https://api.acmescheduler.example/v1/bookings \
  -H "Authorization: Bearer acme_live_..."
```

The base URL is `https://api.acmescheduler.example/v1`. All responses are JSON.

## Rate limits

Each key is limited to 600 requests per minute. When you exceed the limit the API returns HTTP 429 with a `Retry-After` header; back off for the indicated number of seconds.

## Rotating and revoking keys

Keys never expire on their own. To rotate a key, create a new one, deploy it, then revoke the old key from the same page — revocation takes effect within 60 seconds. If you believe a key has leaked, revoke it immediately; bookings created with it remain valid.

## Who can manage keys

Workspace owners and admins can create and revoke keys on Pro, Team, and Enterprise. The Free plan does not include API access.
