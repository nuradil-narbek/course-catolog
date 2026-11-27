# course-catalog-api

Backend of the course catalog: FastAPI, SQLAlchemy 2.1, PostgreSQL, Alembic, and
GraphQL on Strawberry as a second entrance (Labs 4-8 of "Advanced Web Technologies").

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

REST docs: http://localhost:8000/docs. GraphiQL: http://localhost:8000/graphql. The password `change-me` is for
teaching; in a real project, passwords are never put into the repository.

## Lab 4-5 checks

| Request | Result |
|---------|--------|
| `/courses` | 6 courses, ai-integration first, api-design last |
| `/courses?is_elective=true` | ai-integration, api-design |
| `/courses?sort=title` | sorted by title |
| `/courses?page=2&page_size=2` | web-security, backend-fastapi |
| `/courses/nope` | 404 `{"detail": "Course not found"}` |
| Origin `http://localhost:3000` | `access-control-allow-origin: http://localhost:3000` |

## Lab 7

### What changed in the API

- Data lives in PostgreSQL now, so likes and enrollments survive a server restart.
- `POST /enrollments` takes `{"courseId", "studentId"}` instead of `studentName`; create the student first with `POST /students`.
- New routes: `POST /students`, `GET /stats/courses`. `GET /enrollments` now returns `courseTitle` and `studentName` (JOIN).
- Courses have a required `level` (`beginner`, `intermediate`, `advanced`); filter with `GET /courses?level=beginner`.
- Constraint violations are mapped by constraint name: taken email or repeated enrollment -> 409, unknown course or student -> 404, unknown violation -> 500.

### Migrations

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

### Experiment log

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

### Decisions

- The response is chosen by constraint name, because SQLSTATE `23505` is the same for every UNIQUE and the message text depends on the version. The error is caught after `commit` because a `SELECT` check first goes stale: another request can take the email between the check and the insert.
- A like is `UPDATE courses SET likes = likes + 1`, so the database adds atomically under a row lock. Reading the number into Python and writing it back loses likes when two requests run at once.
- Migration `0002` has three steps because existing rows need a value before `NOT NULL` can be set: add as nullable, fill by a rule, then forbid NULL. All in one transaction.

### Migration 0002 self-check

| What to check | Result |
|---------------|--------|
| Goal and steps | yes: one change, a required `level`, three steps |
| Data | yes: added nullable, filled by `is_elective`, then `NOT NULL` |
| Renames and drops | yes: no renames; only `downgrade` drops the column |
| Rollback | yes: `downgrade` drops `level` and its values; acceptable because they are derived by a rule |
| Verification | yes: read `--sql`, ran `downgrade -1` -> `upgrade head`, `alembic check` is clean |
| History | yes: one head `0002`, committed with the model and schema change |
| Application | yes: `level` added to `CourseOut`, `?level=` filter, `seed.sql` has levels; the Lab 5 enroll form now needs `studentId` |

## Lab 8

### What changed in the API

- REST errors use Problem Details (RFC 9457, `application/problem+json`, field `type` names the kind of error). Rules live in `services.py` and raise `ServiceError` with a code; `problem.py` maps the code to a status.
- `/graphql` is a second entrance on Strawberry with the same database and services. A browser GET opens GraphiQL; clients send `POST` with JSON.
- Mutations `enroll` and `likeCourse` take `input`/`id` and return `userErrors`. Expected rule errors (`ALREADY_ENROLLED`, `COURSE_NOT_FOUND`, `STUDENT_NOT_FOUND`) are in `data`; query and server errors are in `errors`.
- Every response has `X-SQL-Queries`: the number of SQL queries of that request (used to find N+1).
- Protection: depth <= 5, aliases <= 10, `limit` 1..100, `id` must be a number, unexpected error text is masked; introspection is controlled by `GRAPHQL_INTROSPECTION`.
- New REST routes: `GET /students/{id}` and `GET /students/{id}/enrollments`.

### Example queries

The "My courses" query (Variables: `{"id": "2"}`):

```graphql
query MyCourses($id: ID!) {
  student(id: $id) {
    name
    enrollments { id course { title credits level } }
  }
}
```

The `enroll` mutation (Variables: `{"input": {"courseId": "web-security", "studentId": "3"}}`):

```graphql
mutation Enroll($input: EnrollInput!) {
  enroll(input: $input) {
    enrollment { id enrolledAt course { title } }
    userErrors { code message }
  }
}
```

First call: `{"enrollment": {"id": "10", ...}, "userErrors": []}`. Repeated call:

```json
{"data": {"enroll": {"enrollment": null, "userErrors": [
  {"code": "ALREADY_ENROLLED", "message": "Student is already enrolled in this course"}]}}}
```

### REST vs GraphQL comparison

The "My courses" screen of student 2; numbers from `measure.py`, starting data.

| Criterion | REST | GraphQL | Source |
|-----------|------|---------|--------|
| Requests and rounds per screen | 5 requests, 2 rounds | 1 request, 1 round | `measure.py`, step 8 |
| Bytes in the responses | 1145 | 339 | `measure.py`, step 8 |
| SQL queries per screen | 5 | 3 | `measure.py`, `X-SQL-Queries` |
| SQL growth with more students | constant per route (JOIN) | 7 -> 27 without loaders, 3 -> 3 with DataLoaders | `try_n_plus_1.py`, experiments 4-5 |
| Error in the query text | 404 / 422 with a status | 200 with `errors`, `data: null` | experiments 1 and 8 |
| Expected rule error (repeated enrollment) | 409 Problem Details `already-enrolled` | 200, `userErrors[0].code = ALREADY_ENROLLED` | steps 1 and 4 |
| HTTP cache | GET by URL, works with browser/CDN cache | one POST URL, no HTTP cache by default | lecture section 14 |
| Protection from "expensive" queries | each route has a fixed cost | needs depth, alias, argument limits | experiments 6 and 7 |

**Conclusion.** I would keep public, cacheable, simple screens (course list, one course) on REST: one GET, HTTP cache works.
Screens that combine several objects, like "My courses", fit GraphQL: 1 request instead of 5, 339 bytes instead of 1145,
3 SQL queries instead of 5. The price is extra work: DataLoaders against N+1 (27 -> 3) and limits against expensive queries.

### Experiment log

| # | Experiment | What I saw | Cause | How I fixed it |
|---|------------|------------|-------|----------------|
| 1 | a typo in a field name, an argument name in `snake_case` | status 200, `data: null`, `Cannot query field 'titel' on type 'Course'. Did you mean 'title'...`; `Unknown argument 'is_elective'... Did you mean 'isElective'?` | the query is validated against the schema before execution; names are camelCase | fixed the names; a client must check `errors`, not the status |
| 2 | `\| None` removed from the `course` query, a nonexistent course | `Cannot return null for non-nullable field Query.course.`; with aliases `a` and `b` the whole `data` is null | null propagates to the nearest nullable parent | restored `CourseType \| None`: `a` returns, `b` is null |
| 3 | a mutation with the GET method | 400 `mutations are not allowed when using GET`; likes unchanged | GET must be safe; a link must not change data | none needed, mutations go by POST |
| 4 | `more_students.sql`: 3 and 20 students, the SQL counter | 7 and 7, then 27 and 24 SQL queries for one POST | lazy loading in resolvers: 1 + N + distinct courses | fixed in step 6 with DataLoaders |
| 5 | a DataLoader batch function that doesn't sort rows by key | students query: `Received wrong number of results in dataloader, expected: 3, received: 6`; enrollments query: no error, but 4 of 6 enrollments show another course | results are matched by position, the database order differs from the key order | `git restore`: rows are grouped by key value in `groups` |
| 6 | six dangerous queries without protection and with it | without: cycle and 12 aliases run, 12 likes in one POST (24 SQL), SQL text leaks in errors; with: depth/alias errors, `limit must be between 1 and 100`, `Invalid ID: 'abc'`, `Unexpected error.`, 0 SQL | the client controls query shape and arguments | `QueryDepthLimiter`, `MaxAliasesLimiter`, `check_limit`, `parse_id`, `MaskErrors` |
| 7 | introspection off, a typo in a field name | `__schema` rejected; `Did you mean 'course' or 'courses'?` still shown | hiding the schema map is not hiding the fields | not a fix: access is limited by permissions (Lab 9) |
| 8 | client failures: a typo, no `errors` check, the API stopped | `GraphQLRequestError: Cannot query field 'titel'...`; without the check `TypeError: Cannot destructure property 'student' ... null`; API stopped `TypeError: fetch failed` | status 200 says nothing; only `errors` names the cause | `gql` checks `errors` and throws `GraphQLRequestError` |

Answers for experiment 6: without protection the client learned table and column names, the SQL text and parameters.
We wrote `check_limit`/`parse_id` because `Invalid ID: 'abc'` tells the client what to fix, `Unexpected error.` does not.
With `max_depth=2` the "My courses" query (depth 3) would be rejected.

### Decisions

- Rules and their errors live in `services.py` once; REST and GraphQL only translate the code (409 vs `userErrors`). Two copies of the rules would drift apart.
- Loaders are created in `Context`, so each request has its own cache: a shared one would leak data between users and miss database changes. The batch function matches rows to keys by value, because the database order is not the key order (experiment 5).
- `check_limit` and `parse_id` give clear errors for cases we foresaw; `MaskErrors` hides everything else (database errors, bugs) from the client, while the full text stays in the server log.
