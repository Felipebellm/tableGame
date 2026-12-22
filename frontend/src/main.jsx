import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource/audiowide/400.css'
import '@fontsource-variable/cinzel/wght.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import ThemeProvider from './theme/ThemeProvider.jsx'
import LocaleProvider from './i18n/LocaleProvider.jsx'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* reducedMotion="user": movement snaps into place when the OS asks for less motion. */}
    <MotionConfig reducedMotion="user">
      <LocaleProvider>
        <ThemeProvider>
          <BrowserRouter>
            <AuthProvider>
              <App />
            </AuthProvider>
          </BrowserRouter>
        </ThemeProvider>
      </LocaleProvider>
    </MotionConfig>
  </StrictMode>,
)
