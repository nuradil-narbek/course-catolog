# course-catalog-api

Course catalog backend on FastAPI.

## How to run

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
fastapi dev main.py
```

Docs: http://localhost:8000/docs

## What was verified (Lab 4)

| Request | Result |
|---------|--------|
| `/courses` | 6 courses, ai-integration first, api-design last |
| `/courses?is_elective=true` | ai-integration, api-design |
| `/courses?is_elective=false` | modern-frontend, web-security, backend-fastapi, databases-postgresql |
| `/courses?sort=title` | ai-integration, api-design, backend-fastapi, modern-frontend, databases-postgresql, web-security |
| `/courses?page=2&page_size=2` | web-security, backend-fastapi |
| `/courses?page=4&page_size=2` | `[]` |
| `/courses/web-security` | one course |
| `/courses/nope` | 404 `{"detail": "Course not found"}` |
