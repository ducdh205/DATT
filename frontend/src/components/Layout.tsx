import { useEffect, type ReactNode } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { DucProvider } from '../chat/DucContext'
import { cx } from '../lib/cx'
import { isWorkArea } from '../lib/routes'
import { useScrolledPast } from '../lib/useScrolledPast'
import { Footer, SlimFooter } from './layout/Footer'
import Header from './layout/Header'

/** Khung chung của mọi trang: đầu trang, nội dung, chân trang. `chat` là trợ lý Đức, có mặt ở mọi trang. */
export default function Layout({ chat }: { chat?: ReactNode }) {
  const { pathname, hash } = useLocation()
  const navigation = useNavigationType()
  const landing = pathname === '/' // trang chủ tràn hết chiều ngang, tự canh lề
  const work = isWorkArea(pathname)
  const width = work ? 'max-w-7xl' : 'max-w-6xl'
  // Ở trang chủ, thanh đầu trang trong suốt cho tới khi cuộn qua 60% màn hình đầu.
  const solid = useScrolledPast(typeof window === 'undefined' ? 0 : window.innerHeight * 0.6, landing)

  // Sang trang khác thì xem từ đầu trang. Bấm Back thì để trình duyệt trả về chỗ đang đọc.
  useEffect(() => {
    if (navigation !== 'POP' && !hash) window.scrollTo(0, 0)
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <DucProvider>
      <div className="flex min-h-screen flex-col bg-canvas text-ink">
        <Header overlay={!solid} landing={landing} wide={work} />
        <main className={landing ? 'flex-1' : cx('mx-auto w-full flex-1 px-4 py-6', width)}>
          <Outlet />
        </main>
        {work ? <SlimFooter /> : <Footer gap={!landing} />}
        {chat}
      </div>
    </DucProvider>
  )
}
