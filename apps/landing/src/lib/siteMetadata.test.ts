import assert from "node:assert/strict"
import { test } from "node:test"
import { NextRequest } from "next/server"

test("landing metadata, robots, sitemap and compatibility proxy use the separate configured origins", async (t) => {
  const values = {
    NEXT_PUBLIC_SITE_URL: "https://cleoai.cloud",
    NEXT_PUBLIC_APP_URL: "https://app.cleoai.cloud",
    VERCEL_URL: "",
    VERCEL_ENV: "production",
    NODE_ENV: "production",
  }
  t.mock.module("@workspace/env/landing", { exports: { landingEnv: values } })
  const { siteMetadata, siteOrigin, appOrigin } = await import("./siteMetadata")
  const { default: robots } = await import("../app/robots")
  const { default: sitemap } = await import("../app/sitemap")
  const { default: proxy } = await import("../proxy")
  assert.equal(siteOrigin(), "https://cleoai.cloud")
  assert.equal(appOrigin(), "https://app.cleoai.cloud")
  assert.equal(siteMetadata().metadataBase?.toString(), "https://cleoai.cloud/")
  assert.deepEqual(siteMetadata().robots, { index: true, follow: true })
  assert.deepEqual(sitemap(), [
    { url: "https://cleoai.cloud" },
    { url: "https://cleoai.cloud/policies" },
    ...["tos", "privacy", "refund", "gdpr", "cookies"].map((slug) => ({
      url: "https://cleoai.cloud/policies/" + slug,
    })),
  ])
  assert.equal(robots().sitemap, "https://cleoai.cloud/sitemap.xml")
  assert.deepEqual(robots().rules, { userAgent: "*", allow: "/" })
  assert.equal(
    proxy(new NextRequest("https://cleoai.cloud/policies")).headers.get(
      "location"
    ),
    null
  )
  const response = proxy(
    new NextRequest("https://cleoai.cloud/dashboard/123?tab=logs&tab=roles")
  )
  assert.equal(response.status, 308)
  assert.equal(
    response.headers.get("location"),
    "https://app.cleoai.cloud/dashboard/123?tab=logs&tab=roles"
  )
  assert.equal(
    proxy(new NextRequest("https://cleoai.cloud/pricing")).headers.get(
      "location"
    ),
    null
  )
  values.VERCEL_ENV = "preview"
  assert.equal(
    proxy(new NextRequest("https://site.vercel.app/")).headers.get(
      "X-Robots-Tag"
    ),
    "noindex, nofollow"
  )
  assert.deepEqual(siteMetadata().robots, { index: false, follow: false })
  assert.deepEqual(robots().rules, { userAgent: "*", allow: "/" })
  values.NEXT_PUBLIC_APP_URL = ""
  assert.throws(appOrigin, /NEXT_PUBLIC_APP_URL must be configured/)
  assert.throws(
    () => proxy(new NextRequest("https://site.vercel.app/twitch")),
    /NEXT_PUBLIC_APP_URL must be configured/
  )
  values.VERCEL_URL = "landing-preview.vercel.app"
  values.NEXT_PUBLIC_SITE_URL = ""
  assert.equal(siteOrigin(), "https://landing-preview.vercel.app")
  values.VERCEL_ENV = "production"
  assert.throws(siteOrigin, /NEXT_PUBLIC_SITE_URL must be configured/)
  values.VERCEL_ENV = ""
  values.VERCEL_URL = ""
  values.NODE_ENV = "development"
  assert.equal(appOrigin(), "https://localhost:3000")
  assert.equal(siteOrigin(), "https://localhost:3001")
  values.NODE_ENV = "production"
  assert.equal(appOrigin(), "http://localhost:3000")
  assert.deepEqual(sitemap(), [
    { url: "http://localhost:3001" },
    { url: "http://localhost:3001/policies" },
    ...["tos", "privacy", "refund", "gdpr", "cookies"].map((slug) => ({
      url: "http://localhost:3001/policies/" + slug,
    })),
  ])
  const { metadata } = await import("../app/policies/page")
  assert.equal(metadata.openGraph?.url, "/policies")
  for (const preview of [metadata.openGraph, metadata.twitter]) {
    assert.equal(preview?.title, "Policies | Cleo")
    assert.equal(preview?.description, metadata.description)
  }
  const home = siteMetadata()
  assert.deepEqual(metadata.twitter?.images, home.twitter?.images)
  assert.deepEqual(metadata.openGraph?.images, home.openGraph?.images)
})

test("public Markdown includes every policy section in order", async () => {
  const { GET } = await import("../app/policies.md/route")
  const { policies, edition } = await import("./policies")
  const response = GET()
  assert.equal(
    response.headers.get("content-type"),
    "text/markdown; charset=utf-8"
  )
  const content = await response.text()
  assert.ok(content.includes(edition))
  assert.match(content, /JCoNet LTD.*13796322/)
  assert.ok(
    content.includes("[Company details](https://jconet.co.uk/policies/tos)")
  )
  assert.ok(content.includes("customer_support@jconet.co.uk"))
  assert.doesNotMatch(
    content,
    /registered office|\b[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}\b/i
  )
  assert.equal(content.split("\n## ").length, 6)
  for (const doc of policies) {
    assert.ok(content.includes("## " + doc.title))
    for (const [heading, ...paragraphs] of doc.sections)
      assert.ok(
        content.includes(["### " + heading, ...paragraphs].join("\n\n"))
      )
  }
})
