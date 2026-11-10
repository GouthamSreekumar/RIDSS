<div align="center">

# 🏎️ RIDSS — Race Intelligence Decision Support System

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Next.js](https://img.shields.io/badge/Next.js-15%2F16-000000.svg?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16+-316192.svg?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6.svg?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB.svg?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-3.4+-06B6D4.svg?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

**An enterprise-grade Formula 1 Team Operations & Decision Support Platform integrating real-time telemetry analysis, race strategy modeling, vehicle lifecycle management, and strict role-based access control.**

[Key Features](#-key-features) • [Architecture](#-architecture) • [Role Workspaces](#-role-based-workspaces) • [Tech Stack](#-tech-stack) • [Quick Start](#-quick-start) • [Testing](#-testing--verification)

---

</div>

## 📌 Overview

**RIDSS** (Race Intelligence Decision Support System) is a full-stack mission-control platform designed for Formula 1 teams. Powered by official FIA timing and car telemetry data via [FastF1](https://docs.fastf1.dev/), RIDSS bridges the gap between trackside engineering, factory strategy, garage mechanics, driver debriefs, and team management.

Built with high-frequency telemetry visualization, deterministic tire degradation modeling, comprehensive audit logging, and enterprise security, RIDSS empowers teams to make data-backed split-second calls under Grand Prix pressure.

---

## ⚡ Key Features

- **🏎️ Universal Interactive Track Map HUD**: Dynamic SVG track map supporting all championship circuits with cluster-aware corner callouts, quick-jump apex markers, synchronized scrub controls, and live position tracing.
- **📊 Physics-Anchored Telemetry Engine**: Authentic 2-pass kinematic velocity solver ($4.2\text{G}$ deceleration limit & traction curves) with curated flat-out corner filtering to eliminate phantom braking artifacts.
- **⏱️ Tire Degradation & Strategy Model v2**: Fuel-corrected degradation curves (excluding SC/VSC/in-laps/out-laps), stint length projections, dynamic pit window calculators, and multi-scenario comparison tools.
- **🔧 Vehicle Lifecycle & Component Health**: Automated vehicle health roll-ups (`Operational`, `Needs Attention`, `Critical`), component mileage/stress tracking, and maintenance dispatching with driver-pairing safety gates.
- **🛡️ Enterprise Security & RBAC**: HTTP-only secure cookie JWT authentication, CSRF double-submit protection, in-memory thread-safe RBAC caching, and audit logging across all state-changing endpoints.
- **🏁 Branded Mission-Control UI**: Dark motorsport aesthetic with custom Formula 1 typography, telemetry heatmaps, delta ribbons, and a seamless Red Bull Racing SVG loading transition.

---

## 🏛️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (Next.js 15/16)                 │
│      React 19 • TypeScript • Tailwind CSS • Framer Motion    │
│      Port: http://localhost:3000                            │
│                                                             │
│  ┌──────────────┐  ┌──────────────────┐  ┌───────────────┐  │
│  │ Route Guard  │  │ React Query (TQ) │  │  Interactive  │  │
│  │ (middleware) │  │   Axios Client   │  │   Track HUD   │  │
│  └──────────────┘  └──────────────────┘  └───────────────┘  │
└─────────────────────────────────────────────────────────────┘
                               │  HTTP / HTTPS
                               │  (JWT + CSRF Cookies)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    Backend (FastAPI & Python 3.11)          │
│      SQLAlchemy 2.0 (Async) • Pydantic v2 • FastF1 Engine   │
│      Port: http://localhost:8000                            │
│                                                             │
│  ┌──────────────┐  ┌──────────────────┐  ┌───────────────┐  │
│  │ CSRF + CORS  │  │    RBAC Cache    │  │ Kinematics &  │  │
│  │  Middleware  │  │  (Thread-Safe)   │  │ FastF1 Cache  │  │
│  └──────────────┘  └──────────────────┘  └───────────────┘  │
│                                                             │
│  ┌───────────────────────────────────────────────────────┐  │
│  │                     API Endpoints                     │  │
│  │  /auth  /admin  /team-manager  /race-engineer         │  │
│  │  /strategy-engineer  /mechanic  /driver  /notifications │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                               │  SQLAlchemy Async Engine
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 PostgreSQL 16 Database                      │
│      UUID PKs • Partial Unique Indexes • Alembic Migrations │
└─────────────────────────────────────────────────────────────┘
```

---

## 👥 Role-Based Workspaces

RIDSS provides tailored operational consoles for each Formula 1 team role:

| Role | Workspace Route | Key Capabilities |
| :--- | :--- | :--- |
| **Race Engineer** | `/race-engineer` | Session lap analysis, interactive circuit map HUD, synced Speed/RPM/Throttle/Brake traces, delta comparisons, lap notes, and PDF telemetry exports. |
| **Strategy Engineer** | `/strategy-engineer` | Degradation Model v2 (fuel-corrected pace drop), stint degradation curves, pit window solver, multi-strategy scenario comparisons, and weather overlays. |
| **Team Manager** | `/team-manager` | Driver-to-car roster assignments (with health constraints), team staff directory with tenure tracking, season calendar, and pairing history. |
| **Mechanic** | `/mechanic` | Vehicle health diagnostics, component wear tracking, scheduled/unscheduled maintenance logs, and emergency work orders. |
| **Driver** | `/driver` | Personalized telemetry debriefs, engineer report review, session performance history, and priority radio/strategy alerts. |
| **Administrator** | `/admin` | Single-team profile configuration, user account provisioning, DB-driven RBAC role/permission management, system health, and audit logs. |

---

## 💻 Tech Stack

### Frontend
- **Framework**: [Next.js](https://nextjs.org/) (App Router, Server & Client Components)
- **UI Library**: [React 19](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/)
- **State & Data Fetching**: [TanStack Query v5](https://tanstack.com/query/latest) (React Query), Axios
- **Animations & Icons**: [Framer Motion](https://www.framer.com/motion/), [Lucide React](https://lucide.dev/)
- **Charts & Telemetry**: Dynamic SVG Canvas, Matplotlib / ReportLab integration for PDF reports

### Backend
- **Framework**: [FastAPI](https://fastapi.tiangolo.com/) (Python 3.11+)
- **ORM & Database**: [SQLAlchemy 2.0](https://www.sqlalchemy.org/) (Asyncio), [asyncpg](https://github.com/MagicStack/asyncpg), PostgreSQL 16
- **Migrations**: [Alembic](https://alembic.sqlalchemy.org/)
- **Motorsport Data Engine**: [FastF1](https://github.com/theOehrly/Fast-F1) with MultiViewer API integration and disk caching
- **Security**: Passlib (Bcrypt), Python-Jose (JWT), Custom CSRF Double-Submit Middleware

### Testing & Quality Assurance
- **End-to-End**: Selenium WebDriver (15 automated test suites covering authentication, role boundaries, telemetry HUDs, and UI loading transitions)
- **Backend Testing**: Pytest, Pytest-Asyncio, HTTPX
- **Frontend Verification**: TypeScript Strict Mode (`tsc --noEmit`), ESLint

---

## 🚀 Quick Start

### Prerequisites
- **Python**: 3.11 or higher
- **Node.js**: 18.x or 20.x+ (npm or pnpm)
- **PostgreSQL**: 15 or 16 running locally or via Docker

---

### 1. Database Setup

Create a PostgreSQL database named `ridss`:
```sql
CREATE DATABASE ridss;
```

---

### 2. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create and activate virtual environment
python -m venv venv
# On Windows:
venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env
```

Ensure your `backend/.env` contains your database credentials and secrets:
```env
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/ridss
JWT_SECRET=your_super_secret_jwt_key_at_least_32_characters
CSRF_SECRET=your_super_secret_csrf_key_at_least_32_characters
ENVIRONMENT=development
CORS_ORIGINS=["http://localhost:3000"]
```

Run database migrations and seed initial roles and test users:
```bash
alembic upgrade head
python scripts/seed_db.py
```

Start the FastAPI backend server:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
*API docs will be live at `http://localhost:8000/api/docs`.*

---

### 3. Frontend Setup

```bash
# Navigate to frontend directory
cd ../frontend

# Install dependencies
npm install

# Start development server
npm run dev
```
*Open [http://localhost:3000](http://localhost:3000) to view the application.*

---

## 🔑 Default Test Accounts

After running `seed_db.py`, the following demo credentials are ready to use:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin@ridss.team` | `Admin@2025!` |
| **Team Manager** | `manager@ridss.team` | `Manager@2025!` |
| **Race Engineer** | `engineer@ridss.team` | `Engineer@2025!` |
| **Strategy Engineer** | `strategy@ridss.team` | `Strategy@2025!` |
| **Mechanic** | `mechanic@ridss.team` | `Mechanic@2025!` |
| **Driver** | `verstappen@ridss.team` | `Driver@2025!` |

---

## 🧪 Testing & Verification

### End-to-End Selenium Test Suite
The repository includes automated Selenium test suites covering authentication, role-based navigation, telemetry streaming, and error handling:

```bash
# Run the full Selenium E2E suite
pytest selenium_tests/
```

### Static Analysis & Verification
```bash
# Check frontend TypeScript types
cd frontend && npx tsc --noEmit

# Run backend unit and integration tests
cd backend && pytest
```

---

## 📁 Repository Structure

```
RIDSS/
├── backend/
│   ├── alembic/                # Database migrations
│   ├── app/
│   │   ├── api/v1/             # Modular REST API endpoints
│   │   ├── core/               # Security, CSRF, RBAC, and App Config
│   │   ├── models/             # SQLAlchemy ORM models
│   │   ├── schemas/            # Pydantic validation schemas
│   │   └── services/           # Telemetry provider, cache, and audit
│   └── scripts/                # Database seed and cache warmup utilities
├── frontend/
│   ├── app/                    # Next.js App Router (Public & Protected routes)
│   ├── components/             # Reusable UI widgets, HUDs, and navigation
│   ├── features/               # Auth, telemetry, and strategy state stores
│   ├── lib/                    # API client and query configuration
│   └── public/                 # Static branding and icon assets
├── selenium_tests/             # Automated browser E2E test suites
├── DOCUMENT.md                 # Technical architecture specifications
├── PROGRESS.md                 # Development changelog and roadmap
└── README.md                   # Project overview & documentation
```

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">
  <sub>Built for precision, engineered for victory. 🏁</sub>
</div>
