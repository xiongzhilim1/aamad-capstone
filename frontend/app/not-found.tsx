import { NotFoundPanel } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-xl px-4 py-12">
      <NotFoundPanel backHref="/discover" backLabel="Back to Discover" />
    </main>
  );
}
