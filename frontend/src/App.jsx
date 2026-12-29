import { useEffect, useLayoutEffect, useRef } from 'react'
import { AnimatePresence } from 'motion/react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import AcceptInvite from './pages/AcceptInvite'
import CharacterSheet from './pages/CharacterSheet'
import Choices from './pages/Choices'
import Compendium from './pages/Compendium'
import CompendiumEntry from './pages/CompendiumEntry'
import Home from './pages/Home'
import LevelUp from './pages/LevelUp'
import Login from './pages/Login'
import NewCharacter from './pages/NewCharacter'
import NewTable from './pages/NewTable'
import ResetPassword from './pages/ResetPassword'
import Spells from './pages/Spells'
import SystemCompendium from './pages/SystemCompendium'
import TableMap from './pages/TableMap'
import TablePage from './pages/TablePage'
import TableSettings from './pages/TableSettings'

const signedIn = (page) => <ProtectedRoute>{page}</ProtectedRoute>

function App() {
  const location = useLocation()
  const restoreScroll = useScrollMemory()

  return (
    // Keyed by path so the leaving page can fade out before the next one arrives.
    <AnimatePresence mode="wait" onExitComplete={restoreScroll}>
      <Routes location={location} key={location.pathname}>
        <Route path="/login" element={<Login />} />
        <Route path="/invite/:token" element={<AcceptInvite />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />

        <Route path="/" element={signedIn(<Home />)} />
        <Route path="/tables/new" element={signedIn(<NewTable />)} />
        <Route path="/tables/:id" element={signedIn(<TablePage />)} />
        <Route path="/tables/:id/settings" element={signedIn(<TableSettings />)} />
        <Route path="/tables/:id/map" element={signedIn(<TableMap />)} />
        <Route path="/tables/:id/characters/new" element={signedIn(<NewCharacter />)} />
        <Route path="/tables/:id/characters/:characterId" element={signedIn(<CharacterSheet />)} />
        <Route path="/tables/:id/characters/:characterId/level-up" element={signedIn(<LevelUp />)} />
        <Route path="/tables/:id/characters/:characterId/spells" element={signedIn(<Spells />)} />
        <Route path="/tables/:id/characters/:characterId/choices" element={signedIn(<Choices />)} />
        <Route path="/compendium" element={signedIn(<Compendium />)} />
        <Route path="/compendium/:systemId" element={signedIn(<SystemCompendium />)} />
        <Route path="/compendium/:systemId/:key" element={signedIn(<CompendiumEntry />)} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  )
}

/**
 * Where each page was scrolled to, so Back returns to the same spot in a long list (339 spells),
 * and a newly opened page starts at the top. Runs once the old page has faded out, when the new
 * one is about to mount; a page whose data is cached is tall enough by the next few frames.
 */
function useScrollMemory() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const positions = useRef(new Map())
  const current = useRef({ key: location.key, pop: false })

  // Before the old page's exit finishes, so the callback below sees the new location.
  useLayoutEffect(() => {
    current.current = { key: location.key, pop: navigationType === 'POP' }
  }, [location.key, navigationType])

  useEffect(() => {
    window.history.scrollRestoration = 'manual'
  }, [])

  useEffect(() => {
    const key = location.key
    const save = () => positions.current.set(key, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [location.key])

  return () => {
    const { key, pop } = current.current
    const target = pop ? (positions.current.get(key) ?? 0) : 0
    let frames = 0
    const step = () => {
      window.scrollTo(0, target)
      if (Math.abs(window.scrollY - target) > 1 && frames++ < 30) {
        requestAnimationFrame(step)
      }
    }
    step()
  }
}

export default App
