# NetXQuad POS — Point of Sale MVP

A full-stack Point of Sale system built for small-to-medium retail businesses. Supports multi-branch operations, role-based access, barcode scanning, inventory management, sales analytics, and returns processing.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Features](#features)
- [Folder Structure](#folder-structure)
- [Software Architecture](#software-architecture)
- [API Reference](#api-reference)
- [Database Schema](#database-schema)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Running Tests](#running-tests)
- [Default Credentials](#default-credentials)

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, Axios, Recharts |
| Backend | FastAPI 0.115, Uvicorn, SQLAlchemy 2.0 |
| Database | PostgreSQL 16 |
| Auth | JWT (python-jose), bcrypt |
| Barcode | @zxing/browser |
| Containerization | Docker, Docker Compose |
| Testing | Vitest (frontend), pytest (backend) |
| Migrations | Alembic |

---

## Features

- **Point of Sale** — Cart-based checkout with barcode scanning, cash/banking payment, change calculation, and receipt printing
- **Product Management** — Full CRUD, category/unit/name catalog, stock visibility toggle, branch assignment
- **Inventory** — Restock tracking, reorder level alerts, inventory log
- **Sales History** — Filterable by date period and branch, detailed order view
- **Returns** — Lookup by receipt code, item-level return processing, disposition (restock vs defect)
- **Defects** — Track defective items from returned goods
- **Dashboard** — KPI cards (revenue, profit, returns, defects) with weekly/monthly/yearly charts
- **User Management** — Create staff/admin accounts, assign branch access, set per-user page permissions
- **Branch Management** — Multi-branch support with per-branch product and order filtering
- **Mobile View** — Toggle between desktop sidebar and mobile hamburger navigation

---

## Folder Structure

```text
pos-mvp/
├── docker-compose.yml          # Orchestrates all 3 services
├── .env                        # Root environment variables (DB credentials, secret key)
├── .env.example                # Template — copy to .env and fill in values
├── Database.sql                # SQL schema reference / backup
│
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI app entry point, CORS, router mount
│   │   ├── config.py           # Settings from environment variables
│   │   ├── database.py         # SQLAlchemy engine and session factory
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── router.py   # Aggregates all sub-routers
│   │   │       ├── auth.py     # POST /login
│   │   │       ├── users.py    # CRUD /users
│   │   │       ├── products.py # CRUD /products
│   │   │       ├── sales.py    # Checkout and sales history
│   │   │       ├── dashboard.py# KPIs and chart data
│   │   │       ├── inventory.py# Restock endpoint
│   │   │       ├── returns.py  # Return processing
│   │   │       ├── defects.py  # Defect listing
│   │   │       ├── catalog.py  # Categories, units, product names
│   │   │       └── branches.py # Branch CRUD
│   │   ├── core/
│   │   │   ├── deps.py         # Auth dependencies (get_current_user, require_admin)
│   │   │   └── security.py     # JWT creation/verification, bcrypt hashing
│   │   ├── models/             # SQLAlchemy ORM models
│   │   │   ├── user.py
│   │   │   ├── product.py
│   │   │   ├── order.py
│   │   │   ├── return_order.py
│   │   │   ├── defect.py
│   │   │   ├── inventory_log.py
│   │   │   ├── branch.py
│   │   │   ├── catalog.py      # Category, Unit, ProductName
│   │   │   ├── tenant.py
│   │   │   └── customer.py
│   │   └── schemas/            # Pydantic request/response models
│   │       ├── auth.py
│   │       ├── user.py
│   │       ├── product.py
│   │       └── order.py
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/           # Migration scripts (0001 → 0011)
│   ├── tests/
│   │   ├── conftest.py         # Shared fixtures (test DB, auth headers)
│   │   ├── test_auth.py
│   │   ├── test_users.py
│   │   ├── test_products.py
│   │   ├── test_sales.py
│   │   ├── test_returns.py
│   │   ├── test_inventory.py
│   │   └── test_catalog.py
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── start.py                # Docker entrypoint: waits for DB → migrations → seed → uvicorn
│   └── seed.py                 # Default tenant and product data seed
│
├── frontend/
│   ├── src/
│   │   ├── main.jsx            # ReactDOM entry point
│   │   ├── App.jsx             # Root component — auth state, tab routing, nav layout
│   │   ├── api.js              # Axios client with JWT interceptor
│   │   ├── index.css           # Global design tokens and utility classes
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── POS.jsx         # Point-of-Sale checkout screen
│   │   │   ├── Dashboard.jsx   # KPI cards and sales charts
│   │   │   ├── Products.jsx    # Product list and management
│   │   │   ├── Inventory.jsx   # Stock levels and restock
│   │   │   ├── Sales.jsx       # Sales history
│   │   │   ├── Returns.jsx     # Return processing
│   │   │   ├── Defects.jsx     # Defect tracking
│   │   │   └── Users.jsx       # User and branch management
│   │   └── components/
│   │       └── BarcodeScanner.jsx
│   ├── vite.config.js          # Dev proxy: /api → backend:8001
│   ├── Dockerfile              # Multi-stage: Node build → Nginx serve
│   └── package.json
│
└── docs/
    ├── Architecture.md
    ├── SRS.md                  # Software Requirements Specification
    └── SyRS.md                 # System Requirements Specification
```

---

## Software Architecture

### Overview

```text
┌─────────────────────────────────────────────────────┐
│                    Browser / Client                  │
│              React SPA (Vite → Nginx :3000)          │
└────────────────────────┬────────────────────────────┘
                         │ HTTPS / REST (JWT Bearer)
┌────────────────────────▼────────────────────────────┐
│               FastAPI Backend (:8001)                │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────┐ │
│  │  auth    │  │  CRUD    │  │  Business Logic    │ │
│  │  /login  │  │ endpoints│  │  checkout, returns │ │
│  └──────────┘  └──────────┘  └────────────────────┘ │
│               SQLAlchemy ORM (2.0)                   │
└────────────────────────┬────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────┐
│              PostgreSQL 16 (:5433)                   │
│         Multi-tenant, multi-branch schema            │
└─────────────────────────────────────────────────────┘
```

### Authentication Flow

1. User submits email + password to `POST /api/v1/auth/login`
2. Backend verifies bcrypt hash, issues a JWT (480-minute expiry)
3. Token stored in `sessionStorage` alongside user profile and permissions
4. All subsequent requests attach `Authorization: Bearer <token>`
5. FastAPI dependency `get_current_user` validates the token on every protected endpoint

### Role-Based Access

| Role | Backend access | Frontend tabs |
| --- | --- | --- |
| `admin` | All endpoints | All pages |
| `staff` | Limited (no user/branch management) | Sell, Returns, Products (customisable per-user) |

Staff users can also have custom per-page permissions stored as a JSON array on their user record.

### Multi-Tenancy & Multi-Branch

- Every database table carries a `tenant_id` foreign key — all queries filter by it automatically
- Products and orders carry an optional `branch_id`; staff assigned to a branch only see their branch's data
- Branches are managed by admins through the Users page

### Frontend Routing

`App.jsx` manages all routing as a single-page tab system (no URL-based routing). Navigation tabs are computed from the logged-in user's role and custom permissions at login time.

```text
App
├── Login          (unauthenticated)
└── Authenticated shell
    ├── Desktop layout (sidebar nav)
    └── Mobile layout  (hamburger + slide-in nav)
        ├── Dashboard
        ├── Sell (POS)
        ├── Sales History
        ├── Products
        ├── Inventory
        ├── Returns
        ├── Defects
        └── Users
```

---

## API Reference

Base URL: `http://localhost:8001/api/v1`

### Auth

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/login` | None | Returns JWT token and user profile |

### Users

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/users/` | Admin | List all users |
| POST | `/users/` | Admin | Create user |
| PUT | `/users/{id}` | Admin | Update user (name, role, password, permissions, branch) |
| DELETE | `/users/{id}` | Admin | Delete user |

### Products

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/products/` | Any | List products (staff filtered by branch) |
| POST | `/products/` | Admin | Create product |
| PUT | `/products/{id}` | Admin | Update product |
| DELETE | `/products/{id}` | Admin | Delete product |
| PATCH | `/products/{id}/visibility` | Admin | Toggle hidden/visible |

### Sales

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/sales/checkout` | Any | Create order (cart → order + inventory deduction) |
| GET | `/sales/` | Any | List orders (filter: `period`, `branch_id`) |
| GET | `/sales/{order_id}` | Any | Order detail with line items |

### Dashboard

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/dashboard/` | Admin | KPI summary (revenue, profit, returns, defects) |
| GET | `/dashboard/charts` | Admin | Trend data (daily/weekly/monthly/yearly) |

### Inventory

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/inventory/{product_id}/restock` | Admin | Add stock, log change |

### Returns

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/returns/` | Any | List return orders |
| POST | `/returns/` | Any | Process a return |
| GET | `/returns/lookup/{receipt_code}` | Any | Find order by receipt code |

### Defects

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/defects/` | Any | List defects |

### Catalog

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET/POST/DELETE | `/categories/` | Any/Admin | Category management |
| GET/POST/DELETE | `/units/` | Any/Admin | Unit management |
| GET/POST/DELETE | `/product-names/` | Any/Admin | Product name management |

### Branches

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/branches/` | Any | List branches |
| POST | `/branches/` | Admin | Create branch |
| PUT | `/branches/{id}` | Admin | Update branch |
| DELETE | `/branches/{id}` | Admin | Delete branch |

---

## Database Schema

### Key Tables

| Table | Purpose |
| --- | --- |
| `tenants` | Top-level multi-tenancy grouping |
| `users` | Staff and admin accounts, role, branch assignment, custom permissions |
| `branches` | Physical store locations |
| `products` | SKUs with price, cost, stock, category, unit, barcode |
| `orders` | Completed sales transactions |
| `order_items` | Line items per order |
| `return_orders` | Return transactions linked to original order |
| `return_items` | Line items per return |
| `defects` | Defective items sourced from returns |
| `inventory_logs` | Audit trail for stock changes (restock, sale, return) |
| `categories` | Product category lookup (per-tenant) |
| `units` | Unit of measure lookup (per-tenant) |
| `product_names` | Product name catalog (per-tenant) |
| `customers` | Customer records with loyalty points |

### Migration History

Migrations live in `backend/alembic/versions/` and run automatically on container start:

| Migration | Change |
| --- | --- |
| 0001 | Initial tables — tenants, users, products, orders, payments |
| 0002 | Return orders and return items |
| 0003 | Receipt code on orders |
| 0004 | Defects table |
| 0005 | Product cost_price column |
| 0006 | Product category/unit string columns |
| 0007 | Category, Unit, ProductName lookup tables |
| 0008 | Product is_hidden flag |
| 0009 | ProductName FK on product |
| 0010 | Branches table |
| 0011 | Product branch_id foreign key |

---

## Getting Started

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running
- Git

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd pos-mvp
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set a strong `SECRET_KEY` and your preferred database password:

```env
DB_USER=postgres
DB_PASSWORD=your_secure_password
DB_NAME=pos_db
SECRET_KEY=replace-with-a-long-random-string
APP_ENV=production
```

### 3. Start all services

```bash
docker compose up --build
```

This will:
- Start PostgreSQL on port **5433**
- Run all Alembic migrations automatically
- Seed default admin/staff users and sample data
- Start the FastAPI backend on port **8001**
- Build and serve the React frontend via Nginx on port **3000**

### 4. Open the app

Visit [http://localhost:3000](http://localhost:3000)

---

## Environment Variables

| Variable | Where | Description |
| --- | --- | --- |
| `DB_USER` | root `.env` | PostgreSQL username |
| `DB_PASSWORD` | root `.env` | PostgreSQL password |
| `DB_NAME` | root `.env` | PostgreSQL database name |
| `SECRET_KEY` | root `.env` | JWT signing secret — keep this long and random |
| `APP_ENV` | root `.env` | `production` or `development` |
| `DATABASE_URL` | `backend/.env` | Full PostgreSQL connection string (local dev) |

---

## Running Tests

### Backend (pytest)

```bash
cd backend
pip install -r requirements.txt
pytest tests/ -v
```

### Frontend (Vitest)

```bash
cd frontend
npm install
npm run test
```

---

## Default Credentials

Seeded automatically on first startup:

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@example.com | admin123 |
| Staff | staff@example.com | staff123 |

> **Change these immediately in any non-local environment.**

---

## Development (without Docker)

### Backend

```bash
cd backend
pip install -r requirements.txt

# Set local DB connection
export DATABASE_URL=postgresql://postgres:password@localhost:5432/pos_db

# Run migrations
alembic upgrade head

# Start dev server
uvicorn app.main:app --reload --port 8001
```

### Frontend

```bash
cd frontend
npm install
npm run dev   # starts on http://localhost:5173
```

The Vite dev server proxies all `/api` requests to `http://localhost:8001` automatically.

---

## Docs

Additional documentation is in the `/docs` folder:

- `Architecture.md` — System design and component interaction
- `SRS.md` — Software Requirements Specification
- `SyRS.md` — System Requirements Specification
