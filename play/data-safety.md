# Play Console — Data safety draft

Fill **App content → Data safety** using these answers. Adjust if product behavior changes.

## Overview

- App collects data: **Yes**
- Data is encrypted in transit: **Yes** (HTTPS)
- Users can request deletion: **Yes** (email hello@opuskiln.com / account deletion flow)

## Data types collected

| Type | Collected | Shared | Purpose | Optional |
|------|-----------|--------|---------|----------|
| Email address | Yes | No (infra processors only) | Account management | No |
| Name / display name | Yes | With group members | App functionality | No |
| Phone number | Yes (if user adds) | With group members | App functionality | Yes |
| Photos (bill uploads) | Yes | With group members | App functionality | Yes |
| App activity (expense ledger actions) | Yes | With group members | App functionality | No |
| Financial info (expense amounts / UPI ID hints) | Yes | With group members | App functionality | UPI/phone optional |

Notes:

- UPI ID and phone are **user-entered profile hints**, not payment credentials we charge.
- We do **not** process card payments inside Settora.
- No advertising ID / ads SDK.
- No sale of data.

## Security practices

- Data encrypted in transit
- Account authentication required for personal ledger access
- Independent security review: No (unless you later obtain one)

## Children

- Not targeted at children; follow Families Policy defaults for a general audience finance utility.
