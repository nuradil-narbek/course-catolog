# Lab 9 defense: login and access control

Start the API (`fastapi dev main.py`) and the frontend (`npm run dev`). After `seed.sql` always run `python seed_users.py`.
Logins: `admin@example.com / admin-demo-password`, `aigerim@example.com / aigerim-demo-pass`.

## 1. Users and passwords (1 pt)

- `users` table: migration `alembic/versions/0003_create_users.py`, model `models.py` -> `User` (CHECK on role, unique email and student_id, FK `ON DELETE SET NULL`).
- Hash - a one-way fingerprint of the password; we store only the hash. Argon2id is a slow, memory-hard hash, so guessing is expensive: `security.py` -> `password_hash = PasswordHash.recommended()`.
- `SECRET_KEY` - the key that signs tokens, only in `.env`; `config.py` -> `secret_key: str = Field(min_length=32)` (no default, the app does not start without it).
- Demo users: `seed_users.py`.

Prove:

```bash
python check_users.py      # 4 of 4 as expected
grep SECRET .env.example   # SECRET_KEY=   (empty)
```

## 2. Token and login (2 pts)

- JWT - a signed string: header.payload.signature. Payload is readable (base64), but cannot be changed without the key.
- Issue/verify: `security.py` -> `create_access_token` (sub, iss, iat, exp = 15 min), `read_access_token` (`algorithms=[...]`, `issuer`, `require`).
- Login and dependencies: `auth.py` -> `login`, `authenticate` (always verifies a hash, `DUMMY_HASH` for unknown e-mails, same text for every failure), `get_optional_user`, `get_current_user`.
- `/me`: `main.py` -> `read_me`.
- 401 = "who are you?" (with `WWW-Authenticate: Bearer`); 403 = "you are not allowed".

Prove:

```bash
python try_auth.py         # 6 of 6
python try_tokens.py       # 9 of 9: expired, foreign key, alg none, edited payload -> 401
python try_timing.py       # two close medians (~32 ms each)
```

## 3. Permissions in REST (1 pt)

- By role: `auth.py` -> `require_admin` / `AdminUser`, used in `main.py` -> `list_enrollments`.
- By owner (BOLA protection): `auth.py` -> `can_access_student`, used in `main.py` -> `create_enrollment`.
- Role is read from the database each request, so revoking it works instantly (README experiment 4).

Prove:

```bash
python try_access.py       # 14 of 14 as expected (the access matrix in README)
python try_errors.py       # 5 of 5 (logs in as admin)
```

## 4. Permissions in GraphQL (1 pt)

- User in the context: `graphql_api.py` -> `get_context` (`Depends(get_optional_user)`).
- Permission classes: `IsAuthenticated` (`me`), `IsAdmin` (`students`), `IsSelfOrAdmin` (field `Student.email`, type `str | None`).
- The check is on the field of the type, so every path to the e-mail is closed; nullable means a denial removes only that field.

Prove:

```bash
python try_graphql_access.py   # 9 of 9
python try_n_plus_1.py         # SQL queries: 4 (the extra one is the user lookup)
```

## 5. Next.js login (1 pt)

- `course-catalog/lib/session.ts` - cookie `session`: `httpOnly` (JS cannot read it), `secure`, `sameSite: "lax"`, `maxAge` 900.
- `app/login/actions.ts` - Server Action posts the form to `/auth/login`, saves the token; `app/login/page.tsx` - form with `useActionState`.
- `proxy.ts` - quick check: no cookie -> redirect to `/login`. Does not verify the token.
- `lib/dal.ts` -> `verifySession()` - real check: sends the token to `GET /me`, 401 -> `/login`. Called in `app/account/page.tsx`.
- `app/account/actions.ts` -> `logout` deletes the cookie.

Prove in the browser: `/account` -> `/login`; wrong password -> "Invalid e-mail or password"; right password -> `/account` with e-mail and role; DevTools -> Application -> Cookies shows the flags; console `document.cookie` is `""`.

```bash
curl -i localhost:3000/account -H "Cookie: session=forged.token.value"   # 307 to /login
```

## 6. Scanners and open spots (1 pt)

`scan_routes.py` reads `/openapi.json` and calls every route as anonymous/student/admin; `scan_graphql.py` probes every field without a token.

```bash
python scan_routes.py      # 11 routes, 8 open without a token
python scan_graphql.py     # 3 closed: me, students, Student.email
```

README -> "Lab 9" -> "Open spots": 16 rows with verdict (by design / hole) and how to close.

## 7. Log and threat table (2 pts)

README -> "Lab 9": "Threat table" (6 rows + 2 deliberately open spots), "Experiment log" (8 rows), "Decisions" (3 answers).
Key points: token still works after "Log out" until `exp`; no login attempt limit.

## 8. Repository (1 pt)

README "How to run" (with `SECRET_KEY` and `seed_users.py`), "Access matrix". Commits from "Add users table, Argon2id passwords and seed_users.py" to "Add README with access matrix and threat table", plus "Add login: Server Action, httpOnly cookie, proxy.ts and verifySession".
