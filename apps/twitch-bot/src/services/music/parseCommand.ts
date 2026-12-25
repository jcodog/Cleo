type MusicCommand =
  | { type: "request"; query: string }
  | { type: "queue" }
  | { type: "current" }
  | { type: "skip" }
  | { type: "help" }

export function parseCommand(message: string): MusicCommand | null {
  const match = /^cleo,?\s+(.+)$/i.exec(message.trim())

  if (!match) return null

  const input = match[1]!.trim()
  const request = /^(?:add|play|queue)\s+(.+)$/i.exec(input)

  if (request) {
    return { type: "request", query: request[1]!.trim() }
  }

  switch (input.toLowerCase().replace(/[?!]+$/, "")) {
    case "queue":
    case "what is next":
    case "what's next":
      return { type: "queue" }

    case "what is playing":
    case "what's playing":
    case "current song":
      return { type: "current" }

    case "skip":
    case "next song":
      return { type: "skip" }

    case "help":
      return { type: "help" }

    default:
      return null
  }
}
