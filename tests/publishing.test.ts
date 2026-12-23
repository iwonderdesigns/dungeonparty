import { expect, it } from "vitest";
import tower from "../plans/architecture/examples/copperbell.json";
import train from "../plans/architecture/examples/midnight-express.json";
import { parseCampaign } from "../src/engine/content";
import { initial, project, resolve } from "../src/engine/game";
import { validateDraft, staffCommand } from "../src/server/publishing/catalog";
import { simulate } from "../src/server/publishing/practice";

for (const fixture of [tower, train])
  it(
    fixture.id + " clones a pending proposal and returns only bot summaries",
    () => {
      const pkg = parseCampaign(fixture);
      const state = initial(pkg);
      const pending = resolve(pkg, state, "guest", {
        type: "propose",
        action: project(pkg, state, "guest", 0).actions[0].id,
        observedSeq: "0",
        sceneVisit: 1,
        commandId: crypto.randomUUID(),
      })!;
      const before = structuredClone(pending);
      const report = simulate(pkg, pending);
      expect(report.accept.result).toBe("finished");
      expect(report.skip.result).toBe("finished");
      expect(pending).toEqual(before);
      expect(Object.keys(report.accept).sort()).toEqual(["result", "steps"]);
      expect(validateDraft("campaign", fixture)).toEqual(pkg);
      expect(() =>
        validateDraft("campaign", { ...fixture, entry: "unknown" }),
      ).toThrow();
    },
  );
it("rejects privileged fields, reserved presets and invalid guest limits", () => {
  expect(
    staffCommand.safeParse({ type: "list", role: "publisher" }).success,
  ).toBe(false);
  for (const value of [0, 7, 2.5, "3"])
    expect(() =>
      validateDraft("preset", { version: "v2", minimumGuests: value }),
    ).toThrow();
  expect(() =>
    validateDraft("preset", { version: "practice-v1", minimumGuests: 2 }),
  ).toThrow();
  expect(() =>
    validateDraft("preset", { version: "v2", minimumGuests: 2, script: "x" }),
  ).toThrow();
});
