# Vision Guard

Smart CCTV monitoring system for real-time camera status monitoring, security alerts, network activity tracking, reporting, and role-based administration.

## Features

- Admin, operator, and viewer roles
- JWT login and protected API routes
- Camera add, edit, delete, and live status monitoring
- Automatic camera ping checks every 5 seconds
- Real-time alert notifications with Socket.IO
- Email alert support through SMTP settings
- Alert rule configuration by alert type
- Network activity and port-scan style request burst detection
- CSV and PDF report exports
- User and role management for administrators

## Project Structure

```text
backend/   Express, Socket.IO, Sequelize, MySQL API
frontend/  React dashboard
```

## Requirements

- Node.js
- MySQL Server
- npm

## Setup

1. Create the MySQL database:

```sql
CREATE DATABASE cctv_system;
```

2. Configure backend environment:

```powershell
cd backend
copy .env.example .env
```

Update `backend/.env` with your MySQL password, JWT secret, and optional email settings.

3. Install dependencies:

```powershell
cd backend
npm install

cd ..\frontend
npm install
```

4. Create the first admin user:

```powershell
cd ..\backend
npm run create-admin -- "Admin User" admin@example.com password123
```

5. Run the project:

```powershell
cd backend
npm run start
```

Open a second terminal:

```powershell
cd frontend
npm run start
```

6. Open the dashboard:

```text
http://localhost:3000
```

Log in with the admin account from step 4.

## Role Access

- `admin`: manage cameras, users, alert rules, reports, alerts, and network activity
- `operator`: manage cameras, reports, alerts, alert rules, and network activity
- `viewer`: view dashboard, camera status, alerts, and network activity

## Main API Endpoints

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/cameras`
- `POST /api/cameras`
- `PUT /api/cameras/:id`
- `DELETE /api/cameras/:id`
- `GET /api/alerts`
- `PUT /api/alerts/:id/acknowledge`
- `GET /api/alerts/config`
- `PUT /api/alerts/config/:type`
- `GET /api/network/activity`
- `GET /api/reports/summary`
- `GET /api/reports/export?format=csv`
- `GET /api/reports/export?format=pdf`
- `GET /api/users`

## Notes

- Add camera IP addresses that are reachable from the machine running the backend.
- Camera control routes use `IP_WHITELIST` from `backend/.env`.
- Report downloads require an operator or admin account.
- Email alerts only send when SMTP settings and `ALERT_RECIPIENT` are configured.
