import { Link } from 'react-router-dom'
import PublicPageLayout from '../layouts/PublicPageLayout'

const LAST_UPDATED = 'December 22, 2026'

function Section({ title, children }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3 text-slate-600 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">{children}</div>
    </section>
  )
}

// Public privacy policy for the VanTrack parent app and admin dashboard. No sign-in needed.
export default function PrivacyPolicyPage() {
  return (
    <PublicPageLayout>
      <h1 className="text-3xl font-bold text-slate-900">Privacy policy</h1>
      <p className="mt-2 text-sm text-slate-500">Last updated: {LAST_UPDATED}</p>

      <p className="mt-6 text-slate-600">
        VanTrack lets schools track their transport vans and lets parents see where their child&apos;s van is. This
        policy explains what data the VanTrack parent app and admin dashboard collect, how it is used, and the choices
        you have.
      </p>

      <Section title="Who can use VanTrack">
        <p>
          VanTrack accounts are created by the school. Parents cannot sign up on their own: the school adds a
          parent&apos;s email address, and the parent then signs in with a one-time code sent to that email.
        </p>
      </Section>

      <Section title="Data we collect">
        <p>
          <strong className="text-slate-900">Parent account details</strong>, entered by the school: full name, email
          address, phone number (optional) and relationship to the student (optional).
        </p>
        <p>
          <strong className="text-slate-900">Student details</strong>, entered by the school: full name, school ID,
          grade, the van the student rides, pickup and drop-off addresses, and monthly transport fee and payment
          records.
        </p>
        <p>
          <strong className="text-slate-900">Van location</strong>: GPS trackers fitted to the school vans report the
          van&apos;s position, speed and ignition status. This data describes the vehicle, not the parent or the
          phone.
        </p>
        <p>
          <strong className="text-slate-900">Sign-in data</strong>: the one-time sign-in codes (stored only in hashed
          form and deleted once used or expired) and session tokens that keep you signed in.
        </p>
        <p>
          <strong className="text-slate-900">Your device&apos;s location</strong>: if you allow it, the app may show your
          own position on the map. This is used on your device only and is not sent to or stored by VanTrack.
        </p>
        <p>We do not collect contacts, photos, files, advertising IDs or payment card details.</p>
      </Section>

      <Section title="How we use data">
        <ul>
          <li>To show parents the live location and arrival status of their child&apos;s van.</li>
          <li>To let the school manage vans, trips, students, parents and transport fees.</li>
          <li>To send sign-in codes and confirm changes to your sign-in email.</li>
          <li>To alert the school about speeding and ignition events for safety.</li>
        </ul>
        <p>We do not sell personal data, use it for advertising, or share it for marketing.</p>
      </Section>

      <Section title="Who we share data with">
        <p>Data is only processed by the service providers we need to run VanTrack:</p>
        <ul>
          <li>Convex, which hosts our database and backend.</li>
          <li>Clerk, which handles sign-in for school administrators.</li>
          <li>Resend, which delivers sign-in emails.</li>
          <li>Google Maps, which displays maps and looks up addresses.</li>
          <li>The GPS tracker provider, which supplies van positions.</li>
        </ul>
        <p>
          School staff with admin access can see the data for their school. We may also disclose data if the law
          requires it.
        </p>
      </Section>

      <Section title="Security">
        <p>
          All data is sent over encrypted connections (HTTPS). Access is limited to signed-in parents (for their own
          children&apos;s van) and school administrators. Sign-in codes are stored only as hashes.
        </p>
      </Section>

      <Section title="How long we keep data">
        <p>
          Parent and student records are kept while the school uses VanTrack and the student uses the transport
          service. When the school removes a parent or student, or a parent asks for their account to be deleted, we
          delete the related personal data, except for records the school must keep by law (such as fee records).
        </p>
      </Section>

      <Section title="Delete your account">
        <p>
          You can ask us to delete your VanTrack account and its personal data at any time using the{' '}
          <Link to="/request-deletion" className="font-medium text-blue-600 hover:underline">
            account deletion form
          </Link>
          . We complete requests within 30 days. You can also ask your child&apos;s school to remove your account.
        </p>
      </Section>

      <Section title="Children">
        <p>
          The VanTrack app is for parents and guardians, not for children. Student information is provided by the
          school and is only used to run the transport service.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          You can ask to see, correct or delete your personal data. To correct your details, contact your child&apos;s
          school. To delete your account, use the{' '}
          <Link to="/request-deletion" className="font-medium text-blue-600 hover:underline">
            account deletion form
          </Link>
          .
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          If we change this policy we will update the date at the top of this page. Significant changes will also be
          announced in the app.
        </p>
      </Section>
    </PublicPageLayout>
  )
}
