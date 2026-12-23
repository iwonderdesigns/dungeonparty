import { expect, it } from "vitest";
import { isTunnel } from "../src/contracts/origin";

it("only accepts direct karim.cloud subdomains", () => {
  for (const host of ["macmini.karim.cloud", "dungeon-party.karim.cloud"])
    expect(isTunnel(host)).toBe(true);
  for (const host of [
    null,
    "karim.cloud",
    "a.b.karim.cloud",
    "fakekarim.cloud",
    "app.karim.cloud.example",
    "app.karim.cloud:3000",
    "app.karim.cloud@evil.example",
    "-app.karim.cloud",
  ])
    expect(isTunnel(host)).toBe(false);
});
