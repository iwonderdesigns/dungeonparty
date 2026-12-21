import { changed } from "../src/client/follow";
import { expect, it } from "vitest";
import { admission, move } from "../src/contracts/room";

it("separates invitations, recovery credentials and authority", () => {
  const secret = "a".repeat(48);
  const invite = "b".repeat(16);
  const join = { type: "join", secret, invite };
  expect(admission.safeParse(join).success).toBe(true);
  expect(admission.parse({ ...join, invite: "k7qm" })).toEqual({
    ...join,
    invite: "K7QM",
  });
  for (const invalid of [
    { ...join, invite: "AB9" },
    { ...join, invite: "ABCDE" },
    { ...join, invite: "AB-9" },
    { type: "rooms", campaign: "test", secret, invite },
    { ...join, role: "dm" },
    { ...join, owner: crypto.randomUUID() },
    { ...join, secret: invite },
    { type: "recover", previous: invite, secret },
    { type: "recover", previous: secret, secret },
  ])
    expect(admission.safeParse(invalid).success).toBe(false);
});

it("rejects solo resets and caller-supplied roles or effects in practice", () => {
  const start = {
    type: "start",
    commandId: crypto.randomUUID(),
    observedSeq: "2",
  };
  expect(move.safeParse(start).success).toBe(true);
  for (const invalid of [
    { ...start, role: "dm" },
    { ...start, observedSeq: 2 },
    { ...start, sceneVisit: 1, type: "reset" },
    { ...start, sceneVisit: 1, type: "propose", action: "look", effects: [] },
  ])
    expect(move.safeParse(invalid).success).toBe(false);
});

it("ignores duplicate and reordered notices but detects epoch changes and effective lease expiry", () => {
  const v = { phase: "active", observedSeq: "10", epoch: "2" } as const;
  expect(changed(v, v)).toBe(false);
  expect(changed(v, { ...v, observedSeq: "9" })).toBe(false);
  expect(changed(v, { ...v, observedSeq: "11" })).toBe(true);
  expect(changed(v, { ...v, epoch: "3" })).toBe(true);
  expect(changed(v, { ...v, phase: "paused" })).toBe(true);
  expect(changed({ ...v, phase: "paused" }, v)).toBe(false);
});
