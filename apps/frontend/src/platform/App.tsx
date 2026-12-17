import { ReactNode, Suspense, lazy } from 'react'
import { Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { AppShell, ThemeToggle } from '@meepliton/ui'
import SignInPage from './auth/SignInPage'
import RegisterPage from './auth/RegisterPage'
import ForgotPasswordPage from './auth/ForgotPasswordPage'
import ResetPasswordPage from './auth/ResetPasswordPage'
import ConfirmEmailPage from './auth/ConfirmEmailPage'
import LobbyPage from './lobby/LobbyPage'
import RoomPage from './room/RoomPage'
import RoomNotFoundPage from './room/RoomNotFoundPage'
import ProfilePage from './account/ProfilePage'
import PlayerProfilePage from './players/PlayerProfilePage'
import LeaderboardPage from './players/LeaderboardPage'
import AdminUsersPage from './admin/AdminUsersPage'
import AdminRoomsPage from './admin/AdminRoomsPage'
import { ToastProvider } from './admin/ToastContext'

// The designer (and Blockly inside it) is lazy-loaded so it stays out of the main bundle.
const DesignerListPage = lazy(() => import('./designer/DesignerListPage'))
const DesignerEditorPage = lazy(() => import('./designer/DesignerEditorPage'))

function lazyPage(page: ReactNode) {
  return <Suspense fallback={<p className="dz-loading" aria-busy="true">Loading\u2026</p>}>{page}</Suspense>
}

function logoLink({ children, className }: { children: ReactNode; className: string }) {
  return (
    <Link to="/lobby" className={className}>
      {children}
    </Link>
  )
}

function AppRoutes() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  if (loading) return null

  async function handleSignOut() {
    await logout()
    navigate('/sign-in')
  }

  /** The Workshop (`/designer/:id`) runs in focus mode: no site header, it has its own bar. `?view=classic` keeps the header. */
  const workshopFocus = new URLSearchParams(location.search).get('view') !== 'classic'

  /** Wrap a page in AppShell; redirect to /sign-in with ?next= if not authenticated. */
  function shell(page: ReactNode, focus = false) {
    if (!user) {
      const next = location.pathname + location.search
      return <Navigate to={`/sign-in?next=${encodeURIComponent(next)}`} replace />
    }
    return (
      <AppShell
        user={{ displayName: user.displayName, avatarUrl: user.avatarUrl }}
        onSignOut={handleSignOut}
        logoLinkAs={logoLink}
        themeToggle={<ThemeToggle />}
        onAvatarClick={() => navigate('/account')}
        focus={focus}
      >
        {page}
      </AppShell>
    )
  }

  /** Admin-only route: requires authentication and Admin role. */
  function adminRoute(page: ReactNode) {
    if (!user) {
      const next = location.pathname + location.search
      return <Navigate to={`/sign-in?next=${encodeURIComponent(next)}`} replace />
    }
    if (!user.isAdmin) {
      return <Navigate to="/lobby" replace />
    }
    return page
  }

  return (
    <Routes>
      {/* Auth pages — no shell */}
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/login" element={<Navigate to="/sign-in" replace />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />

      {/* Authenticated pages — wrapped in AppShell */}
      <Route path="/lobby" element={shell(<LobbyPage />)} />
      <Route path="/account" element={shell(<ProfilePage />)} />
      <Route path="/players/:id" element={shell(<PlayerProfilePage />)} />
      <Route path="/leaderboard" element={shell(<LeaderboardPage />)} />
      <Route path="/room/:roomId" element={shell(<RoomPage />)} />
      <Route path="/join/:code" element={shell(<RoomPage join />)} />
      <Route path="/designer" element={shell(lazyPage(<DesignerListPage />))} />
      <Route path="/designer/:id" element={shell(lazyPage(<DesignerEditorPage />), workshopFocus)} />
      <Route path="/room-not-found" element={shell(<RoomNotFoundPage />)} />

      {/* Admin pages — requires Admin role */}
      <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
      <Route path="/admin/users" element={adminRoute(<AdminUsersPage />)} />
      <Route path="/admin/rooms" element={adminRoute(<AdminRoomsPage />)} />

      {/* Fallback */}
      <Route path="*" element={<Navigate to={user ? '/lobby' : '/sign-in'} replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  )
}
