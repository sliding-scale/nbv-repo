import { Bus } from 'lucide-react'
import { Link } from 'react-router-dom'

const CURRENT_YEAR = new Date().getFullYear()

// Shell for the public pages (privacy policy, account deletion) that need no sign-in.
export default function PublicPageLayout({ children }) {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <span className="grid size-9 place-items-center rounded-xl bg-blue-600 text-white">
            <Bus size={20} />
          </span>
          <span className="text-lg font-bold text-slate-900">VanTrack</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-slate-500">
          <span>© {CURRENT_YEAR} VanTrack</span>
          <Link to="/privacy-policy" className="hover:text-slate-900">
            Privacy policy
          </Link>
          <Link to="/request-deletion" className="hover:text-slate-900">
            Delete your account
          </Link>
        </div>
      </footer>
    </div>
  )
}
