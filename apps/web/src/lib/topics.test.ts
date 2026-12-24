import { describe, expect, it } from "vitest";
import { HOST_TOPICS, TOPIC_SUGGESTIONS, firstRoomHref, openTopics, signupHref, topicParam } from "./topics";

describe("topicParam", () => {
  it("normalises a topic and drops anything else", () => {
    expect(topicParam(" Product  Management ")).toBe("product management");
    for (const bad of [undefined, null, "", "<script>", ["ai", "design"], "x".repeat(31)]) expect(topicParam(bad)).toBeNull();
  });
});

describe("the topic's way through sign-up", () => {
  it("survives both links", () => {
    const signup = new URL(signupHref("product management"), "https://x.test");
    const landing = new URL(firstRoomHref(topicParam(signup.searchParams.get("topic"))), "https://x.test");
    expect(landing.pathname).toBe("/host");
    expect(topicParam(landing.searchParams.get("topic"))).toBe("product management");
    expect(firstRoomHref(null)).toBe("/host");
  });
});

describe("openTopics", () => {
  it("offers only topics no room carries", () => {
    expect(openTopics(["AI", "design"], 2)).toEqual(["startups", "writing"]);
    expect(openTopics(HOST_TOPICS, 6)).toEqual([]);
  });
  it("only offers topics the picker suggests", () => {
    for (const t of HOST_TOPICS) expect(TOPIC_SUGGESTIONS).toContain(t);
  });
});
