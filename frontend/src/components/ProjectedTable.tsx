import { Fragment, useState } from "react";
import type { ProjectedTableResponse, TeamHubTeam } from "../types";
import { TeamDetailPanel } from "./TeamHub";
import { TeamBadge } from "./TeamBadge";
import { InfoTooltip } from "./InfoTooltip";
import { GLOSSARY } from "../lib/glossary";

const ZONE_STYLE: Record<string, string> = {
  title: "border-l-2 border-l-win",
  europe: "border-l-2 border-l-pl-cyan",
  relegation: "border-l-2 border-l-loss",
};

function zoneFor(position: number): string | null {
  if (position === 1) return "title";
  if (position <= 5) return "europe";
  if (position >= 18) return "relegation";
  return null;
}

function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

// The predicted finish, and how far the club's real position today is from it.
function PositionDelta({ predicted, delta }: { predicted: number; delta: number | null }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-pl-text-dim">{ordinal(predicted)}</span>
      {delta === null ? null : delta === 0 ? (
        <span className="text-pl-text-faint">on track</span>
      ) : (
        <span className={`inline-flex items-center gap-0.5 font-semibold ${delta > 0 ? "text-win" : "text-loss"}`}>
          {delta > 0 ? "▲" : "▼"} {Math.abs(delta)}
        </span>
      )}
    </span>
  );
}

// The Table tab: the projected finish, with each club's season detail (the
// old Teams tab) one tap away under its row.
export function ProjectedTable({ data, teams }: { data: ProjectedTableResponse; teams?: TeamHubTeam[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const detail = new Map((teams ?? []).map((team) => [team.team, team]));
  // Live league order; before a ball is kicked, fall back to the prediction.
  const rows = [...data.table].sort(
    (a, b) => (a.current_position ?? a.projected_position) - (b.current_position ?? b.projected_position),
  );
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 text-sm text-pl-text-dim">
        {data.season} season
        <InfoTooltip text={GLOSSARY.projectedTable} align="left" />
      </h3>
      <div className="overflow-x-auto rounded-xl border border-pl-border">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-pl-border bg-pl-850/70 text-left text-xs uppercase tracking-wide text-pl-text-faint">
              <th className="w-6 px-1 py-2" aria-label="Expand" />
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Team</th>
              <th className="px-3 py-2 text-right">Played</th>
              <th className="px-3 py-2 text-right">Pts</th>
              <th className="px-3 py-2 text-right">Proj. Pts</th>
              <th className="px-3 py-2 text-right">Proj. GD</th>
              <th className="px-3 py-2 text-right">
                <span className="inline-flex items-center gap-1">
                  Predicted finish
                  <InfoTooltip
                    text="Where the model expects them to finish. ▲ means they sit higher today than that, ▼ lower."
                    align="left"
                  />
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const position = row.current_position ?? row.projected_position;
              const zone = zoneFor(position);
              const team = detail.get(row.team);
              const isOpen = open === row.team && team !== undefined;
              return (
                <Fragment key={row.team}>
                <tr
                  onClick={team ? () => setOpen(isOpen ? null : row.team) : undefined}
                  aria-expanded={team ? isOpen : undefined}
                  className={`border-b border-pl-border/60 bg-pl-850/40 ${zone ? ZONE_STYLE[zone] : ""} ${team ? "cursor-pointer hover:bg-pl-900/40" : ""}`}
                >
                  <td className="px-1 py-2 text-center">
                    {team && (
                      <button type="button" aria-label={`${isOpen ? "Hide" : "Show"} ${row.team} detail`} onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : row.team); }}
                        className={`inline-block text-sm font-bold text-pl-text-faint transition-transform ${isOpen ? "rotate-90" : ""}`}>›</button>
                    )}
                  </td>
                  <td className="px-3 py-2 text-pl-text-faint">{position}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <TeamBadge team={row.team} size="sm" />
                      <span className="text-pl-text">{row.team}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right text-pl-text-dim">{row.played}</td>
                  <td className="px-3 py-2 text-right text-pl-text-dim">{row.current_points}</td>
                  <td className="px-3 py-2 text-right font-semibold text-pl-text">{row.projected_points}</td>
                  <td className="px-3 py-2 text-right text-pl-text-dim">
                    {row.projected_goal_diff > 0 ? "+" : ""}
                    {row.projected_goal_diff}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <PositionDelta predicted={row.projected_position} delta={row.position_delta} />
                  </td>
                </tr>
                {isOpen && (
                  <tr className="border-b border-pl-border bg-pl-900/30">
                    <td colSpan={8} className="p-3"><TeamDetailPanel selected={team} /></td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex gap-4 text-xs text-pl-text-faint">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-win" /> Title
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-pl-cyan" /> Europe
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-loss" /> Relegation
        </span>
      </div>
    </div>
  );
}
