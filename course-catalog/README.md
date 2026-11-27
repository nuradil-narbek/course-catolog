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
