export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading…</p>
      <div className="h-7 w-56 animate-pulse rounded bg-cream" />
      <div className="mt-2 h-4 w-72 animate-pulse rounded bg-cream" />

      <div className="mt-5 flex flex-wrap gap-1.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-8 w-16 animate-pulse rounded-md bg-cream" />
        ))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
            <div className="h-3 w-24 animate-pulse rounded bg-cream" />
            <div className="mt-3 h-8 w-20 animate-pulse rounded bg-cream" />
            <div className="mt-2 h-3 w-32 animate-pulse rounded bg-cream" />
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="border border-border bg-white p-5 shadow-sm lg:col-span-2" style={{ borderRadius: "12px" }}>
          <div className="h-3 w-32 animate-pulse rounded bg-cream" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-6 w-10 animate-pulse rounded bg-cream" />
                <div className="h-6 flex-1 animate-pulse rounded bg-cream" />
                <div className="h-6 w-16 animate-pulse rounded bg-cream" />
              </div>
            ))}
          </div>
        </div>
        <div className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
          <div className="h-3 w-28 animate-pulse rounded bg-cream" />
          <div className="mt-4 space-y-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="h-4 flex-1 animate-pulse rounded bg-cream" />
                <div className="h-4 w-16 animate-pulse rounded bg-cream" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
