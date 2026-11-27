import Link from "next/link";

export default function Home() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">MUIT Course Catalog</h1>
      <p className="mt-2">Browse the courses of the Advanced Web Technologies track.</p>
      <Link href="/courses" className="mt-4 inline-block text-blue-600 underline">
        View courses
      </Link>
    </main>
  );
}
