import { afterEach, describe, expect, it, vi } from "vitest";
import { alertEmail, deliver } from "./alerts";

const event = { token: "tok123", title: "Hiring\nin 2027", description: "Bring a CV <b>", starts_at: "2027-01-12T18:00:00Z", timezone: "Pacific/Auckland" };

describe("alertEmail", () => {
  const mail = alertEmail("ada@example.com", "Jobhackers", event, "https://tertulia.cloud/");
  it("says what is on, when in the host's zone, and where to register", () => {
    expect(mail.subject).toBe("Jobhackers: Hiring in 2027");
    expect(mail.text).toContain("Wednesday");
    expect(mail.text).toContain("https://tertulia.cloud/join/tok123?utm_source=event_alert");
  });
  it("escapes what the host typed", () => {
    expect(mail.html).toContain("Bring a CV &lt;b&gt;");
  });
});

describe("deliver", () => {
  const compose = (email: string) => ({ to: email, subject: "s", text: "t" });
  const rows = (...emails: string[]) => emails.map((email) => ({ email }));
  /** Resend, refusing any batch with "bad" in it, and answering `limit` calls before it rate-limits. */
  const stubResend = (limit = Infinity) => {
    const sent: string[] = [];
    let calls = 0;
    vi.stubEnv("RESEND_API_KEY", "k");
    vi.stubEnv("RESEND_FROM", "T <t@example.com>");
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      if (++calls > limit) return Response.json({ message: "slow down" }, { status: 429 });
      const to = (JSON.parse(init.body as string) as { to: string[] }[]).map((m) => m.to[0]);
      if (to.includes("bad")) return Response.json({ message: "invalid `to`" }, { status: 422 });
      sent.push(...to);
      return Response.json({ data: to.map((id) => ({ id })) });
    });
    return { sent, calls: () => calls };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends everyone in one call when all is well", async () => {
    const api = stubResend();
    expect((await deliver(rows("a", "b", "c"), compose)).accepted).toHaveLength(3);
    expect(api.calls()).toBe(1);
  });
  it("does not let one bad address stop the others", async () => {
    const api = stubResend();
    const r = await deliver(rows("a", "b", "bad", "c", "d"), compose);
    expect(api.sent.sort()).toEqual(["a", "b", "c", "d"]);
    expect(r.rejected.map((x) => x.row.email)).toEqual(["bad"]);
    expect(r.retry).toEqual([]);
  });
  it("keeps what was sent and retries only the rest when Resend stops answering", async () => {
    const api = stubResend(2);
    const r = await deliver(rows("a", "b", "bad", "c"), compose);
    expect(r.accepted.map((x) => x.email)).toEqual(api.sent);
    expect(api.sent).toEqual(["a", "b"]);
    expect(r.retry.map((x) => x.row.email)).toEqual(["bad", "c"]);
  });
});
