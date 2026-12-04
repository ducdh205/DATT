import SafeImage from './SafeImage'

/** 1 large + 4 small photos on desktop, the first photo only on phones; a navy placeholder when there are none. */
export default function Gallery({ images, name }: { images: string[]; name: string }) {
  if (images.length === 0) return <SafeImage alt={name} className="h-64 rounded-3xl sm:h-96" />
  const [first, ...rest] = images
  return (
    <div className="grid h-64 gap-2 overflow-hidden rounded-3xl sm:h-96 sm:grid-cols-4 sm:grid-rows-2">
      <SafeImage src={first} alt={`${name}, ảnh 1`} className="h-full sm:col-span-2 sm:row-span-2" />
      {rest.slice(0, 4).map((url, i) => (
        <SafeImage key={url} src={url} alt={`${name}, ảnh ${i + 2}`} className="hidden h-full sm:block" />
      ))}
    </div>
  )
}
