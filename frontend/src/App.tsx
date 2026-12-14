import { useEffect, useState, type ReactNode } from "react";
import { FixturesPage } from "./pages/FixturesPage";
import { CalibrationPage } from "./pages/CalibrationPage";
import { DataHubPage } from "./pages/DataHubPage";
import { PUBLIC_MODE } from "./lib/publicMode";
import { api } from "./api/client";
import { AppFrame } from "./predictor-ui";
import { SITES } from "./lib/sites";

// Five tabs (2026-12-14 refine): Teams and Projected table merged into Table;
// the public Model page folded into Track record. FPL is off the nav (FPLPage
// is kept, unrouted). The calibration workbench stays a tab in local mode only.
type Tab = "fixtures" | "table" | "players" | "power-rankings" | "track-record" | "calibration";

const TABS: { id: Tab; label: string }[] = [
  { id: "fixtures", label: "Fixtures" },
  { id: "table", label: "Table" },
  { id: "players", label: "Players" },
  { id: "power-rankings", label: "Rankings" },
  { id: "track-record", label: "Track record" },
  ...(PUBLIC_MODE ? [] : [{ id: "calibration" as Tab, label: "Calibration & Backtest" }]),
];

// Old links keep working.
const ALIASES: Record<string, Tab> = { teams: "table", "projected-table": "table", hub: "table", calibration: "track-record", fpl: "fixtures" };

function tabFromHash(hash: string): Tab | null {
  const id = hash.replace(/^#/, "");
  if (TABS.some((t) => t.id === id)) return id as Tab;
  return ALIASES[id] ?? null;
}

const PANEL_FOR_TAB: Record<Tab, () => ReactNode> = {
  fixtures: () => <FixturesPage />,
  table: () => <DataHubPage initialTab="Table" />,
  players: () => <DataHubPage initialTab="Player Hub" />,
  "power-rankings": () => <DataHubPage initialTab="Power Rankings" />,
  "track-record": () => <DataHubPage initialTab="Track Record" />,
  calibration: () => <CalibrationPage />,
};

function App() {
  // Hash tabs: read the initial tab from the URL, keep back/forward working.
  // The initial tab is mounted straight away so its panel renders on load.
  const initialTab = tabFromHash(window.location.hash) ?? "fixtures";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [mountedTabs, setMountedTabs] = useState<Set<Tab>>(() => new Set([initialTab]));

  useEffect(() => {
    const onHashChange = () => {
      const next = tabFromHash(window.location.hash);
      if (!next) return;
      // Back/forward and in-page links reach tabs never clicked: mount them too.
      setTab(next);
      setMountedTabs((current) => new Set(current).add(next));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const selectTab = (next: string) => {
    const tab = next as Tab;
    setTab(tab);
    setMountedTabs((current) => new Set(current).add(tab));
    window.location.hash = `#${tab}`;
  };

  // Let the first Fixtures paint, then make the dashboard data available
  // in the background. The API client reuses these promises when the user
  // opens Data Hub or Calibration, instead of issuing a second cold call.
  useEffect(() => {
    const id = window.setTimeout(() => { void api.preloadDashboards(); }, 750);
    return () => window.clearTimeout(id);
  }, []);

  // Tabs mount on first visit, then stay mounted (hidden), so switching tabs
  // never re-fetches data that's already loaded.
  return (
    <AppFrame
      sport="pl"
      sportName="PL"
      sites={SITES}
      tabs={TABS.map(({ id, label }) => ({ id, label }))}
      activeTab={tab}
      paperTradingHref="https://40-160-91-131.sslip.io/paper.html"
      onTab={selectTab}
    >
      {TABS.filter(({ id }) => mountedTabs.has(id)).map(({ id }) => (
        <div key={id} data-testid={`page-${id}`} hidden={tab !== id}>{PANEL_FOR_TAB[id]()}</div>
      ))}
    </AppFrame>
  );
}

export default App;
