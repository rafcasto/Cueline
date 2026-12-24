"use client";
import { Track } from "livekit-client";
import { useEffect, useRef } from "react";

export function isScreen(track: Track): boolean {
  return track.source === Track.Source.ScreenShare;
}

/** Hands the shared screen to the page that lays out the stage, and takes it back when the video component goes away. */
export function useReportScreen(screen: Track | null, onScreen: ((track: Track | null) => void) | undefined) {
  useEffect(() => {
    onScreen?.(screen);
    return () => onScreen?.(null);
  }, [screen, onScreen]);
}

/**
 * The host's shared screen, in the deck's place on the stage. Shown whole (letterboxed, never
 * cropped), since a window is rarely 16:9 and its edges hold menus and text. Muted: a shared
 * tab's sound is a track of its own, played with the presenters' audio.
 */
export function SharedScreen({ track }: { track: Track }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return <video ref={ref} autoPlay muted playsInline aria-label="The host's shared screen" className="block aspect-video w-full bg-black object-contain" />;
}
