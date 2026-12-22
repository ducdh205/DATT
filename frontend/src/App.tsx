import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createBrowserRouter, Navigate, Outlet, Route, RouterProvider, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { RequireRole } from './auth/RequireRole'
import ChatWidget from './chat/ChatWidget'
import Layout from './components/Layout'
import AdminLayout from './components/admin/AdminLayout'
import AccountPage from './pages/AccountPage'
import ApprovalsPage from './pages/ApprovalsPage'
import ComingSoon from './pages/ComingSoon'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import HomePage from './pages/HomePage'
import HomestayDetailPage from './pages/HomestayDetailPage'
import LoginPage from './pages/LoginPage'
import MyBookingsPage from './pages/MyBookingsPage'
import RegisterPage from './pages/RegisterPage'
import SearchPage from './pages/SearchPage'
import AdminOverviewPage from './pages/admin/AdminOverviewPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import AdminHomestaysPage from './pages/admin/AdminHomestaysPage'
import AdminBookingsPage from './pages/admin/AdminBookingsPage'
import AdminReviewsPage from './pages/admin/AdminReviewsPage'
import ChatLogsPage from './pages/admin/ChatLogsPage'
import KnowledgeDocsPage from './pages/admin/KnowledgeDocsPage'
import HostBookingsPage from './pages/host/HostBookingsPage'
import HostHomestayEditPage from './pages/host/HostHomestayEditPage'
import HostOverviewPage from './pages/host/HostOverviewPage'
import HostRevenuePage from './pages/host/HostRevenuePage'
import HostReviewsPage from './pages/host/HostReviewsPage'
import HostRoomEditPage from './pages/host/HostRoomEditPage'
import HostRoomsPage from './pages/host/HostRoomsPage'
import { SEARCH_PATH } from './lib/routes'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })

const FILTER_KEYS = ['province', 'checkIn', 'checkOut', 'guests', 'minPrice', 'maxPrice', 'amenities']

/** Old home links carried search filters (`/?province=...`); send those to the search page, query intact. */
function LegacyHomeRedirect({ children }: { children: ReactNode }) {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  if (FILTER_KEYS.some((k) => params.has(k))) return <Navigate to={SEARCH_PATH + search} replace />
  return children
}

/** `/search` is the English path people guess; the search page lives at SEARCH_PATH. */
function SearchAlias() {
  const { search } = useLocation()
  return <Navigate to={SEARCH_PATH + search} replace />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout chat={<ChatWidget />} />}>
        <Route path="/" element={<LegacyHomeRedirect><HomePage /></LegacyHomeRedirect>} />
        <Route path={SEARCH_PATH} element={<SearchPage />} />
        <Route path="/search" element={<SearchAlias />} />
        <Route path="/homestays/:id" element={<HomestayDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        {/* Each group below is only shown to logged-in users with that role. */}
        <Route element={<RequireRole roles={['guest', 'host', 'admin']}><Outlet /></RequireRole>}>
          <Route path="/account" element={<AccountPage />} />
        </Route>
        <Route element={<RequireRole roles={['guest']}><Outlet /></RequireRole>}>
          <Route path="/bookings" element={<MyBookingsPage />} />
        </Route>
        <Route element={<RequireRole roles={['host']}><Outlet /></RequireRole>}>
          <Route path="/host" element={<HostOverviewPage />} />
          <Route path="/host/rooms" element={<HostRoomsPage />} />
          <Route path="/host/rooms/new" element={<HostRoomEditPage />} />
          <Route path="/host/rooms/:id" element={<HostRoomEditPage />} />
          <Route path="/host/homestays/new" element={<HostHomestayEditPage />} />
          <Route path="/host/homestays/:id" element={<HostHomestayEditPage />} />
          <Route path="/host/bookings" element={<HostBookingsPage />} />
          <Route path="/host/revenue" element={<HostRevenuePage />} />
          <Route path="/host/reviews" element={<HostReviewsPage />} />
          <Route path="/host/approvals" element={<ApprovalsPage />} />
        </Route>
        <Route element={<RequireRole roles={['admin']}><AdminLayout /></RequireRole>}>
          <Route path="/admin" element={<AdminOverviewPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/homestays" element={<AdminHomestaysPage />} />
          <Route path="/admin/bookings" element={<AdminBookingsPage />} />
          <Route path="/admin/reviews" element={<AdminReviewsPage />} />
          <Route path="/admin/approvals" element={<ApprovalsPage />} />
          <Route path="/admin/chat-logs" element={<ChatLogsPage />} />
          <Route path="/admin/knowledge" element={<KnowledgeDocsPage />} />
        </Route>

        <Route path="*" element={<ComingSoon title="Không tìm thấy trang" />} />
      </Route>
    </Routes>
  )
}

// createBrowserRouter chứ không phải <BrowserRouter>: useUnsavedWarning cần nó để chặn việc rời trang.
const router = createBrowserRouter([{ path: '*', element: <AppRoutes /> }])

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  )
}
