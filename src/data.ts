import { TollKind, TollTemplate, UnlockTier, UnlockType } from "./types";

export const UNLOCK_TYPES: UnlockType[] = ["Gear", "Boss", "Region", "Quest", "Activity", "Skill Tier"];
export const UNLOCK_TIERS: UnlockTier[] = ["Minor", "Notable", "Major", "Mythic"];
export const TOLL_KINDS: TollKind[] = ["GP", "Resources", "Kills", "Clues", "Minigame", "Skilling"];
export const ACCOUNT_STYLES = ["Main", "Ironman", "Group Iron", "Ultimate Iron", "Hardcore"] as const;

export const TIER_RULES: Record<UnlockTier, { days: number; uses: number; weight: number; label: string }> = {
  Minor: { days: 4, uses: 8, weight: 1, label: "small convenience or sidegrade" },
  Notable: { days: 3, uses: 6, weight: 2, label: "meaningful account upgrade" },
  Major: { days: 2, uses: 4, weight: 3, label: "large progression gate" },
  Mythic: { days: 1, uses: 2, weight: 5, label: "account-defining permission" }
};

export const TOLL_TEMPLATES: Record<TollKind, TollTemplate> = {
  GP: {
    kind: "GP",
    examples: ["Sacrifice 25k-250k GP", "Alch a matching value of loot", "Pay a shop-only coin tithe"],
    proofPrompt: "Record the value paid and where the coins came from.",
    accent: "#c99b45"
  },
  Resources: {
    kind: "Resources",
    examples: ["Bank 100-1000 raw resources", "Burn a stack of supplies", "Deliver a themed resource bundle"],
    proofPrompt: "Record the resource stack and why it matches the unlock.",
    accent: "#6f8f54"
  },
  Kills: {
    kind: "Kills",
    examples: ["Complete 10-75 lesser enemy kills", "Do a local slayer-style task", "Kill a guardian before renewal"],
    proofPrompt: "Record the enemy, count, and location.",
    accent: "#9b5454"
  },
  Clues: {
    kind: "Clues",
    examples: ["Complete one clue", "Open caskets until a toll item appears", "Do a clue step in the unlock region"],
    proofPrompt: "Record clue tier and casket/step proof.",
    accent: "#5b7fa5"
  },
  Minigame: {
    kind: "Minigame",
    examples: ["Complete a round", "Earn a small currency target", "Play without claiming the first reward"],
    proofPrompt: "Record round, currency, or reward proof.",
    accent: "#7c65a0"
  },
  Skilling: {
    kind: "Skilling",
    examples: ["Train one inventory", "Craft a matching item", "Gather a toll stack using old methods"],
    proofPrompt: "Record skill, method, and output.",
    accent: "#4f927e"
  }
};

export function pickExample(kind: TollKind, seed: string): string {
  const pool = TOLL_TEMPLATES[kind].examples;
  const offset = Array.from(seed).reduce((sum, char) => sum + char.charCodeAt(0), 0) % pool.length;
  return pool[offset];
}
