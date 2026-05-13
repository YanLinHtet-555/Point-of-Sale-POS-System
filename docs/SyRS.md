# System Requirements Specification (SyRS)
## Point-of-Sale (POS) Management System
**Version:** 1.0  
**Date:** 2026-05-04  
**Status:** Released

---

## Table of Contents
1. Introduction
2. System Overview
3. System Architecture
4. Hardware Requirements
5. Software Requirements
6. Network Requirements
7. Database Requirements
8. Security Requirements
9. Deployment Requirements
10. Operational Requirements
11. Interface Requirements
12. Constraints and Limitations

---

## 1. Introduction

### 1.1 Purpose
This System Requirements Specification (SyRS) defines the technical and operational requirements for the infrastructure, environment, and deployment of the POS Management System. It complements the Software Requirements Specification (SRS), which defines what the software shall do. This document defines the system that the software runs on.

### 1.2 Scope
This document covers:
- Server hardware or virtual machine requirements
- Operating system requirements
- Container runtime requirements
- Network topology and port configuration
- Database storage and backup requirements
- Security hardening at the system level
- Deployment and update procedures

### 1.3 System Identification
- **System Name:** POS Management System
- **Deployment Model:** Self-hosted, containerised (Docker Compose)
- **Components:** PostgreSQL database, FastAPI backend, React/nginx frontend

---

## 2. System Overview

The system consists of three containerised services orchestrated by Docker Compose:

| Service | Container | Image | Exposed Port |
|---------|-----------|-------|--------------|
| Database | `pos-db` | `postgres:16` | 5433 (host) → 5432 (container) |
| Backend API | `pos-backend` | Custom (Python 3.12 + FastAPI) | 8001 (host) → 8001 (container) |
| Frontend | `pos-frontend` | Custom (React + nginx) | 3000 (host) → 80 (container) |

All services are managed by a single `docker-compose.yml` and share a Docker network. The database state persists in a named Docker volume (`pos_db_data`). The frontend nginx configuration reverse-proxies `/api/` requests to the backend, so the browser only communicates with port 3000 (or 443 in HTTPS deployments).

```
Browser
  │
  ▼  :3000 / :443
┌────────────────────┐
│  nginx (frontend)  │
│  React SPA (static)│
└──────┬─────────────┘
       │ /api/*  →  http://backend:8001
       ▼
┌────────────────────┐
│  FastAPI backend   │
│  Python 3.12       │
└──────┬─────────────┘
       │  PostgreSQL protocol
       ▼
┌────────────────────┐
│  PostgreSQL 16     │
│  pos_db_data vol   │
└────────────────────┘
```

---

## 3. System Architecture

### 3.1 Component Roles

**PostgreSQL 16 (`pos-db`)**
- Authoritative data store for all application data
- Enforces referential integrity via foreign keys with `ON DELETE CASCADE`
- Enforces business rules via CHECK constraints (e.g., user role values)
- Enforces uniqueness via `UniqueConstraint` (e.g., tenant+barcode, tenant+category name)
- Persists data in Docker named volume `pos_db_data`

**FastAPI Backend (`pos-backend`)**
- Stateless REST API server on port 8001
- Handles authentication (JWT issuance and validation)
- Enforces authorisation (role-based access, tenant scoping)
- Executes all database queries via SQLAlchemy ORM
- Schema migrations managed by Alembic
- Uvicorn ASGI server

**React/nginx Frontend (`pos-frontend`)**
- Serves static React bundle (built by Vite)
- nginx reverse-proxies `/api/` to the backend service
- No server-side rendering; all logic runs in the browser

### 3.2 Data Flow

1. User authenticates → backend returns JWT stored in `sessionStorage`
2. Browser attaches JWT as `Authorization: Bearer <token>` on every API call
3. Backend validates JWT, extracts `tenant_id`, scopes all queries to that tenant
4. Results returned as JSON; React state updated; UI re-renders

### 3.3 Database Schema (Key Tables)

| Table | Description |
|-------|-------------|
| `tenants` | Top-level isolation boundary |
| `users` | Accounts with role (admin/staff) and optional permissions JSON |
| `products` | Product catalog with pricing, stock, barcode, visibility |
| `product_names` | Managed catalog of allowed product names |
| `categories` | Managed list of product categories |
| `units` | Managed list of measurement units |
| `orders` | Sales transactions (status = completed) |
| `order_items` | Line items per order |
| `returns` | Return transactions linked to orders |
| `return_items` | Individual returned lines with disposition |
| `defects` | Defective item records |
| `inventory_log` | Audit log of all stock changes |

---

## 4. Hardware Requirements

### 4.1 Minimum Server Specification (Local / Small Business)

| Component | Minimum |
|-----------|---------|
| CPU | 2 cores, x86-64 |
| RAM | 2 GB |
| Storage | 20 GB SSD (OS + Docker + database volume) |
| Network | 100 Mbps LAN |

### 4.2 Recommended Server Specification

| Component | Recommended |
|-----------|-------------|
| CPU | 4 cores, x86-64 |
| RAM | 4 GB |
| Storage | 50 GB SSD |
| Network | 1 Gbps LAN or cloud instance |

### 4.3 Client Devices

| Component | Requirement |
|-----------|------------|
| Browser | Chrome 110+, Edge 110+, Firefox 110+, Safari 16+ |
| Display | Minimum 1024 × 768 resolution |
| Barcode Scanner | USB HID (keyboard emulation) — no driver required |
| Camera (optional) | For camera-based scanning; requires HTTPS |

---

## 5. Software Requirements

### 5.1 Server Operating System

| Requirement | Specification |
|-------------|--------------|
| OS | Linux (Ubuntu 22.04 LTS or later recommended) or Windows Server 2019+ |
| Architecture | x86-64 |

### 5.2 Container Runtime

| Requirement | Specification |
|-------------|--------------|
| Docker Engine | 24.0 or later |
| Docker Compose | v2.20 or later (plugin form: `docker compose`) |

### 5.3 Backend Runtime (inside container)

| Component | Version |
|-----------|---------|
| Python | 3.12 |
| FastAPI | 0.110+ |
| SQLAlchemy | 2.0+ |
| Alembic | 1.13+ |
| Uvicorn | 0.29+ |
| python-jose | JWT signing |
| bcrypt | Password hashing |

### 5.4 Frontend Build (inside container)

| Component | Version |
|-----------|---------|
| Node.js | 20 LTS (build only) |
| Vite | 5+ |
| React | 18+ |
| nginx | 1.25+ (serving static files) |
| @zxing/browser | 0.1.5 (camera barcode decoding) |

---

## 6. Network Requirements

### 6.1 Local (LAN) Deployment

| Port | Service | Direction |
|------|---------|-----------|
| 3000 | Frontend (nginx) | Inbound from clients |
| 8001 | Backend API | Internal (nginx → backend only; should not be exposed to clients) |
| 5433 | PostgreSQL | Internal (backend → db only; should not be exposed to internet) |

Recommendation: firewall rules should block ports 8001 and 5433 from external access. Only port 3000 (or 443 for HTTPS) needs to be reachable by clients.

### 6.2 Cloud / Internet Deployment

For internet-accessible deployments, a TLS reverse proxy (e.g., nginx with Let's Encrypt, Caddy, or a cloud load balancer) must terminate HTTPS before traffic reaches the frontend container. Camera-based barcode scanning requires HTTPS — it will not work over plain HTTP in modern browsers.

Required DNS:
- A domain or subdomain resolving to the server's public IP

### 6.3 No External API Dependencies
The running system makes no outbound HTTP calls to third-party services. All communication is internal between containers on the Docker bridge network.

---

## 7. Database Requirements

### 7.1 Engine
- PostgreSQL 16 (exact version pinned in `docker-compose.yml`)

### 7.2 Configuration (via environment variables)

| Variable | Purpose |
|----------|---------|
| `POSTGRES_USER` | Database superuser name |
| `POSTGRES_PASSWORD` | Database superuser password (must be strong) |
| `POSTGRES_DB` | Database name |
| `DATABASE_URL` | Full connection string used by backend |

### 7.3 Persistence
- Database files stored in Docker named volume `pos_db_data`
- Volume survives container restarts and `docker compose down` (without `--volumes`)
- Volume is removed only by `docker compose down --volumes` (destructive)

### 7.4 Schema Management
- All schema changes applied via Alembic migrations
- Migrations run with: `docker compose exec backend alembic upgrade head`
- Current migration head: revision `0009` (product_names table)
- Migration files located at: `backend/alembic/versions/`

### 7.5 Backup Requirements
- Backups shall be taken using `pg_dump` before any migration or update:
  ```
  docker compose exec db pg_dump -U <user> <db_name> > backup_$(date +%Y%m%d).sql
  ```
- Minimum backup frequency: daily for active businesses
- Backup files shall be stored off the server (separate disk or cloud storage)

---

## 8. Security Requirements

### 8.1 Authentication Credentials

| Requirement | Detail |
|-------------|--------|
| JWT secret key | Set via `SECRET_KEY` environment variable; minimum 32 random characters |
| Password hashing | bcrypt (work factor ≥ 12); no plain-text passwords stored |
| Token expiry | 12 hours (configurable in backend security settings) |

### 8.2 Environment Variables
All secrets (database password, JWT secret key) shall be stored in a `.env` file that is:
- Never committed to version control (must be in `.gitignore`)
- Readable only by the process owner (chmod 600 on Linux)

Required `.env` variables:

| Variable | Description |
|----------|-------------|
| `DB_USER` | PostgreSQL username |
| `DB_PASSWORD` | PostgreSQL password |
| `DB_NAME` | PostgreSQL database name |
| `SECRET_KEY` | JWT signing secret |
| `APP_ENV` | `production` or `development` |
| `BACKEND_URL` | Internal backend URL for nginx proxy |

### 8.3 Network Security
- Port 5433 (PostgreSQL) and 8001 (backend) shall not be exposed to the public internet
- HTTPS (TLS 1.2+) shall be enforced for internet-facing deployments
- The nginx frontend container shall be the only public-facing service

### 8.4 Database Access
- The backend connects to PostgreSQL using a single application user
- That user shall have `SELECT`, `INSERT`, `UPDATE`, `DELETE` on application tables only
- No database superuser access from the application at runtime

### 8.5 Container Security
- Containers run as non-root users where possible
- `restart: unless-stopped` policy ensures automatic recovery from crashes
- Container images are built from official base images (Python 3.12-slim, nginx:alpine, postgres:16)

---

## 9. Deployment Requirements

### 9.1 Initial Deployment Steps

1. Install Docker Engine and Docker Compose plugin
2. Clone the application repository to the server
3. Create `.env` file with all required variables (see Section 8.2)
4. Build images: `docker compose build`
5. Start services: `docker compose up -d`
6. Apply database migrations: `docker compose exec backend alembic upgrade head`
7. Create the initial admin user (via admin seeding script or direct DB insert)
8. Verify health endpoint: `curl http://localhost:8001/api/v1/health`

### 9.2 Update Procedure

1. Pull latest code: `git pull`
2. Back up the database (see Section 7.5)
3. Rebuild changed images: `docker compose build`
4. Restart services: `docker compose up -d`
5. Apply any new migrations: `docker compose exec backend alembic upgrade head`
6. Verify application health

### 9.3 Rollback Procedure

1. Stop services: `docker compose down`
2. Restore database from backup if migrations were applied
3. Check out previous code version: `git checkout <previous-tag>`
4. Rebuild and restart: `docker compose build && docker compose up -d`

### 9.4 Health Check
- Docker healthcheck configured on `pos-db`: `pg_isready` every 5 seconds
- The backend depends on the database being healthy before starting (`condition: service_healthy`)
- Application health endpoint: `GET /api/v1/health` — returns `{"status": "ok", "db": "ok"}`

---

## 10. Operational Requirements

### 10.1 Availability
- The system is intended for business-hours operation; 24/7 availability is not required
- `restart: unless-stopped` Docker policy provides automatic recovery from process crashes

### 10.2 Monitoring
- Container logs accessible via: `docker compose logs -f [service]`
- Database connectivity monitored via built-in Docker healthcheck
- Low-stock alerts surfaced on the admin Dashboard — no external alerting system

### 10.3 Capacity
- Designed for up to 10 concurrent users
- Sales history API limited to 2,000 records per query; returns limited to 500 records
- Dashboard charts aggregate up to 3 years of order history

### 10.4 Log Retention
- Docker container logs retained per Docker's default log driver settings
- Application does not write to dedicated log files; all output goes to stdout/stderr

---

## 11. Interface Requirements

### 11.1 Internal Service Interfaces

| Interface | Protocol | From | To |
|-----------|----------|------|----|
| API requests | HTTP/1.1 JSON | nginx (frontend) | FastAPI (backend) |
| Database queries | PostgreSQL wire protocol | FastAPI (backend) | PostgreSQL |

### 11.2 External Interfaces (Client-Facing)

| Interface | Protocol | Port |
|-----------|----------|------|
| Web application | HTTP or HTTPS | 3000 (or 443 with TLS proxy) |
| USB barcode scanner | USB HID (keyboard emulation) | N/A — browser-native |
| Camera | `getUserMedia` Web API | N/A — browser-native, HTTPS required |

### 11.3 API Versioning
- All API endpoints are prefixed `/api/v1/`
- Breaking changes shall increment the version prefix to `/api/v2/`

---

## 12. Constraints and Limitations

| Constraint | Detail |
|------------|--------|
| Single tenant per deployment | Multi-tenant data model exists but one business per instance |
| No payment terminal integration | Cash handling is external to the system |
| No receipt printing API | Receipts are displayed on-screen; browser print function required for paper |
| No email or SMS notifications | Low-stock alerts are in-app only |
| COGS approximation | Dashboard profit uses current cost_price, not historical cost at sale time |
| Receipt code uniqueness | Based on UUID prefix; not cryptographically unique over very large order volumes |
| SQLite for tests only | Production must use PostgreSQL; SQLite is used in the test suite with compatibility workarounds |
| Camera scanning requires HTTPS | `getUserMedia` is blocked by modern browsers on non-HTTPS origins |
| Currency fixed to Myanmar Kyat | No multi-currency or FX support |
