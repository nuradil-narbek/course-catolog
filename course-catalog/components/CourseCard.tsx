import Link from "next/link";

type CourseCardProps = {
  id: string;
  title: string;
  description: string;
  credits: number;
  likes: number;
};

export function CourseCard({ id, title, description, credits, likes }: CourseCardProps) {
  return (
    <Link href={`/courses/${id}`} className="block rounded border p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p>{description}</p>
      <p>
        {credits} credits · ❤ {likes}
      </p>
    </Link>
  );
}
