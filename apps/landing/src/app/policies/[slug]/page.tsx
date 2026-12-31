import { notFound } from "next/navigation"
import { policies, edition } from "@/lib/policies"
import { socialMetadata } from "@/lib/siteMetadata"

export const dynamicParams = false
export function generateStaticParams() {
  return policies.map(({ slug }) => ({ slug }))
}
type Props = { params: Promise<{ slug: string }> }
async function documentFor({ params }: Props) {
  const { slug } = await params
  return policies.find((doc) => doc.slug === slug) ?? notFound()
}
export async function generateMetadata(props: Props) {
  const { slug, title, summary } = await documentFor(props)
  const canonical = "/policies/" + slug
  return {
    title,
    description: summary,
    alternates: { canonical },
    ...socialMetadata(title + " | Cleo", summary, canonical),
  }
}
export default async function PolicyPage(props: Props) {
  const doc = await documentFor(props)
  return (
    <div className="policy-grid policy-reader">
      <nav aria-label="Policy navigation">
        <a href="/policies">← All policies</a>
        <ol>
          {doc.sections.map(([heading], i) => (
            <li key={heading}>
              <a href={"#section-" + (i + 1)}>{heading}</a>
            </li>
          ))}
        </ol>
      </nav>
      <article>
        <h1>{doc.title}</h1>
        <p>{edition}</p>
        {doc.sections.map(([heading, ...paragraphs], i) => (
          <section key={heading} id={"section-" + (i + 1)}>
            <h2>{heading}</h2>
            {paragraphs.map((paragraph, j) => (
              <p key={j}>{paragraph}</p>
            ))}
          </section>
        ))}
        {doc.slug === "gdpr" && (
          <a href="https://ico.org.uk/make-a-complaint/">Contact the ICO ↗</a>
        )}
        <nav aria-label="Other policies">
          {policies
            .filter((other) => other !== doc)
            .map(({ title, slug }) => (
              <a key={slug} href={"/policies/" + slug}>
                {title}
              </a>
            ))}
        </nav>
      </article>
    </div>
  )
}
