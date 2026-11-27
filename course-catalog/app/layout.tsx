import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Course Catalog",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <nav className="flex gap-4 p-4">
          <Link href="/" className="hover:underline">Home</Link>
          <Link href="/courses" className="hover:underline">Courses</Link>
          <Link href="/about" className="hover:underline">About</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
