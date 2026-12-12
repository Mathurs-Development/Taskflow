# TaskFlow

TaskFlow is a Django REST API with JWT authentication, project-scoped tasks,
activity history, and real-time project events over Django Channels.

## Development server

From the backend directory, activate the virtual environment and run:

```powershell
.\.venv\Scripts\Activate.ps1
python manage.py runserver
```

Daphne is installed and configured as Django's development server, so this
serves both HTTP requests and the ASGI WebSocket endpoint:

```text
ws://localhost:8000/ws/projects/<project_id>/?token=<access_jwt>
```

Connect with a valid JWT access token for a project member. The development
channel layer uses `InMemoryChannelLayer`, which is suitable for local use with
a single process.

## Channel layer configuration

The default is set by `CHANNEL_LAYER_BACKEND` in `.env`. To switch to Redis,
install the dependencies from `backend/requirements.txt`, set
`CHANNEL_LAYER_BACKEND=channels_redis.core.RedisChannelLayer`, and set
`REDIS_URL` to the Redis connection URL. The settings read both values from the
environment, so no application code changes are needed. Redis is recommended
when running multiple application workers because in-memory groups are local
to one process.

WebSocket access tokens are sent in the query string for this endpoint. Avoid
logging full WebSocket URLs and use HTTPS/WSS when deploying outside local
development.
# TaskFlow — Real-Time Collaborative Project Management

TaskFlow is a full-stack project and task management app built to demonstrate authentication, role-based access, and live collaboration. Teams organize work in projects, manage membership roles, move tasks across a Kanban board, and see activity update over WebSockets.

## Features

- JWT registration, login, refresh, logout, and current-user endpoints.
- Projects with admin, member, and viewer roles.
- Task creation, editing, assignment, filtering, search, and activity history.
- Drag-and-drop Kanban board with optimistic status updates and rollback.
- Real-time task, membership, and activity events over Django Channels.
- Responsive React interface, Redux Toolkit state, API error handling, and socket reconnect status.
- Focused frontend/backend tests and GitHub Actions CI.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React 18, Vite, Redux Toolkit, React Router, Axios, @hello-pangea/dnd |
| Frontend quality | ESLint, Prettier, Vitest, React Testing Library |
| Backend | Python, Django, Django REST Framework, SimpleJWT, django-filter |
| Realtime | Django Channels, Daphne, InMemoryChannelLayer for local development |
| Data | PostgreSQL; optional Redis channel layer in production |
| Deployment | WhiteNoise static files, Daphne ASGI server, GitHub Actions |

## Architecture

~~~mermaid
flowchart LR
  Browser[Browser] --> React[React and Redux Toolkit]
  React -->|REST and JWT| API[Django REST API]
  React <-->|WebSocket and JWT| Channels[Django Channels]
  API --> DB[(PostgreSQL)]
  API -->|transaction.on_commit| Layer[Channel layer]
  Layer --> Channels
  Channels --> React
  Layer -. production option .-> Redis[(Redis)]
  Layer -. local default .-> Memory[In-memory channel layer]
~~~

### Data model

~~~mermaid
erDiagram
  USER ||--o{ PROJECT : owns
  USER ||--o{ MEMBERSHIP : joins
  PROJECT ||--o{ MEMBERSHIP : has
  PROJECT ||--o{ TASK : contains
  USER o|--o{ TASK : assigned
  PROJECT ||--o{ ACTIVITY_LOG : records
  USER ||--o{ ACTIVITY_LOG : performs
  MEMBERSHIP {
    int user_id
    int project_id
    string role
  }
  PROJECT {
    string name
    text description
    datetime created_at
  }
  TASK {
    string title
    string status
    string priority
    date due_date
  }
  ACTIVITY_LOG {
    text action
    datetime created_at
  }
~~~

## How real-time works

1. A client sends a task change to the REST API with its access token.
2. Django validates the project role and writes the task and activity entry in a database transaction.
3. transaction.on_commit schedules broadcast work only after the transaction succeeds.
4. The channel layer sends an event to the project group.
5. Connected project sockets receive the JSON event; Redux upserts or removes the task and prepends activity.
6. After reconnecting, the client refetches tasks and activity to catch up.

## Key design decisions

- **404 for non-members:** project querysets are membership-scoped so callers cannot infer whether an inaccessible project exists.
- **Last-admin rule:** membership changes cannot remove or demote the final admin.
- **Single activity hook:** action recording and activity broadcasting share the log_activity service boundary.
- **Optimistic updates:** drag operations update Redux immediately; a rejected API request restores the previous status.
- **Token storage tradeoff:** the access token stays in memory; the refresh token persists in localStorage to restore a session after reload. JavaScript can read localStorage, so XSS protection matters.
- **WebSocket query token tradeoff:** browsers do not let the native WebSocket API set arbitrary authorization headers. Query values can enter logs, so production should use short-lived access tokens and TLS (wss).
- **Channel layer:** InMemoryChannelLayer is simple for one local process. Multiple production workers need shared Redis to exchange group messages.

## Local setup

Copy the root .env.example to .env and fill in local PostgreSQL credentials. Environment files are ignored by Git. Install dependencies from backend/requirements-production.txt.

### Windows PowerShell

Backend terminal:

~~~powershell
Set-Location "E:\path\to\Taskflow"
Copy-Item .env.example .env
Set-Location .\backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-production.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
~~~

Frontend terminal:

~~~powershell
Set-Location "E:\path\to\Taskflow\frontend"
Copy-Item .env.example .env
npm install
npm run dev
~~~

### macOS and Linux

Backend terminal:

~~~bash
cd /path/to/Taskflow
cp .env.example .env
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements-production.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
~~~

Frontend terminal:

~~~bash
cd /path/to/Taskflow/frontend
cp .env.example .env
npm install
npm run dev
~~~

The seed command creates demo_admin, demo_member, and demo_viewer. Set DEMO_PASSWORD before running it to choose a password; otherwise it prints a generated shared password once. It refuses to run with DEBUG=False unless --force is passed.

## Environment variables

### Backend

| Variable | Purpose |
| --- | --- |
| SECRET_KEY | Django signing key; required by production settings |
| DEBUG | Defaults to False in production settings |
| ALLOWED_HOSTS | Comma-separated backend hostnames |
| CORS_ALLOWED_ORIGINS | Comma-separated frontend origins including scheme |
| CSRF_TRUSTED_ORIGINS | Comma-separated trusted origins including scheme |
| DATABASE_URL | Preferred PostgreSQL connection URL |
| DB_NAME, DB_USER, DB_PASSWORD, DB_HOST, DB_PORT | PostgreSQL fallback |
| REDIS_URL | Optional shared Channels layer; empty uses InMemoryChannelLayer |
| DEMO_PASSWORD | Optional password for seeded demo users |

### Frontend

| Variable | Purpose |
| --- | --- |
| VITE_API_URL | REST API root, e.g. http://localhost:8000/api |
| VITE_WS_URL | WebSocket root, e.g. ws://localhost:8000/ws |

## API reference

All routes except registration, login, refresh, and health require a bearer access token. Project and task access is additionally scoped by membership and role.

| Method | URL | Role |
| --- | --- | --- |
| GET | /api/health/ | Public |
| POST | /api/auth/register/, /api/auth/login/, /api/auth/token/refresh/ | Public |
| POST / GET | /api/auth/logout/ ; /api/auth/me/ | Authenticated |
| GET, POST | /api/projects/ | Authenticated; list is membership-scoped |
| GET | /api/projects/{id}/ | Project member |
| PATCH, DELETE | /api/projects/{id}/ | Admin |
| GET | /api/projects/{id}/members/ | Project member |
| POST | /api/projects/{id}/members/ | Admin |
| PATCH, DELETE | /api/projects/{id}/members/{user_id}/ | Admin |
| GET | /api/projects/{id}/tasks/, /api/projects/{id}/activity/ | Project member |
| POST, PATCH, DELETE | /api/projects/{id}/tasks/{task_id}/ (POST uses collection URL) | Admin or member |

Task list filtering supports status, priority, assignee, due_before, due_after, search, and supported ordering fields.

## Tests and checks

Run from backend/:

~~~powershell
python manage.py check
python manage.py test
$env:DJANGO_SETTINGS_MODULE="config.settings_production"
python manage.py check --deploy
~~~

Run from frontend/:

~~~powershell
npm run lint
npm test
npm run build
~~~

## Deployment

See DEPLOYMENT.md for Render/Railway backend setup, Vercel/Netlify frontend setup, environment values, WebSocket TLS, and smoke tests.

## Screenshots

Add screenshots here when captured:

- docs/screenshots/login.png
- docs/screenshots/projects.png
- docs/screenshots/kanban-board.png
- docs/screenshots/activity-and-members.png

No live URL or screenshots are published in this repository yet.

## Future improvements

- Use Redis for multi-worker WebSocket fan-out.
- Add persisted task ordering within each status column.
- Add task comments and user notifications.
- Store refresh tokens in secure, HttpOnly cookies.


Maintained by Saurabh Mathur.
