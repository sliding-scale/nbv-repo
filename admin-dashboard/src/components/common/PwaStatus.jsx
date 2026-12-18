import { useEffect, useState } from 'react'
import { RefreshCw, WifiOff, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import Button from './Button'

const UPDATE_CHECK_MS = 60 * 60 * 1000 // admins leave the app open all day

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/** Offline banner + "new version available" toast for the installed app. */
export default function PwaStatus() {
  const online = useOnline()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      setInterval(() => {
        if (navigator.onLine) registration.update()
      }, UPDATE_CHECK_MS)
    },
  })

  return (
    <>
      {!online && (
        <div
          role="status"
          className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-amber-500 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-sm font-medium text-white"
        >
          <WifiOff size={16} />
          You’re offline — live data is paused until the connection returns.
        </div>
      )}

      {needRefresh && (
        <div
          role="alert"
          className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-[60] flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg sm:left-auto sm:w-96"
        >
          <span className="flex-1 text-sm text-slate-700">A new version of VanTrack Admin is available.</span>
          <Button size="sm" icon={RefreshCw} onClick={() => updateServiceWorker(true)}>
            Refresh
          </Button>
          <button
            onClick={() => setNeedRefresh(false)}
            aria-label="Dismiss"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </>
  )
}
