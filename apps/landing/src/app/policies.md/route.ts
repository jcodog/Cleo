import {
  policies,
  edition,
  operator,
  email,
  companyDetails,
} from "@/lib/policies"

export const dynamic = "force-static"

export function GET() {
  const markdown = [
    "# Cleo policies",
    edition,
    operator,
    "[Company details](" + companyDetails + ")",
    email,
    ...policies.flatMap(({ title, sections }) => [
      "## " + title,
      ...sections.flatMap(([heading, ...paragraphs]) => [
        "### " + heading,
        ...paragraphs,
      ]),
    ]),
  ].join("\n\n")
  return new Response(markdown + "\n", {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  })
}
