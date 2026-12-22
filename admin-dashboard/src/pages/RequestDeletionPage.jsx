import { useState } from 'react'
import { useMutation } from 'convex/react'
import { ConvexError } from 'convex/values'
import { CircleCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '@backend/_generated/api'
import Button from '../components/common/Button'
import FormField from '../components/common/FormField'
import { inputClass } from '../components/common/inputClass'
import PublicPageLayout from '../layouts/PublicPageLayout'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Public account deletion request form. This is the URL given to Google Play. No sign-in needed.
export default function RequestDeletionPage() {
  const submit = useMutation(api.public.deletionRequests.submit)
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    const next = {}
    if (!EMAIL_RE.test(email.trim())) next.email = 'Enter the email you use to sign in to VanTrack.'
    if (!confirmed) next.confirmed = 'Tick the box to confirm.'
    setErrors(next)
    if (Object.keys(next).length) return

    setSubmitting(true)
    try {
      await submit({ email, fullName, reason })
      setDone(true)
    } catch (err) {
      setErrors({
        form: err instanceof ConvexError ? String(err.data) : 'Something went wrong. Please try again in a moment.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PublicPageLayout>
      <h1 className="text-3xl font-bold text-slate-900">Delete your VanTrack account</h1>
      <p className="mt-3 text-slate-600">
        Parents can ask us to delete their VanTrack parent app account and the personal data linked to it. Fill in
        the form below with the email address you use to sign in.
      </p>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        <h2 className="font-semibold text-slate-900">What happens next</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>We check that the email belongs to a VanTrack parent account.</li>
          <li>
            Within 30 days we delete your account: your name, email, phone number, relationship to the student, and
            your sign-in sessions. You will no longer be able to sign in to the app.
          </li>
          <li>
            Student records (name, school ID, grade, pickup and drop-off address, fee records) are managed by your
            child&apos;s school for transport and billing. Your link to them is removed. The school may keep these
            records as long as the student uses the transport service or as the law requires.
          </li>
          <li>
            Van GPS history belongs to the vehicle, not to you, and is not part of your account.
          </li>
        </ul>
        <p className="mt-3">
          See our <Link to="/privacy-policy" className="font-medium text-blue-600 hover:underline">privacy policy</Link>{' '}
          for details.
        </p>
      </div>

      {done ? (
        <div className="mt-6 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
          <CircleCheck size={20} className="shrink-0" />
          <div>
            <p className="font-semibold">Request received</p>
            <p className="mt-1">
              We&apos;ll delete the VanTrack account for <strong>{email.trim()}</strong> within 30 days.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5 rounded-xl border border-slate-200 bg-white p-5">
          <FormField label="Sign-in email" htmlFor="email" required error={errors.email}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass(!!errors.email)}
              placeholder="you@example.com"
            />
          </FormField>

          <FormField label="Full name" htmlFor="fullName" optional>
            <input
              id="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass(false)}
              maxLength={200}
            />
          </FormField>

          <FormField label="Reason" htmlFor="reason" optional>
            <textarea
              id="reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={`${inputClass(false)} h-auto py-2`}
              maxLength={2000}
            />
          </FormField>

          <div>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 size-4 accent-blue-600"
              />
              I understand that my VanTrack account will be deleted permanently and cannot be recovered.
            </label>
            {errors.confirmed && <p className="mt-1 text-xs text-red-600">{errors.confirmed}</p>}
          </div>

          {errors.form && <p className="text-sm text-red-600">{errors.form}</p>}

          <Button type="submit" variant="danger" disabled={submitting}>
            {submitting ? 'Sending…' : 'Request account deletion'}
          </Button>
        </form>
      )}
    </PublicPageLayout>
  )
}
