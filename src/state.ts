import { pickExample, TIER_RULES, TOLL_TEMPLATES } from "./data";
import { BackupRecord, BreachRecord, PaymentRecord, RunState, TollPermit, UnlockTier } from "./types";

export const STORAGE_KEY = "tollbound-state-v1";

export const defaultRunState: RunState = {
  runName: "Border Ledger",
  accountStyle: "Ironman",
  activeTab: "desk",
  strictMode: true,
  hasSeenOnboarding: false,
  permits: [],
  payments: [],
  breaches: [],
  backups: []
};

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function daysFromNow(days: number): number {
  return Date.now() + days * 24 * 60 * 60 * 1000;
}

export function createPayment(permit: TollPermit, action: PaymentRecord["action"], detail: string): PaymentRecord {
  return {
    id: createId("payment"),
    permitId: permit.id,
    unlockName: permit.unlockName,
    timestamp: Date.now(),
    action,
    detail
  };
}

export function createPermit(input: Omit<TollPermit, "id" | "tollTask" | "dueAt" | "maxUses" | "usesRemaining" | "createdAt">): TollPermit {
  const rules = TIER_RULES[input.tier];
  const task = pickExample(input.tollKind, `${input.unlockName}-${input.tier}-${input.unlockType}`);
  return {
    ...input,
    id: createId("permit"),
    tollTask: task,
    dueAt: daysFromNow(rules.days),
    maxUses: rules.uses,
    usesRemaining: rules.uses,
    createdAt: Date.now()
  };
}

export function createBreach(input: Omit<BreachRecord, "id" | "createdAt" | "status">): BreachRecord {
  return {
    ...input,
    id: createId("breach"),
    status: "open",
    createdAt: Date.now()
  };
}

export function createBackup(state: RunState, reason: string): BackupRecord {
  return {
    id: createId("backup"),
    timestamp: Date.now(),
    reason,
    snapshot: JSON.stringify({ ...state, backups: state.backups.slice(0, 5), lastReveal: undefined })
  };
}

export function hydratePermit(permit: Partial<TollPermit>): TollPermit {
  const tier: UnlockTier = permit.tier || "Notable";
  const rules = TIER_RULES[tier];
  return {
    id: permit.id || createId("permit"),
    unlockName: permit.unlockName || "Unnamed unlock",
    unlockType: permit.unlockType || "Gear",
    tier,
    tollKind: permit.tollKind || "GP",
    tollTask: permit.tollTask || pickExample(permit.tollKind || "GP", permit.unlockName || "Unnamed unlock"),
    dueAt: typeof permit.dueAt === "number" ? permit.dueAt : daysFromNow(rules.days),
    maxUses: typeof permit.maxUses === "number" ? permit.maxUses : rules.uses,
    usesRemaining: typeof permit.usesRemaining === "number" ? permit.usesRemaining : rules.uses,
    proofNote: permit.proofNote || TOLL_TEMPLATES[permit.tollKind || "GP"].proofPrompt,
    sponsor: permit.sponsor || "Border clerk",
    createdAt: typeof permit.createdAt === "number" ? permit.createdAt : Date.now(),
    lastPaidAt: permit.lastPaidAt,
    suspendedAt: permit.suspendedAt,
    notes: permit.notes || ""
  };
}

export function hydrateState(parsed: Partial<RunState>): RunState {
  return {
    ...defaultRunState,
    ...parsed,
    accountStyle: parsed.accountStyle || "Ironman",
    activeTab: parsed.activeTab || "desk",
    hasSeenOnboarding: Boolean(parsed.hasSeenOnboarding),
    strictMode: typeof parsed.strictMode === "boolean" ? parsed.strictMode : true,
    permits: Array.isArray(parsed.permits) ? parsed.permits.map(hydratePermit) : [],
    payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    breaches: Array.isArray(parsed.breaches) ? parsed.breaches : [],
    backups: Array.isArray(parsed.backups) ? parsed.backups.slice(0, 8) : [],
    lastReveal: parsed.lastReveal
  };
}

export function createStarterState(): RunState {
  const first = createPermit({
    unlockName: "First legal teleport",
    unlockType: "Activity",
    tier: "Notable",
    tollKind: "Resources",
    proofNote: "Bank the toll stack before using the teleport again.",
    sponsor: "Lumbridge toll clerk",
    notes: "Starter example showing a renewable convenience."
  });
  const second = createPermit({
    unlockName: "Barrows access",
    unlockType: "Boss",
    tier: "Major",
    tollKind: "Kills",
    proofNote: "Clear the guardian toll before each renewal.",
    sponsor: "Morytania gatekeeper",
    notes: "Starter example showing a high-pressure boss permission."
  });
  return {
    ...defaultRunState,
    permits: [first, second],
    payments: [
      createPayment(first, "created", "Starter permit opened."),
      createPayment(second, "created", "Starter permit opened.")
    ]
  };
}

export function loadRunState(): RunState {
  try {
    if (typeof window === "undefined" || !("localStorage" in window)) return createStarterState();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createStarterState();
    return hydrateState(JSON.parse(raw) as Partial<RunState>);
  } catch {
    return createStarterState();
  }
}

export function saveRunState(state: RunState): void {
  try {
    if (typeof window === "undefined" || !("localStorage" in window)) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Local storage may be unavailable; keep the app usable for the session.
  }
}
