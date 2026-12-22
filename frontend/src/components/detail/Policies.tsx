import { Ban, Check, LogIn, LogOut, ShieldCheck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { POLICY_LABELS, addDays, formatDate, todayVn } from '../../lib/format'
import { freeCancelUntil } from '../../lib/stay'
import type { Homestay } from '../../lib/types'
import { parseHouseRules } from './houseRules'

const EXAMPLE_DAYS_AHEAD = 30

function InfoBlock({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mist-100 text-navy-900">
        <Icon aria-hidden className="size-5" strokeWidth={1.8} />
      </span>
      <div>
        <h3 className="font-semibold text-ink">{title}</h3>
        <div className="text-sm leading-relaxed text-muted">{children}</div>
      </div>
    </div>
  )
}

/** Nội quy, mỗi điều một dòng. Điều cấm có biểu tượng đỏ. */
function HouseRules({ rules }: { rules: string[] }) {
  return (
    <ul aria-label="Nội quy" className="grid gap-x-6 gap-y-3 rounded-2xl border border-line bg-white p-5 text-sm text-ink sm:grid-cols-2">
      {rules.map((rule) => {
        const banned = /^(không|cấm) /i.test(rule)
        const Icon = banned ? Ban : Check
        return (
          <li key={rule} className="flex gap-2">
            <Icon aria-hidden className={cx('mt-0.5 size-4 shrink-0', banned ? 'text-rose-600' : 'text-navy-700')} strokeWidth={1.8} />
            {rule}
          </li>
        )
      })}
    </ul>
  )
}

/** "Trước 5 ngày" dễ đếm nhầm, nên nói hẳn ngày cuối được hủy: của kỳ ở đang chọn, chưa chọn thì lấy ví dụ. */
function lastFreeDayText(policy: string, checkIn: string): string {
  const chosen = checkIn >= todayVn()
  const arrival = chosen ? checkIn : addDays(todayVn(), EXAMPLE_DAYS_AHEAD)
  const lastDay = freeCancelUntil(policy, arrival)
  if (!lastDay) return ''
  if (lastDay < todayVn()) return ` Nhận phòng ${formatDate(arrival)} thì đã quá hạn hủy miễn phí.`
  return ` ${chosen ? 'Nhận' : 'Ví dụ nhận'} phòng ${formatDate(arrival)} thì hủy miễn phí đến hết ${formatDate(lastDay)}.`
}

/** Giờ nhận trả phòng, chính sách hủy và nội quy. `checkIn` rỗng khi khách chưa chọn ngày. */
export default function Policies({ homestay, checkIn }: { homestay: Homestay; checkIn: string }) {
  const { rules, cancelNote } = parseHouseRules(homestay.houseRules)
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-[1fr_1fr_2fr]">
        <InfoBlock icon={LogIn} title="Nhận phòng">
          Từ {homestay.checkInTime ?? '14:00'}
        </InfoBlock>
        <InfoBlock icon={LogOut} title="Trả phòng">
          Trước {homestay.checkOutTime ?? '12:00'}
        </InfoBlock>
        <InfoBlock icon={ShieldCheck} title="Hủy phòng">
          {POLICY_LABELS[homestay.cancellationPolicy] ?? homestay.cancellationPolicy}.{lastFreeDayText(homestay.cancellationPolicy, checkIn)} {cancelNote || 'Hủy muộn hơn cần chủ nhà duyệt.'}
        </InfoBlock>
      </div>
      {rules.length > 0 && <HouseRules rules={rules} />}
    </>
  )
}
