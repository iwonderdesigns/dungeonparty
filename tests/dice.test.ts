import { expect, it } from "vitest";
import { mesh } from "../src/app/dice";
import { rollEvent } from "../src/contracts/game";

it("lands every supported die on the selected face with upright digits", () => {
  for (let sides = 2; sides <= 20; sides++) {
    for (let value = 1; value <= sides; value++) {
      const faces = mesh({ sides, value });
      expect(faces.filter((f) => f.label)).toHaveLength(sides);
      const front = faces.filter((f) => f.normal[2] > 0.99999);
      expect(front).toHaveLength(1);
      expect(front[0].label).toBe(value);
      expect(front[0].u[0]).toBeCloseTo(1);
      expect(front[0].v[1]).toBeCloseTo(1);
      if ([6, 8, 10, 12, 20].includes(sides))
        expect(faces[sides - value].normal[2]).toBeCloseTo(-1);
    }
  }
});
it("rejects impossible stored faces", () => {
  expect(
    rollEvent.safeParse({
      seq: "1",
      kind: "attack",
      dice: [{ sides: 6, value: 7 }],
    }).success,
  ).toBe(false);
});
