# course-catalog

Course catalog frontend on Next.js 16 (App Router, TypeScript, Tailwind).

## Lab 1

Routes `/`, `/about`, `/courses`, `/courses/[id]`. Data comes from mock functions in `lib/courses.ts`.
`CourseCard` is a Server Component, `LikeButton` is the only Client Component. The course page awaits
`params`, uses `generateStaticParams`, `loading.tsx`, and `not-found.tsx`.

```bash
npm install
npm run dev
```

## Lab 2

Styled with Tailwind and shadcn/ui: `CourseCard` uses `Card` and `Button` (still a Server Component),
the course list is a responsive grid (1 / 2 / 3 / 4 columns), the navigation has padding, hover, and a border.

## Lab 5

Run the backend first (`course-catalog-api`, `fastapi dev main.py`), then the frontend (`npm run dev`).

`.env.local` (not in git):

```
API_URL=http://localhost:8000
NEXT_PUBLIC_API_URL=http://localhost:8000
```

`/courses` and `/courses/[id]` are fetched by the Next.js server (`cache: "no-store"`). `/filter` (SWR),
the like button and the enrollment form call the API from the browser, so they need CORS.

### Decisions

- `generateStaticParams` was removed: it called the API during `next build`, so the build failed with
  the backend off, and prebuilt course pages would show stale data. The pages are now dynamic.
- The like is a POST without a body or custom headers, so it is a simple request without a preflight.
  The enrollment sends `Content-Type: application/json`, which is not a simple request, so the browser
  first sends `OPTIONS` (preflight) and caches the permission for 600 seconds.

### Breakage journal

#### Breakage 1: CORS removed (`app.add_middleware(...)` commented out)
- Console: `Access to fetch at 'http://localhost:8000/courses' from origin 'http://localhost:3000' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present`
- Network: `courses` CORS error (backend log 200), `like` CORS error (backend 200, likes did go up), `OPTIONS enrollments` 405, POST not sent. `/courses` page works.
- Cause: no `access-control-allow-origin` in responses; the server still executes the request.
- How I found it: step 3 (no header) and step 4 (preflight 405 = CORS not connected).

#### Breakage 2: trailing slash `allow_origins=["http://localhost:3000/"]`
- Console: same "No 'Access-Control-Allow-Origin' header" message; for the form "Response to preflight request doesn't pass access control check".
- Network: `courses` CORS error, `OPTIONS enrollments` 400 with body `Disallowed CORS origin`.
- Cause: an origin has no path, so `http://localhost:3000/` matches nothing.
- How I found it: step 4 (preflight 400), body checked with curl.

#### Breakage 3: `allow_methods` removed
- Console: "Response to preflight request doesn't pass access control check: It does not have HTTP ok status".
- Network: `/filter` and like work; `OPTIONS enrollments` 400, `access-control-allow-methods: GET`, body `Disallowed CORS method`.
- Cause: only GET is allowed by default, POST with JSON is rejected at the preflight.
- How I found it: step 4 (preflight 400), the origin header was present, so the method was the problem.

#### Breakage 4: page opened at `http://127.0.0.1:3000/filter`
- Console: "Access to fetch at 'http://localhost:8000/courses' from origin 'http://127.0.0.1:3000' has been blocked by CORS policy".
- Network: `courses` CORS error, backend log 200.
- Cause: `localhost` and `127.0.0.1` are different origins; only `http://localhost:3000` is allowed.
- How I found it: step 3 (no allow-origin header for this origin).

#### Breakage 5: `p["ofset"]` typo in `list_courses`
- Console: "No 'Access-Control-Allow-Origin' header is present" on `/filter`, though CORS is configured.
- Network: `courses` red; like and form work; `/courses` shows `error.tsx`.
- Cause: `KeyError: 'ofset'` gives a 500 produced outside `CORSMiddleware`, so it has no CORS headers.
- How I found it: step 5 (traceback in the FastAPI terminal) and the fact that the server-side `/courses` page also failed.

## Lab 8

`/my-courses` (GraphQL, one POST) and `/my-courses-rest` (REST, 5 requests in 2 rounds) show the same
"My courses" screen for student 2. Helpers: `lib/api.ts` (`getJson`) and `lib/graphql.ts` (`gql`, throws
`GraphQLRequestError` when the answer has `errors`, because GraphQL errors come with status 200).

## Lab 9

Login without exposing the token to page JavaScript:

- `/login`: the `login` Server Action posts the form to `/auth/login` and stores the token in the
  `session` cookie (`httpOnly`, `Secure`, `SameSite=Lax`, `path=/`, 900 s) via `lib/session.ts`.
- `proxy.ts`: quick check, redirects `/account` to `/login` when there is no cookie.
- `lib/dal.ts`: `verifySession()` sends the token to `GET /me`; 401 -> `/login`. This is the real check.
- `/account`: shows e-mail and role; "Log out" deletes the cookie.
