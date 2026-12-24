import { handler, HttpError, json, readJson, requireUser } from "@/lib/auth";
import { nextListedEvent } from "@/lib/email/alerts";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Body = { room_id?: unknown; email?: unknown };

/**
 * Leave an email address on a listed room to hear about its next event. If one was listed
 * since the page loaded there is nothing to wait for, so the answer is that event and the
 * address is not kept. Asking twice is the same as asking once, and the answer does not say
 * whether the address was already there.
 */
export const POST = handler(async (req) => {
  await requireUser(req);
  const body = await readJson<Body>(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (typeof body.room_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.room_id)) throw new HttpError(404, "Room not found.");

  const admin = supabaseAdmin();
  const { data: room } = await admin.from("rooms").select("id, org_id").eq("id", body.room_id).eq("is_public", true).maybeSingle();
  if (!room) throw new HttpError(404, "Room not found.");

  const next = await nextListedEvent(room.id);
  if (next) return json({ event: { token: next.event.token, title: next.event.title } });

  const { error } = await admin.from("event_alerts").upsert({ org_id: room.org_id, room_id: room.id, email, status: "pending", attempts: 0, error: null }, { onConflict: "room_id,email" });
  if (error) throw error;
  return json({ event: null });
});
