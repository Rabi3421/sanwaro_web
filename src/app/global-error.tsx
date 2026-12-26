'use client';

/** Last resort: the root layout itself failed, so nothing of the site's styling is available. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{ fontFamily: 'system-ui, sans-serif', padding: '4rem 1.5rem', textAlign: 'center' }}
      >
        <h1>Something went wrong</h1>
        <p>Sanwaro didn’t load. Please try again.</p>
        <button
          type="button"
          onClick={reset}
          style={{ padding: '0.75rem 1.5rem', fontSize: '1rem' }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
