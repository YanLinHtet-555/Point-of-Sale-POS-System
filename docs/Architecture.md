# System Architecture Document
## Point-of-Sale (POS) Management System
**Version:** 1.0  
**Date:** 2026-05-04  
**Status:** Released

---

## Table of Contents
1. Overview
2. High-Level Architecture
3. Component Architecture
4. Frontend Architecture
5. Backend Architecture
6. Database Architecture
7. Authentication and Authorization Architecture
8. Data Flow Diagrams
9. API Design
10. Deployment Architecture
11. Security Architecture
12. Key Design Decisions

---

## 1. Overview

The POS Management System is a three-tier web application consisting of:

- **Presentation tier** — React single-page application (SPA) served by nginx
- **Application tier** — Stateless REST API built with FastAPI (Python 3.12)
- **Data tier** — PostgreSQL 16 relational database

All three tiers run as Docker containers orchestrated by Docker Compose. The entire system is self-contained with no external service dependencies at runtime.

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Client Device (Browser)                                        │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  React SPA                                                │  │
│  │  • State management (useState / useEffect)                │  │
│  │  • axios HTTP client with JWT interceptor                 │  │
│  │  • @zxing/browser (camera barcode decoding)               │  │
│  └───────────────────────┬───────────────────────────────────┘  │
└──────────────────────────│──────────────────────────────────────┘
                           │  HTTP/HTTPS  (port 3000 or 443)
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  Container: pos-frontend                                        │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  nginx                                                    │  │
│  │  • Serves /usr/share/nginx/html (React dist bundle)       │  │
│  │  • try_files → /index.html  (SPA fallback routing)        │  │
│  │  • location /api → proxy_pass http://backend:8001         │  │
│  └───────────────────────┬───────────────────────────────────┘  │
└──────────────────────────│──────────────────────────────────────┘
                           │  HTTP  (Docker internal network)
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  Container: pos-backend  (port 8001)                            │
│                                                                 │
│  ┌─────────────────┐   ┌──────────────────────────────────────┐ │
│  │  start.py       │   │  FastAPI application                 │ │
│  │  • DB readiness │   │  • CORS middleware                   │ │
│  │  • Alembic      │   │  • HTTPBearer auth                   │ │
│  │    migrations   │   │  • 10 API routers (/api/v1/*)        │ │
│  │  • Seed scripts │   │  • SQLAlchemy ORM (pool_size=5)      │ │
│  │  • uvicorn      │──▶│  • Pydantic v2 validation            │ │
│  └─────────────────┘   └──────────────────┬───────────────────┘ │
└────────────────────────────────────────────│────────────────────┘
                                             │  PostgreSQL wire protocol
                                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  Container: pos-db  (port 5432, exposed as 5433 on host)        │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  PostgreSQL 16                                            │  │
│  │  • 14 tables, FK constraints, CHECK constraints           │  │
│  │  • Named volume: pos_db_data (persistent)                 │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. Component Architecture

### 3.1 Service Map

| Service | Container | Technology | Role |
|---------|-----------|-----------|------|
| Frontend | `pos-frontend` | React 18 + Vite + nginx:alpine | SPA delivery + API proxy |
| Backend | `pos-backend` | Python 3.12 + FastAPI + Uvicorn | Business logic + REST API |
| Database | `pos-db` | PostgreSQL 16 | Persistent data store |

### 3.2 Container Startup Sequence

```
docker compose up
       │
       ├─▶ pos-db starts
       │       └─ healthcheck: pg_isready every 5s (up to 10 retries)
       │
       └─▶ pos-backend starts  (depends_on: db, condition: service_healthy)
               └─ start.py executes:
                    1. wait_for_db()  — psycopg2 ping (30 retries, 1s apart)
                    2. alembic upgrade head  — apply pending migrations
                    3. seed.py  — insert default tenant if absent
                    4. seed_users.py  — insert default admin user if absent
                    5. exec uvicorn app.main:app --host 0.0.0.0 --port 8001

       pos-frontend starts independently (no dependency on backend)
               └─ nginx starts, envsubst injects BACKEND_URL into nginx.conf
```

### 3.3 Inter-Container Communication

All containers share the default Docker Compose bridge network. Communication uses container service names as hostnames:

| From | To | Host | Protocol |
|------|-----|------|----------|
| nginx (frontend) | FastAPI (backend) | `http://backend:8001` | HTTP/1.1 |
| FastAPI (backend) | PostgreSQL (db) | `postgresql://.../db:5432/...` | PostgreSQL wire protocol |

---

## 4. Frontend Architecture

### 4.1 Technology Stack

| Layer | Technology |
|-------|-----------|
| UI Framework | React 18 (functional components + hooks) |
| Build Tool | Vite 5 |
| HTTP Client | axios with request/response interceptors |
| Barcode Decoding | @zxing/browser 0.1.5 (BrowserMultiFormatReader) |
| Static Serving | nginx:alpine |
| Routing | Tab-based state (no URL router) |

### 4.2 Application Structure

```
frontend/src/
├── App.jsx               # Root: auth state, sidebar nav, tab rendering
├── api.js                # All API call functions (single axios instance)
├── index.css             # Global CSS variables + utility classes
├── pages/
│   ├── Login.jsx         # Email/password form → POST /auth/login
│   ├── Dashboard.jsx     # KPI cards + charts (admin only)
│   ├── POS.jsx           # Sell page: product grid + cart + checkout
│   ├── Products.jsx      # Product CRUD + catalog management modal
│   ├── Inventory.jsx     # Stock levels + restock form
│   ├── Sales.jsx         # Sales history with period filter
│   ├── Returns.jsx       # Return lookup + processing form
│   ├── Defects.jsx       # Defect records list
│   └── Users.jsx         # User management (admin only)
├── components/
│   └── BarcodeScanner.jsx  # Camera scan modal (ZXing + USB input)
└── __tests__/
    └── api.test.js       # Unit tests (Vitest + axios mock)
```

### 4.3 State Management Pattern

The application uses React's built-in hooks only — no external state library (no Redux, no Zustand). Each page manages its own local state. Shared state (auth user, current tab) lives in `App.jsx`.

```
App.jsx
├── user (useState)        — logged-in user object from sessionStorage
├── tab (useState)         — active navigation tab
│
└── Each page component:
    ├── data states        — products[], categories[], etc.
    ├── form state         — controlled inputs via single form object
    ├── error/loading state
    └── modal visibility state
```

### 4.4 Authentication Flow (Frontend)

```
Login form submit
      │
      ▼
POST /api/v1/auth/login
      │
      ├── 401 → show error message (wrong credentials)
      │
      └── 200 → { access_token, role, name, permissions }
                    │
                    ├── sessionStorage.setItem("token", access_token)
                    ├── sessionStorage.setItem("user", JSON.stringify({role, name, permissions}))
                    └── App state: setUser({role, name, permissions})

Every subsequent API call:
      │
      ▼
axios request interceptor
      └── reads sessionStorage.getItem("token")
          └── sets Authorization: Bearer <token>

axios response interceptor:
      └── on 401 + token exists → sessionStorage.clear() + window.location.reload()
```

### 4.5 Barcode Scanning Architecture

Two scan modes are supported, both feeding into the same handler:

```
Physical USB scanner (keyboard HID emulation):
    User scans → characters typed into focused <input> → onKeyDown(Enter) fires

Camera-based scanning (ZXing):
    User clicks "📷 Enable Camera Scanning"
         │
         ▼
    navigator.mediaDevices.getUserMedia({ video: true })  ← HTTPS required
         │
         ▼
    BrowserMultiFormatReader.listVideoInputDevices()
         │
         ▼
    decodeFromVideoDevice(deviceId, videoRef)  ← continuous stream decode
         │
    ZXing callback (outside React event system):
         └── setPendingScan(code)   ← minimal state write only
                  │
                  ▼
         useEffect([pendingScan])   ← runs inside React lifecycle
                  └── form population / product lookup
```

The two-step pattern (ZXing callback → `setPendingScan` → `useEffect`) is used because ZXing callbacks fire outside React's event system. Direct state writes from the callback can produce stale closures or missed renders.

### 4.6 Role-Based UI

Tab visibility and feature access are determined at the frontend by the user's role and permissions list:

```javascript
// Default tabs by role
Admin:  ["Dashboard", "Sell", "Sales History", "Returns",
         "Products", "Inventory", "Defects", "Users"]
Staff:  ["Sell", "Returns", "Products"]

// Custom permissions override defaults (both roles)
// Example: staff with permissions=["Sell","Sales History","Returns"]
//   → sees exactly those three tabs
```

API-level enforcement is independent (the backend validates role on every request).

---

## 5. Backend Architecture

### 5.1 Technology Stack

| Layer | Technology |
|-------|-----------|
| API Framework | FastAPI 0.110+ |
| ASGI Server | Uvicorn |
| ORM | SQLAlchemy 2.0 (declarative mapped columns) |
| Schema Migrations | Alembic 1.13+ |
| Data Validation | Pydantic v2 |
| Auth | python-jose (JWT HS256) + bcrypt |
| Config | pydantic-settings (env var loading) |

### 5.2 Application Structure

```
backend/
├── start.py              # Entrypoint: DB wait → migrate → seed → uvicorn
├── seed.py               # Insert default tenant (UUID 0...0001)
├── seed_users.py         # Insert default admin user if none exists
├── alembic/
│   ├── env.py
│   └── versions/         # 0001 … 0009 migration files
├── app/
│   ├── main.py           # FastAPI app: CORS middleware, include v1 router
│   ├── config.py         # Settings: DATABASE_URL, SECRET_KEY, APP_ENV
│   ├── database.py       # SQLAlchemy engine + SessionLocal + Base + get_db
│   ├── core/
│   │   ├── deps.py       # get_current_user, require_admin, DEFAULT_TENANT_ID
│   │   └── security.py   # hash_password, verify_password, create/decode JWT
│   ├── models/           # SQLAlchemy ORM model classes
│   │   ├── tenant.py
│   │   ├── user.py
│   │   ├── product.py
│   │   ├── catalog.py    # Category, Unit, ProductName
│   │   ├── order.py      # Order, OrderItem
│   │   ├── return_order.py # Return, ReturnItem
│   │   ├── defect.py
│   │   ├── inventory_log.py
│   │   ├── customer.py
│   │   ├── payment.py
│   │   └── __init__.py   # Imports all models (registers with Base)
│   ├── schemas/          # Pydantic request/response schemas
│   │   ├── auth.py
│   │   ├── product.py
│   │   ├── order.py
│   │   └── user.py
│   └── api/v1/
│       ├── router.py     # Aggregates all sub-routers + /health
│       ├── auth.py
│       ├── products.py
│       ├── catalog.py    # categories_router, units_router, product_names_router
│       ├── sales.py
│       ├── inventory.py
│       ├── returns.py
│       ├── defects.py
│       ├── dashboard.py
│       └── users.py
└── tests/
    ├── conftest.py       # SQLite in-memory DB, fake admin/staff users
    ├── test_auth.py
    ├── test_products.py
    ├── test_catalog.py
    ├── test_sales.py
    ├── test_inventory.py
    ├── test_returns.py
    └── test_users.py
```

### 5.3 Request Lifecycle

```
HTTP Request
      │
      ▼
FastAPI routing (matches path + method)
      │
      ▼
Dependency injection:
  ├── get_db()           → opens SQLAlchemy session (yields, closes on response)
  ├── get_current_user() → validates JWT, queries User by sub claim
  └── require_admin()    → wraps get_current_user, raises 403 if role ≠ "admin"
      │
      ▼
Pydantic request body validation
      │
      ├── validation error → 422 Unprocessable Entity (automatic)
      │
      ▼
Route handler function
      ├── Business logic
      ├── SQLAlchemy ORM queries (scoped to user.tenant_id)
      ├── db.add() / db.commit() / db.refresh()
      │
      ├── IntegrityError → caught → 409 Conflict
      ├── Not found      → HTTPException(404)
      └── Auth failure   → HTTPException(403)
      │
      ▼
Pydantic response_model serialisation
      │
      ▼
JSON response
```

### 5.4 Database Connection Pool

```python
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,   # re-validate stale connections before use
    pool_size=5,          # persistent connections kept alive
    max_overflow=10,      # additional connections allowed under spike load
)
```

Each request gets a session from the pool via `get_db()`, which yields the session and guarantees closure in the `finally` block regardless of exceptions.

### 5.5 Router Map

| Prefix | Router | Auth |
|--------|--------|------|
| `/api/v1/auth` | auth.py | None (login is open) |
| `/api/v1/products` | products.py | `get_current_user` (list/create/update), `require_admin` (delete/toggle) |
| `/api/v1/categories` | catalog.py | `get_current_user` (list), `require_admin` (create/delete) |
| `/api/v1/units` | catalog.py | `get_current_user` (list), `require_admin` (create/delete) |
| `/api/v1/product-names` | catalog.py | `get_current_user` (list), `require_admin` (create/delete) |
| `/api/v1/sales` | sales.py | `get_current_user` |
| `/api/v1/inventory` | inventory.py | `require_admin` |
| `/api/v1/returns` | returns.py | `get_current_user` |
| `/api/v1/defects` | defects.py | `get_current_user` |
| `/api/v1/dashboard` | dashboard.py | `require_admin` |
| `/api/v1/users` | users.py | `require_admin` |
| `/api/v1/health` | router.py | None |

---

## 6. Database Architecture

### 6.1 Entity-Relationship Overview

```
tenants
  │
  ├──< users             (tenant_id FK)
  ├──< products          (tenant_id FK)
  ├──< categories        (tenant_id FK)
  ├──< units             (tenant_id FK)
  ├──< product_names     (tenant_id FK)
  ├──< orders            (tenant_id FK)
  │       └──< order_items   (order_id FK, product_id FK)
  ├──< returns           (tenant_id FK, order_id FK)
  │       └──< return_items  (return_id FK, order_item_id FK, product_id FK)
  └──< defects           (tenant_id FK, product_id FK, return_id FK)

inventory_logs           (product_id FK, order_id FK nullable, user_id FK nullable)
customers                (standalone, customer_id FK on orders)
payments                 (order_id FK)
```

### 6.2 Table Definitions

#### `tenants`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| name | String | |
| created_at | DateTime | server_default: now() |

#### `users`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| tenant_id | UUID | FK → tenants.id CASCADE |
| name | String | nullable |
| email | String | unique |
| password_hash | String | nullable |
| role | String | server_default: 'staff', CHECK IN ('admin','staff') |
| permissions | Text | nullable — JSON array of allowed tab names |
| created_at | DateTime | server_default: now() |

#### `products`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| tenant_id | UUID | FK → tenants.id CASCADE |
| barcode | String | nullable |
| name | String | NOT NULL |
| category | String | nullable |
| unit | String | nullable |
| cost_price | Numeric(10,2) | nullable, server_default: 0.00 |
| price | Numeric(10,2) | NOT NULL, server_default: 0.00 |
| stock_qty | Integer | server_default: 0 |
| reorder_level | Integer | server_default: 5 |
| is_hidden | Boolean | NOT NULL, default: False |
| created_at | DateTime | server_default: now() |
| — | — | UNIQUE(tenant_id, barcode) |

#### `categories` / `units` / `product_names`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| tenant_id | UUID | FK → tenants.id CASCADE |
| name | String | NOT NULL |
| created_at | DateTime | server_default: now() |
| — | — | UNIQUE(tenant_id, name) |

#### `orders`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| tenant_id | UUID | FK → tenants.id CASCADE |
| customer_id | UUID | FK → customers.id, nullable |
| total_amount | Numeric(10,2) | server_default: 0.00 |
| discount | Numeric(10,2) | server_default: 0.00 |
| status | String | server_default: 'pending', CHECK IN ('pending','completed','cancelled') |
| receipt_code | String(12) | nullable |
| created_at | DateTime | server_default: now() |

#### `order_items`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| order_id | UUID | FK → orders.id CASCADE |
| product_id | UUID | FK → products.id |
| qty | Integer | NOT NULL, server_default: 1 |
| price | Numeric(10,2) | NOT NULL — price captured at sale time |

> **Note:** `price` on `order_items` is the selling price at the moment of sale, independent of the current product price. This preserves accurate sales history even after price changes.

#### `returns`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| tenant_id | UUID | FK → tenants.id CASCADE |
| order_id | UUID | FK → orders.id |
| total_refund | Numeric(10,2) | server_default: 0.00 |
| note | Text | nullable |
| created_at | DateTime | server_default: now() |

#### `return_items`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| return_id | UUID | FK → returns.id CASCADE |
| order_item_id | UUID | FK → order_items.id |
| product_id | UUID | FK → products.id |
| qty | Integer | NOT NULL |
| price | Numeric(10,2) | NOT NULL — price at time of original sale |
| disposition | String(20) | server_default: 'inventory' — 'inventory' or 'defect' |
| created_at | DateTime | server_default: now() |

#### `defects`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| tenant_id | UUID | FK → tenants.id CASCADE |
| product_id | UUID | FK → products.id |
| return_id | UUID | FK → returns.id, nullable |
| qty | Integer | |
| reason | Text | nullable |
| created_at | DateTime | server_default: now() |

#### `inventory_logs`
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| product_id | UUID | FK → products.id CASCADE |
| order_id | UUID | FK → orders.id, nullable |
| user_id | UUID | FK → users.id, nullable |
| change_qty | Integer | positive = add, negative = remove |
| type | String | CHECK IN ('sale','restock','adjustment','return') |
| note | String | nullable |
| created_at | DateTime | server_default: now() |

### 6.3 Migration History

| Revision | Description |
|----------|-------------|
| 0001 | Initial tables: tenants, users, products, orders, order_items, customers, payments |
| 0002 | Returns and return_items tables |
| 0003 | receipt_code column on orders |
| 0004 | Defects table |
| 0005 | cost_price column on products |
| 0006 | category and unit columns on products |
| 0007 | categories and units catalog tables |
| 0008 | is_hidden column on products |
| 0009 | product_names catalog table |

### 6.4 Tenant Isolation

All business data is scoped to a `tenant_id`. Every query in the backend filters by `user.tenant_id` extracted from the JWT. There is no API path to cross-tenant data. The current deployment uses a single hardcoded tenant (`DEFAULT_TENANT_ID = UUID("00000000-0000-0000-0000-000000000001")`).

---

## 7. Authentication and Authorization Architecture

### 7.1 Authentication Flow

```
POST /api/v1/auth/login
  Body: { email, password }
       │
       ▼
  DB lookup: SELECT user WHERE email = ?
       │
       ├── not found OR password mismatch → 401 Unauthorized
       │
       └── match → bcrypt.checkpw(plain, hash)
                        │
                        ▼
                  create_access_token({
                    sub: user.id,
                    role: user.role,
                    tenant_id: user.tenant_id,
                    exp: now + 480 minutes
                  })  — signed HS256 with SECRET_KEY
                        │
                        ▼
                  Return: { access_token, role, name, permissions }
```

### 7.2 Request Authorization Flow

```
Incoming request with Authorization: Bearer <token>
       │
       ▼
FastAPI HTTPBearer extracts token
       │
       ▼
get_current_user():
  decode_token(token)  ← jose.jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
       │
       ├── JWTError (invalid/expired) → 401
       │
       └── valid → extract sub (user UUID)
                        │
                        ▼
                  DB query: SELECT user WHERE id = sub
                        │
                        ├── not found → 401
                        └── found → return User object
                                        │
                                        ▼
                               Route handler receives User
                               All queries filtered by user.tenant_id

For admin-only routes:
       │
       ▼
require_admin(user: User = Depends(get_current_user)):
       ├── user.role == "staff" → 403 Forbidden
       └── user.role == "admin" → return User (proceed)
```

### 7.3 Token Properties

| Property | Value |
|----------|-------|
| Algorithm | HS256 (HMAC-SHA256) |
| Expiry | 480 minutes (8 hours) |
| Claims | `sub` (user UUID), `role`, `tenant_id`, `exp` |
| Storage | Browser `sessionStorage` (cleared on tab close) |
| Transport | `Authorization: Bearer <token>` header |

### 7.4 Password Security

- Hashing: bcrypt with randomly generated salt (cost factor: default gensalt, ≈12 rounds)
- Verification: `bcrypt.checkpw()` — constant-time comparison prevents timing attacks
- Plain-text passwords are never stored or logged

---

## 8. Data Flow Diagrams

### 8.1 Checkout (Sale) Flow

```
Staff/Admin selects products and clicks "Checkout"
       │
       ▼
POST /api/v1/sales/checkout
  { items: [{product_id, qty}], discount }
       │
       ▼
For each item:
  SELECT product WHERE id = ? AND tenant_id = ?
       ├── not found → 404
       └── product.stock_qty < qty → 400 (Insufficient stock)
       │
       ▼
Validate discount ≤ total
       │
       ▼
BEGIN TRANSACTION
  INSERT orders (id, tenant_id, total_amount, discount, status='completed', receipt_code)
  INSERT order_items × N (order_id, product_id, qty, price=product.price)
  (stock_qty decremented implicitly — stock is managed via restock/return, not sale deduction)
COMMIT
       │
       ▼
Return { id, receipt_code, total_amount, discount, items[] }
       │
       ▼
Frontend displays receipt modal
```

> **Note:** Stock quantity is **not** automatically decremented on sale in the current implementation. Stock is managed explicitly via the Inventory restock function and return inventory increments. This is an architectural simplification for the MVP.

### 8.2 Return Processing Flow

```
Staff enters receipt code
       │
       ▼
GET /api/v1/returns/lookup/{receipt_code}
  → returns order with each item's qty and already-returned qty
       │
       ▼
Staff selects items, splits qty into inventory_qty + defect_qty
       │
       ▼
POST /api/v1/returns/
  { order_id, items: [{order_item_id, inventory_qty, defect_qty}], note }
       │
       ▼
Validate: already_returned + new_qty ≤ original_qty (per item)
       │
       ▼
BEGIN TRANSACTION
  INSERT returns (order_id, total_refund, note)
  For each item:
    If inventory_qty > 0:
      INSERT return_items (disposition='inventory')
      UPDATE products SET stock_qty += inventory_qty
      INSERT inventory_logs (type='return')
    If defect_qty > 0:
      INSERT return_items (disposition='defect')
      INSERT defects (product_id, return_id, qty, reason)
COMMIT
       │
       ▼
Return { id, total_refund, items_count }
```

### 8.3 Dashboard Aggregation Flow

```
GET /api/v1/dashboard/
       │
       ▼
6 parallel SQL aggregations (SQLAlchemy queries):
  ├── today_stats     → SUM(total_amount), COUNT(id) WHERE date = today
  ├── week_stats      → SUM, COUNT WHERE date >= week_start
  ├── month_stats     → SUM, COUNT WHERE date >= month_start
  ├── year_stats      → SUM, COUNT WHERE date >= year_start
  ├── returns_stats   → COUNT, SUM(total_refund) WHERE year + month
  └── defects_stats   → COUNT, SUM(qty), SUM(qty × product.price)
       │
       ▼
Profit calculation:
  cost_subquery = SELECT order_id, SUM(qty × cost_price) FROM order_items
                  JOIN products GROUP BY order_id
  year_cost = SUM(cost_subquery) WHERE order in year
  est_profit = year_sales - year_cost
       │
       ▼
Low-stock query:
  SELECT products WHERE stock_qty <= reorder_level ORDER BY stock_qty
       │
       ▼
Return combined JSON object
```

---

## 9. API Design

### 9.1 Design Principles

- **RESTful**: Resources are nouns (`/products/`, `/sales/`, `/returns/`); HTTP verbs for actions
- **Versioned**: All routes under `/api/v1/` prefix
- **Consistent HTTP status codes**:
  - 200 OK (read/update)
  - 201 Created (new resource)
  - 204 No Content (delete)
  - 400 Bad Request (business rule violation)
  - 401 Unauthorized (missing/invalid token)
  - 403 Forbidden (insufficient role)
  - 404 Not Found
  - 409 Conflict (duplicate / FK violation)
  - 422 Unprocessable Entity (Pydantic validation failure)
- **Tenant-scoped**: All queries filtered by `user.tenant_id` from JWT

### 9.2 Complete Endpoint Reference

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/auth/login` | None | Issue JWT token |
| GET | `/api/v1/health` | None | DB health check |
| GET | `/api/v1/products/` | User | List products (hidden filtered for staff) |
| POST | `/api/v1/products/` | User | Create product |
| PUT | `/api/v1/products/{id}` | User | Update product |
| DELETE | `/api/v1/products/{id}` | Admin | Delete product |
| PATCH | `/api/v1/products/{id}/visibility` | Admin | Toggle is_hidden |
| GET | `/api/v1/categories/` | User | List categories |
| POST | `/api/v1/categories/` | Admin | Create category |
| DELETE | `/api/v1/categories/{id}` | Admin | Delete category |
| GET | `/api/v1/units/` | User | List units |
| POST | `/api/v1/units/` | Admin | Create unit |
| DELETE | `/api/v1/units/{id}` | Admin | Delete unit |
| GET | `/api/v1/product-names/` | User | List product names |
| POST | `/api/v1/product-names/` | Admin | Create product name |
| DELETE | `/api/v1/product-names/{id}` | Admin | Delete product name |
| GET | `/api/v1/sales/` | User | List orders (period filter) |
| POST | `/api/v1/sales/checkout` | User | Create sale |
| GET | `/api/v1/sales/{id}` | User | Get single order |
| POST | `/api/v1/inventory/{id}/restock` | Admin | Restock product |
| GET | `/api/v1/returns/` | User | List returns |
| GET | `/api/v1/returns/lookup/{code}` | User | Lookup order by receipt code |
| POST | `/api/v1/returns/` | User | Process return |
| GET | `/api/v1/defects/` | User | List defects |
| GET | `/api/v1/dashboard/` | Admin | KPI summary |
| GET | `/api/v1/dashboard/charts` | Admin | Chart data |
| GET | `/api/v1/users/` | Admin | List users |
| POST | `/api/v1/users/` | Admin | Create user |
| PUT | `/api/v1/users/{id}` | Admin | Update user |
| DELETE | `/api/v1/users/{id}` | Admin | Delete user |

### 9.3 Query Parameters

| Endpoint | Parameter | Values | Effect |
|----------|-----------|--------|--------|
| `GET /products/` | `all` | `true` / omit | Admin: include hidden products |
| `GET /sales/` | `period` | `today`, `week`, `month`, `year`, `all` | Filter by time range |

---

## 10. Deployment Architecture

### 10.1 Directory Structure

```
pos-mvp/
├── docker-compose.yml    # Service definitions + volume + network
├── .env                  # Secrets (not in git)
├── docs/                 # Architecture, SRS, SyRS documents
├── backend/
│   ├── Dockerfile        # python:3.12-slim, copies app, runs start.py
│   ├── requirements.txt
│   ├── start.py          # DB wait + migrate + seed + uvicorn
│   ├── seed.py
│   ├── seed_users.py
│   ├── alembic.ini
│   ├── alembic/
│   └── app/
└── frontend/
    ├── Dockerfile        # multi-stage: node:20-alpine build → nginx:alpine serve
    ├── nginx.conf.template
    ├── package.json
    └── src/
```

### 10.2 Build Process (Frontend — Multi-Stage)

```
Stage 1 (builder): node:20-alpine
  npm install
  npm run build  →  /app/dist/  (static HTML/CSS/JS bundle)

Stage 2 (runtime): nginx:alpine
  COPY /app/dist → /usr/share/nginx/html
  COPY nginx.conf.template
  CMD: envsubst injects $BACKEND_URL → /etc/nginx/conf.d/default.conf
       nginx -g 'daemon off;'
```

### 10.3 Environment Variables

| Variable | Container | Required | Description |
|----------|-----------|----------|-------------|
| `DB_USER` | db, backend | Yes | PostgreSQL username |
| `DB_PASSWORD` | db, backend | Yes | PostgreSQL password |
| `DB_NAME` | db, backend | Yes | PostgreSQL database name |
| `DATABASE_URL` | backend | Yes | Full psycopg2 connection URL |
| `SECRET_KEY` | backend | Yes | JWT signing secret (min 32 chars) |
| `APP_ENV` | backend | No | `production` or `development` |
| `BACKEND_URL` | frontend | No | Default: `http://backend:8001` |

### 10.4 Port Map

```
Host machine:
  :3000  →  pos-frontend:80   (user-facing web app)
  :5433  →  pos-db:5432       (direct DB access for admin/backup)
  :8001  →  pos-backend:8001  (API, for dev/debug; close in production)

Docker internal network:
  frontend → backend:8001   (nginx proxy)
  backend  → db:5432        (PostgreSQL)
```

---

## 11. Security Architecture

### 11.1 Defence Layers

```
Internet / LAN
       │
       ▼ (port 3000 or 443 only)
nginx (TLS termination if HTTPS configured)
       │
       ├─ Serves static files — no server-side execution
       ├─ Proxy /api/* only — all other paths serve index.html or 404
       │
       ▼
FastAPI backend
       ├─ JWT validation on every authenticated endpoint
       ├─ Tenant ID scoping on every DB query
       ├─ Role check (require_admin) on sensitive endpoints
       ├─ Pydantic validation — rejects malformed input with 422
       ├─ SQLAlchemy ORM — parameterised queries prevent SQL injection
       │
       ▼
PostgreSQL
       ├─ CHECK constraints enforce valid enum values at DB level
       ├─ UNIQUE constraints prevent duplicate catalog entries
       ├─ FK CASCADE ensures referential integrity
       └─ Not exposed on default port (mapped to 5433, should be firewalled)
```

### 11.2 What the System Does NOT Provide

- No rate limiting on login attempts (brute-force protection)
- No audit log of admin actions beyond inventory changes
- No HTTPS termination built-in (requires external nginx/Caddy/load balancer)
- No refresh token mechanism (session ends when JWT expires at 8 hours)
- No CSRF protection (SPA + JWT Bearer header is inherently CSRF-resistant)

---

## 12. Key Design Decisions

### 12.1 Tab-Based Navigation (No URL Router)
**Decision:** Use `useState` for active tab instead of React Router.  
**Rationale:** Simplicity for a kiosk/POS context where deep-linking and browser history are not required. Reduces bundle size and eliminates route guards.  
**Trade-off:** Browser back/forward buttons do not navigate between tabs; bookmarking a specific view is not possible.

### 12.2 Stateless JWT Authentication (No Refresh Tokens)
**Decision:** Single access token stored in `sessionStorage`, expires in 8 hours.  
**Rationale:** Eliminates the need for a refresh token table in the DB and a refresh endpoint. Suitable for shift-based POS usage where users log in at the start of a shift.  
**Trade-off:** Token cannot be revoked before expiry. Session is lost when browser tab closes.

### 12.3 Stock Not Decremented on Sale
**Decision:** `products.stock_qty` is not decremented by the checkout endpoint.  
**Rationale:** Stock management in the current MVP is explicit (admin restocks manually, returns restore stock). Auto-decrement would require careful transaction ordering and rollback logic.  
**Trade-off:** `stock_qty` reflects physically on-hand stock managed by the admin, not a live sold-vs-restocked calculation.

### 12.4 Price Captured at Time of Sale
**Decision:** `order_items.price` stores the product's selling price at checkout time.  
**Rationale:** Product prices change over time. Storing the sale price preserves accurate financial history and enables correct refund calculation on returns regardless of subsequent price updates.

### 12.5 Catalog as Managed Dropdown (Product Names, Categories, Units)
**Decision:** Product names, categories, and units are separate tables with admin-controlled lists, not free-text fields.  
**Rationale:** Prevents spelling inconsistencies and duplicate variations that make reporting unreliable. Enforces uniform product naming across all staff.  
**Trade-off:** Admin must pre-populate the catalog before staff can create products. Orphan handling (existing values not in the catalog) is preserved in the UI dropdown.

### 12.6 Single Tenant Per Deployment
**Decision:** `DEFAULT_TENANT_ID` is hardcoded; the tenant concept exists structurally but is not exposed in the UI.  
**Rationale:** Reduces complexity for the target market (single small business per installation). The tenant column on all tables is retained to allow future multi-tenancy without a schema migration.

### 12.7 SQLite for Tests, PostgreSQL for Production
**Decision:** Test suite uses SQLite in-memory via `create_engine("sqlite://")`.  
**Rationale:** Fast, zero-setup test execution without a running PostgreSQL instance. All test fixtures run in under 10 seconds.  
**Trade-off:** PostgreSQL-specific features (e.g., `server_default='false'` for boolean) behave differently in SQLite. Python-level `default=False` is added alongside `server_default` to maintain test compatibility.

### 12.8 ZXing Two-Step Scan Pattern
**Decision:** ZXing barcode callback writes only `setPendingScan(code)`; a `useEffect` does all subsequent state updates.  
**Rationale:** ZXing's `decodeFromVideoDevice` callback fires outside React's event batching system. Direct form state writes from the callback produce stale closures and missed re-renders. The two-step pattern keeps ZXing interaction minimal and processes results cleanly inside React's lifecycle.
