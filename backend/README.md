# POS Django Backend

## Setup

```powershell
cd C:\Users\User\Documents\plan_b\pos\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

The Django account endpoints are:

- `POST /api/accounts/register/`
- `POST /api/accounts/login/`
- JSON fields: `fullName`, `email`, `password`

The Next.js frontend submits forms to its own `/api/auth/register` and
`/api/auth/login` routes. Those routes forward requests to Django server-to-server.
Set `DJANGO_API_URL` in the frontend environment when Django is not available at
`http://127.0.0.1:8000`. Configure the same strong `JWT_SECRET` for both
frontend and Django so Django can verify admin requests to the company profile
endpoints.

The company profile endpoints are:

- `GET /api/company-profile/`
- `POST /api/company-profile/` (multipart form data; requires an admin token)
- `GET /api/company-profile/logo/`

The management endpoints require an admin token. Collections support list and
create; individual records support edit and delete:

- `GET, POST /api/stores/`; `PUT, DELETE /api/stores/<id>/`
- `GET, POST /api/users/`; `PUT, DELETE /api/users/<id>/`
- `GET, POST /api/suppliers/`; `PUT, DELETE /api/suppliers/<id>/`
