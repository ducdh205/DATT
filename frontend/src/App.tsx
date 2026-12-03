import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { RequireRole } from './auth/RequireRole'
import ChatWidget from './chat/ChatWidget'
import Layout from './components/Layout'
import ApprovalsPage from './pages/ApprovalsPage'
import ComingSoon from './pages/ComingSoon'
import HomestayDetailPage from './pages/HomestayDetailPage'
import LoginPage from './pages/LoginPage'
import MyBookingsPage from './pages/MyBookingsPage'
import RegisterPage from './pages/RegisterPage'
import SearchPage from './pages/SearchPage'
import ChatLogsPage from './pages/admin/ChatLogsPage'
import KnowledgeDocsPage from './pages/admin/KnowledgeDocsPage'
import HostBookingsPage from './pages/host/HostBookingsPage'
import HostRoomsPage from './pages/host/HostRoomsPage'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout chat={<ChatWidget />} />}>
        <Route path="/" element={<SearchPage />} />
        <Route path="/homestays/:id" element={<HomestayDetailPage />} />
        <Route
          path="/bookings"
          element={
            <RequireRole roles={['guest']}>
              <MyBookingsPage />
            </RequireRole>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/host/rooms" element={<RequireRole roles={['host']}><HostRoomsPage /></RequireRole>} />
        <Route path="/host/bookings" element={<RequireRole roles={['host']}><HostBookingsPage /></RequireRole>} />
        <Route path="/host/approvals" element={<RequireRole roles={['host']}><ApprovalsPage /></RequireRole>} />
        <Route path="/admin/approvals" element={<RequireRole roles={['admin']}><ApprovalsPage /></RequireRole>} />
        <Route path="/admin/chat-logs" element={<RequireRole roles={['admin']}><ChatLogsPage /></RequireRole>} />
        <Route path="/admin/knowledge" element={<RequireRole roles={['admin']}><KnowledgeDocsPage /></RequireRole>} />
        <Route path="*" element={<ComingSoon title="Không tìm thấy trang" />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
