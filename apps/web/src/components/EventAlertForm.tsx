"use client";
import { useId, useState, type FormEvent } from "react";
import { Button, Input, TextLink } from "@/components/ui";
import { api } from "@/lib/api";
import { ensureViewerIdentity } from "@/lib/supabase/browser";

type Listed = { token: string; title: string };

/**
 * For a room with nothing scheduled: one field, one email when the next event is up. The
 * anonymous identity is made on submit rather than on load, so someone only looking at the
 * page does not become a user.
 */
export function EventAlertForm({ roomId, roomName, track }: { roomId: string; roomName: string; /** Which page the form is on, for the analytics tag. */ track: string }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ event: Listed | null } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await ensureViewerIdentity();
      setDone(await api<{ event: Listed | null }>("/api/alerts", { room_id: roomId, email }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <p role="status" className="text-base leading-relaxed text-ink">
        {done.event ? (
          <>
            Good timing: <TextLink href={`/join/${done.event.token}`}>{done.event.title}</TextLink> was just listed. Save your seat there.
          </>
        ) : (
          <>
            Done. We&apos;ll email <strong className="font-semibold [overflow-wrap:anywhere]">{email.trim()}</strong> when the next event in {roomName} is up.
          </>
        )}
      </p>
    );
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="w-full max-w-md">
      <label htmlFor={id} className="block font-semibold text-ink">
        Tell me when the next event is up
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <Input id={id} type="email" autoComplete="email" required maxLength={254} placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby={`${id}-note`} className="h-12 text-base sm:flex-1" />
        <Button type="submit" size="lg" loading={busy} data-track={track}>
          Tell me
        </Button>
      </div>
      <p id={`${id}-note`} role={error ? "alert" : undefined} className={error ? "mt-2 text-sm text-error" : "mt-2 text-sm text-ink-muted"}>
        {error ?? "One email, then we delete your address."}
      </p>
    </form>
  );
}
