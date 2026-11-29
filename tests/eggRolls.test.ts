import { afterEach, describe, expect, it, vi } from "vitest";
import { rollForEgg } from "../src/models/eggRolls";

const ALMOST_ONE = 0.9999;

const mockRandom = (...values: number[]) => {
  const random = vi.spyOn(Math, "random");
  values.forEach(value => random.mockReturnValueOnce(value));
  return random.mockReturnValue(0);
};

describe("rollForEgg", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    [0, 149, false],
    [0, 150, true],
    [ALMOST_ONE, 254, false],
    [ALMOST_ONE, 255, true],
  ])(
    "Should wait 150 to 255 steps for the first roll (random %d, %d steps).",
    (firstInterval, steps, hasEgg) => {
      mockRandom(firstInterval);
      expect(rollForEgg(steps, 1)).toBe(hasEgg);
    },
  );

  it.each([
    [0, 150, false],
    [0, 151, true],
    [ALMOST_ONE, 405, false],
    [ALMOST_ONE, 406, true],
  ])(
    "Should wait 1 to 256 steps for later rolls (random %d, %d steps).",
    (laterInterval, steps, hasEgg) => {
      mockRandom(0, ALMOST_ONE, laterInterval, 0);
      expect(rollForEgg(steps, 0.5)).toBe(hasEgg);
    },
  );

  it.each([
    [0.25, false],
    [0.249, true],
  ])("Should compare each roll to the chance (roll %d).", (roll, hasEgg) => {
    mockRandom(0, roll, ALMOST_ONE);
    expect(rollForEgg(150, 0.25)).toBe(hasEgg);
  });

  it("Should stop rolling once there is an egg.", () => {
    const random = mockRandom(0, 0);
    expect(rollForEgg(1_000_000, 0.5)).toBe(true);
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("Should never produce an egg without any steps.", () => {
    mockRandom();
    expect(rollForEgg(0, 1)).toBe(false);
  });
});
