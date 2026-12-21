import Gear from './Gear'
import { Brand, Page } from './ui'
import ThemeSwitcher from './ThemeSwitcher'

/**
 * Shared frame for the signed-out screens: a brass poster band beside a riveted form plate.
 * On small screens the poster shrinks to a header above the plate.
 */
export default function AuthLayout({ busy = false, stamp, children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end px-2 pt-2">
        <ThemeSwitcher />
      </header>

      <Page className="mx-auto grid w-full max-w-5xl flex-1 content-center items-center gap-3 px-2 py-3 lg:grid-cols-[1.1fr_1fr] lg:gap-5">
        <aside className="emboss rivets relative flex flex-col overflow-hidden rounded-lg border border-contrast-dark bg-contrast p-3 text-on-contrast lg:min-h-60 lg:p-5">
          <div aria-hidden="true" className="hazard absolute inset-x-0 top-0 h-1" />
          <Gear tone="ink" size={360} className="absolute -right-10 -bottom-12 hidden opacity-35 sm:block" />
          <div className="relative flex flex-1 flex-col justify-between gap-3">
            <Brand size="lg" tone="ink" busy={busy} />
            <div className="hidden max-w-sm sm:block">
              <p className="text-h3 font-semibold">One table for your campaigns, maps and dice.</p>
              <p className="mt-1 text-body">Bring the party together, wherever they are.</p>
            </div>
            {stamp && (
              <p aria-hidden="true" className="stamp -rotate-6 self-start text-on-contrast">
                {stamp}
              </p>
            )}
          </div>
        </aside>

        <main id="main" className="w-full">
          {children}
        </main>
      </Page>
    </div>
  )
}
