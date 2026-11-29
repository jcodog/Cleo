import { PersonalBilling } from "@/features/account/PersonalBilling"
import { BackendBoundary } from "@/features/app-shell/BackendBoundary"

export const metadata = { title: "Subscriptions" }

export default function SubscriptionsPage() {
  return (
    <BackendBoundary feature="Billing">
      <PersonalBilling view="subscriptions" />
    </BackendBoundary>
  )
}
