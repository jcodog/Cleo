import { policies } from "@/lib/policies"
import type { MetadataRoute } from "next"
import { siteOrigin } from "@/lib/siteMetadata"

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin()
  return [
    { url: origin },
    { url: origin + "/policies" },
    ...policies.map(({ slug }) => ({ url: origin + "/policies/" + slug })),
  ]
}
