// The foods a baby has been given: when each was first given, how often since, and which of the common
// allergens have come up. Pure, from the newest-first log.
import { isEvent } from './model';
import { splitFoods } from './queries';
import type { Entry } from './schema';

export type FoodTry = {
  food: string;
  first: number;
  times: number;
  liked: number;
  disliked: number;
  possibleAllergy: boolean;
};

/** Every food, the newest first tried first. A food's name is as it was first typed. */
export function foodsTried(log: readonly Entry[]): FoodTry[] {
  const map = new Map<string, FoodTry>();
  // Oldest first, so the first time sets the name and date.
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (!isEvent(e) || e.kind !== 'solids') continue;
    for (const food of splitFoods(e.foods)) {
      const key = food.toLowerCase();
      const t = map.get(key) ?? {
        food,
        first: e.at,
        times: 0,
        liked: 0,
        disliked: 0,
        possibleAllergy: false,
      };
      t.times++;
      if (e.reaction === 'liked') t.liked++;
      if (e.reaction === 'disliked') t.disliked++;
      if (e.possibleAllergy) t.possibleAllergy = true;
      map.set(key, t);
    }
  }
  return [...map.values()].sort((a, b) => b.first - a.first);
}

/**
 * The nine major food allergens the US FDA lists, each with words that name it in a food. Matching is by those
 * words in the food's name, so the screen shows which food matched: a guess the parent can check, not a diagnosis.
 */
export const ALLERGENS: { name: string; words: string[] }[] = [
  {
    name: 'Milk',
    words: ['milk', 'yogurt', 'yoghurt', 'cheese', 'dairy', 'kefir'],
  },
  { name: 'Egg', words: ['egg'] },
  { name: 'Peanut', words: ['peanut'] },
  {
    name: 'Tree nuts',
    words: ['almond', 'cashew', 'walnut', 'pecan', 'hazelnut', 'pistachio', 'macadamia', 'tree nut'],
  },
  { name: 'Wheat', words: ['wheat', 'bread', 'pasta', 'toast', 'cracker'] },
  { name: 'Soy', words: ['soy', 'tofu', 'edamame'] },
  {
    name: 'Fish',
    words: ['fish', 'salmon', 'cod', 'tuna', 'trout', 'sardine'],
  },
  {
    name: 'Shellfish',
    words: ['shellfish', 'shrimp', 'prawn', 'crab', 'lobster'],
  },
  { name: 'Sesame', words: ['sesame', 'tahini', 'hummus'] },
];

/** For each allergen, the first food that matched it, if any. */
export function allergensTried(foods: readonly FoodTry[]) {
  const oldestFirst = [...foods].sort((a, b) => a.first - b.first);
  return ALLERGENS.map((a) => {
    // Whole words (plurals too), so eggplant isn't egg and coconut isn't a tree nut.
    const match = oldestFirst.find((f) => a.words.some((w) => new RegExp(`\\b${w}(e?s)?\\b`, 'i').test(f.food)));
    return { name: a.name, food: match ?? null };
  });
}
