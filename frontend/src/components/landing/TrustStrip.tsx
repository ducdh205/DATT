const ITEMS = [
  { value: '8', label: 'điểm đến' },
  { value: '100%', label: 'chủ nhà xác thực' },
  { value: '0đ', label: 'phí đặt phòng' },
  { value: '24/7', label: 'trợ lý Đức' },
]

/** Four short promises right under the hero. */
export default function TrustStrip() {
  return (
    <section aria-label="Cam kết" className="border-b border-line bg-white">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 px-4 sm:grid-cols-4">
        {ITEMS.map((it, i) => (
          <div
            key={it.label}
            className={`flex flex-col-reverse items-center gap-1 px-2 py-6 text-center ${i % 2 === 0 ? 'border-r' : 'sm:border-r'} ${i === 3 ? 'sm:border-r-0' : ''} ${i < 2 ? 'border-b sm:border-b-0' : ''} border-line`}
          >
            <dt className="text-xs uppercase tracking-[0.14em] text-faint">{it.label}</dt>
            <dd className="font-display text-[26px] text-navy-900">{it.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
