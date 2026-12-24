import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { PublicFooter, PublicHeader } from "@/components/AppShell";
import { EventCard, RoomCard, RoomSpotlight, TopicTiles } from "@/components/ExploreCards";
import { Button, ButtonLink, EmptyState, Input } from "@/components/ui";
import liveRoom from "@/images/live-room.webp";
import waitingRoom from "@/images/waiting-room.webp";
import { listPublicEvents, listPublicRooms, listTopics, type PublicEvent, type PublicRoom } from "@/lib/explore";
import { openTopics, signupHref } from "@/lib/topics";

export const dynamic = "force-dynamic";

/** Below this many rooms, tiles that each say "1 room" repeat the cards above them. */
const ROOMS_FOR_TOPIC_TILES = 4;

/**
 * The home page is about the rooms and the people in them (docs/BRAND.md, Website). A hero
 * with people in it and a search, then the rooms straight away, then the topics nobody hosts
 * yet (each one a door to sign-up), what is coming up, what it is like inside, and one
 * espresso band that sends hosts to /for-hosts.
 *
 * It has to hold up at any size of directory: one listed room gets the full width, several
 * get a grid, and the events section only appears when there is an event to show, so a quiet
 * week never puts an empty box on the front door.
 *
 * Every line describes something the product does today: no ratings, logos or percentages
 * until there are real ones. Calls to action carry `data-track` so the analytics tag
 * (components/Analytics) can tell which door people take.
 */
export default async function Home() {
  const { events, rooms, topics } = await directory();
  const unclaimed = rooms.length > 0 ? openTopics(topics.map((t) => t.topic), 6) : [];

  return (
    <div className="flex flex-1 flex-col">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero: people first, then the search */}
        <section className="relative overflow-hidden bg-espresso text-cream">
          <div className="relative h-60 sm:h-80 lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[62%]">
            <Image src="/covers/cafe-laptop.webp" alt="Three friends around a laptop in a café, laughing at what is on the screen" fill priority sizes="(min-width: 1024px) 62vw, 100vw" className="object-cover" />
            <div className="absolute inset-0 bg-linear-to-t from-espresso to-transparent to-50% lg:bg-linear-to-r lg:to-60%" />
          </div>
          <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-4 sm:px-6 lg:py-28">
            <div className="max-w-xl">
              <h1 className="text-balance text-5xl leading-[1.02] tracking-tight sm:text-6xl">Join live conversations that matter</h1>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-cream/85 sm:text-xl">Every room is a group of people who care about the same thing. Find yours, say hello, and come back for the next one.</p>
              <form action="/explore" method="get" role="search" className="mt-8 flex max-w-lg flex-col gap-2 sm:flex-row">
                <input type="hidden" name="view" value="rooms" />
                <Input name="q" placeholder="What do you want to talk about?" aria-label="Search rooms" className="h-12 text-base sm:flex-1" />
                <Button type="submit" size="lg" data-track="hero_find_room">
                  Find a room
                </Button>
              </form>
              <p className="mt-6 text-sm text-cream/75">
                Already registered?{" "}
                <Link href="/join" className="font-semibold text-cream underline underline-offset-4" data-track="hero_join_code">
                  Join with your email and code
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* The rooms */}
        <Section id="rooms" title="Rooms you can join" body="A room stays open between events, so you meet the same people again." href="/explore?view=rooms" link="See all rooms">
          {rooms.length === 0 ? (
            <EmptyState
              className="mt-8"
              title="The first room could be yours"
              description="Rooms appear here once their host lists them."
              action={
                <ButtonLink href="/for-hosts" size="sm" data-track="rooms_empty_host">
                  Open your own room
                </ButtonLink>
              }
            />
          ) : rooms.length === 1 ? (
            <div className="mt-8">
              <RoomSpotlight room={rooms[0]} next={events.find((e) => e.room_id === rooms[0].id)} />
            </div>
          ) : (
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((r) => (
                <RoomCard key={r.id} room={r} />
              ))}
            </ul>
          )}

          {unclaimed.length > 0 && (
            <div className="mt-12">
              <h3 className="text-2xl text-ink">Nobody is hosting these yet</h3>
              <p className="mt-1 text-base text-ink-muted">Pick one and open the first room. It is free to start.</p>
              <ul className="mt-5 flex flex-wrap gap-3">
                {unclaimed.map((t) => (
                  <li key={t}>
                    <ButtonLink href={signupHref(t)} variant="secondary" className="capitalize" data-track="home_open_topic">
                      {t === "ai" ? "AI" : t}
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        {/* Coming up: only when something is */}
        {events.length > 0 && (
          <Section id="events" title="Happening soon" href="/explore" link="See all events">
            <ul className="-mx-4 mt-8 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-3">
              {events.map((e) => (
                <EventCard key={e.id} event={e} className="w-[82vw] max-w-sm shrink-0 snap-start md:w-auto md:max-w-none" />
              ))}
            </ul>
          </Section>
        )}

        {/* Browse by topic: once there are enough rooms for it to sort anything */}
        {rooms.length >= ROOMS_FOR_TOPIC_TILES && topics.length > 0 && (
          <Section id="topics" title="Browse by topic" href="/explore?view=rooms" link="All rooms">
            <TopicTiles topics={topics.slice(0, 8)} className="mt-8" />
          </Section>
        )}

        {/* Inside a room: how it works, beside the thing itself */}
        <section id="how" className="scroll-mt-16 bg-surface-inset">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:py-20">
            <figure className="rounded-2xl bg-espresso p-2 shadow-float sm:p-3">
              <Image src={liveRoom} alt="A live session on Tertulia: a slide with the host on camera in the corner, reactions floating up, a Raise hand button, and the Chat and Q&A panel" sizes="(min-width: 1024px) 620px, 100vw" className="rounded-lg" />
            </figure>
            <div>
              <h2 className="text-3xl tracking-tight text-ink sm:text-4xl">You&apos;re in the room, not watching a video</h2>
              <ol className="mt-8 space-y-6">
                <Step n={1} title="Pick a room" body="Each one has a page with what it is about and what is coming up." />
                <Step n={2} title="Save your seat" body="A name and an email, no account. Your personal link arrives by email." />
                <Step n={3} title="Join in" body="Chat, react, vote on the slide and ask the question everyone else is thinking." />
              </ol>
            </div>
          </div>
        </section>

        {/* Host band: the invitation, with a host's waiting room beside it */}
        <section className="bg-espresso text-cream">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_minmax(0,26rem)] lg:gap-16 lg:py-20">
            <div>
              <h2 className="text-3xl tracking-tight text-cream sm:text-4xl">Got people to bring together? Open your own room.</h2>
              <p className="mt-3 max-w-xl text-lg text-cream/75">Your events, your people and your look in one place, down to the music in the waiting room. Free to start.</p>
              <ButtonLink href="/for-hosts" size="lg" className="mt-8 w-full sm:w-auto" data-track="band_host_event">
                Host an event
              </ButtonLink>
            </div>
            <figure>
              <Image src={waitingRoom} alt="A room's waiting room: the host's café photo behind a card that reads Starting soon, hosted by Elena Vance, with music playing" sizes="(min-width: 1024px) 416px, 100vw" className="rounded-xl shadow-overlay" />
              <figcaption className="mt-3 text-sm text-cream/60">A host&apos;s waiting room, the way attendees see it before the doors open.</figcaption>
            </figure>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

/**
 * What the directory has to show on the front door: the most active listed rooms, the next
 * public events and every topic in use. The home page must render for anyone, so a directory
 * that cannot be reached (no database configured, an outage) shows the empty state rather
 * than an error.
 */
async function directory(): Promise<{ events: PublicEvent[]; rooms: PublicRoom[]; topics: { topic: string; rooms: number }[] }> {
  try {
    const [events, rooms, topics] = await Promise.all([listPublicEvents({}, 6), listPublicRooms({}, 6), listTopics()]);
    return { events, rooms, topics };
  } catch {
    return { events: [], rooms: [], topics: [] };
  }
}

/** A section of the page: a heading, an optional sentence, an optional link to the right, then the content. */
function Section({ id, title, body, href, link, children }: { id: string; title: string; body?: string; href: string; link: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-3xl tracking-tight text-ink sm:text-4xl">{title}</h2>
            {body && <p className="mt-3 text-lg leading-relaxed text-ink-muted">{body}</p>}
          </div>
          <Link href={href} className="text-sm font-semibold text-brand underline-offset-4 hover:text-brand-hover hover:underline">
            {link} →
          </Link>
        </div>
        {children}
      </div>
    </section>
  );
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <li className="flex gap-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent font-heading text-xl text-white" aria-hidden>
        {n}
      </span>
      <div>
        <h3 className="text-2xl leading-tight text-ink">{title}</h3>
        <p className="mt-1 text-base leading-relaxed text-ink-muted">{body}</p>
      </div>
    </li>
  );
}
