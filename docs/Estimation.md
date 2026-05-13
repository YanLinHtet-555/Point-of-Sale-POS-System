# Infrastructure & Cost Estimation — NetXQuad POS

> Based on actual database schema (15 tables, PostgreSQL 16).
> Calculations use real row sizes from SQLAlchemy models.

---

## 1. Database Row Size Analysis

### Per Transaction Cost

| Table | Columns | Avg Row Size | Rows per Sale |
| --- | --- | --- | --- |
| `orders` | id, tenant\_id, total\_amount, discount, status, receipt\_code, branch\_id, created\_at | ~200 B | 1 |
| `order_items` | id, order\_id, product\_id, qty, price | ~120 B | avg 3 items |
| `inventory_logs` | id, product\_id, order\_id, user\_id, change\_qty, type, note, created\_at | ~150 B | 1 per item = 3 |
| `payments` | id, order\_id, amount, method, paid\_at | ~100 B | 1 |
| **Raw subtotal** | | | **~1.1 KB** |
| + PostgreSQL overhead (indexes, WAL, page padding ~35%) | | | **~1.5 KB** |

### Per Return Cost (approx. 5% of sales)

| Table | Avg Row Size | Rows per Return |
| --- | --- | --- |
| `return_orders` | ~150 B | 1 |
| `return_items` | ~120 B | avg 2 |
| `defects` | ~100 B | 0–1 |
| **Return subtotal** | | **~500 B per return** |

**Effective average per transaction: ~1.53 KB**
_(1.5 KB sale + 5% × 0.5 KB return)_

### Static Data Baseline (one-time, grows slowly)

| Table | Estimated Rows | Estimated Size |
| --- | --- | --- |
| `products` | 100–500 | 100–500 KB |
| `users` | 2–20 | ~5 KB |
| `branches` | 1–5 | ~1 KB |
| `categories` / `units` / `product_names` | 10–50 each | ~10 KB |
| `customers` | 0–1 000 | ~200 KB |
| PostgreSQL system tables + indexes baseline | — | ~5 MB |
| **Total static baseline** | | **~6 MB** |

---

## 2. Database Growth by Business Volume

| Business Size | Daily Transactions | DB / Day | DB / Month | DB / Year | DB at 3 Years |
| --- | --- | --- | --- | --- | --- |
| Small shop (1 branch) | 50 | 75 KB | 2.3 MB | 27 MB | **81 MB** |
| Medium shop (1–2 branches) | 150 | 225 KB | 6.8 MB | 81 MB | **243 MB** |
| Busy shop (2–3 branches) | 300 | 450 KB | 13.5 MB | 162 MB | **486 MB** |
| Large multi-branch | 600 | 900 KB | 27 MB | 324 MB | **972 MB** |

> Add the ~6 MB static baseline to all figures above.

### Free Tier Runway

| Provider | Free DB Limit | Small Shop (50/day) | Medium Shop (150/day) |
| --- | --- | --- | --- |
| Supabase Free | 500 MB | **~18 years** | **~6 years** |
| Neon Free | 512 MB | **~18 years** | **~6 years** |
| Fly.io Free | 1 GB (shared) | **~36 years** | **~12 years** |

---

## 3. Server Resource Requirements

### Backend — FastAPI + Uvicorn

| Concurrent Staff | RAM Required | CPU | Notes |
| --- | --- | --- | --- |
| 1–3 | 128–256 MB | 0.25 vCPU | Idle ~80 MB, spikes on checkout |
| 5–10 | 256–512 MB | 0.5 vCPU | Comfortable for single branch |
| 10–30 | 512 MB – 1 GB | 1 vCPU | Multi-branch with filters |
| 30+ | 1–2 GB | 2 vCPU | High concurrency, real-time dashboard |

### Frontend — React (Nginx static)

| Load | Bandwidth / Month | Server Needed |
| --- | --- | --- |
| Any | ~1–5 GB | None — host as static files on Vercel/Netlify free tier |

### PostgreSQL Database

| Daily Transactions | Min RAM for DB | Recommended |
| --- | --- | --- |
| < 200 | 256 MB | 512 MB |
| 200–500 | 512 MB | 1 GB |
| 500+ | 1 GB | 2 GB |

---

## 4. Hosting Options & Monthly Cost

### Free Tier — Testing / Demo / Early Launch

| Provider | Database | Backend | Frontend | Monthly Cost | Limitation |
| --- | --- | --- | --- | --- | --- |
| **Supabase Free + Vercel** | 500 MB PostgreSQL | Supabase Edge / external | Vercel (free) | **$0** | Backend pauses after 7 days idle |
| **Neon + Fly.io + Vercel** | 512 MB PostgreSQL | Fly.io (free tier) | Vercel (free) | **$0** | 256 MB RAM, cold starts |
| **Local Docker (current)** | Unlimited (local disk) | Local machine | Local Nginx | **$0** | No remote access |

### Paid Tier — Production

| Stack | Database | Backend Server | Frontend | Monthly Cost | Best For |
| --- | --- | --- | --- | --- | --- |
| **Render Starter** | 1 GB PostgreSQL ($7) | Starter web service ($7) | Vercel free | **~$14/mo** | Small shop, always-on |
| **Railway** | Included (usage-based) | Usage-based compute | Vercel free | **~$5–15/mo** | Flexible, pay-as-you-go |
| **Supabase Pro** | 8 GB PostgreSQL, backups | External or included | Vercel free | **$25/mo** | Clean all-in-one, good dashboard |
| **Fly.io** | Supabase/Neon free DB | 1 CPU, 256 MB ($1.94/mo) | Vercel free | **~$2–5/mo** | Cheapest always-on option |
| **DigitalOcean** | Managed DB 1 GB ($15) | 1 GB Droplet ($6) | Droplet Nginx | **~$21/mo** | Full control, predictable cost |
| **AWS (free tier → paid)** | RDS t3.micro free 1 yr | t3.micro free 1 yr | S3 + CloudFront | **$0 → ~$25/mo** | Scales well, complex setup |

---

## 5. Recommended Setup by Stage

| Stage | Description | Recommended Stack | Estimated Cost |
| --- | --- | --- | --- |
| **Phase 1** | Testing & demo, internal only | Local Docker (current setup) | **$0** |
| **Phase 2** | Launch, 1 branch, 1–5 staff | Supabase Free + Vercel | **$0** |
| **Phase 3** | Stable production, 1–2 branches | Railway or Render ($14/mo) | **$5–15/mo** |
| **Phase 4** | Growing, 3+ branches, 10+ staff | Supabase Pro + Vercel | **$25/mo** |
| **Phase 5** | Scale, high volume, SLA needed | DigitalOcean managed stack | **$40–60/mo** |

---

## 6. Annual Cost Summary

| Scenario | Year 1 | Year 2 | Year 3 | DB Size at End |
| --- | --- | --- | --- | --- |
| Free tier (< 150 tx/day) | $0 | $0 | $0 | < 250 MB ✓ within free |
| Render Starter (150–300 tx/day) | $168 | $168 | $168 | < 500 MB |
| Supabase Pro (300–600 tx/day) | $300 | $300 | $300 | < 1 GB |
| DigitalOcean (600+ tx/day) | $252 | $252 | $252 | 1–3 GB |

---

## 7. Key Notes

- **Backup**: Supabase Pro and DigitalOcean managed DB include automated daily backups. Free tiers do not — export manually with `pg_dump` weekly.
- **Uptime**: Free tiers (Supabase, Neon, Render free) pause or spin down after inactivity. For a retail shop that opens every day, this is usually fine — the first request after overnight takes 2–5 seconds to wake up.
- **Security**: Always use a strong `SECRET_KEY` (32+ random characters) and never expose the database port publicly.
- **Scaling**: This system can handle hundreds of concurrent users on a $14/month Render setup. The bottleneck will be the database before the backend.
- **Multi-branch**: Each additional branch adds negligible DB cost — branches themselves are tiny rows. The volume of transactions is the growth driver.
