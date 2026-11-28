export default function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="h-8 w-48 rounded-lg bg-slate-100" />
      <div className="mt-4 space-y-2">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-16 rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  );
}
