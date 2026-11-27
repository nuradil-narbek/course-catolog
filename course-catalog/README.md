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
