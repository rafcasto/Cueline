import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { PublicFooter, PublicHeader } from "@/components/AppShell";
import { ButtonLink, buttonClass, cx } from "@/components/ui";
import hostPanel from "@/images/host-panel.webp";
import pollOverlay from "@/images/poll-overlay.webp";
import { PLAN_LIMITS, PRICE_LABELS, planLines, type Plan } from "@/lib/plans";
import { HOST_TOPICS, signupHref } from "@/lib/topics";

export const metadata: Metadata = {
  title: "Host an event",
  description: "Open a free room on Tertulia: a place your people come back to, with live sessions, polls, quizzes and Q&A in the browser. No card, nothing to install.",
};

/**
 * The host page has one job: get someone to open their free room (docs/BRAND.md, Website). The
 * first question is an easy one, what do you want to talk about, and every answer is a door
 * to sign-up that carries the topic along to the new-room form. Then what changes for them,
 * the three steps, what is in the room, the Pro insights, proof, the plans and the questions
 * people ask first. Every button to sign-up says the same thing, and on a phone it stays at
 * the bottom of the screen once the hero has gone by.
 *
 * The demo video and the testimonials render only once there is a real one to show: fill in
 * DEMO_VIDEO_URL and TESTIMONIALS below and the sections appear. Every claim is something the
 * product does today, and what needs Pro says so. The plans read from PLAN_LIMITS so the page
 * never drifts from the gates. The founding-host card is an invitation, not a price: the deal
 * itself is agreed by email.
 */

/** A hosted MP4 or an embeddable player URL; empty hides the demo section. */
const DEMO_VIDEO_URL = "";

/** Real hosts only. Empty hides the proof section. */
const TESTIMONIALS: { quote: string; name: string; role: string; photo?: string }[] = [];

const START = "Open your free room";

export default function ForHostsPage() {
  const free = PLAN_LIMITS.free;
  const freeTerms = `${free.sessionsPerMonth} session a month, up to ${free.participants} people, ${free.minutes} minutes`;

  return (
    <div className="flex flex-1 flex-col">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero: the promise, and the first question */}
        <section className="relative overflow-hidden bg-espresso text-cream">
          <div className="relative h-52 sm:h-80 lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[60%]">
            <Image src="/covers/cafe-sketch.webp" alt="Three people talking over a sketch at a café table" fill priority sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover lg:object-[88%_50%]" />
            <div className="absolute inset-0 bg-linear-to-t from-espresso to-transparent to-50% lg:bg-linear-to-r lg:to-60%" />
          </div>
          <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-4 sm:px-6 lg:py-24">
            <div className="max-w-xl">
              <h1 className="text-balance text-5xl leading-[1.02] tracking-tight sm:text-6xl">Give your people a room to come back to</h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-cream/85 sm:text-xl">Host live sessions where everyone takes part, and keep the group together for the next one.</p>
              <p className="mt-8 font-semibold" id="host-topics">
                What do you want to talk about?
              </p>
              <ul className="mt-3 flex flex-wrap gap-2" aria-labelledby="host-topics">
                {HOST_TOPICS.slice(0, 8).map((t) => (
                  <li key={t}>
                    <Link href={signupHref(t)} className="inline-flex h-10 items-center rounded-full border border-cream/40 bg-espresso/60 px-4 text-sm font-semibold capitalize transition-colors hover:border-cream hover:bg-cream hover:text-espresso" data-track="hosts_hero_topic">
                      {t === "ai" ? "AI" : t}
                    </Link>
                  </li>
                ))}
              </ul>
              <ButtonLink href="/signup" size="lg" className="mt-7 w-full sm:w-auto" data-track="hosts_hero_start">
                {START}
              </ButtonLink>
              <p className="mt-4 text-sm text-cream/75">Free: {freeTerms}. No card.</p>
            </div>
          </div>
        </section>

        <div>
        {/* What changes: the way it goes now against the way it goes in a room */}
        <Section id="why" title="A live session shouldn't end when the call does">
          <ul className="mt-8 divide-y divide-line border-y border-line">
            <Change before="You talk, and a silent grid of names looks back.">They vote, react and ask, right on the slide you are showing.</Change>
            <Change before="You have a list of sign-ups and no idea who was there.">You see who registered and who walked in, by name.</Change>
            <Change before="The call ends and everyone scatters.">Your room stays, with its own page and the next event ready to join.</Change>
          </ul>
        </Section>

        {/* How it works */}
        <Section id="how" title="From sign-up to live in three steps" body="All in the browser. No download for you or for your audience.">
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            <Step n={1} title="Open your room" body="Name it, say what it is about and pick a cover. List it on Explore so people find it, or keep it to the people you invite." />
            <Step n={2} title="Share one link" body="Add an event and send the invite. People save a seat with a name and an email; the welcome email goes out for you." />
            <Step n={3} title="Go live" body="Turn on your camera, bring your slides, and launch polls, quizzes and word clouds when the moment is right." />
          </ol>
          <ButtonLink href="/signup" size="lg" className="mt-8 w-full sm:w-auto" data-track="hosts_how_start">
            {START}
          </ButtonLink>
        </Section>

        {/* Features */}
        <Section id="features" title="What's in the room">
          <figure className="mx-auto mt-8 max-w-3xl">
            <Image src={pollOverlay} alt="A poll open over the slide: the question, four answers with their percentages, a timer running down, and the host on camera in the corner" sizes="(min-width: 768px) 768px, 100vw" className="rounded-xl shadow-float" />
            <figcaption className="mt-3 text-center text-sm text-ink-muted">A poll over the slide everyone is watching, with the timer running and the host still on camera.</figcaption>
          </figure>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Feature icon={<ReactionsIcon />} title="Live reactions">Six reactions float across every screen while you talk, so you feel the room and the room feels each other.</Feature>
            <Feature icon={<PollIcon />} title="Polls, quizzes and Q&A">Launch an activity over the slide, set a timer, reveal the result when you say so. Questions queue up with upvotes.</Feature>
            <Feature icon={<ChatIcon />} title="Chat that starts early">People can talk in the waiting room before you begin, so nobody arrives to silence.</Feature>
            <Feature icon={<SignalIcon />} title="A next step on the slide">Put a button over the slide when you want people to book, buy or sign up. Stripe checkout is on Pro.</Feature>
            <Feature icon={<RoomIcon />} title="Public or private rooms">List your room on Explore for anyone to find, or keep it unlisted and share the invite link yourself.</Feature>
            <Feature icon={<BrowserIcon />} title="Runs in any browser">Nothing to install for anyone. On Starter and Pro you can bring someone from the audience on stage with you.</Feature>
          </ul>
        </Section>

        {/* Insights: the reason to go Pro, and labelled as such */}
        <section id="insights" className="scroll-mt-16 bg-surface-inset">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16 lg:py-20">
            <div>
              <h2 className="text-3xl tracking-tight text-ink sm:text-4xl">Know who&apos;s ready to buy before your event ends</h2>
              <p className="mt-4 text-lg leading-relaxed text-ink-muted">If your sessions sell something, Pro shows you who showed up, how much each person took part and who tapped your offer, so you follow up with the right people first.</p>
              <Link href="#pricing" className="mt-6 inline-block font-semibold text-brand underline-offset-4 hover:text-brand-hover hover:underline" data-track="hosts_insights_pricing">
                Compare the plans
              </Link>
            </div>
            <Image src={hostPanel} alt="The host panel: every registration and whether the person is in the room, beside each person's poll answers and call-to-action taps" sizes="(min-width: 1024px) 620px, 100vw" className="rounded-xl shadow-float" />
          </div>
        </section>

        {/* Demo video */}
        {DEMO_VIDEO_URL && (
          <Section id="demo" title="See it in two minutes">
            <div className="mt-8 overflow-hidden rounded-xl bg-espresso shadow-float">
              <video className="aspect-video w-full" src={DEMO_VIDEO_URL} controls preload="metadata" />
            </div>
          </Section>
        )}

        {/* Proof */}
        {TESTIMONIALS.length > 0 && (
          <Section id="proof" title="Hosts on Tertulia">
            <ul className="mt-8 grid gap-4 md:grid-cols-2">
              {TESTIMONIALS.map((t) => (
                <li key={t.name} className="flex flex-col rounded-xl bg-surface-raised p-6 shadow-card">
                  <p className="flex-1 text-lg leading-relaxed text-ink">“{t.quote}”</p>
                  <div className="mt-6 flex items-center gap-3">
                    {t.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.photo} alt="" className="size-12 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft font-heading text-xl text-accent-ink">{t.name[0]}</span>
                    )}
                    <div>
                      <p className="font-semibold text-ink">{t.name}</p>
                      <p className="text-sm text-ink-muted">{t.role}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Pricing */}
        <Section id="pricing" title="Pay for the room you run, not for the people in it" body="Attendees never pay. Every plan has polls, quizzes, word clouds, chat and Q&A on the slide, raised hands, seats and a waiting list per event, your colour, logo and cover, and a welcome email on registration. The plans differ in how often, how many and how long.">
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            <PlanCard plan="free" blurb="A trial of the whole engagement layer: one real session with a timer and a reveal." price="$0" per="forever" note="No card." cta={START} href="/signup" variant="secondary" />
            <PlanCard
              plan="starter"
              featured
              blurb="The weekly host: a full room, two-hour sessions and reminders that ask the no-shows to free their seat."
              price={PRICE_LABELS.starter_monthly.amount}
              per="a month"
              note={`Or ${PRICE_LABELS.starter_yearly.amount} a year, two months free.`}
              cta="Start with Starter"
              href="/signup?next=/host/billing"
              variant="primary"
            />
            <PlanCard
              plan="pro"
              blurb="Several sessions a week, a bigger room, longer sessions, and Stripe checkout on your call to action."
              price={PRICE_LABELS.pro_monthly.amount}
              per="a month"
              note={`Or ${PRICE_LABELS.pro_yearly.amount} a year, two months free.`}
              cta="Go Pro"
              href="/signup?next=/host/billing"
              variant="secondary"
            />
          </ul>

          {/* Founding host */}
          <div className="mt-6 flex flex-col gap-6 rounded-xl border-2 border-accent bg-surface-raised p-6 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-accent-ink">Founding host</p>
              <h3 className="mt-2 text-2xl text-ink">Be one of the first 50 rooms</h3>
              <p className="mt-2 max-w-xl text-base leading-relaxed text-ink-muted">Founding hosts shape what the audience insights show, get a direct line to the two of us building it, and are named on this page when they want to be. Open your room, then tell us you want in.</p>
            </div>
            <ButtonLink href="/signup" size="lg" className="shrink-0" data-track="hosts_founding">
              {START}
            </ButtonLink>
          </div>

          <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-relaxed text-ink-muted">
            A plan is per room: your first room is free until you upgrade it, and every further room is its own Starter or Pro subscription. Prices in USD, billed through Stripe. Move up or down whenever you like; the difference is prorated, and cancelling takes effect at the end of the period you have paid for. A session counts the moment you press <em>Go live</em>; a false start nobody joined is given back. Pro is unlimited in count within a fair-use line of {PLAN_LIMITS.pro.poolParticipantHours} participant-hours a month. Tertulia runs on a single video server today, so there is no uptime guarantee on any plan yet.
          </p>
        </Section>

        {/* FAQ */}
        <Section id="faq" title="Questions hosts ask">
          <dl className="mt-8 grid gap-4 md:grid-cols-2">
            <Faq q="What do I get for free?">One room with {freeTerms}. It has polls, quizzes, word clouds, chat and Q&amp;A, and your own colour, logo and cover. No card, and it does not expire.</Faq>
            <Faq q="Do I need an audience already?">No. List your room on Explore and people browsing your topic can find it and register. Most hosts will still want to start by sending the link to people they know.</Faq>
            <Faq q="Do attendees need an account?">No. They register for an event with a name and an email. A welcome email brings a personal link and a six-character code; either one gets them into the room from any device.</Faq>
            <Faq q="Does it work with Zoom?">Tertulia is its own room: you present and go on camera in the browser, and your audience watches there too. There is nothing to install and no meeting link to juggle. A Zoom integration is on the roadmap.</Faq>
            <Faq q="What data do I see?">On Pro, who registered against who actually turned up, every answer to every poll, quiz and word cloud, the questions asked and upvoted, and every view and tap of your calls to action, each tied to the person who made it.</Faq>
            <Faq q="Can I keep my room private?">Yes. A room is unlisted until you tick List on Explore in its settings. Unlisted rooms are reached only through the invite links you share.</Faq>
            <Faq q="Can I use my own colours and logo?">Yes, on every plan. A room has an accent colour, a logo and a cover picture; the colour runs through the room, the invite pages and every button in them.</Faq>
            <Faq q="Is there a recording?">Pro records every session, filmed as the audience saw it, and keeps it for {PLAN_LIMITS.pro.recordingDays} days. Download it from the room. Free and Starter sessions are not recorded.</Faq>
          </dl>
        </Section>

        {/* Final call to action */}
        <section className="bg-espresso text-cream">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-14 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:py-20">
            <div>
              <h2 className="text-3xl tracking-tight text-cream sm:text-4xl">Your people are waiting for a place to meet</h2>
              <p className="mt-3 max-w-xl text-lg text-cream/75">Your first room is free, and your first session can be this week.</p>
            </div>
            <ButtonLink href="/signup" size="lg" className="w-full shrink-0 sm:w-auto" data-track="hosts_final_start">
              {START}
            </ButtonLink>
          </div>
        </section>
        {/* On a phone the way in stays in reach; it is the last child of main, so it lets go at the footer. */}
        <div className="sticky bottom-0 z-20 border-t border-line bg-surface-raised/95 p-3 backdrop-blur-sm sm:hidden">
          <Link href="/signup" className={buttonClass("primary", "lg", "w-full")} data-track="hosts_sticky_start">
            {START}
          </Link>
        </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

function Section({ id, title, body, children }: { id: string; title: string; body?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="max-w-3xl">
          <h2 className="text-3xl tracking-tight text-ink sm:text-4xl">{title}</h2>
          {body && <p className="mt-3 text-lg leading-relaxed text-ink-muted">{body}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

function Change({ before, children }: { before: string; children: ReactNode }) {
  return (
    <li className="grid gap-2 py-6 md:grid-cols-2 md:gap-12">
      <p className="text-lg leading-relaxed text-ink-muted">{before}</p>
      <p className="font-heading text-2xl leading-snug text-ink">{children}</p>
    </li>
  );
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <li className="flex gap-4 rounded-xl bg-surface-raised p-6 shadow-card">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent font-heading text-xl text-white" aria-hidden>
        {n}
      </span>
      <div>
        <h3 className="text-2xl leading-tight text-ink">{title}</h3>
        <p className="mt-2 text-base leading-relaxed text-ink-muted">{body}</p>
      </div>
    </li>
  );
}

function Feature({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="rounded-xl bg-surface-raised p-6 shadow-card">
      <span className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent-ink">{icon}</span>
      <h3 className="mt-4 font-sans text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-base leading-relaxed text-ink-muted">{children}</p>
    </li>
  );
}

function Faq({ q, children }: { q: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-raised p-6 shadow-card">
      <dt className="font-sans text-base font-semibold text-ink">{q}</dt>
      <dd className="mt-2 text-base leading-relaxed text-ink-muted">{children}</dd>
    </div>
  );
}

function PlanCard({ plan, featured, blurb, price, per, note, cta, href, variant }: { plan: Plan; featured?: boolean; blurb: string; price: string; per: string; note: string; cta: string; href: string; variant: "primary" | "secondary" }) {
  const l = PLAN_LIMITS[plan];
  return (
    <li className={cx("flex flex-col rounded-xl bg-surface-raised p-6 shadow-card", featured && "ring-2 ring-brand")}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-sans text-lg font-semibold text-ink">{l.label}</h3>
        {featured && <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-brand-contrast">For the weekly host</span>}
      </div>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="font-heading text-5xl tracking-tight text-ink">{price}</span>
        <span className="text-sm text-ink-muted">{per}</span>
      </p>
      <p className="mt-1 text-sm text-ink-muted">{note}</p>
      <p className="mt-5 text-base leading-relaxed text-ink-muted">{blurb}</p>
      <ButtonLink href={href} variant={variant} size="lg" className="mt-8 w-full" data-track={`pricing_${plan}`}>
        {cta}
      </ButtonLink>
      <ul className="mt-8 space-y-3 text-sm text-ink">
        {planLines(l).map((line) => (
          <li key={line} className="flex items-start gap-3">
            <Tick />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

function Tick({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={cx("mt-0.5 size-4 shrink-0 text-success", className)}>
      <path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const iconProps = { viewBox: "0 0 24 24", className: "size-5", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

function ReactionsIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />
    </svg>
  );
}
function PollIcon() {
  return (
    <svg {...iconProps}>
      <path d="M5 20V10M12 20V4M19 20v-7" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 7.5A3.5 3.5 0 0 1 7.5 4h9A3.5 3.5 0 0 1 20 7.5v5a3.5 3.5 0 0 1-3.5 3.5H11l-4.5 4v-4A3.5 3.5 0 0 1 4 12.5z" />
    </svg>
  );
}
function SignalIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 16l5-5 4 4 7-8" />
      <path d="M15 7h5v5" />
    </svg>
  );
}
function RoomIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 20V8l8-5 8 5v12" />
      <path d="M10 20v-6h4v6" />
    </svg>
  );
}
function BrowserIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 9h18M7 7h.01M10 7h.01" />
    </svg>
  );
}
