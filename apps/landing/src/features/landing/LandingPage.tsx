import {
  IconArrowDown,
  IconArrowUpRight,
  IconBroadcast,
  IconHistory,
  IconMessageCircle,
} from "@tabler/icons-react"
import { Avatar } from "@workspace/ui/components/avatar"
import { Discord } from "@workspace/ui/components/ui/svgs/discord"
import { Twitch } from "@workspace/ui/components/ui/svgs/twitch"
import Image from "next/image"
import { ThemeToggle } from "@/components/ThemeToggle"
import { appOrigin } from "@/lib/siteMetadata"
import { ChapterScroll } from "./ChapterScroll"
import { LandingAuthActions } from "./LandingAuthActions"

export function LandingPage() {
  const origin = appOrigin()

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="landing-header">
        <div className="container-width masthead">
          <a className="brand" href="/">
            <Image
              loading="eager"
              alt=""
              width={32}
              height={32}
              src="/android-chrome-192x192.png"
            />
            Cleo
          </a>
          <nav aria-label="Main navigation">
            <a href="#product">Discord</a>
            <a href="#twitch">Twitch</a>
          </nav>
          <div className="account">
            <ThemeToggle />
            <LandingAuthActions origin={origin} placement="navigation" />
          </div>
        </div>
      </header>
      <ChapterScroll />
      <main id="main" tabIndex={-1}>
        <section className="intro" aria-labelledby="headline">
          <div className="container-width">
            <h1 id="headline">
              Run your community with <em>Cleo.</em>
            </h1>
            <p>
              Review changes to your Discord server, automate welcomes and live
              alerts, and schedule messages in Twitch chat. Manage it all from
              one dashboard.
            </p>
            <div className="hero-links">
              <LandingAuthActions origin={origin} placement="hero" />
              <a className="features-link" href="#product">
                See features <IconArrowDown aria-hidden />
              </a>
            </div>
            <Avatar className="hero-avatar">
              <Image
                alt=""
                src="/android-chrome-512x512.png"
                width={512}
                height={512}
                sizes="(max-width: 740px) 10rem, 26vw"
                loading="eager"
              />
            </Avatar>
          </div>
        </section>

        <section
          className="features"
          id="product"
          aria-labelledby="discord-heading"
        >
          <div aria-hidden className="atmosphere" />
          <div className="container-width feature-content">
            <h2 id="discord-heading">
              <Discord aria-hidden />
              Discord
            </h2>
            <div className="discord-tools">
              <div>
                <IconMessageCircle aria-hidden />
                <h3>Welcome cards</h3>
                <p>
                  Greet each new member by name and point them to your rules or
                  introductions channel.
                </p>
              </div>
              <div>
                <IconBroadcast aria-hidden />
                <h3>Live alerts</h3>
                <p>
                  Choose where Cleo announces your Twitch stream. Mention a role
                  or post without a ping.
                </p>
              </div>
              <div>
                <IconHistory aria-hidden />
                <h3>Audit logs</h3>
                <p>
                  See who changed a setting in Cleo and when. Sync Discord’s
                  audit log to review server actions.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="features" id="twitch">
          <div aria-hidden className="atmosphere" />
          <section
            className="container-width feature-content"
            aria-labelledby="twitch-heading"
          >
            <div>
              <h2 id="twitch-heading">
                <Twitch aria-hidden />
                Twitch
              </h2>
              <a className="text-link" href={origin + "/twitch"}>
                Open Twitch workspace <IconArrowUpRight aria-hidden />
              </a>
            </div>
            <div>
              <h3>Chat timers</h3>
              <p>
                Rotate reminders while you’re live. Set how many minutes and
                chat messages must pass between posts. Cleo pauses after five
                minutes of silence.
              </p>
            </div>
          </section>
          <footer role="contentinfo" className="container-width colophon">
            <p>© JCoNet LTD {new Date().getFullYear()}</p>
            <nav aria-label="Policies">
              <a href="/policies#terms">Terms of service</a>
              <a href="/policies#privacy">Privacy &amp; GDPR</a>
              <a href="/policies#cookies">Cookies</a>
            </nav>
          </footer>
        </div>
      </main>
    </>
  )
}
