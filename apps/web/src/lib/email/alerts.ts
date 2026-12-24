/**
 * "Tell me when the next event is up": the one email someone asks for on a room with nothing
 * scheduled. It goes out when the room's next event is listed on Explore, however that comes
 * about (created, edited, or the room itself listed), and the address is deleted once Resend
 * has accepted the email. The daily cron run sends whatever an earlier run could not.
 */
import { publicEnv } from "@/lib/env";
import { emailConfigured, resend, ResendError, type SendInput } from "@/lib/email/resend";
import { formatInZone, textToHtml } from "@/lib/email/template";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Invite } from "@/lib/supabase/types";

/** Resend takes up to 100 emails in one batch call. */
const BATCH = 100;
const MAX_ATTEMPTS = 5;
/** A row claimed this long ago belongs to a run that died; the cron takes it back. */
const STALE_CLAIM_MS = 60 * 60_000;

type NextEvent = Pick<Invite, "token" | "title" | "description" | "starts_at" | "timezone">;

/** The earliest event ahead that anyone can see: listed, not revoked, in a listed room. */
export async function nextListedEvent(roomId: string): Promise<{ room: string; event: NextEvent } | null> {
  const { data, error } = await supabaseAdmin()
    .from("invites")
    .select("token, title, description, starts_at, timezone, rooms!inner(name, is_public)")
    .eq("room_id", roomId)
    .eq("is_public", true)
    .eq("rooms.is_public", true)
    .is("revoked_at", null)
    .gt("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { room: (data.rooms as unknown as { name: string }).name, event: data as unknown as NextEvent };
}

/** The email itself. Pure, so the copy is tested without a database. */
export function alertEmail(to: string, room: string, event: NextEvent, appUrl: string): SendInput {
  const link = `${appUrl.replace(/\/$/, "")}/join/${event.token}?utm_source=event_alert&utm_medium=email`;
  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  const text = [
    `You asked us to tell you when the next event in ${oneLine(room)} was up. Here it is.`,
    `${oneLine(event.title)}\n${event.starts_at ? formatInZone(event.starts_at, event.timezone) : "Time to be announced"}`,
    event.description?.trim(),
    `Save your seat: ${link}`,
    "This is the one email you asked for. We have deleted your address from this list, so you will not hear from it again unless you ask.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { to, subject: `${oneLine(room)}: ${oneLine(event.title)}`, text, html: textToHtml(text, { buttonUrl: link, buttonLabel: "Save your seat" }) };
}

type Delivery<T> = { accepted: T[]; rejected: { row: T; error: string }[]; retry: { row: T; error: string }[] };

/**
 * Send to every row, and say what became of each. One bad address fails a whole batch at
 * Resend, so a refused batch is halved until the bad one stands alone; anything else (rate
 * limit, outage, an unverified domain) leaves those rows for a later run. Rows already
 * accepted stay accepted whatever happens to the rest, so nobody is emailed twice.
 */
export async function deliver<T extends { email: string }>(rows: T[], compose: (email: string) => SendInput): Promise<Delivery<T>> {
  try {
    await resend.sendBatch(rows.map((r) => compose(r.email)));
    return { accepted: rows, rejected: [], retry: [] };
  } catch (err) {
    const error = (err as Error).message;
    const refused = err instanceof ResendError && (err.status === 400 || err.status === 422);
    if (!refused) return { accepted: [], rejected: [], retry: rows.map((row) => ({ row, error })) };
    if (rows.length === 1) return { accepted: [], rejected: [{ row: rows[0], error }], retry: [] };
    const mid = Math.ceil(rows.length / 2);
    const a = await deliver(rows.slice(0, mid), compose);
    const b = await deliver(rows.slice(mid), compose);
    return { accepted: [...a.accepted, ...b.accepted], rejected: [...a.rejected, ...b.rejected], retry: [...a.retry, ...b.retry] };
  }
}

/**
 * Email everyone waiting on this room, if it now has a listed event. Safe to call after any
 * change: with nobody waiting or nothing listed it does nothing. Rows are claimed by a single
 * update, so two runs at once never email the same person twice.
 */
export async function sendEventAlerts(roomId: string): Promise<{ sent: number; failed: number }> {
  const summary = { sent: 0, failed: 0 };
  if (!emailConfigured()) return summary;
  const admin = supabaseAdmin();
  const next = await nextListedEvent(roomId);
  if (!next) return summary;

  for (;;) {
    const { data: waiting, error } = await admin.from("event_alerts").select("id").eq("room_id", roomId).eq("status", "pending").order("created_at").limit(BATCH);
    if (error) throw error;
    if (!waiting?.length) return summary;
    const { data: claimed, error: claimError } = await admin
      .from("event_alerts")
      .update({ status: "sending", claimed_at: new Date().toISOString() })
      .in("id", waiting.map((r) => r.id))
      .eq("status", "pending")
      .select("id, email, attempts");
    if (claimError) throw claimError;
    if (!claimed?.length) return summary;

    const { accepted, rejected, retry } = await deliver(claimed, (email) => alertEmail(email, next.room, next.event, publicEnv.appUrl));
    if (accepted.length > 0) {
      const { error: deleteError } = await admin.from("event_alerts").delete().in("id", accepted.map((r) => r.id));
      if (deleteError) throw deleteError;
    }
    for (const { row, error } of rejected) await admin.from("event_alerts").update({ status: "failed", claimed_at: null, error }).eq("id", row.id);
    for (const { row, error } of retry) {
      const attempts = row.attempts + 1;
      await admin.from("event_alerts").update({ status: attempts >= MAX_ATTEMPTS ? "failed" : "pending", attempts, claimed_at: null, error }).eq("id", row.id);
    }
    summary.sent += accepted.length;
    summary.failed += rejected.length + retry.length;
    // Resend is not taking them right now; the cron tries again rather than this loop.
    if (retry.length > 0) {
      console.error("event alerts", roomId, retry[0].error);
      return summary;
    }
  }
}

/** For the cron: take back rows from runs that died, then try every room with someone waiting. */
export async function sendAllEventAlerts(): Promise<{ sent: number; failed: number }> {
  const total = { sent: 0, failed: 0 };
  if (!emailConfigured()) return total;
  const admin = supabaseAdmin();
  await admin.from("event_alerts").update({ status: "pending", claimed_at: null }).eq("status", "sending").lt("claimed_at", new Date(Date.now() - STALE_CLAIM_MS).toISOString());
  // Start from the events ahead rather than the alerts: only a room with something listed can send.
  const { data, error } = await admin.from("invites").select("room_id").eq("is_public", true).is("revoked_at", null).gt("starts_at", new Date().toISOString()).order("starts_at").limit(1000);
  if (error) throw error;
  for (const roomId of new Set((data ?? []).map((r) => r.room_id as string))) {
    const r = await sendEventAlerts(roomId);
    total.sent += r.sent;
    total.failed += r.failed;
  }
  return total;
}

/** After the response, so a host's save never waits on (or fails because of) the emails. */
export async function sendEventAlertsQuietly(roomId: string) {
  try {
    await sendEventAlerts(roomId);
  } catch (err) {
    console.error("event alerts", roomId, err);
  }
}

/** How many people are waiting to hear; zero when it cannot be read, since it is only a hint to the host. */
export async function countEventAlerts(roomId: string): Promise<number> {
  const { count } = await supabaseAdmin().from("event_alerts").select("id", { count: "exact", head: true }).eq("room_id", roomId).eq("status", "pending");
  return count ?? 0;
}
