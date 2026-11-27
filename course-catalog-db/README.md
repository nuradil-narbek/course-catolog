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

## Index: EXPLAIN before and after

Query: `SELECT * FROM enrollments WHERE student_id = 777;`
Database idx_demo: 500 courses, 20,000 students, 50,000 enrollments.

| | Before the index | After the index |
|---|------------------|-----------------|
| Access method | Seq Scan | Bitmap Index Scan on enrollments_student_id_idx |
| cost | 0.00..1042.00 | 4.31..15.59 |
| Rows Removed by Filter | 49997 | 0 |
| Execution Time | 2.562 ms | 0.040 ms |

Before:

```
Seq Scan on enrollments  (cost=0.00..1042.00 rows=3 width=34)
  Filter: (student_id = 777)
```

After:

```
Bitmap Heap Scan on enrollments  (cost=4.31..15.59 rows=3 width=34)
  Recheck Cond: (student_id = 777)
  ->  Bitmap Index Scan on enrollments_student_id_idx  (cost=0.00..4.31 rows=3 width=0)
        Index Cond: (student_id = 777)
```

The index takes 896 kB next to a 3336 kB table.

Answers:

1. PostgreSQL creates indexes only for PRIMARY KEY and UNIQUE. `email` is UNIQUE, `course_id` is the first
   column of the unique pair; a FOREIGN KEY gets no index, and `student_id` is only the second column of the pair.
2. Six rows fit on one page, so reading it (cost 1.07) is cheaper than going through the index. On 50,000
   rows reading the whole table costs about 1042, so the index wins. The planner compares costs.
3. "One student's enrollments" (`WHERE student_id = ...`) and the cascade delete of a student
   (the database must find that student's enrollments).

## Transaction

Scenario: enroll a new student in a course — two inserts in one transaction.

- The second insert failed: psql showed `violates foreign key constraint "enrollments_course_id_fkey"`, the
  prompt became `=!>` (aborted), and even `SELECT` was rejected with `current transaction is aborted`.
  After `ROLLBACK` the first insert was gone too: `count = 0` for madina@example.com.
- Window B saw `count = 0` before `COMMIT` and `count = 1` after `COMMIT` (read committed).
- Without a transaction the first insert would stay: a student with no enrollment, half an operation.
