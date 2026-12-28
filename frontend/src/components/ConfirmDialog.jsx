import { useEffect, useId, useRef } from 'react'
import { AnimatePresence } from 'motion/react'
import { useLocale } from '../i18n/LocaleContext'
import { FrameCorners } from './Ornaments'
import { Alert, Button } from './ui'

/**
 * Asks before something that can't be undone. A native modal <dialog>: it traps focus, Escape
 * cancels, and focus returns to the button that opened it. Cancel takes focus first, so a stray
 * Enter never confirms. Solid, not glass: it floats over the page's glass hero. Framed like the
 * hero panel, with corner ornaments and an inset gilded rule. `variant="primary"` is for a step
 * that deletes nothing.
 */
export default function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busyLabel,
  busy = false,
  error = '',
  variant = 'danger',
  onConfirm,
  onCancel,
}) {
  const { t } = useLocale()
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  function handleCancel(event) {
    event.preventDefault()
    if (!busy) {
      onCancel()
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      // The browser may close it on its own (a second Escape); keep the parent's state in step.
      onClose={() => open && !busy && onCancel()}
      className="card popover frame m-auto w-[min(30rem,calc(100%-2rem))] p-3 text-fg backdrop:bg-base/80"
    >
      {open && (
        <>
          <FrameCorners />
          <h2 id={titleId} className="text-h2 text-fg-strong wrap-break-word">
            {title}
          </h2>
          <div className="mt-1 text-body text-fg">{children}</div>
          <div className="mt-1">
            <AnimatePresence>{error && <Alert key="dialog-error">{error}</Alert>}</AnimatePresence>
          </div>
          <div className="mt-2 flex flex-wrap justify-end gap-1">
            <Button variant="secondary" onClick={onCancel} disabled={busy} autoFocus>
              {t('common.cancel')}
            </Button>
            <Button variant={variant} busy={busy} onClick={onConfirm}>
              {busy ? busyLabel : confirmLabel}
            </Button>
          </div>
        </>
      )}
    </dialog>
  )
}
