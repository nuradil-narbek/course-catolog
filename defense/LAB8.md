# Lab 8 defense: GraphQL alongside REST

Start the API (`fastapi dev main.py`) and the frontend (`npm run dev` in `course-catalog`).
Since Lab 9, GraphQL `students` needs the admin token; the scripts below already log in.

## 1. Services layer and REST errors (1 pt)

- Services layer - functions with the business rules, without HTTP and without GraphQL: `services.py` -> `create_student`, `enroll`, `like_course`.
- A rule failure raises `ServiceError` with a code (`EMAIL_TAKEN`, `ALREADY_ENROLLED`, ...): `services.py` -> `ServiceError`, `commit()`.
- Problem Details (RFC 9457) - a standard JSON format for errors with `type`, `title`, `status`, `detail`, `instance` and content type `application/problem+json`: `problem.py` -> `PROBLEMS`, `install()`.

Prove:

```bash
python try_errors.py                        # 5 of 5, four rows application/problem+json
curl -i localhost:8000/courses/no-such      # 404, type .../course-not-found
```

## 2. GraphQL schema and queries (1 pt)

- GraphQL - one address (`/graphql`); the client lists exactly the fields it needs.
- Strawberry - Python library that builds the GraphQL schema from classes.
- Router: `main.py` -> `app.include_router(graphql_app, prefix="/graphql")`.
- Context with a session per request: `graphql_api.py` -> `Context`, `get_context` (uses `Depends(get_db)`).
- Types: `graphql_api.py` -> `CourseType`, `StudentType`, `EnrollmentType`; queries in `Query`.

Prove: open http://localhost:8000/graphql, Variables `{"id": "2"}`:

```graphql
query MyCourses($id: ID!) {
  student(id: $id) { name enrollments { id course { title credits level } } }
}
```

One POST returns Daniyar Bekov with three courses. `python print_schema.py` prints the schema.

## 3. Mutations and userErrors (1 pt)

- Mutation - a GraphQL operation that changes data: `graphql_api.py` -> `Mutation.enroll`, `Mutation.like_course` (`likeCourse` in the schema).
- `userErrors` - expected rule errors returned inside `data` (status 200), same codes as REST: `EnrollPayload`, `LikePayload`, `as_user_errors`.

Prove:

```bash
python try_graphql.py     # 8 of 8 as expected (ALREADY_ENROLLED, COURSE_NOT_FOUND, STUDENT_NOT_FOUND)
```

REST answers the same event with 409 `already-enrolled`; GraphQL with `userErrors[0].code = ALREADY_ENROLLED`.

## 4. N+1 and DataLoaders (2 pts)

- N+1 - one query for a list plus one more query for every item.
- SQL counter: `counter.py` writes the number of SQL queries into the `X-SQL-Queries` header.
- DataLoader - collects keys of one level and loads them with one `WHERE ... IN (...)` query: `graphql_api.py` -> `batch_loader`; loaders are created per request in `Context`.
- The batch function groups rows by key value (`groups`), so results match keys even if the database returns another order.

Prove:

```bash
python try_n_plus_1.py     # now 4 and 4 (3 loader queries + 1 user lookup from Lab 9)
```

Before loaders (README experiment 4): 7 and 7 on 3 students, 27 and 24 on 20 students. After: 3 and 3.

## 5. Protection (1 pt)

`graphql_api.py` -> `extensions`: `QueryDepthLimiter(max_depth=5)`, `MaxAliasesLimiter(max_alias_count=10)`, `MaskErrors(should_mask)`; `check_limit` (1..100), `parse_id`; introspection by `GRAPHQL_INTROSPECTION` in `config.py`.

Prove:

```bash
python try_protection.py   # depth, aliases, limit, Invalid ID, Unexpected error.
python flood_likes.py      # 12 aliases found. Allowed: 10, SQL queries: 0
```

## 6. Next.js: two pages and measure.py (1 pt)

- `course-catalog/app/my-courses/page.tsx` (GraphQL) and `app/my-courses-rest/page.tsx` (REST, two rounds with `Promise.all`).
- `course-catalog/lib/graphql.ts` -> `gql` checks `errors` and throws `GraphQLRequestError`, because a GraphQL error comes with status 200.

Prove: open http://localhost:3000/my-courses and /my-courses-rest - same three courses; API log shows 1 POST vs 5 GETs.

```bash
python measure.py   # REST 5 requests, 2 rounds, 1145 bytes, 5 SQL; GraphQL 1, 1, 339, 3
```

## 7. Comparison and log (2 pts)

`course-catalog-api/README.md` -> "Lab 8": "REST vs GraphQL comparison" (8 rows + conclusion), "Experiment log" (8 rows), "Decisions" (3 answers).

## 8. Repository (1 pt)

README "How to run", "What changed in the API", "Example queries". Commits from "Add services layer and Problem Details for REST" to "Add README with comparison", plus "Add My courses pages (frontend)".
