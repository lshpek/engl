export function HubSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="shimmer h-7 w-28 rounded-control" />
        <div className="shimmer h-9 w-16 rounded-full" />
      </div>
      <div className="shimmer h-10 w-full rounded-control" />
      <div className="surface-l1 space-y-3 rounded-card p-4">
        <div className="shimmer h-1.5 w-full rounded-full" />
        <div className="shimmer h-14 rounded-control" />
        <div className="shimmer h-14 rounded-control" />
        <div className="shimmer h-14 rounded-control" />
        <div className="shimmer h-[52px] rounded-control" />
      </div>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="shimmer h-1.5 w-full rounded-full" />
      <div className="surface-l1 space-y-3 rounded-card p-4">
        <div className="shimmer h-6 w-24 rounded-lg" />
        <div className="shimmer h-40 w-full rounded-control" />
      </div>
      <div className="shimmer h-[52px] w-full rounded-control" />
    </div>
  );
}

export function TextSkeleton() {
  return (
    <div className="space-y-4">
      <div className="shimmer h-6 w-48 rounded-control" />
      <div className="shimmer h-16 rounded-card" />
      <div className="surface-l1 space-y-2.5 rounded-card p-4">
        <div className="shimmer h-4 w-full rounded" />
        <div className="shimmer h-4 w-11/12 rounded" />
        <div className="shimmer h-4 w-4/5 rounded" />
        <div className="shimmer h-4 w-9/12 rounded" />
      </div>
    </div>
  );
}

export function SparringSkeleton() {
  return (
    <div className="space-y-4">
      <div className="surface-l1 space-y-3 rounded-card p-4">
        <div className="shimmer h-5 w-44 rounded-lg" />
        <div className="shimmer h-3.5 w-full rounded" />
        <div className="flex gap-2">
          <div className="shimmer h-7 w-24 rounded-full" />
          <div className="shimmer h-7 w-20 rounded-full" />
          <div className="shimmer h-7 w-24 rounded-full" />
        </div>
      </div>
      <div className="shimmer h-16 w-4/5 rounded-card" />
      <div className="shimmer ml-auto h-12 w-3/5 rounded-card" />
    </div>
  );
}
