# Troubleshooting

Common problems and the fastest way to fix them. If none of these help, email support@acmescheduler.example with your workspace URL and a screenshot.

## My booking page shows no available times

Check three things in the event type: the availability schedule has working hours on the days you expect, the date range (rolling days or fixed range) has not run out, and the buffer or minimum-notice settings are not hiding slots. Then confirm that your connected calendar is not marking the whole day as busy — all-day events set to "Busy" block the entire day.

## Bookings do not appear in my calendar

Open **Settings → Calendars** and look for a red "reconnect" badge; expired calendar permissions are the usual cause. Reconnect and the missing events are written back within a few minutes. Also make sure the correct calendar is marked as the default for new bookings.

## Invitees are not receiving emails

Confirmation and reminder emails are sent from notifications@acmescheduler.example. Ask the invitee to check spam. If you use a custom sending domain, verify that the SPF and DKIM records shown in **Settings → Email** are published correctly — the page shows a green check when they are.

## Times are shown in the wrong time zone

Booking pages display times in the invitee's browser time zone and let them switch. Hosts should check **Settings → Profile → Time zone**; the calendar connection does not override it.

## Webhook deliveries are failing

Your endpoint must return a 2xx status within 10 seconds. Look at the delivery log under **Settings → Developers → Webhooks** for the response code and body. Signature mismatches almost always mean the HMAC was computed over a parsed or re-serialized body instead of the raw bytes.
