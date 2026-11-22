/** Placeholder shown while a destination's data streams in. */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="h-9 w-56 animate-pulse rounded-md bg-linen/70" />
      <div className="mt-2 h-5 w-40 animate-pulse rounded-md bg-linen/50" />
      <div className="mt-6 aspect-video w-full max-w-4xl animate-pulse rounded-xl bg-linen/60" />
    </div>
  );
}
