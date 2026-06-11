import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { ACCOUNT_STYLES, TIER_RULES, TOLL_KINDS, TOLL_TEMPLATES, UNLOCK_TIERS, UNLOCK_TYPES } from "./data";
import {
  createBackup,
  createBreach,
  createPayment,
  createPermit,
  createStarterState,
  daysFromNow,
  hydrateState,
  loadRunState,
  saveRunState
} from "./state";
import { AppTab, BreachSeverity, RunState, TollKind, TollPermit, UnlockTier, UnlockType } from "./types";

const tabs: { id: AppTab; label: string; caption: string }[] = [
  { id: "desk", label: "Toll Desk", caption: "Issue new permits" },
  { id: "ledger", label: "Active Ledger", caption: "Pay and spend uses" },
  { id: "suspended", label: "Suspended", caption: "Illegal until renewed" },
  { id: "history", label: "History", caption: "Receipts and breaches" },
  { id: "codex", label: "Codex", caption: "Rules and examples" }
];

const onboarding = [
  ["Every Unlock Has A Toll", "Gear, bosses, regions, quest rewards, activities, and skill tiers are only legal while their toll permit is active."],
  ["Permits Expire", "Each unlock gets a due date and use limit. If either runs out, the permit becomes suspended."],
  ["Pay To Renew", "Renew by completing a toll task: GP sacrifice, resource stacks, kills, clues, minigames, or skilling chores."],
  ["Suspended Means Illegal", "Overdue unlocks stay visible on the suspended board until renewed or waived."],
  ["Receipts Matter", "Every creation, payment, use, waiver, and breach is logged in the payment history."]
] as const;

function formatDate(value: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(value);
}

function permitStatus(permit: TollPermit): "active" | "due-soon" | "overdue" | "suspended" {
  if (permit.suspendedAt || permit.usesRemaining <= 0) return "suspended";
  const now = Date.now();
  if (permit.dueAt < now) return "overdue";
  if (permit.dueAt - now < 24 * 60 * 60 * 1000) return "due-soon";
  return "active";
}

function statusLabel(permit: TollPermit): string {
  const status = permitStatus(permit);
  if (status === "due-soon") return "Due soon";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function App() {
  const [state, setState] = useState<RunState>(() => loadRunState());
  const [selectedId, setSelectedId] = useState<string>(() => state.permits[0]?.id || "");
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({
    unlockName: "",
    unlockType: "Gear" as UnlockType,
    tier: "Notable" as UnlockTier,
    tollKind: "GP" as TollKind,
    proofNote: "",
    sponsor: "",
    notes: ""
  });
  const [breachDraft, setBreachDraft] = useState({
    title: "",
    severity: "Minor" as BreachSeverity,
    penalty: "",
    note: ""
  });
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => saveRunState(state), [state]);

  useEffect(() => {
    if (!selectedId || !state.permits.some((permit) => permit.id === selectedId)) {
      setSelectedId(state.permits[0]?.id || "");
    }
  }, [selectedId, state.permits]);

  const selectedPermit = state.permits.find((permit) => permit.id === selectedId) || state.permits[0];
  const filteredPermits = state.permits.filter((permit) =>
    `${permit.unlockName} ${permit.unlockType} ${permit.tier} ${permit.tollKind}`.toLowerCase().includes(query.toLowerCase())
  );
  const suspended = state.permits.filter((permit) => ["overdue", "suspended"].includes(permitStatus(permit)));
  const dueSoon = state.permits.filter((permit) => permitStatus(permit) === "due-soon");
  const active = state.permits.filter((permit) => permitStatus(permit) === "active");
  const openBreaches = state.breaches.filter((breach) => breach.status === "open");
  const nextDue = state.permits.slice().sort((a, b) => a.dueAt - b.dueAt)[0];

  function patchState(updater: (current: RunState) => RunState) {
    setState((current) => updater(current));
  }

  function setActiveTab(activeTab: AppTab) {
    patchState((current) => ({ ...current, activeTab }));
  }

  function createPermitFromDraft() {
    if (!draft.unlockName.trim()) return;
    const permit = createPermit({
      ...draft,
      proofNote: draft.proofNote || TOLL_TEMPLATES[draft.tollKind].proofPrompt,
      sponsor: draft.sponsor || "Border clerk"
    });
    patchState((current) => ({
      ...current,
      activeTab: "ledger",
      permits: [permit, ...current.permits],
      payments: [createPayment(permit, "created", `${permit.tollTask}.`), ...current.payments],
      lastReveal: { id: permit.id, title: "Permit Issued", detail: `${permit.unlockName} is legal while its toll remains paid.` }
    }));
    setSelectedId(permit.id);
    setDraft((current) => ({ ...current, unlockName: "", proofNote: "", sponsor: "", notes: "" }));
  }

  function payPermit(permit: TollPermit, action: "paid" | "renewed" | "waived" = "paid") {
    const rules = TIER_RULES[permit.tier];
    patchState((current) => ({
      ...current,
      permits: current.permits.map((entry) =>
        entry.id === permit.id
          ? {
              ...entry,
              dueAt: daysFromNow(rules.days),
              usesRemaining: entry.maxUses,
              lastPaidAt: Date.now(),
              suspendedAt: undefined
            }
          : entry
      ),
      payments: [createPayment(permit, action, `${permit.tollTask}. Proof: ${permit.proofNote}`), ...current.payments],
      lastReveal: { id: permit.id, title: action === "waived" ? "Toll Waived" : "Toll Paid", detail: `${permit.unlockName} is active again.` }
    }));
  }

  function usePermit(permit: TollPermit) {
    if (permitStatus(permit) !== "active" && permitStatus(permit) !== "due-soon") return;
    const remaining = Math.max(0, permit.usesRemaining - 1);
    patchState((current) => ({
      ...current,
      permits: current.permits.map((entry) =>
        entry.id === permit.id
          ? { ...entry, usesRemaining: remaining, suspendedAt: remaining === 0 ? Date.now() : entry.suspendedAt }
          : entry
      ),
      payments: [createPayment(permit, remaining === 0 ? "suspended" : "used", remaining === 0 ? "Uses depleted; permit suspended." : "One legal use spent."), ...current.payments]
    }));
  }

  function recordBreach(permit?: TollPermit) {
    if (!breachDraft.title.trim()) return;
    const breach = createBreach({
      permitId: permit?.id,
      title: breachDraft.title,
      severity: breachDraft.severity,
      penalty: breachDraft.penalty || "Pay a renewal toll before using the unlock again.",
      note: breachDraft.note
    });
    patchState((current) => ({
      ...current,
      activeTab: "history",
      breaches: [breach, ...current.breaches],
      payments: permit ? [createPayment(permit, "breach", breach.title), ...current.payments] : current.payments,
      lastReveal: { id: breach.id, title: "Breach Recorded", detail: `${breach.title} now needs resolution.` }
    }));
    setBreachDraft({ title: "", severity: "Minor", penalty: "", note: "" });
  }

  function resolveBreach(id: string) {
    patchState((current) => ({
      ...current,
      breaches: current.breaches.map((breach) =>
        breach.id === id ? { ...breach, status: "resolved", resolvedAt: Date.now() } : breach
      )
    }));
  }

  function exportLedger() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `tollbound-${state.runName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "ledger"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function importLedger(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = hydrateState(JSON.parse(String(reader.result)) as Partial<RunState>);
        setState((current) => ({
          ...imported,
          backups: [createBackup(current, "Before import"), ...imported.backups].slice(0, 8),
          lastReveal: { id: file.name, title: "Ledger Imported", detail: file.name }
        }));
      } catch {
        patchState((current) => ({
          ...current,
          lastReveal: { id: "import-failed", title: "Import Failed", detail: "That file could not be read." }
        }));
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  function resetLedger() {
    setState((current) => ({
      ...createStarterState(),
      backups: [createBackup(current, "Before reset"), ...current.backups].slice(0, 8),
      lastReveal: { id: "reset", title: "Ledger Reset", detail: "A fresh toll ledger was opened." }
    }));
  }

  function restoreBackup(snapshot: string) {
    try {
      const restored = hydrateState(JSON.parse(snapshot) as Partial<RunState>);
      setState((current) => ({
        ...restored,
        backups: [createBackup(current, "Before backup restore"), ...restored.backups].slice(0, 8),
        lastReveal: { id: "restore", title: "Backup Restored", detail: restored.runName }
      }));
    } catch {
      patchState((current) => ({
        ...current,
        lastReveal: { id: "restore-failed", title: "Restore Failed", detail: "Backup data was unreadable." }
      }));
    }
  }

  return (
    <main className="app-shell">
      {!state.hasSeenOnboarding && (
        <div className="onboarding">
          <div className="onboarding-card">
            <div className="coin-visual">
              {onboarding.map((_, index) => <span key={index} className={index <= onboardingStep ? "paid" : ""} />)}
            </div>
            <div>
              <p className="eyebrow">Step {onboardingStep + 1} / {onboarding.length}</p>
              <h2>{onboarding[onboardingStep][0]}</h2>
              <p>{onboarding[onboardingStep][1]}</p>
              <div className="onboarding-actions">
                <button disabled={onboardingStep === 0} onClick={() => setOnboardingStep((step) => Math.max(0, step - 1))}>Back</button>
                <button
                  className="primary"
                  onClick={() => {
                    if (onboardingStep < onboarding.length - 1) setOnboardingStep((step) => step + 1);
                    else patchState((current) => ({ ...current, hasSeenOnboarding: true }));
                  }}
                >
                  {onboardingStep === onboarding.length - 1 ? "Open Tollhouse" : "Next"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {state.lastReveal && (
        <div className="reveal-toast" onClick={() => patchState((current) => ({ ...current, lastReveal: undefined }))}>
          <strong>{state.lastReveal.title}</strong>
          <p>{state.lastReveal.detail}</p>
        </div>
      )}

      <header className="command-header">
        <div className="brand-lockup">
          <div className="brand-seal">T</div>
          <div>
            <p className="eyebrow">OSRS restrictive mode companion</p>
            <h1>Tollbound</h1>
          </div>
        </div>
        <div className="resource-bar">
          <article><span>Active</span><strong>{active.length}</strong></article>
          <article><span>Due soon</span><strong>{dueSoon.length}</strong></article>
          <article><span>Suspended</span><strong>{suspended.length}</strong></article>
          <article><span>Breaches</span><strong>{openBreaches.length}</strong></article>
        </div>
        <div className="ledger-actions">
          <label>Run name<input value={state.runName} onChange={(event) => patchState((current) => ({ ...current, runName: event.target.value }))} /></label>
          <button onClick={exportLedger}>Export</button>
          <button onClick={() => importRef.current?.click()}>Import</button>
          <button className="danger" onClick={resetLedger}>Reset</button>
          <input ref={importRef} className="hidden-input" type="file" accept="application/json" onChange={importLedger} />
        </div>
      </header>

      <section className="run-strip">
        <label>Account style<select value={state.accountStyle} onChange={(event) => patchState((current) => ({ ...current, accountStyle: event.target.value as RunState["accountStyle"] }))}>{ACCOUNT_STYLES.map((style) => <option key={style}>{style}</option>)}</select></label>
        <button className={state.strictMode ? "seal active" : "seal"} onClick={() => patchState((current) => ({ ...current, strictMode: !current.strictMode }))}>Strict tolls {state.strictMode ? "on" : "off"}</button>
        <article><span>Next due</span><strong>{nextDue ? `${nextDue.unlockName} - ${formatDate(nextDue.dueAt)}` : "No permits"}</strong></article>
      </section>

      <nav className="tab-bar">
        {tabs.map((tab) => (
          <button key={tab.id} className={state.activeTab === tab.id ? "active" : ""} onClick={() => setActiveTab(tab.id)}>
            <strong>{tab.label}</strong><span>{tab.caption}</span>
          </button>
        ))}
      </nav>

      {state.activeTab === "desk" && (
        <section className="panel desk-panel">
          <div className="panel-heading"><p className="eyebrow">Toll desk</p><h2>Issue Permit</h2></div>
          <div className="draft-grid">
            <label>Unlock name<input placeholder="Example: Barrows access" value={draft.unlockName} onChange={(event) => setDraft((current) => ({ ...current, unlockName: event.target.value }))} /></label>
            <label>Unlock type<select value={draft.unlockType} onChange={(event) => setDraft((current) => ({ ...current, unlockType: event.target.value as UnlockType }))}>{UNLOCK_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
            <label>Power tier<select value={draft.tier} onChange={(event) => setDraft((current) => ({ ...current, tier: event.target.value as UnlockTier }))}>{UNLOCK_TIERS.map((tier) => <option key={tier}>{tier}</option>)}</select></label>
            <label>Toll kind<select value={draft.tollKind} onChange={(event) => setDraft((current) => ({ ...current, tollKind: event.target.value as TollKind }))}>{TOLL_KINDS.map((kind) => <option key={kind}>{kind}</option>)}</select></label>
            <label>Proof note<textarea placeholder={TOLL_TEMPLATES[draft.tollKind].proofPrompt} value={draft.proofNote} onChange={(event) => setDraft((current) => ({ ...current, proofNote: event.target.value }))} /></label>
            <label>Sponsor / clerk<input placeholder="Example: Varrock toll office" value={draft.sponsor} onChange={(event) => setDraft((current) => ({ ...current, sponsor: event.target.value }))} /></label>
            <label className="full">Notes<textarea placeholder="Personal rule note for this permit." value={draft.notes} onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))} /></label>
            <div className="toll-preview">
              <strong>{draft.tier} {draft.tollKind}</strong>
              <span>{TIER_RULES[draft.tier].label}</span>
              <p>{TIER_RULES[draft.tier].days} day renewal, {TIER_RULES[draft.tier].uses} legal uses.</p>
            </div>
            <button className="primary big-action" onClick={createPermitFromDraft}>Issue Permit</button>
          </div>
        </section>
      )}

      {state.activeTab === "ledger" && (
        <section className="ledger-grid">
          <aside className="panel permit-list">
            <input placeholder="Filter permits" value={query} onChange={(event) => setQuery(event.target.value)} />
            {filteredPermits.map((permit) => (
              <button key={permit.id} className={permit.id === selectedPermit?.id ? "permit-card selected" : "permit-card"} onClick={() => setSelectedId(permit.id)}>
                <span>{permit.tier} {permit.unlockType}</span>
                <strong>{permit.unlockName}</strong>
                <small>{statusLabel(permit)} - {permit.usesRemaining}/{permit.maxUses} uses</small>
              </button>
            ))}
          </aside>
          <section className="permit-detail panel">
            {selectedPermit ? (
              <>
                <p className="eyebrow">Permit #{selectedPermit.id.slice(-5)}</p>
                <h2>{selectedPermit.unlockName}</h2>
                <div className={`status-stamp ${permitStatus(selectedPermit)}`}>{statusLabel(selectedPermit)}</div>
                <div className="detail-grid">
                  <article><span>Toll task</span><strong>{selectedPermit.tollTask}</strong></article>
                  <article><span>Due</span><strong>{formatDate(selectedPermit.dueAt)}</strong></article>
                  <article><span>Uses</span><strong>{selectedPermit.usesRemaining}/{selectedPermit.maxUses}</strong></article>
                  <article><span>Proof</span><strong>{selectedPermit.proofNote}</strong></article>
                </div>
                <p className="permit-note">{selectedPermit.notes || "No extra notes on this permit."}</p>
                <div className="action-row">
                  <button className="primary" onClick={() => payPermit(selectedPermit, permitStatus(selectedPermit) === "suspended" ? "renewed" : "paid")}>Pay / Renew Toll</button>
                  <button onClick={() => usePermit(selectedPermit)}>Spend Use</button>
                  <button onClick={() => payPermit(selectedPermit, "waived")}>Waive</button>
                </div>
                <div className="breach-inline">
                  <h3>Record breach for this permit</h3>
                  <input placeholder="Breach title" value={breachDraft.title} onChange={(event) => setBreachDraft((current) => ({ ...current, title: event.target.value }))} />
                  <div className="field-pair">
                    <select value={breachDraft.severity} onChange={(event) => setBreachDraft((current) => ({ ...current, severity: event.target.value as BreachSeverity }))}>
                      {(["Minor", "Serious", "Grave"] as BreachSeverity[]).map((severity) => <option key={severity}>{severity}</option>)}
                    </select>
                    <input placeholder="Penalty" value={breachDraft.penalty} onChange={(event) => setBreachDraft((current) => ({ ...current, penalty: event.target.value }))} />
                  </div>
                  <textarea placeholder="What happened?" value={breachDraft.note} onChange={(event) => setBreachDraft((current) => ({ ...current, note: event.target.value }))} />
                  <button onClick={() => recordBreach(selectedPermit)}>Record Breach</button>
                </div>
              </>
            ) : <p className="muted">No permits yet.</p>}
          </section>
        </section>
      )}

      {state.activeTab === "suspended" && (
        <section className="card-grid">
          {suspended.length === 0 && <p className="muted">No unlocks are suspended.</p>}
          {suspended.map((permit) => (
            <article className="panel suspended-card" key={permit.id}>
              <span>{permit.tier} {permit.unlockType}</span>
              <strong>{permit.unlockName}</strong>
              <p>{permitStatus(permit) === "overdue" ? "Toll date has passed." : "Uses depleted or manually suspended."}</p>
              <button className="primary" onClick={() => payPermit(permit, "renewed")}>Renew Permit</button>
            </article>
          ))}
        </section>
      )}

      {state.activeTab === "history" && (
        <section className="history-grid">
          <div className="panel">
            <h2>Payment History</h2>
            <div className="receipt-list">
              {state.payments.map((payment) => (
                <article key={payment.id}><span>{formatDate(payment.timestamp)} - {payment.action}</span><strong>{payment.unlockName}</strong><p>{payment.detail}</p></article>
              ))}
            </div>
          </div>
          <div className="panel breach-list">
            <h2>Breaches</h2>
            {state.breaches.length === 0 && <p className="muted">No breaches logged.</p>}
            {state.breaches.map((breach) => (
              <article key={breach.id} className={breach.status === "resolved" ? "resolved" : ""}>
                <span>{breach.severity} - {breach.status}</span>
                <strong>{breach.title}</strong>
                <p>{breach.penalty}</p>
                {breach.status === "open" && <button onClick={() => resolveBreach(breach.id)}>Resolve</button>}
              </article>
            ))}
          </div>
        </section>
      )}

      {state.activeTab === "codex" && (
        <section className="codex-grid">
          {onboarding.map(([title, detail], index) => (
            <article className="panel codex-card" key={title}><span>Rule {index + 1}</span><strong>{title}</strong><p>{detail}</p></article>
          ))}
          <article className="panel codex-card wide">
            <span>Backups</span><strong>Local Safety Net</strong>
            <p>Imports, resets, and backup restores create local snapshots. Export JSON files for long-term storage.</p>
            <div className="backup-list">
              {state.backups.length === 0 && <p className="muted">No local backups yet.</p>}
              {state.backups.map((backup) => (
                <button key={backup.id} onClick={() => restoreBackup(backup.snapshot)}><span>{formatDate(backup.timestamp)}</span><strong>{backup.reason}</strong></button>
              ))}
            </div>
          </article>
        </section>
      )}
    </main>
  );
}

export default App;
