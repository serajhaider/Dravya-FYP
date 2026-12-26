# Dravya source map

See [Project architecture](docs/PROJECT_STRUCTURE.md) for the backend and frontend layers and [Setup and tests](README.md) for local commands.

```text
Dravya/
├── backend/
│   ├── app/
│   │   ├── api/             FastAPI routes and v1 handlers
│   │   ├── core/            Configuration and security
│   │   ├── db/              Database sessions
│   │   ├── models/          ORM models
│   │   ├── repositories/    Data access
│   │   ├── schemas/         Request and response models
│   │   ├── services/        Verification, interviews, AI and reports
│   │   ├── main.py          Public API
│   │   └── interview_runner.py  Staged private runner
│   ├── alembic/             Migration environment and versions
│   ├── tests/
│   ├── requirements.txt
│   └── run-interviews.ps1   Windows interview worker
├── frontend/
│   ├── src/
│   │   ├── api/             HTTP client
│   │   ├── assets/          Images and branding
│   │   ├── components/      Shared UI
│   │   ├── context/         Authentication and language state
│   │   ├── features/        Domain-specific UI and services
│   │   ├── hooks/
│   │   ├── i18n/            English and Nepali
│   │   ├── pages/           Route screens
│   │   ├── test/
│   │   ├── App.jsx          Routes and access guards
│   │   └── main.jsx         React entry point
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── docs/
│   ├── dofe-audit/          Search, recovery and interview evidence
│   ├── n8n/                 Workflows, SQL, validators and runbooks
│   ├── verification/        Feature screenshots
│   └── PROJECT_STRUCTURE.md
└── README.md
```
