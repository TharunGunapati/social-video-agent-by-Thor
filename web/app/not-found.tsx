import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid-bg grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="label">404</p>
        <h1 className="mt-2 text-xl font-semibold">Not found</h1>
        <Link href="/" className="mt-4 inline-block text-sm text-accent hover:underline">Back to overview</Link>
      </div>
    </main>
  );
}
