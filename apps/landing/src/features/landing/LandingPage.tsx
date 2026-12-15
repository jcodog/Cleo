import {
  IconBrandDiscord,
  IconBrandTwitch,
  IconArrowRight,
} from "@tabler/icons-react"
import { buttonVariants } from "@workspace/ui/components/button"
import { ThemeToggle } from "@/components/ThemeToggle"
import Image from "next/image"
import Link from "next/link"
import { LandingAuthActions } from "./LandingAuthActions"
import { appOrigin } from "@/lib/siteMetadata"

const anchors = ["Product", "Features", "Platforms", "Safety"]

export function LandingPage() {
  const origin = appOrigin()
  const servers = origin + "/dashboard/servers"
  const twitch = origin + "/twitch"
  return (
    <div className="mx-auto w-full max-w-[76rem] px-3 wrap-anywhere min-[360px]:px-5 sm:px-8">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:p-3"
      >
        Skip to content
      </a>
      <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-4 py-4">
        <Link
          href="/"
          className="flex items-center gap-2 font-heading text-2xl font-semibold"
        >
          <Image
            alt=""
            width={32}
            height={32}
            src="/android-chrome-192x192.png"
            className="rounded-full"
          />
          Cleo
        </Link>
        <SectionLinks mobile={false} />
        <div className="flex w-[12.5rem] max-w-full items-center gap-1 sm:w-56 sm:gap-3">
          <ThemeToggle />
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1 sm:gap-3">
            <LandingAuthActions origin={origin} placement="navigation" />
          </div>
        </div>
        <SectionLinks mobile />
      </header>
      <main id="main" tabIndex={-1}>
        <section className="grid grid-cols-1 items-center gap-6 py-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:py-14">
          <div>
            <h1 className="font-heading text-[clamp(2.4rem,5.2vw,4.5rem)] leading-[1.04] font-semibold tracking-[-0.045em] text-balance">
              Manage Discord and Twitch with{" "}
              <span className="text-primary">Cleo</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">
              Welcome new members, announce streams in Discord and schedule
              Twitch reminders that wait for an active chat.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={servers}
                className={buttonVariants({ size: "lg", className: "h-11" })}
              >
                <IconBrandDiscord aria-hidden data-icon="inline-start" />
                Manage servers
              </a>
              <a
                href={twitch}
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "h-11",
                })}
              >
                <IconBrandTwitch aria-hidden data-icon="inline-start" />
                Open Twitch
              </a>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Sign in with Discord. To use Cleo on Twitch, link your broadcaster
              account.
            </p>
          </div>
          <div className="portrait w-full max-w-48 justify-self-center md:max-w-[25rem]">
            <Image
              alt="Cleo"
              src="/android-chrome-512x512.png"
              width={512}
              height={512}
              preload
              sizes="(min-width: 1152px) 400px, (min-width: 768px) 35vw, 192px"
              className="w-full rounded-full"
            />
          </div>
        </section>
        <section className="story" id="product">
          <div>
            <h2>Discord server management</h2>
            <p>
              Write a welcome message, choose where to announce streams and give
              members a place to ask for help.
            </p>
            <a href={servers}>
              Choose a Discord server <IconArrowRight aria-hidden />
            </a>
          </div>
          <figure>
            <div className="rounded-lg border bg-muted/50 p-5">
              <h3 className="font-medium"># welcome</h3>
              <div className="mt-4 flex items-start gap-3">
                <Image
                  alt=""
                  className="size-9 shrink-0 rounded-full"
                  width={36}
                  height={36}
                  src="/android-chrome-192x192.png"
                />
                <div>
                  <strong className="text-primary">Cleo</strong>
                  <p className="mt-1 leading-relaxed">
                    Welcome, Sam! Our next community match is Friday. Pick a
                    team in{" "}
                    <strong className="font-medium text-primary">
                      #match-night
                    </strong>{" "}
                    and check{" "}
                    <strong className="font-medium text-primary">#rules</strong>{" "}
                    before you play.
                  </p>
                </div>
              </div>
            </div>
            <figcaption>Example welcome message in Discord</figcaption>
          </figure>
        </section>
        <section className="story" id="features">
          <div>
            <h2>Twitch chat automation</h2>
            <p>
              Set up chat alerts and rotate reminders while you stream. Cleo
              waits for both the interval and the message count, and skips
              reminders when chat goes quiet.
            </p>
            <a href={twitch}>
              Set up Twitch chat <IconArrowRight aria-hidden />
            </a>
          </div>
          <figure>
            <h3 className="mb-2 font-semibold">Community match reminders</h3>
            <dl>
              <div>
                <dt>Interval</dt>
                <dd>15 minutes</dd>
              </div>
              <div>
                <dt>Minimum chat messages</dt>
                <dd>5</dd>
              </div>
              <div>
                <dt>Messages in rotation</dt>
                <dd>2</dd>
              </div>
            </dl>
            <figcaption>Example Twitch timer group</figcaption>
          </figure>
        </section>
        <section className="story">
          <div>
            <h2>Server activity and logs</h2>
            <p>
              Review your team’s dashboard edits. Sync Discord’s audit log
              separately to trace changes made on the server.
            </p>
          </div>
          <figure>
            <dl>
              <div>
                <dt>Welcome message updated</dt>
                <dd>19:42</dd>
              </div>
              <div>
                <dt>Logging settings updated</dt>
                <dd>18:16</dd>
              </div>
              <div>
                <dt>Live notifications enabled</dt>
                <dd>16:30</dd>
              </div>
            </dl>
            <figcaption>Example dashboard history</figcaption>
          </figure>
        </section>
        <section className="story" id="platforms">
          <div>
            <h2>Connecting your accounts</h2>
            <p>
              Sign in with Discord and link your Twitch broadcaster account when
              you’re ready. The Kick workspace is planned.
            </p>
          </div>
          <div id="safety">
            <h3 className="font-heading text-xl font-medium">
              Who can manage a server?
            </h3>
            <p>
              Cleo checks that you own the server or have permission to manage
              it before showing its settings.
            </p>
            <div className="mt-5">
              <LandingAuthActions placement="hero" origin={origin} />
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  )
}

function SectionLinks({ mobile }: { mobile: boolean }) {
  return (
    <nav
      aria-label="Main navigation"
      className={
        mobile
          ? "flex w-full flex-wrap justify-between gap-2 text-sm md:hidden"
          : "hidden gap-6 text-sm md:flex"
      }
    >
      {anchors.map((label) => (
        <a
          key={label}
          href={`#${label.toLowerCase()}`}
          className="py-1 hover:text-primary"
        >
          {label}
        </a>
      ))}
    </nav>
  )
}

function LandingFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-7xl flex-col gap-6 border-t py-8 text-sm text-muted-foreground lg:flex-row lg:items-center lg:justify-between">
      <p>Cleo by JCoNet LTD</p>
      <nav
        aria-label="Footer navigation"
        className="flex flex-wrap gap-x-5 gap-y-3"
      >
        {anchors.map((label) => (
          <a
            className="hover:text-foreground"
            key={label}
            href={`#${label.toLowerCase()}`}
          >
            {label}
          </a>
        ))}
        <LandingAuthActions origin={appOrigin()} placement="footer" />
      </nav>
    </footer>
  )
}
