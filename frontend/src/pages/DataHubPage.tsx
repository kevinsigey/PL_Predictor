import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { PlayerHubResponse, ProjectedTableResponse, RankingsResponse, TeamHubResponse, TrackRecordResponse } from "../types";
import { PowerRankings } from "../components/PowerRankings";
import { ProjectedTable } from "../components/ProjectedTable";
import { TrackRecordPanel } from "../components/TrackRecordPanel";
import { ModelSummaryPage } from "./ModelSummaryPage";
import { PlayerHub } from "../components/PlayerHub";
import { PUBLIC_MODE } from "../lib/publicMode";

type Tab = "Table" | "Player Hub" | "Power Rankings" | "Track Record";
type Panel = "rankings" | "table" | "trackRecord" | "teamHub" | "playerHub";

// The live-results cache is refreshed by the backend every minute. Matching
// that interval keeps the actual table current without continuously
// rebuilding the much more expensive projected table.
const REFRESH_INTERVAL_MS = 60_000;

function PanelUnavailable({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-loss/40 bg-loss/10 px-3 py-3 text-sm text-loss">
      <span>{message}</span>
      <button onClick={onRetry} className="shrink-0 rounded border border-loss/50 px-2 py-1 text-xs font-semibold hover:bg-loss/10">Retry</button>
    </div>
  );
}

// Each tab fetches only its own endpoints. Hidden tabs stay mounted, so the
// minute refresh skips them; they catch up when shown.
const PANELS_FOR_TAB: Record<Tab, Panel[]> = {
  Table: ["table", "teamHub"],
  "Player Hub": ["playerHub"],
  "Power Rankings": ["rankings"],
  "Track Record": ["trackRecord"],
};

export function DataHubPage({ initialTab }: { initialTab?: string }) {
  const [rankings, setRankings] = useState<RankingsResponse | null>(null);
  const [table, setTable] = useState<ProjectedTableResponse | null>(null);
  const [trackRecord, setTrackRecord] = useState<TrackRecordResponse | null>(null);
  const [teamHub, setTeamHub] = useState<TeamHubResponse | null>(null);
  const [playerHub, setPlayerHub] = useState<PlayerHubResponse | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Panel, string>>>({});
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // The page tabs in AppFrame are the only navigation: the panel follows the route, never local state.
  const tab = (initialTab ?? "Table") as Tab;
  const panels = PANELS_FOR_TAB[tab] ?? PANELS_FOR_TAB.Table;

  const load = useCallback((force = false) => {
    setRefreshing(true);
    const fetchers: Record<Panel, () => Promise<void>> = {
      rankings: () => api.rankings(force).then(setRankings),
      table: () => api.projectedTable(force).then(setTable),
      trackRecord: () => api.trackRecord(force).then(setTrackRecord),
      teamHub: () => api.teamHub(force).then(setTeamHub),
      playerHub: () => api.playerHub(force).then(setPlayerHub),
    };
    return Promise.all(panels.map((panel) => fetchers[panel]()
      .then(() => setErrors((current) => ({ ...current, [panel]: undefined })))
      .catch((reason: unknown) => setErrors((current) => ({
        ...current,
        [panel]: reason instanceof Error ? reason.message : "This dashboard panel could not load.",
      })))))
      .finally(() => setRefreshing(false));
  }, [panels]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      // offsetParent is null while this tab's wrapper is hidden.
      if (!document.hidden && rootRef.current?.offsetParent) void load(true);
    }, REFRESH_INTERVAL_MS);
    // A hidden tab skips the minute refresh, so catch up when it is shown again
    // (unforced: the client's 45 s read cache absorbs quick tab flicks).
    const root = rootRef.current;
    const observer = root && "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) void load(); })
      : null;
    if (root && observer) observer.observe(root);
    return () => { window.clearInterval(id); observer?.disconnect(); };
  }, [load]);

  const refresh = async () => {
    setRefreshError(null);
    try {
      if (!PUBLIC_MODE) await api.refreshFixtures();
      await load(true);
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : "Could not refresh the live fixtures.");
      await load(true);
    }
  };

  return (
    <div ref={rootRef}>
      {refreshError && <p className="mb-3 rounded-lg border border-loss/40 bg-loss/10 px-3 py-2 text-sm text-loss">{refreshError}</p>}
      {!PUBLIC_MODE && (
        <div className="mb-6 flex justify-end">
          <button
            onClick={() => { void refresh(); }}
            disabled={refreshing}
            className="rounded-lg border border-pl-border bg-pl-850/50 px-3 py-2 text-xs font-semibold text-pl-text-dim transition hover:text-pl-text disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "Refresh live data"}
          </button>
        </div>
      )}

      {tab === "Player Hub" && <section><h2 className="mb-3 text-lg font-semibold text-pl-text">Player Hub</h2>{errors.playerHub ? <PanelUnavailable message={errors.playerHub} onRetry={() => { void load(true); }} /> : playerHub ? <PlayerHub data={playerHub} /> : <p className="py-10 text-center text-sm text-pl-text-faint">Loading player analytics…</p>}</section>}
      {tab === "Power Rankings" && <section><h2 className="mb-3 text-lg font-semibold text-pl-text">Power Rankings</h2>{errors.rankings ? <PanelUnavailable message={errors.rankings} onRetry={() => { void load(true); }} /> : rankings ? <PowerRankings data={rankings} /> : <p className="py-10 text-center text-sm text-pl-text-faint">Loading power rankings…</p>}</section>}
      {tab === "Table" && <section>{errors.table ? <PanelUnavailable message={errors.table} onRetry={() => { void load(true); }} /> : table ? <ProjectedTable data={table} teams={teamHub?.teams} /> : <p className="py-10 text-center text-sm text-pl-text-faint">Loading table…</p>}</section>}
      {tab === "Track Record" && <section>{errors.trackRecord ? <PanelUnavailable message={errors.trackRecord} onRetry={() => { void load(true); }} /> : trackRecord ? <TrackRecordPanel data={trackRecord} /> : <p className="py-10 text-center text-sm text-pl-text-faint">Loading track record…</p>}
        {PUBLIC_MODE && <details className="mt-6 rounded-xl border border-pl-border bg-pl-850/40"><summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-pl-text">Is it any good? How the model works</summary><div className="px-4 pb-4"><ModelSummaryPage /></div></details>}</section>}
    </div>
  );
}
