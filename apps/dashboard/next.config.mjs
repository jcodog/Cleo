import { dashboardPreviewAppUrl } from "../../scripts/check-dashboard-backend.mjs"

const previewAppUrl = dashboardPreviewAppUrl(process.env)
if (previewAppUrl) process.env.NEXT_PUBLIC_APP_URL = previewAppUrl

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(previewAppUrl ? { env: { NEXT_PUBLIC_APP_URL: previewAppUrl } } : {}),
  logging: {
    incomingRequests: { ignore: [/setup_intent_client_secret=/] },
  },
  // TypeScript 7 has no JavaScript compiler API. Next 16.3 preview's CLI path
  // keeps Next's production typecheck on the workspace's official TS 7 binary.
  experimental: {
    useTypeScriptCli: true,
  },
  transpilePackages: ["@workspace/ui"],
}

export default nextConfig
