import { AnimatePresence } from 'motion/react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import AcceptInvite from './pages/AcceptInvite'
import Home from './pages/Home'
import Login from './pages/Login'
import NewTable from './pages/NewTable'
import ResetPassword from './pages/ResetPassword'
import TablePage from './pages/TablePage'
import TableSettings from './pages/TableSettings'

const signedIn = (page) => <ProtectedRoute>{page}</ProtectedRoute>

function App() {
  const location = useLocation()

  return (
    // Keyed by path so the leaving page can fade out before the next one arrives.
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/login" element={<Login />} />
        <Route path="/invite/:token" element={<AcceptInvite />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />

        <Route path="/" element={signedIn(<Home />)} />
        <Route path="/tables/new" element={signedIn(<NewTable />)} />
        <Route path="/tables/:id" element={signedIn(<TablePage />)} />
        <Route path="/tables/:id/settings" element={signedIn(<TableSettings />)} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  )
}

export default App
