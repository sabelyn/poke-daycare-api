const FIRST_INTERVAL = { min: 150, max: 255 };
const LATER_INTERVAL = { min: 1, max: 256 };

const randomInterval = ({ min, max }: { min: number; max: number }): number =>
  min + Math.floor(Math.random() * (max - min + 1));

export const rollForEgg = (steps: number, chance: number): boolean => {
  let remaining = steps - randomInterval(FIRST_INTERVAL);
  while (remaining >= 0) {
    if (Math.random() < chance) {
      return true;
    }
    remaining -= randomInterval(LATER_INTERVAL);
  }
  return false;
};
