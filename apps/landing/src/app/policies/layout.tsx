import Image from "next/image"
import { ThemeToggle } from "@/components/ThemeToggle"
import { companyDetails, email, operator } from "@/lib/policies"

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-width policies">
      <a className="skip-link" href="#policy-content">
        Skip to content
      </a>
      <header className="masthead">
        <a className="brand" href="/">
          <Image
            src="/android-chrome-192x192.png"
            width={32}
            height={32}
            alt=""
          />
          Cleo
        </a>
        <ThemeToggle />
      </header>
      <main id="policy-content" tabIndex={-1}>
        {children}
      </main>
      <footer>
        <a href={"mailto:" + email}>{email}</a>
        <p>
          {operator} <a href={companyDetails}>Company details</a>
        </p>
      </footer>
    </div>
  )
}
