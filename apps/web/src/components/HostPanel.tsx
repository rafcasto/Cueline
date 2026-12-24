"use client";
import { DisconnectReason, LocalTrack, type Room as VideoRoom, type Track } from "livekit-client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityLibrary } from "@/components/ActivityLibrary";
import { AppShell } from "@/components/AppShell";
import { Chat } from "@/components/Chat";
import { EmailSequence } from "@/components/EmailSequence";
import { InsightsPanel } from "@/components/InsightsPanel";
import { InviteCard } from "@/components/InviteCard";
import { PlanGate } from "@/components/PlanGate";
import { PresenterDeck } from "@/components/PresenterDeck";
import { Questions } from "@/components/Questions";
import { ReactionBar } from "@/components/ReactionBar";
import { RecordingsList } from "@/components/RecordingsList";
import { RoomSettings } from "@/components/RoomSettings";
import { RoomStage } from "@/components/RoomStage";
import { RunControls } from "@/components/RunControls";
import { WaitingRoomEditor } from "@/components/WaitingRoomEditor";
import { Alert, Badge, Button, ButtonLink, Card, CardHeader, Tabs, type Tone } from "@/components/ui";
import { useSession } from "@/hooks/useSession";
import { ApiError, api } from "@/lib/api";
import { currentRun, latestRun } from "@/lib/session-state";
import type { RoomAccess } from "@/lib/billing";
import { PLAN_LIMITS, nextPlan, planThatIncludes, type PaidPlan } from "@/lib/plans";
import { isSeated } from "@/lib/seats";
import { normalizeStageLayout, sameLayout } from "@/lib/stage-layout";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { Activity, ChatMessage, Invite, Presentation, Question, ReactionKind, Registration, Room, Session, StageLayout } from "@/lib/supabase/types";

type Props = {
  room: Room;
  initialSession: Session | null;
  /** Ended sessions of the room whose recording is still on file, newest first. */
  recordings: Session[];
  /** Every ended session of the room, newest first; the Insights tab scores each one's audience. */
  pastSessions: Session[];
  userId: string;
  userEmail: string | null;
  /** Shows the switch to the admin portal in the header. */
  platformAdmin: boolean;
  presentations: Presentation[];
  activities: Activity[];
  invites: Invite[];
  registrations: Registration[];
  /** The room's plan in force: seats per event, whether reminders go out, and whether the room is locked. */
  access: RoomAccess;
  /** People waiting to hear about the next listed event. */
  alertCount: number;
};

type Tab = "live" | "event" | "insights" | "emails" | "recordings" | "waiting" | "settings";

/**
 * Host panel for one room: share the invite link and watch registrations, edit the room's
 * email sequence (inherited by every event), open the room (waiting room), go live, navigate
 * the deck, place the camera on the stage (corner, talking head, side by side, or dragged
 * anywhere), share a screen in the deck's place, activate activities with timers and reveal results, run the hand-raise queue
 * with promote-to-stage, moderate Q&A, read the insights (registered against attended, and the
 * audience scored for intent and fit), edit the waiting room, and rename or delete the room.
 */
export function HostPanel({ room: initialRoom, initialSession, recordings: initialRecordings, pastSessions: initialPast, userId, userEmail, platformAdmin, presentations: initialPresentations, activities: initialActivities, invites: initialInvites, registrations: initialRegistrations, access, alertCount }: Props) {
  const { limits } = access;
  const [room, setRoom] = useState(initialRoom);
  const [invites, setInvites] = useState(initialInvites);
  const [registrations, setRegistrations] = useState(initialRegistrations);
  const [session, setSession] = useState<Session | null>(initialSession);
  const [recordings, setRecordings] = useState(initialRecordings);
  const [pastSessions, setPastSessions] = useState(initialPast);
  const [presentations, setPresentations] = useState(initialPresentations);
  const [activities, setActivities] = useState(initialActivities);
  const [deck, setDeck] = useState<Presentation | null>(
    initialPresentations.find((p) => p.id === initialSession?.presentation_id) ?? initialPresentations[0] ?? null,
  );
  const [page, setPage] = useState(0);
  const [stage, setStage] = useState<{ url: string; token: string } | null>(null);
  // The connected video room (what the screen is published to) and the screen on the stage, this host's or a co-host's.
  const [videoRoom, setVideoRoom] = useState<VideoRoom | null>(null);
  const [screen, setScreen] = useState<Track | null>(null);
  // The layout with no session open (the room's remembered one), and the host's own change shown at once
  // while the write is in flight: it is keyed to the session layout it replaces, so the broadcast of the
  // same write (or of another tab's) takes over the moment it lands.
  const [draftLayout, setDraftLayout] = useState<StageLayout>(() => normalizeStageLayout(initialRoom.stage_layout));
  const [pendingLayout, setPendingLayout] = useState<{ layout: StageLayout; base: string } | null>(null);
  // Start on the event tab until there is a link to share; the live panel is useless without attendees.
  const [tab, setTab] = useState<Tab>(initialInvites.some((i) => !i.revoked_at) ? "live" : "event");
  const [msg, setMsg] = useState<string | null>(null);
  /** A plan limit the host just ran into (Go live refused, the hard stop): shown as the gate it is, with the step up, not as an error. */
  const [gate, setGate] = useState<{ title: string; unlock: PaidPlan; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { state, status } = useSession(session?.id ?? null, { userId, roomId: room.id });
  const live = state.session ?? session;
  const sb = supabaseBrowser();

  const liveLayout = live ? normalizeStageLayout(live.layout) : null;
  const liveLayoutKey = JSON.stringify(liveLayout);
  const layout = liveLayout ? (pendingLayout?.base === liveLayoutKey ? pendingLayout.layout : liveLayout) : draftLayout;

  type Gate = { title: string; unlock: PaidPlan; body: string };
  /** Runs a host action; a plan limit the server refuses (`plan_limit`) is shown as the gate `onLimit` describes, anything else as an error. */
  const run = async (fn: () => Promise<void>, onLimit?: (message: string) => Gate | null) => {
    setBusy(true);
    setMsg(null);
    setGate(null);
    try {
      await fn();
    } catch (err) {
      const g = err instanceof ApiError && err.code === "plan_limit" && onLimit ? onLimit(err.message) : null;
      if (g) setGate(g);
      else setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openRoom = () =>
    run(async () => {
      const r = await api<{ session_id: string }>("/api/session/start", { room_slug: room.slug, presentation_id: deck?.id ?? null });
      const { data } = await sb.from("sessions").select("*").eq("id", r.session_id).single();
      setSession(data as Session);
    });
  const goLive = () =>
    run(
      async () => {
        if (!live) return;
        await api("/api/session/go-live", { session_id: live.id });
        await sb.from("slide_events").insert({ org_id: room.org_id, session_id: live.id, presentation_id: deck?.id ?? null, page_index: page });
      },
      (m) => {
        const up = nextPlan(access.tier);
        return up ? { title: "Another session this month", unlock: up, body: `${m} On ${PLAN_NAME[up]} this room ${PLAN_SESSIONS[up]}, so the next one can go live now.` } : null;
      },
    );
  const end = () =>
    run(async () => {
      if (!live) return;
      if (!confirm("End the session for everyone? The recording stops and attendees see the waiting room.")) return;
      await api("/api/session/end", { session_id: live.id });
      // The file is in the bucket a few seconds after the egress stops; list it now so the host finds it under Recordings.
      const ended: Session = { ...live, state: "ended", ended_at: new Date().toISOString() };
      if (live.state === "live" && live.recording_url) setRecordings((r) => [ended, ...r]);
      if (live.started_at) setPastSessions((p) => [ended, ...p]);
      setSession(null);
      setStage(null);
    });

  // The plan's session length is a hard stop. The server enforces it (no new joins past ends_by,
  // and the next go-live in the organisation ends anything overdue); this closes the session on
  // time for everyone already in it.
  const endsBy = live?.state === "live" && live.ends_by ? new Date(live.ends_by).getTime() : null;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!endsBy || !live) return;
    const tick = () => setLeft(Math.max(0, endsBy - Date.now()));
    tick();
    const i = setInterval(tick, 1000);
    const t = setTimeout(() => {
      void api("/api/session/end", { session_id: live.id })
        .then(() => {
          setSession(null);
          setStage(null);
          const up = nextPlan(access.tier);
          const ran = limits.minutes >= 60 ? `${limits.minutes / 60} hours` : `${limits.minutes} minutes`;
          if (up) setGate({ title: "Longer sessions", unlock: up, body: `This session reached ${ran}, the ${limits.label} limit, and has ended for everyone. ${PLAN_NAME[up]} sessions run for ${PLAN_LENGTH[up]}.` });
          else setMsg(`This session reached ${ran}, the ${limits.label} limit, and has ended for everyone.`);
        })
        .catch((err: Error) => setMsg(err.message));
    }, Math.max(0, endsBy - Date.now()) + 2000);
    return () => {
      clearInterval(i);
      clearTimeout(t);
    };
  }, [endsBy, live?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const joinStage = () =>
    run(async () => {
      if (live) setStage(await api<{ url: string; token: string }>("/api/token", { session_id: live.id, role: "presenter" }));
    });

  const sharing = screen instanceof LocalTrack;
  /**
   * Share a tab, a window or the whole screen in the deck's place, or stop. This tab is left out
   * of the browser's picker (the stage would film itself), and the track is hinted as detail so
   * text stays sharp when bandwidth is short. A tab's sound goes out unprocessed.
   */
  const toggleScreen = () =>
    run(async () => {
      if (!videoRoom) return;
      if (sharing) {
        await videoRoom.localParticipant.setScreenShareEnabled(false);
        return;
      }
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("This browser cannot share a screen. Host from a computer, in Chrome, Edge, Safari or Firefox.");
      try {
        await videoRoom.localParticipant.setScreenShareEnabled(true, {
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          contentHint: "detail",
          selfBrowserSurface: "exclude",
          surfaceSwitching: "include",
        });
      } catch (err) {
        const e = err as Error;
        // Closing the picker is a choice, not a failure; the operating system refusing the browser is one the host has to fix.
        if (e.name === "NotAllowedError" && !/system/i.test(e.message)) return;
        if (e.name === "NotAllowedError") throw new Error("Your computer is blocking screen recording for this browser. Allow it in the system's privacy settings, restart the browser, then share again.");
        throw new Error(`Could not share your screen: ${e.message}`);
      }
    });

  /** Where the camera sits: attendees follow through the session row; the room remembers it for the next session. */
  const changeLayout = async (next: StageLayout) => {
    const clean = normalizeStageLayout(next);
    if (sameLayout(clean, layout)) return;
    setDraftLayout(clean);
    if (live) setPendingLayout({ layout: clean, base: liveLayoutKey });
    setMsg(null);
    const writes = [sb.from("rooms").update({ stage_layout: clean }).eq("id", room.id)];
    if (live) writes.push(sb.from("sessions").update({ layout: clean }).eq("id", live.id));
    const results = await Promise.all(writes);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setPendingLayout(null);
      setMsg(`Could not save the video placement: ${failed.error.message}`);
    } else setRoom((r) => ({ ...r, stage_layout: clean }));
  };

  const selectDeck = async (p: Presentation | null) => {
    setDeck(p);
    if (live) await sb.from("sessions").update({ presentation_id: p?.id ?? null }).eq("id", live.id);
  };
  const navigate = useCallback(
    async (page_index: number) => {
      setPage(page_index);
      if (!live || live.state !== "live") return;
      await sb.from("slide_events").insert({ org_id: room.org_id, session_id: live.id, presentation_id: deck?.id ?? null, page_index });
    },
    [sb, live, room.org_id, deck],
  );

  // A new run replaces whatever is on screen; the previous run is hidden and closed so it keeps its answers but takes no more.
  const activate = async (a: Activity) => {
    if (!live) return;
    setMsg(null);
    const previous = latestRun(state);
    if (previous && !previous.hidden_at) {
      const now = new Date().toISOString();
      const { error } = await sb.from("activity_runs").update({ hidden_at: now, closed_at: previous.closed_at ?? now }).eq("id", previous.id);
      if (error) return setMsg(error.message);
    }
    const { error } = await sb.from("activity_runs").insert({ org_id: room.org_id, session_id: live.id, activity_id: a.id });
    if (error) setMsg(error.message);
  };

  const stageAction = (action: "invite" | "confirm" | "revoke", user_id: string) =>
    run(
      async () => {
        if (live) await api("/api/stage", { action, session_id: live.id, user_id });
      },
      (m) => {
        const up = nextPlan(access.tier);
        return up ? { title: "More people on stage", unlock: up, body: `${m} ${PLAN_NAME[up]} brings ${PLAN_LIMITS[up].promoteSlots} on stage with you at a time.` } : null;
      },
    );
  const onStage = Object.values(state.roster).filter((r) => r.state === "live" || r.state === "invited").length;
  const stageOpen = limits.promoteSlots > 0;
  const clearHand = (id: string) =>
    run(async () => {
      await sb.from("hand_raises").update({ cleared_at: new Date().toISOString() }).eq("id", id);
    });
  const approve = async (q: Question, approved: boolean) => {
    await sb.from("questions").update({ approved }).eq("id", q.id);
  };
  const answered = async (q: Question) => {
    await sb.from("questions").update({ answered_at: new Date().toISOString() }).eq("id", q.id);
  };
  const sendChat = useCallback(
    async (body: string) => {
      if (!live) return;
      const { error } = await sb.from("chat_messages").insert({ org_id: room.org_id, session_id: live.id, user_id: userId, body });
      if (error) throw new Error(error.message);
    },
    [sb, live, room.org_id, userId],
  );
  const hideChat = async (m: ChatMessage, hidden: boolean) => {
    const { error } = await sb.from("chat_messages").update({ hidden_at: hidden ? new Date().toISOString() : null }).eq("id", m.id);
    if (error) setMsg(error.message);
  };
  const react = useCallback(
    async (kind: ReactionKind, count: number) => {
      if (live) await sb.rpc("bump_reaction", { p_session: live.id, p_kind: kind, p_count: count });
    },
    [sb, live],
  );

  // The controls follow the latest run even while it is hidden, so it can be shown again; the library marks only a visible one as active.
  const currentRunRow = latestRun(state);
  const currentActivity = currentRunRow ? (state.activities[currentRunRow.activity_id] ?? activities.find((a) => a.id === currentRunRow.activity_id)) : null;
  const visibleRun = currentRun(state);
  const participantsCount = Object.keys(state.participants).length;
  const nameOf = (uid: string) => state.participants[uid]?.display_name ?? uid.slice(0, 8);
  const activeInvites = useMemo(() => invites.filter((i) => !i.revoked_at), [invites]);

  const sessionBadge: { tone: Tone; label: string } = live?.state === "live" ? { tone: "live", label: "Live" } : live?.state === "waiting" ? { tone: "brand", label: "Doors open" } : { tone: "neutral", label: "Room closed" };

  return (
    <AppShell
      wide
      crumb={room.name}
      email={userEmail}
      platformAdmin={platformAdmin}
      right={
        <Badge tone={sessionBadge.tone} dot={!!live}>
          {sessionBadge.label}
          {live && ` · ${participantsCount} ${participantsCount === 1 ? "person" : "people"}`}
        </Badge>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "live", label: "Live" },
            { value: "event", label: "Event", count: registrations.filter(isSeated).length },
            { value: "insights", label: "Insights", tag: limits.insights ? undefined : PLAN_NAME[planThatIncludes("insights")] },
            { value: "emails", label: "Emails", tag: limits.reminders ? undefined : PLAN_NAME[planThatIncludes("reminders")] },
            { value: "recordings", label: "Recordings", count: recordings.length || undefined, tag: limits.recording ? undefined : PLAN_NAME[planThatIncludes("recording")] },
            { value: "waiting", label: "Waiting room" },
            { value: "settings", label: "Settings" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {live && <span className="hidden text-xs text-ink-faint lg:inline">realtime {status}</span>}
          {left !== null && live?.state === "live" && (
            <span title="The plan's session length; the session ends for everyone when it runs out">
              <Badge tone={left < 5 * 60 * 1000 ? "warning" : "neutral"}>{left < 60 * 1000 ? "under a minute left" : `${Math.ceil(left / 60000)} min left`}</Badge>
            </span>
          )}
          {!live && (
            <Button onClick={() => void openRoom()} loading={busy} variant="secondary" disabled={access.locked}>
              Open waiting room
            </Button>
          )}
          {live?.state === "waiting" && (
            <Button onClick={() => void goLive()} loading={busy} variant="success">
              Go live
            </Button>
          )}
          {live && !stage && (
            <Button onClick={() => void joinStage()} loading={busy} variant="primary">
              Join with camera
            </Button>
          )}
          {live && videoRoom && (
            <Button onClick={() => void toggleScreen()} disabled={busy || (!!screen && !sharing)} variant="secondary">
              {sharing ? "Stop sharing" : screen ? "Co-host is sharing" : "Share screen"}
            </Button>
          )}
          {live && (
            <Button onClick={() => void end()} disabled={busy} variant="danger">
              End session
            </Button>
          )}
        </div>
      </div>
      {access.locked && (
        <Alert tone="warning" className="mt-4" title="This room is locked">
          <p>{access.reason}</p>
          <ButtonLink href={`/host/billing#room-${room.id}`} variant="secondary" size="sm" className="mt-3">
            Open billing
          </ButtonLink>
        </Alert>
      )}
      {gate && (
        <PlanGate stop className="mt-4" title={gate.title} unlock={gate.unlock} current={limits.label} roomId={room.id}>
          {gate.body}
        </PlanGate>
      )}
      {msg && (
        <Alert tone="danger" className="mt-4">
          {msg}
        </Alert>
      )}

      <div className="mt-6">
        {tab === "live" ? null : tab === "waiting" ? (
          <WaitingRoomEditor room={room} onSaved={(waiting_room) => setRoom({ ...room, waiting_room })} />
        ) : tab === "settings" ? (
          <RoomSettings room={room} hasOpenSession={!!live} onSaved={setRoom} />
        ) : tab === "event" ? (
          <InviteCard room={room} limits={limits} alertCount={alertCount} invites={invites} registrations={registrations} participants={state.participants} onInvitesChange={setInvites} onRegistrationsChange={setRegistrations} />
        ) : tab === "insights" ? (
          limits.insights ? (
            <InsightsPanel room={room} invites={invites} registrations={registrations} pastSessions={pastSessions} live={live} onAddFitScores={() => setTab("live")} />
          ) : (
            <InsightsLocked current={limits.label} roomId={room.id} />
          )
        ) : tab === "emails" ? (
          <EmailSequence room={room} limits={limits} invites={activeInvites} registrations={registrations} />
        ) : (
          <RecordingsList recordings={recordings} limits={limits} roomId={room.id} live={live?.state === "live" && !!live.recording_url} />
        )}
        {/* The stage holds the video connection, so once the host has joined it stays mounted, hidden, behind the other tabs: unmounting it would take their camera and shared screen off air. */}
        {(tab === "live" || stage) && (
          <div className={tab === "live" ? "grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(340px,2fr)]" : "hidden"}>
            <section className="space-y-6">
              <PresenterDeck
                room={room}
                presentations={presentations}
                onPresentationsChange={setPresentations}
                selected={deck}
                onSelect={(p) => void selectDeck(p)}
                page={page}
                participantsPage={live?.state === "live" ? (state.lastSlide?.page_index ?? 0) : null}
                onNavigate={navigate}
                layout={layout}
                onLayoutChange={(l) => void changeLayout(l)}
                layoutHint={live ? "Attendees follow at once." : "Applies when you open the room."}
                screen={screen}
                active={tab === "live"}
                video={
                  stage ? (
                    <RoomStage
                      connection={stage}
                      publish
                      onError={setMsg}
                      onScreen={setScreen}
                      onRoom={setVideoRoom}
                      onDisconnected={(reason) => {
                        setStage(null);
                        if (reason === DisconnectReason.DUPLICATE_IDENTITY) setMsg("Your camera was disconnected because this account joined the room from another tab or device. Close it, then click \"Join with camera\" again.");
                        else if (reason !== undefined && reason !== DisconnectReason.CLIENT_INITIATED) setMsg(`Your camera was disconnected (${DisconnectReason[reason]}). Click "Join with camera" to rejoin.`);
                      }}
                    />
                  ) : (
                    <CameraPlaceholder live={!!live} />
                  )
                }
              />
              {currentRunRow && currentActivity && live && <RunControls state={state} run={currentRunRow} activity={currentActivity} userId={userId} />}
              <ActivityLibrary roomId={room.id} orgId={room.org_id} activities={activities} onChange={setActivities} onActivate={live?.state === "live" ? activate : undefined} activeId={visibleRun?.activity_id ?? null} />
            </section>

            {tab === "live" && <aside className="space-y-6">
              {!live && (
                <Alert tone="brand" title="The room is closed">
                  Open the waiting room when you are ready to let registrants in; go live when you start presenting.
                </Alert>
              )}
              {live && (
                <Card>
                  <CardHeader title="Reactions" description="Yours float for everyone too." />
                  <div className="mt-4">
                    <ReactionBar onFlush={react} lastReaction={state.lastReaction} disabled={live.state !== "live"} />
                  </div>
                </Card>
              )}
              <Card>
                <CardHeader
                  title="Hands up"
                  description={
                    state.handRaises.length === 0
                      ? "Nobody has a hand up."
                      : stageOpen
                        ? `${state.handRaises.length} waiting. Promote someone to bring them on stage; ${onStage} of ${limits.promoteSlots} on it.`
                        : `${state.handRaises.length} waiting.`
                  }
                />
                {!stageOpen && (
                  <PlanGate variant="inline" className="mt-4" title="Bringing attendees on stage" unlock={nextPlan(access.tier) ?? "starter"} current={limits.label} roomId={room.id}>
                    On {limits.label} a raised hand is a signal and counts towards engagement. On {PLAN_NAME[nextPlan(access.tier) ?? "starter"]} it can become a guest on camera beside you, {PLAN_LIMITS[nextPlan(access.tier) ?? "starter"].promoteSlots} at a time.
                  </PlanGate>
                )}
                {state.handRaises.length > 0 && (
                  <ul className="mt-4 divide-y divide-line">
                    {state.handRaises.map((h) => {
                      const rs = state.roster[h.user_id]?.state ?? "viewer";
                      return (
                        <li key={h.id} className="flex items-center gap-3 py-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{nameOf(h.user_id)}</span>
                          {rs !== "viewer" && <Badge tone={rs === "live" ? "success" : rs === "invited" ? "brand" : "neutral"}>{rs === "live" ? "On stage" : rs}</Badge>}
                          {rs === "viewer" || rs === "revoked" ? (
                            stageOpen && (
                              <Button size="sm" variant="secondary" onClick={() => void stageAction("invite", h.user_id)} disabled={busy}>
                                Promote
                              </Button>
                            )
                          ) : rs === "invited" ? (
                            <Button size="sm" variant="success" onClick={() => void stageAction("confirm", h.user_id)} disabled={busy}>
                              Confirm
                            </Button>
                          ) : (
                            <Button size="sm" variant="danger" onClick={() => void stageAction("revoke", h.user_id)} disabled={busy}>
                              Remove
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => void clearHand(h.id)} disabled={busy}>
                            Clear
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {Object.values(state.roster).some((r) => r.state === "live") && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm">
                    <span className="text-ink-muted">On stage:</span>
                    {Object.values(state.roster)
                      .filter((r) => r.state === "live")
                      .map((r) => (
                        <Button key={r.user_id} size="sm" variant="secondary" onClick={() => void stageAction("revoke", r.user_id)}>
                          {nameOf(r.user_id)} ✕
                        </Button>
                      ))}
                  </div>
                )}
              </Card>
              {live && <Chat host state={state} userId={userId} enabled={room.chat_enabled} onSend={sendChat} onHide={hideChat} />}
              {live && <Questions host state={state} userId={userId} onAsk={async () => undefined} onUpvote={async () => undefined} onApprove={approve} onAnswered={answered} />}
            </aside>}
          </div>
        )}
      </div>
    </AppShell>
  );
}

/** Stands in for the host's camera on the stage until they join with it, so the layout can be set up in advance. */
function CameraPlaceholder({ live }: { live: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-espresso px-3 text-center text-cream/80 @container">
      <svg viewBox="0 0 24 24" className="size-6 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="6" width="13" height="12" rx="2" />
        <path d="m16 10 5-3v10l-5-3" />
      </svg>
      <p className="text-xs font-medium leading-tight">Your camera</p>
      <p className="hidden text-xs leading-tight text-cream/60 @[12rem]:block">{live ? "Join with camera to put it here." : "Open the room, then join with camera."}</p>
    </div>
  );
}

/** The names and the two caps a gate quotes, read from PLAN_LIMITS so the copy never drifts from the gates. */
const PLAN_NAME: Record<PaidPlan, string> = { starter: PLAN_LIMITS.starter.label, pro: PLAN_LIMITS.pro.label };
const PLAN_SESSIONS: Record<PaidPlan, string> = {
  starter: `has ${PLAN_LIMITS.starter.sessionsPerMonth} sessions a month`,
  pro: "has unlimited sessions",
};
const PLAN_LENGTH: Record<PaidPlan, string> = {
  starter: `${PLAN_LIMITS.starter.minutes / 60} hours`,
  pro: `${PLAN_LIMITS.pro.minutes / 60} hours`,
};

/** The Insights tab on a room whose plan does not include it: the gate, then what it would show. */
function InsightsLocked({ current, roomId }: { current: string; roomId: string }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PlanGate title="Audience insights" unlock={planThatIncludes("insights")} current={current} roomId={roomId}>
        This room keeps every registration and every answer already. On {PLAN_NAME[planThatIncludes("insights")]} they are read for you: who registered against who turned up, and every attendee scored for intent and fit, with the people to follow up first. Past sessions open too.
      </PlanGate>
      <Card>
        <CardHeader title="What Insights shows" description="Two reads of every webinar, each tied to the person who made it." />
        <ul className="mt-4 space-y-3 text-sm text-ink">
          <li>
            <strong className="font-medium">Registered against attended.</strong> Per event: everyone who registered, who actually joined, and the show-up rate.
          </li>
          <li>
            <strong className="font-medium">Engagement and fit scores.</strong> Per session: every attendee scored 0–100 for engagement (polls answered, questions, chat, upvotes, reactions, a hand up, calls to action tapped) and for fit (the answers they picked), split four ways with a <em>Copy emails</em> button on each group and what to do next.
          </li>
        </ul>
      </Card>
    </div>
  );
}
