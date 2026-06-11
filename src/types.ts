export type UnlockType = "Gear" | "Boss" | "Region" | "Quest" | "Activity" | "Skill Tier";
export type UnlockTier = "Minor" | "Notable" | "Major" | "Mythic";
export type TollKind = "GP" | "Resources" | "Kills" | "Clues" | "Minigame" | "Skilling";
export type PermitStatus = "active" | "due-soon" | "overdue" | "suspended";
export type AppTab = "desk" | "ledger" | "suspended" | "history" | "codex";
export type BreachSeverity = "Minor" | "Serious" | "Grave";
export type BreachStatus = "open" | "resolved";

export interface TollTemplate {
  kind: TollKind;
  examples: string[];
  proofPrompt: string;
  accent: string;
}

export interface TollPermit {
  id: string;
  unlockName: string;
  unlockType: UnlockType;
  tier: UnlockTier;
  tollKind: TollKind;
  tollTask: string;
  dueAt: number;
  maxUses: number;
  usesRemaining: number;
  proofNote: string;
  sponsor: string;
  createdAt: number;
  lastPaidAt?: number;
  suspendedAt?: number;
  notes: string;
}

export interface PaymentRecord {
  id: string;
  permitId: string;
  unlockName: string;
  timestamp: number;
  action: "created" | "paid" | "renewed" | "used" | "suspended" | "waived" | "breach";
  detail: string;
}

export interface BreachRecord {
  id: string;
  permitId?: string;
  title: string;
  severity: BreachSeverity;
  status: BreachStatus;
  penalty: string;
  createdAt: number;
  resolvedAt?: number;
  note: string;
}

export interface BackupRecord {
  id: string;
  timestamp: number;
  reason: string;
  snapshot: string;
}

export interface RevealEvent {
  id: string;
  title: string;
  detail: string;
}

export interface RunState {
  runName: string;
  accountStyle: "Main" | "Ironman" | "Group Iron" | "Ultimate Iron" | "Hardcore";
  activeTab: AppTab;
  strictMode: boolean;
  hasSeenOnboarding: boolean;
  permits: TollPermit[];
  payments: PaymentRecord[];
  breaches: BreachRecord[];
  backups: BackupRecord[];
  lastReveal?: RevealEvent;
}
