import { Brand, Page } from './ui'
import { useLocale } from '../i18n/LocaleContext'
import LangToggle from './LangToggle'
import ThemeSwitcher from './ThemeSwitcher'

/**
 * Shared frame for the signed-out screens: the glowing d20 and wordmark under the backdrop light,
 * then one glass card. `busy` rolls the die while a request runs.
 */
export default function AuthLayout({ busy = false, children }) {
  const { t } = useLocale()
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end gap-1 px-2 pt-2">
        <LangToggle />
        <ThemeSwitcher />
      </header>

      <Page className="flex flex-1 flex-col items-center justify-center px-2 pt-1 pb-6">
        <Brand size="lg" rolling={busy} />
        <p className="mt-1 text-center text-body-sm text-fg-muted">
          {t('shell.tagline')}
        </p>
        <main id="main" className="mt-4 w-full max-w-md">
          {children}
        </main>
      </Page>
    </div>
  )
}
