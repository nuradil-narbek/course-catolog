# course-catalog-db

PostgreSQL schema for the course catalog (Lab 6, "Advanced Web Technologies").

## Constraint violation log

Commands were run with `\set VERBOSITY verbose` (PostgreSQL 16).

| # | What we violate | SQLSTATE | Constraint | API response |
|---|-----------------|----------|------------|--------------|
| 1 | NULL in courses.title | 23502 | NOT NULL on column `title` | 422 (500 if Pydantic let it through) |
| 2 | courses.credits = 0 | 23514 | courses_credits_check | 422 |
| 3 | courses.likes = -1 | 23514 | courses_likes_check | 500: only our code changes likes, so it is a bug |
| 4 | a one-letter student name | 23514 | students_name_check | 422 |
| 5 | a duplicate student email | 23505 | students_email_key | 409 |
| 6 | a duplicate course id | 23505 | courses_pkey | 409 |
| 7 | a repeated enrollment in a course | 23505 | enrollments_course_id_student_id_key | 409 |
| 8 | enrolling in a nonexistent course | 23503 | enrollments_course_id_fkey | 404 course not found |
| 9 | enrolling a nonexistent student | 23503 | enrollments_student_id_fkey | 404 student not found |
| 10 | deleting a course that has enrollments | 23503 (PG 16) | enrollments_course_id_fkey | 409 |
| 11 | deleting a student | no error | ON DELETE CASCADE | enrollments deleted by cascade, 6 -> 3, 6 after ROLLBACK |

Why check in the database if Pydantic already checks the name: the API is not the only writer.
psql, migrations, scripts, and future services write to the same tables, and only the database
sees every write. Pydantic gives the user a nice 422; the constraint guarantees the data stays valid.
