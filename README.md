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
