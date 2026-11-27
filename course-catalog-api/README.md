# course-catalog-api

Backend of the course catalog: FastAPI, SQLAlchemy 2.1, PostgreSQL, and Alembic
migrations (Labs 4-7 of "Advanced Web Technologies").

## How to run

You need Python 3.11 or newer and PostgreSQL 16 or newer.

Once, as the `postgres` superuser, create the role and the database:

```sql
CREATE ROLE catalog_app LOGIN PASSWORD 'change-me';
CREATE DATABASE course_catalog OWNER catalog_app;
```

Then, from the project folder:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
psql -h localhost -U catalog_app -d course_catalog -v ON_ERROR_STOP=1 -f seed.sql
fastapi dev main.py
```

API documentation: http://localhost:8000/docs. The password `change-me` is for
teaching; in a real project, passwords are never put into the repository.

## What changed in the API

- Data lives in PostgreSQL now, so likes and enrollments survive a server restart.
- `POST /enrollments` takes `{"courseId", "studentId"}` instead of `studentName`; create the student first with `POST /students`.
- New routes: `POST /students`, `GET /stats/courses`. `GET /enrollments` now returns `courseTitle` and `studentName` (JOIN).
- Courses have a required `level` (`beginner`, `intermediate`, `advanced`); filter with `GET /courses?level=beginner`.
- Constraint violations are mapped by constraint name: taken email or repeated enrollment -> 409, unknown course or student -> 404, unknown violation -> 500.

## Lab 4-5 checks

| Request | Result |
|---------|--------|
| `/courses` | 6 courses, ai-integration first, api-design last |
| `/courses?is_elective=true` | ai-integration, api-design |
| `/courses?sort=title` | sorted by title |
| `/courses?page=2&page_size=2` | web-security, backend-fastapi |
| `/courses/nope` | 404 `{"detail": "Course not found"}` |
| Origin `http://localhost:3000` | `access-control-allow-origin: http://localhost:3000` |

## Migrations

| Command | What it does |
|---------|--------------|
| `alembic upgrade head` | applies all the missing migrations |
| `alembic downgrade -1` | rolls back the last migration |
| `alembic current` | shows the version of the database |
| `alembic history` | shows the chain of migrations |
| `alembic revision --autogenerate -m "text"` | writes a draft from models vs. database |
| `alembic check` | reports whether the models and the database have diverged |
| `alembic upgrade 0001:0002 --sql` | prints the SQL of a migration without running it |
| `alembic stamp head` | marks the database as up to date without running migrations |

## Experiment log

| # | Experiment | What I saw | Cause | How I fixed it |
|---|------------|------------|-------|----------------|
| 1 | the `uq` template in `naming_convention` changed | `names only in models: ['enrollments_course_id_unique', 'students_email_unique']` | models named constraints differently from the database | restored `%(table_name)s_%(column_0_N_name)s_key` |
| 2 | `min_length` removed from `StudentIn`, name `N` | 500; log: `CheckViolation ... "students_name_check"` | the database CHECK stopped the row, but that name is not in `CONSTRAINT_ERRORS` | restored `Field(min_length=2)`, Pydantic answers 422 |
| 3 | a typo in a constraint name in the dictionary | 500; log: `UniqueViolation ... "students_email_key"` | the key `students_email_uniq` never matches the real name | restored `students_email_key` |
| 4 | `title` without `NOT NULL` in the database, `alembic check` | `FAILED: New upgrade operations detected: modify_nullable`, then `modify_type` for `varchar(100)` | someone changed the database by hand, it no longer matches the models | `SET NOT NULL`, type back to `text`, check is clean |
| 5 | automatic migration `0002` on existing data | `NotNullViolation: column "level" ... contains null values`, current stays `0001` | a NOT NULL column without a default cannot be added to a table with rows | three steps: add nullable, UPDATE, set NOT NULL |
| 6 | `import models` commented out in `env.py` | autogenerate: `Detected removed table` for all three tables | without the import `Base.metadata` is empty | deleted `0003_oops.py`, restored the import |
| 7 | a `phone` field in the model without a migration | `Detected added column 'students.phone'`, check FAILED | the model got ahead of the database | removed the field |
| 8 | two migrations from one revision | `alembic heads` shows `0003` and `0004`; `upgrade head` fails: `Multiple head revisions` | two branches from `0002` | `alembic merge heads` -> one head `0005`; then deleted the experiment files |

## Decisions

- The response is chosen by constraint name, because SQLSTATE `23505` is the same for every UNIQUE and the message text depends on the version. The error is caught after `commit` because a `SELECT` check first goes stale: another request can take the email between the check and the insert.
- A like is `UPDATE courses SET likes = likes + 1`, so the database adds atomically under a row lock. Reading the number into Python and writing it back loses likes when two requests run at once.
- Migration `0002` has three steps because existing rows need a value before `NOT NULL` can be set: add as nullable, fill by a rule, then forbid NULL. All in one transaction.

## Migration 0002 self-check

| What to check | Result |
|---------------|--------|
| Goal and steps | yes: one change, a required `level`, three steps |
| Data | yes: added nullable, filled by `is_elective`, then `NOT NULL` |
| Renames and drops | yes: no renames; only `downgrade` drops the column |
| Rollback | yes: `downgrade` drops `level` and its values; acceptable because they are derived by a rule |
| Verification | yes: read `--sql`, ran `downgrade -1` -> `upgrade head`, `alembic check` is clean |
| History | yes: one head `0002`, committed with the model and schema change |
| Application | yes: `level` added to `CourseOut`, `?level=` filter, `seed.sql` has levels; the Lab 5 enroll form now needs `studentId` |
