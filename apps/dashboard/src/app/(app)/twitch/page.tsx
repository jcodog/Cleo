import { auth } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import { TwitchWorkspace } from "@/features/twitch/TwitchWorkspace"

export const metadata: Metadata = {
  title: "Twitch",
}

export default async function TwitchPage() {
  await auth.protect()

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-6xl min-w-0 flex-1 flex-col py-4 md:px-4 md:py-8">
      <TwitchWorkspace />
    </main>
  )
}
