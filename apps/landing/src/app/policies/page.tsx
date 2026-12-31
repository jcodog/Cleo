import type { Metadata } from "next"
import { IconArrowRight, IconMarkdown } from "@tabler/icons-react"
import { socialMetadata } from "@/lib/siteMetadata"
import { policies, edition } from "@/lib/policies"
const description =
  "Cleo’s terms, privacy notice, refund policy, GDPR rights and browser storage guide."
export const metadata: Metadata = {
  title: "Policies",
  description,
  ...socialMetadata("Policies | Cleo", description, "/policies"),
  alternates: {
    canonical: "/policies",
    types: { "text/markdown": "/policies.md" },
  },
}
export default function PoliciesPage() {
  return (
    <div className="policy-grid">
      <div>
        <h1>Policies</h1>
        <p>{edition}</p>
        <a className="policy-file" href="/policies.md">
          <IconMarkdown aria-hidden />
          All policies in Markdown
        </a>
      </div>
      <nav aria-label="Policies">
        {policies.map(({ slug, title, summary }, i) => (
          <a
            className="policy-row"
            key={slug}
            id={slug === "tos" ? "terms" : slug}
            href={"/policies/" + slug}
          >
            <span aria-hidden>0{i + 1}</span>
            <div>
              <h2>{title}</h2>
              <p>{summary}</p>
            </div>
            <IconArrowRight aria-hidden />
          </a>
        ))}
      </nav>
    </div>
  )
}
