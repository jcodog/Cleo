import type { Metadata } from "next"
import Link from "next/link"
import { ThemeToggle } from "@/components/ThemeToggle"
import { socialMetadata } from "@/lib/siteMetadata"

const description = "Cleo account access, privacy requests and browser storage."

export const metadata: Metadata = {
  title: "Policies",
  description,
  ...socialMetadata("Policies | Cleo", description, "/policies"),
  alternates: { canonical: "/policies" },
}

export default function PoliciesPage() {
  return (
    <div className="container-width policies">
      <header className="masthead">
        <Link href="/">← Back to Cleo</Link>
        <ThemeToggle />
      </header>
      <main>
        <h1>Policies</h1>
        <section id="terms">
          <h2>Terms of service</h2>
          <p>
            JCoNet LTD operates Cleo. Sign in with Discord to manage servers you
            own or have permission to manage.
          </p>
          <a href="mailto:customer_support@jconet.co.uk?subject=Cleo%20terms%20of%20service">
            Request the full terms of service
          </a>
        </section>
        <section id="privacy">
          <h2>Privacy and GDPR</h2>
          <p>
            Cleo uses your Discord account to check which servers you can
            manage. The dashboard records who changes server settings and when.
            Linking Twitch lets Cleo identify your channel.
          </p>
          <p>
            For a copy of the privacy notice or to request access, correction or
            deletion of your data, email{" "}
            <a href="mailto:customer_support@jconet.co.uk?subject=Cleo%20privacy%20request">
              customer_support@jconet.co.uk
            </a>
            . Never send passwords or sign-in codes.
          </p>
        </section>
        <section id="cookies">
          <h2>Cookies and browser storage</h2>
          <p>
            Cleo uses Clerk for sign-in. Clerk uses cookies to recognise your
            session. This site saves your light or dark theme in your browser’s
            local storage.
          </p>
          <p>
            Clearing site data in your browser resets your theme preference and
            may sign you out.
          </p>
        </section>
      </main>
    </div>
  )
}
