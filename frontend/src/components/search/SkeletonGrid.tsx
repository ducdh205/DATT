/** Các khối xám hiện trong lúc tìm phòng. */
export default function SkeletonGrid() {
  return (
    <div aria-label="Đang tìm phòng" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="animate-pulse space-y-3">
          <div className="aspect-[4/3] rounded-2xl bg-mist-100" />
          <div className="h-4 w-2/3 rounded bg-mist-100" />
          <div className="h-4 w-1/3 rounded bg-mist-100" />
        </div>
      ))}
    </div>
  )
}
