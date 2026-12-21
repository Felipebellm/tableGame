import { Brand, Page } from './ui'
import ThemeSwitcher from './ThemeSwitcher'

/** Shared frame for the signed-out screens: a plain header and one centred card. */
export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-2 py-1.5">
        <Brand />
        <ThemeSwitcher />
      </header>

      <Page className="flex flex-1 flex-col items-center justify-center px-2 pt-2 pb-6">
        <main id="main" className="w-full max-w-md">
          {children}
        </main>
        <p className="mt-2 text-center text-body-sm text-fg-muted">
          One table for your campaigns, maps and dice.
        </p>
      </Page>
    </div>
  )
}
