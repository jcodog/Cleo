export const email = "customer_support@jconet.co.uk"
export const operator =
  "Cleo is a product of JCoNet LTD, registered in England and Wales under number 13796322."
export const companyDetails = "https://jconet.co.uk/policies/tos"
export const edition =
  "Version 1.0 · Effective 31 December 2026 · Proposed paid terms are not yet in force"

type Policy = {
  slug: string
  title: string
  summary: string
  sections: [string, ...string[]][]
}

export const policies: Policy[] = [
  {
    slug: "tos",
    title: "Terms of service",
    summary: "Who can use Cleo, server permissions and your responsibilities.",
    sections: [
      [
        "Using Cleo",
        "JCoNet LTD provides Cleo, a dashboard and bots for managing online communities. These terms cover Cleo’s current services. Checkout is in test mode. The paid subscription terms below are proposals for a future launch.",
        "Use a Discord account you’re eligible to hold. Follow the age and account rules of every platform you connect. If you need a parent or guardian’s agreement, ask them first. We don’t ask for your date of birth or age documents.",
        "Only act for an organisation if you have authority to do so. Keep sign-in codes private and report suspected misuse promptly.",
      ],
      [
        "Your community",
        "Only connect servers and channels you own or have permission to manage. Check the channels, roles and audiences you select before enabling welcome messages, moderation, logging or stream alerts. A public channel can expose a member’s name or message to everyone in it.",
        "Explain your rules and use of Cleo to members. Give people a way to question moderation decisions and review automated actions before relying on them. Buying Premium does not transfer server ownership.",
      ],
      [
        "Content and acceptable use",
        "You keep your rights in material you supply. You give us permission to store, process and deliver it as needed to run your chosen features. Only submit material you may use and share. Do not send secrets in bot commands.",
        "Do not harass people, distribute unlawful material, scrape personal data, send spam, bypass permissions, manipulate billing or interfere with the service. We may restrict future purchases for substantiated billing abuse, without restricting statutory rights. Follow the rules of connected platforms. Report abuse with a link or event reference where possible.",
        "Report security issues privately to " +
          email +
          " with the subject “Cleo security”. Include the affected feature, when you noticed the issue and how to reproduce it safely. Leave out passwords, tokens and other people’s personal data.",
      ],
      [
        "Proposed paid subscriptions",
        "Premium Guild covers the server you select. It gives you no extra Discord permissions. The purchaser manages renewal, even if someone else runs the server.",
        "You must be able to enter the contract and have permission to use the payment method. If you cannot contract for yourself, a parent or guardian must make the purchase for you.",
        "Before subscribing, check the price, currency, renewal interval and any allowances. We won’t charge for extra usage you haven’t agreed to. See Refunds and cancellation for how to end a subscription or challenge a charge.",
      ],
      [
        "Changes, interruptions and ending use",
        "Disconnect integrations or remove the bot to stop using a feature. Cancel any subscription separately. Third-party outages and permission changes can interrupt delivery. Keep copies of important settings and review failed actions.",
        "We may restrict access to protect users, investigate abuse or comply with law. Where safe, we will explain why and how to challenge a restriction. We will give reasonable notice of material changes affecting paid use and explain your options before they apply.",
      ],
      [
        "Responsibility and law",
        "We must provide services with reasonable care and skill. We are responsible for foreseeable loss caused by our breach. Nothing here excludes liability for fraud, death or personal injury caused by negligence, or any liability the law does not allow us to limit.",
        "English law governs these terms. We extend our UK customer protections by contract to every customer worldwide, including organisations. Stronger or additional local rights still apply. You may bring claims in your local courts where entitled.",
      ],
    ],
  },
  {
    slug: "privacy",
    title: "Privacy notice",
    summary: "What Cleo processes, why we need it and how long we keep it.",
    sections: [
      [
        "Who decides how data is used",
        "JCoNet LTD is the controller for Cleo accounts, service security, support and billing. This notice covers people worldwide, including those who interact with Cleo in a community without opening an account. We apply our UK-standard privacy protections regardless of where you live, without limiting any additional rights under local law.",
        "A community operator decides which member activity to log, moderate or publish. Where we process that information only on its documented instructions, the operator is the controller and we act as processor. Ask the operator about its rules and legal basis. We can help route requests.",
      ],
      [
        "Accounts and connections",
        "Clerk handles sign-in and links Discord, Twitch, Spotify and Kick accounts where enabled. You and those platforms supply identifiers, contact details, display names, avatars and permissions to access connected accounts. Discord also supplies server memberships, roles and permissions.",
        "We need these details to perform our contract with you. Without the relevant access we cannot verify your account or run the feature. Linking a Kick identity does not enable the planned Kick chat and automation tools.",
        "We check permissions, record changes and investigate misuse in our legitimate interests in protecting members, preventing unauthorised access and keeping the service reliable. This can involve IP addresses, request times, device information, error records and staff actions.",
      ],
      [
        "Server and channel activity",
        "Depending on settings, bots process member and channel IDs, joins, roles, messages, command text, moderation reasons, timestamps and delivery results. Configured messages and logs go to the channels the operator selects. Members with access can read or copy them.",
        "Linking Twitch can provide channel identity, chat events and live status for commands, timers and Discord alerts. The limited Spotify music pilot uses a linked account’s permissions to look up tracks and control playback. A request may expose a track or requester in chat. You can revoke access through the provider. Revoking access may stop related features.",
      ],
      [
        "Discord support tickets",
        "Server support settings include staff roles, where to route tickets and whether to keep only ticket details or also messages you explicitly submit. Ticket records can include your Discord ID, the server, destination, status and activity times. Where a message is saved, we store its text, your Discord ID and the time you sent it. Authorised staff can see the latest saved message to help with your request.",
        "After the bot leaves a server, the 24-hour cleanup applies to support settings. It does not delete tickets or saved messages. These have no automatic expiry. To request deletion, contact the server operator for community tickets or email us for Cleo support tickets.",
      ],
      [
        "Purchases and support",
        "For test checkout and subscription management we use your billing email, server, Stripe references, plan, invoices, payment status and limited method details such as brand and last four digits. Use only test details in Stripe’s payment form. For future paid subscriptions, Stripe would collect card details directly. A card issuer may use 3D Secure to authenticate payment. We do not use it to verify age. We use test records to check billing works safely. For paid subscriptions we would need these records to fulfil the contract, meet accounting duties and pursue our legitimate interests in preventing fraud and defending claims.",
        "Supporter announcements and display roles are separate choices. Test payments do not publish recognition. Where we rely on consent, you can withdraw it at any time. This does not affect earlier lawful use. We use correspondence to provide support under our contract and meet our legal duties when handling complaints.",
        "If we introduce AI allowances, we plan to record the allowance, billing period, request reference, model, token counts and cost to calculate usage and refunds. This calculation does not require storing prompts or responses. We may check payment and entitlement history to investigate suspected abuse.",
      ],
      [
        "Recipients and international access",
        "Vercel hosts the web interface, Oracle Cloud Infrastructure hosts the bot services, Convex runs backend functions and stores application records, and Clerk provides identity and connected-account services. Stripe processes payments and may act independently for fraud and regulatory checks. Your connected platforms (Discord, Twitch, Spotify and Kick, where enabled) also handle information under their own policies. Where configured, a Redis service handles short-lived music limits. We may share necessary records with advisers or authorities for legal claims or obligations.",
        "Providers and their support teams may process data outside the UK. Restricted transfers require an applicable UK adequacy regulation, appropriate safeguards such as a UK international data transfer agreement or Addendum, or a lawful exception. Ask us about destinations and how to obtain a copy of the relevant safeguards.",
      ],
      [
        "Retention and deletion",
        "We need account links and settings while you use them. After confirmed bot departure, eligible Discord server configuration is scheduled for cleanup after 24 hours unless the bot returns. Twitch webhook receipts become eligible after 24 hours and live notification events and deliveries after 31 days. Cleanup runs in batches.",
        "Where Redis is enabled, music commands normally use a two-second channel limit, a 60-second requester limit and a 120-second message ID. Provider throttling can extend the channel limit. These keys contain identifiers, not chat text.",
        "Other records have different lifetimes. We consider whether a case is open, an account is active, a security investigation or legal claim remains possible, or tax and accounting rules require a record. Disconnecting does not erase invoices, platform messages or other people’s copies. Backup copies may remain until rotation.",
      ],
      [
        "Children and young people",
        "If you’re old enough to use the platform, you can ask us about your data yourself. We don’t collect dates of birth or age documents to check eligibility. Each platform sets its own age rules.",
        "Before posting a command, check who can see the channel. Don’t include private details such as your school or phone number. If you or a child you care for needs help removing information, tell us where it appeared. We may need the community operator’s help.",
      ],
      [
        "Your choices",
        "You can seek access, correction, restriction, deletion or portability, object to processing, withdraw consent and complain to the Information Commissioner’s Office. Our GDPR guide explains how to contact us, including if you have no Cleo account.",
      ],
    ],
  },
  {
    slug: "refund",
    title: "Refunds and cancellation",
    summary: "Test payments today and proposed terms for paid subscriptions.",
    sections: [
      [
        "Test payments and future subscriptions",
        "Checkout is in test mode. No money changes hands. AI metering and automatic refunds are planned features. The following terms describe how paid subscriptions would work for every customer worldwide, including organisations. Stronger local rights still apply.",
        "Before subscribing, check the server, price, currency, allowances, billing interval and next renewal date. Subscriptions renew automatically until cancelled. We will send the agreed terms and cancellation instructions in a form you can keep, along with details of when to expect renewal reminders.",
      ],
      [
        "Stop the next renewal",
        "To stop renewal online, open My billing in the user menu, select your subscription and follow the cancellation steps. You can also email us, including if you cannot sign in. Tell us which subscription you want to end.",
        "Stopping renewal keeps your access until the end of the paid period. It does not automatically refund your payment. We don’t offer discretionary refunds for unused time or allowances. Your cooling-off rights and remedies for service problems still apply. Removing the bot, leaving the server or deleting a card does not stop renewal.",
        "We will email you within 24 hours if you cancel online, or within three working days if you cancel another way. The email confirms the end date. Keep it for your records.",
      ],
      [
        "Changing your mind",
        "You can cancel without giving a reason from the moment you subscribe until the end of the 14th day after that date. Use the online cancellation option in My billing or email us before the deadline. A clear message such as “I cancel my Cleo subscription under my cooling-off rights” is enough. An order reference helps us find it. This ends access on cancellation.",
        "Starting Premium or using AI does not waive these rights. During the initial period, we can only deduct the value of service supplied if we gave you the required information and you expressly agreed to an early start. Missing cancellation information can extend the deadline by up to 12 months.",
        "For subscriptions agreed from 1 January 2027, you get another 14 days to cancel after a qualifying free or discounted introductory period renews, or when you renew for at least 12 months. Ordinary monthly renewals don’t restart this period. We will send the required reminders and cooling-off notices.",
      ],
      [
        "How cooling-off refunds are calculated",
        "If no service was supplied or no deduction is allowed, we refund the full payment. For a qualifying renewal, a deduction also depends on us giving the required cooling-off notice.",
        "We use the price and allowance breakdown agreed for that billing period. We deduct only the agreed value of AI actually supplied, capped at the AI allowance, plus the access price multiplied by the fraction of the period supplied. We count elapsed time without rounding up to a whole day.",
        "We never deduct more than you paid. There is no minimum day charge, processing fee or deduction for unused allowance or usage beyond the agreed cap. We round the final refund up to the smallest unit of your currency and honour any higher refund required by law.",
        "For example, suppose you paid £4.99 for 30 days, split into £3 for AI and £1.99 for access. The maximum refund is £4.99.",
        "After five days with £1.20 of AI supplied, we deduct £1.20 plus 5/30 of £1.99. You get £3.46 back.",
        "After 14 days with the full £3 of AI supplied, we deduct £3 plus 14/30 of £1.99. You get £1.07 back.",
        "We will show the calculation when you cancel online and confirm the refund in writing. Ask us to review any usage or payment record you think is wrong. Suspected abuse does not remove your statutory rights.",
      ],
      [
        "Refunds and service problems",
        "We will issue any cooling-off refund without undue delay and within 14 days of your cancellation notice. We use the original payment method unless you expressly agree otherwise. There is no refund fee.",
        "If a service was not provided with reasonable care and skill, you may be entitled to repeat performance or a price reduction, potentially a full refund. Faulty digital content may qualify for repair, replacement or a price reduction. These rights can apply after the cooling-off period. Nothing here limits statutory remedies.",
      ],
      [
        "Unexpected or duplicate charges",
        "Send the billing email, invoice reference, amount, date and a short explanation. Do not send card numbers, security codes or passwords. We will check the records, explain the outcome and correct billing errors. If you suspect unauthorised use, contact your bank promptly. You can dispute a charge with your payment provider without waiting for us.",
      ],
    ],
  },
  {
    slug: "gdpr",
    title: "Your GDPR rights",
    summary: "Access or correct your information, object or make a complaint.",
    sections: [
      [
        "Send a request",
        "Email JCoNet LTD using the details below. Tell us what you need and which account, server or channel is involved. A username, ID or approximate date helps. You don’t need an account, a form or legal wording. Anyone worldwide can use this process. Additional local rights still apply.",
        "We may need to check your identity or authority before sharing records. Never send passwords or payment details. If a community controls the records, we can help direct your request or assist the operator.",
      ],
      [
        "Access, correction and portability",
        "Ask whether we process your information and for a copy and explanation. Ask us to correct inaccurate data or complete missing information. For automated processing based on consent or contract, you can request eligible information you supplied in a reusable electronic format or transfer to another controller where feasible.",
      ],
      [
        "Deletion, restriction and objection",
        "You can ask us to erase information that is no longer needed or restrict use while we check accuracy or an objection. We may need to keep some records for law or legal claims. We will explain any limit, including protection of other people’s rights.",
        "You may object to processing based on legitimate interests for reasons arising from your circumstances. We must stop unless overriding grounds or legal claims justify continuing. You can always object to direct marketing and withdraw consent as easily as you gave it.",
      ],
      [
        "Automated actions",
        "Cleo can apply community rules and check access automatically. Ask the operator to review a moderation action. If a significant decision about you is made solely by automated processing, you can ask for information about it, make representations, seek human intervention and challenge the result.",
      ],
      [
        "When to expect a response",
        "Rights requests are normally free. We respond without undue delay, generally within one calendar month. Reasonable identity checks or necessary clarification can affect timing. For complex or numerous requests we may extend by up to two further months and explain why within the first month. If we refuse, we will explain the reasons and your options.",
      ],
      [
        "Make a data protection complaint",
        "Tell us what happened, when and what would put it right. We will acknowledge your complaint within 30 days, investigate without undue delay, keep you informed and explain the outcome. The 30 days cover acknowledgement, not the time to answer a rights request.",
        "You can complain to the UK Information Commissioner’s Office at https://ico.org.uk/make-a-complaint/ or call 0303 123 1113. You may also seek a judicial remedy.",
      ],
    ],
  },
  {
    slug: "cookies",
    title: "Cookies and browser storage",
    summary: "What your browser remembers and how to clear it.",
    sections: [
      [
        "How storage works",
        "Cookies can travel with web requests. Local storage generally remains on your device until cleared. Session storage is normally limited to one browser tab, although restoring a session can restore its contents. The public site and dashboard can have separate storage.",
      ],
      [
        "Sign-in and payments",
        "Clerk uses cookies to maintain sign-in and help secure sessions, including where the public site checks sign-in status. Some cookies expire with a session and others may persist for recognition or security. Signing out ends access but may leave device preferences.",
        "Opening payment forms or Stripe’s billing portal can allow Stripe to store or read device identifiers for transaction security and fraud prevention. Connected platforms may set their own cookies during authorisation. The names and expiry times depend on the provider, browser and feature.",
      ],
      [
        "Display preferences",
        "Choosing a theme saves the theme key in local storage on that site. Clearing this key restores the system preference. When you open or close the dashboard sidebar, it writes a sidebar_state cookie that expires after seven days. The dashboard does not currently read it or restore the sidebar from it.",
      ],
      [
        "Dashboard work in progress",
        "Session storage can hold Discord verification times, Twitch and live notification display snapshots, timer drafts and a Stripe setup reference so an interrupted payment-method setup can resume. A snapshot can show previous information while access is checked. It does not grant permission.",
        "For authorised billing staff, local storage can keep a pending catalogue change and its retry key across reloads until resolved or cleared. Check the operation history before repeating a change if you clear that record.",
      ],
      [
        "Choices and consent",
        "Where no legal exception applies, storing or accessing information on your device requires prior consent. A theme choice or a sign-in is not consent to unrelated tracking. You can contact us about storage using the details below.",
        "Use browser site settings to inspect stored items and expiry dates, block cookies or clear data for cleoai.cloud and app.cleoai.cloud. This can sign you out, reset preferences or remove unsaved work. Blocking required storage may prevent sign-in or payment. Clearing the browser does not delete server records.",
      ],
    ],
  },
]
