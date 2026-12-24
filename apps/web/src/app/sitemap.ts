import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { listPublicEvents, listPublicRooms } from "@/lib/explore";

export const dynamic = "force-dynamic";

/** The fixed public pages, every listed room, and every upcoming event its host listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = (path: string) => new URL(path, publicEnv.appUrl).toString();
  const [rooms, events] = await Promise.all([listPublicRooms({}, 1000), listPublicEvents({}, 1000)]).catch(() => [[], []] as const);
  return [
    { url: url("/") },
    { url: url("/explore") },
    { url: url("/for-hosts") },
    ...rooms.map((r) => ({ url: url(`/explore/${r.slug}`) })),
    ...events.map((e) => ({ url: url(`/join/${e.token}`) })),
  ];
}
