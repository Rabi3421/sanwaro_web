'use client';

/** Shown when a page fails unexpectedly. Errors people can fix are shown inside the page. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-background p-6 text-center">
      <h1 className="text-2xl font-bold text-foreground">Something went wrong</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        This page didn’t load. If you were saving something, check whether it was saved before
        trying again.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded-lg bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary/90"
        >
          Try again
        </button>
        {/* A full page load, in case the app itself is what broke. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="min-h-11 rounded-lg border border-border px-6 py-3 font-medium">
          Go to home page
        </a>
      </div>
      {error.digest && (
        <p className="mt-6 text-sm text-muted-foreground">Reference: {error.digest}</p>
      )}
    </main>
  );
}
