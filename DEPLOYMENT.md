# Deployment guide

This guide describes a small demo deployment. Provider free plans have changing limits; check current plan details before choosing one. On Render, free web services sleep after 15 minutes without inbound traffic, wake on a later HTTP or WebSocket request, and may take about a minute to start. Free Render Postgres currently has a 30-day lifetime, 1 GB storage limit, and no backups, so do not use it for durable production data. See [Render's free plan limits](https://render.com/docs/free).

## Backend and PostgreSQL on Render

1. Create a PostgreSQL database and a Python web service from this repository.
2. Set the backend service root directory to backend.
3. Use this build command:

   ~~~bash
   pip install -r requirements-production.txt && python manage.py collectstatic --noinput
   ~~~

4. Use this Daphne ASGI start command so HTTP and WebSockets are served by the same ASGI application:

   ~~~bash
   DJANGO_SETTINGS_MODULE=config.settings_production daphne -b 0.0.0.0 -p $PORT config.asgi:application
   ~~~

5. Add these environment variables in the service dashboard. Generate SECRET_KEY with the provider or a password manager; do not commit it.

   | Variable | Value |
   | --- | --- |
   | SECRET_KEY | A newly generated long random value |
   | DEBUG | False |
   | ALLOWED_HOSTS | The backend host only, such as taskflow-api.onrender.com |
   | DATABASE_URL | Internal connection URL from the Postgres service |
   | CORS_ALLOWED_ORIGINS | Frontend origin, added after frontend deploy |
   | CSRF_TRUSTED_ORIGINS | Frontend origin with scheme, added after frontend deploy |
   | REDIS_URL | Optional Redis-compatible URL; leave unset to use InMemoryChannelLayer |

6. Run migrations as a one-off command from a provider shell or deployment job:

   ~~~bash
   DJANGO_SETTINGS_MODULE=config.settings_production python manage.py migrate
   ~~~

7. Create an admin user through an interactive shell/one-off command:

   ~~~bash
   DJANGO_SETTINGS_MODULE=config.settings_production python manage.py createsuperuser
   ~~~

8. If the provider's free service does not offer a shell or one-off jobs, use a temporary deploy command that runs python manage.py migrate before starting Daphne, deploy once, then restore the normal start command. Avoid concurrent migrations from multiple instances.

9. Optional Redis: create a Redis-compatible service and set REDIS_URL. The production settings select channels_redis when this variable is present; otherwise they use the in-memory layer. InMemoryChannelLayer is suitable for a single-process demo only.

Railway follows the same process: create PostgreSQL, set the service variables, set the backend working directory, and use the Daphne start command. Use Railway's generated DATABASE_URL; exact dashboard labels and free/trial availability may differ by account.

## Frontend on Vercel or Netlify

1. Import the repository and set the project root directory to frontend.
2. Build command: npm run build. Output directory: dist.
3. Set the environment variables before building:

   | Variable | Value |
   | --- | --- |
   | VITE_API_URL | https://<backend-host>/api |
   | VITE_WS_URL | wss://<backend-host>/ws |

4. Configure SPA history fallback so refreshes at /projects/:id serve the Vite index.html.

   Vercel: add frontend/vercel.json:

   ~~~json
   {
     "rewrites": [
       { "source": "/(.*)", "destination": "/" }
     ]
   }
   ~~~

   Netlify: add frontend/public/_redirects with:

   ~~~text
   /* /index.html 200
   ~~~

## Set CORS and CSRF after both URLs are known

After deployment, replace the placeholders in backend settings:

- CORS_ALLOWED_ORIGINS=https://<frontend-host>
- CSRF_TRUSTED_ORIGINS=https://<frontend-host>
- ALLOWED_HOSTS=<backend-host>

Use the full scheme in CORS and CSRF origins, and hostnames only in ALLOWED_HOSTS. Redeploy the backend after changing variables. Keep DEBUG=False and use wss:// for the socket.

## Post-deploy smoke test

- Open /api/health/ and confirm it returns {"status":"ok"}.
- Register and log in through the frontend.
- Create a project, add a second user, and create a task.
- Open the same project in a second browser/profile and confirm task changes arrive without refresh.
- Move a task between columns and confirm activity is updated.
- Confirm the browser connects to the socket using wss://.
- Refresh /projects/<id> directly and confirm the SPA fallback loads the board.
- Check backend logs for origin, database, or channel-layer errors.
