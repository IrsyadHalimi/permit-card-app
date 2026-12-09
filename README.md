# MinePass — Permit Card, SIMPER & KIMPER Issuance Studio

Full-stack employee & contractor safety card management system (**Mine Permit**, **SIMPER**, **KIMPER**, and **Contractor Permit**) with employee passport photo upload, customizable Front & Back CR80 templates, live card designer preview, and print-ready PDF output.

Built with **FastAPI + PostgreSQL + SQLAlchemy + Alembic + Pillow** and **React 19 + Vite + Tailwind CSS v4 (Clarity Grid Design System)**.

## Key Features
1. **4 Official Card Types with Dedicated Templates & Employee Photo**
   - **Mine Permit / Site ID Card** (Portrait CR80, Navy/Sky theme, Site Access Zones, Blood Type & Emergency Contact)
   - **SIMPER** (*Surat Izin Mengemudi Perusahaan* — Landscape CR80, Emerald theme, SIM Polisi class/number, Authorized Vehicle Matrix, Theory/Practical scores)
   - **KIMPER** (*Kartu Izin Mengoperasikan Peralatan* — Landscape CR80, Amber/Orange theme, SIO/Kemnaker certificate ref, Authorized Heavy Equipment & High-Risk Tasks)
   - **Contractor / Visitor Site Permit** (Portrait CR80, Slate/Cyan theme)
2. **Employee Photo Upload + Auto 3:4 Passport Cropping + Live Card Preview**
   - Uploads JPG/PNG/WEBP (max 10 MB), automatically center-crops to crisp 3:4 (`450×600`) passport dimensions using Pillow, and previews live on the card template before & after saving.
   - Update employee photos anytime on existing cards.
3. **Customizable Card Templates Studio & Authorized Units Master**
   - Create and customize templates (Portrait `54×85.6mm` or Landscape `85.6×54mm` CR80, Primary/Accent colors with presets, Company Header, Badge Label, Authority Signature Title, Back-Side Safety Rules, Active/Inactive).
   - Manage Master Authorized Vehicles (SIMPER), Equipment/High-Risk Competencies (KIMPER), and Site Access Zones.
4. **CR80 Front & Back Card Print / Save as PDF + QR Verification Matrix**
   - One-click **Print CR80 Card (Front & Back)** renders an exact CR80 print sheet with embedded base64 photo, Authorized Units table, Safety Rules, Authority Signature, and SVG QR verification code.
5. **Approval Workflow, Expiry Tracking, CSV Export & Dynamic RBAC**
   - Approval flow (`PENDING_APPROVAL` → `ISSUED` / `SUSPENDED` / `REVOKED` / `REJECTED`), automatic expiry alerts (`ACTIVE`, `EXPIRING_SOON ≤ 30d`, `EXPIRED`), User Management (Edit + Change Password), Dynamic Roles & Toastr notifications.

---

## Run Commands

### 1. Backend (FastAPI — Port 8000)
```powershell
cd D:\newprojects\permit-card-app\backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

> **First-time DB setup (already completed on local PostgreSQL):**
> ```powershell
> .\.venv\Scripts\alembic.exe upgrade head
> .\.venv\Scripts\python.exe -m app.db.seed
> ```

### 2. Frontend (React + Vite — Port 5179)
```powershell
cd D:\newprojects\permit-card-app\frontend
npm.cmd run dev
```

### 3. Run Backend Tests
```powershell
cd D:\newprojects\permit-card-app\backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

## Demo Accounts (Password: `password123`)
| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Permit Officer** | `permit.officer@mining.co.id` | Create cards, upload photos, preview & print CR80 cards, export CSV |
| **HSE Manager / KTT** | `hse.manager@mining.co.id` | Approve & Issue cards, Suspend/Revoke, Customize Card Templates & Master Units |
| **Employee (Ahmad)** | `employee@mining.co.id` | Request own cards, view own issued Mine Permit & SIMPER |
| **Operator (Siti)** | `operator@mining.co.id` | Request own cards, view own issued KIMPER |
| **Admin** | `admin@mining.co.id` | Full system access (`*`), user/password management & dynamic RBAC |
