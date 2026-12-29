import { Redis } from "ioredis"

// Check every limit before writing any key. Rejected commands consume no slots.
const admit = `
if redis.call("EXISTS", unpack(KEYS)) > 0 then return 0 end
redis.call("SET", KEYS[1], "1", "PX", 2000)
redis.call("SET", KEYS[2], "1", "PX", 120000)
if KEYS[3] and ARGV[1] == "1" then redis.call("SET", KEYS[3], "1", "PX", 60000) end
return 1`

const pause = `
if redis.call("PTTL", KEYS[1]) < tonumber(ARGV[1]) then
  redis.call("SET", KEYS[1], "1", "PX", ARGV[1])
end
return 1`

export function redisAdmission(
  url: string,
  broadcaster: string,
  signal?: AbortSignal
) {
  const client = new Redis(url, {
    lazyConnect: true,
    enableOfflineQueue: false,
    autoResendUnfulfilledCommands: false,
    retryStrategy: null,
    maxRetriesPerRequest: 0,
    connectTimeout: 1500,
    commandTimeout: 1500,
  })
  // Never forward connection diagnostics containing credentials to the logger.
  client.on("error", () => {})
  signal?.addEventListener("abort", () => client.disconnect(), { once: true })
  const prefix = `cleo:music:{${broadcaster}}:`
  const channel = prefix + "channel"
  return {
    async admit(
      messageId: string,
      requester: string | undefined,
      reserveRequest: boolean
    ) {
      if (client.status === "wait" || client.status === "end")
        await client.connect()
      const keys = [channel, prefix + "message:" + messageId]
      if (requester) keys.push(prefix + "request:" + requester)
      return (
        (await client.eval(
          admit,
          keys.length,
          ...keys,
          reserveRequest ? "1" : "0"
        )) === 1
      )
    },
    async pause(ms: number) {
      await client.eval(pause, 1, channel, ms)
    },
  }
}
