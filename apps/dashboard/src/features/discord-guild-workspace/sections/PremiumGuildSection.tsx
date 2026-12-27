import { PremiumPurchases } from "@/features/community/PremiumPurchases"
import type { GuildOverview } from "../types"

/** Guild-scoped Premium is independent of generic server settings and account billing. */
export function PremiumGuildSection({ overview }: { overview: GuildOverview }) {
  return (
    <PremiumPurchases
      key={overview.discordGuildId}
      discordGuildId={overview.discordGuildId}
      workspaceName={overview.name}
    />
  )
}
