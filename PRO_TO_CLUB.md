# Pro → Club: the Stripe settings you need to change

The code for switching a Pro subscription to Club is in place, but **it cannot
work until the customer portal allows it.** Stripe requires the target price to
be listed in the portal configuration, and both proration and what happens to a
running trial are properties of that configuration — not of the API call. So
this part cannot be done from code, and has not been touched.

Until these settings are changed, a Pro who clicks Club gets a clear refusal
(`upgrade_unavailable`) and is asked to email us. They are **not** sold a second
subscription — that is the behaviour this whole change exists to prevent.

## What the configuration looks like today

Read from live Stripe on 24 December 2026 (configuration `bpc_1TYO3F…`, "Default"):

| Setting | Now | Needed |
|---|---|---|
| `subscription_update.enabled` | `false` | `true` |
| `subscription_update.products` | *(none)* | must include the **Club** product with price `price_1TXcWHPJqd0y6tXmf0AclVdB` (€99/yr) |
| `subscription_update.default_allowed_updates` | `[]` | include `price` |
| `subscription_update.proration_behavior` | `none` | `create_prorations` |
| `subscription_update.trial_update_behavior` | `end_trial` | `continue_trial` |

Why each one:

- **enabled / products** — Stripe's API reference is explicit: the price passed
  to the update flow "must also be included in the configuration's
  `features.subscription_update.products`". Without it the flow is rejected.
- **proration_behavior** — `create_prorations` is what credits the unused part
  of the Pro period. Left at `none`, the customer pays the full €99 and the Pro
  time they already paid for is simply lost.
- **trial_update_behavior** — `continue_trial` keeps the existing trial end
  date. Left at `end_trial`, a coach four days into a Pro trial would be
  charged €99 the moment they upgraded. (This setting only exists from the
  2025-09-30 API version; we speak `2026-09-30.endive`, so it is available.)

No second trial is created either way: switching the price on an existing
subscription never starts a new one.

## Two ways to do it — I suggest the first

### 1. A separate configuration for upgrades only (recommended)

Create a **second** portal configuration with the settings above, leave the
Default exactly as it is, and put the new configuration's id in the Netlify
environment variable `STRIPE_PORTAL_UPGRADE_CONFIG_ID`.

The upgrade flow uses it; the ordinary billing portal — the one customers reach
to fix a card or cancel — keeps today's behaviour unchanged.

### 2. Change the Default configuration

Simpler, one place. But `subscription_update` then applies to the normal portal
too, so **every** customer gains a self-serve "change plan" option. That is a
behaviour change for existing customers, which is why I am not recommending it
without you deciding.

Where: Stripe Dashboard → Settings → Billing → Customer portal.
If you leave `STRIPE_PORTAL_UPGRADE_CONFIG_ID` unset, the code uses the Default
configuration, so option 2 needs no deploy.

## How to check it works

With no live customer involved: in the Stripe Dashboard, open any test-mode Pro
subscription and confirm the portal offers Club with a prorated amount. The
first real upgrade will also show up here as a `customer.subscription.updated`
event whose previous attributes contain `items`.

Nobody has ever upgraded Pro → Club, so there is no backlog to repair and no
customer waiting on this.
