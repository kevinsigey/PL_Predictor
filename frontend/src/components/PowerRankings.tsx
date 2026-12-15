import { useState, type Key } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { RankingsResponse, TeamRanking } from "../types";
import { TeamBadge } from "./TeamBadge";
import { InfoTooltip } from "./InfoTooltip";
import { teamColor, teamCrestUrl, teamInitials } from "../lib/teamColors";
import { GLOSSARY } from "../lib/glossary";

const CREST_DOT_SIZE = 22;

// Recharts dots render inside the chart's SVG tree, so TeamBadge (an HTML
// component) can't be reused directly here — this mirrors its same
// crest-or-initials fallback using raw SVG instead.
function TeamCrestDot(props: { cx?: number; cy?: number; index?: number; team: string; lastIndex: number }) {
  const { cx, cy, index, team, lastIndex } = props;
  if (cx === undefined || cy === undefined || index !== lastIndex) return <g />;
  const crestUrl = teamCrestUrl(team);
  const color = teamColor(team);
  const half = CREST_DOT_SIZE / 2;
  if (crestUrl) {
    return (
      <g>
        <circle cx={cx} cy={cy} r={half + 2} fill="var(--color-pl-900)" stroke={color} strokeWidth={1.5} />
        <image href={crestUrl} x={cx - half + 2} y={cy - half + 2} width={CREST_DOT_SIZE - 4} height={CREST_DOT_SIZE - 4} />
      </g>
    );
  }
  return (
    <g>
      <circle cx={cx} cy={cy} r={half} fill={color} stroke="var(--color-pl-900)" strokeWidth={1.5} />
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={9} fontWeight={700} fill="#fff">
        {teamInitials(team)}
      </text>
    </g>
  );
}

function badgeFor(confidence: TeamRanking["confidence"], fitted: boolean): { label: string; tooltip: string } | null {
  if (confidence === "preseason") {
    return {
      label: "preseason prior",
      tooltip:
        "This ranking is deliberately anchored to historical team strength before current-season results are allowed to influence it. It avoids treating one opening-week result as decisive.",
    };
  }
  if (confidence === "new") {
    return {
      label: "new",
      tooltip:
        "No matches played yet this season (or ever, within the model's loaded history) — this is a neutral, league-average placeholder rating, not a real fitted one. Updates to a real rating once the model is next retrained after they've played.",
    };
  }
  if (confidence === "limited") {
    return {
      label: "limited data",
      tooltip:
        "Only a few current-season matches have been played. The live ranking blends their online form with the pre-season prior, so it can move as more results arrive.",
    };
  }
  if (!fitted) {
    return {
      label: "placeholder rating",
      tooltip:
        "This team has a real match history, but not from a season the model has actually trained on (e.g. their only recent top-flight season is the one held out for validation) — so this is a neutral placeholder rather than a real fitted rating until the next retrain.",
    };
  }
  return null;
}

function MetricBar({ score, color, direction }: { score: number; color: string; direction: "left" | "right" }) {
  const position = direction === "left" ? "right-0" : "left-0";

  return (
    <div className="relative flex h-8 items-center justify-center overflow-hidden bg-pl-800">
      <div className={`absolute inset-y-0 ${position} ${color}`} style={{ width: `${score}%` }} />
      <span className="relative z-10 text-xs font-semibold tabular-nums text-white drop-shadow-sm">{Math.round(score)}</span>
    </div>
  );
}

function RankingRow({ rank, team, rating, attackScore, defenceScore, confidence, fitted }: { rank: number; team: string; rating: number; attackScore: number; defenceScore: number; confidence: TeamRanking["confidence"]; fitted: boolean }) {
  const badge = badgeFor(confidence, fitted);

  return (
    <div className="grid grid-cols-[1.25rem_1.5rem_minmax(5rem,1fr)_auto_2.25rem_minmax(4rem,1fr)_1px_minmax(4rem,1fr)] items-center gap-2 rounded-lg bg-pl-850/60 px-3 py-2">
      <span className="text-right text-xs font-semibold text-pl-text-faint">{rank}</span>
      <TeamBadge team={team} size="sm" />
      <span className="truncate text-sm text-pl-text">{team}</span>
      {badge && (
        <span className="flex items-center gap-1 rounded bg-pl-700/60 px-1.5 py-0.5 text-xs font-semibold uppercase text-pl-text-dim">
          {badge.label}
          <InfoTooltip text={badge.tooltip} align="left" />
        </span>
      )}
      <span className="col-start-5 text-center font-mono text-base font-bold tabular-nums text-pl-text">{rating}</span>
      <MetricBar score={attackScore} color="bg-win" direction="left" />
      <span className="h-8 bg-pl-text-faint/60" aria-hidden="true" />
      <MetricBar score={defenceScore} color="bg-pl-pink" direction="right" />
    </div>
  );
}

export function PowerRankings({ data }: { data: RankingsResponse }) {
  const [focusTeam, setFocusTeam] = useState<string | null>(null);
  const clampScore = (value: number) => Math.min(100, Math.max(0, value));
  const attackScore = (value: number) => clampScore(value * 50);
  const defenceScore = (value: number) => clampScore(-value * 62.5);
  // net_strength is a league z-score (0 = average); 10 points per SD keeps
  // the whole table inside 0-100 on the same "50 = average" scale as the bars.
  const ratingScore = (value: number) => Math.round(clampScore(50 + value * 10));
  const teams = Object.keys(data.ratings_history);

  const chartData: Record<string, number | string>[] = [];
  const dateSet = new Set<string>();
  for (const points of Object.values(data.ratings_history)) {
    for (const p of points) dateSet.add(p.date);
  }
  const dates = [...dateSet].sort();
  for (const date of dates) {
    const row: Record<string, number | string> = { date };
    for (const [team, points] of Object.entries(data.ratings_history)) {
      const match = points.find((p) => p.date === date);
      if (match) row[team] = Math.round(match.elo);
    }
    chartData.push(row);
  }

  // The most recent date each team actually has a rating for — that's
  // where its crest marker goes, not on every point along the line.
  const lastIndexByTeam: Record<string, number> = {};
  for (const team of teams) {
    for (let i = chartData.length - 1; i >= 0; i--) {
      if (chartData[i][team] !== undefined) {
        lastIndexByTeam[team] = i;
        break;
      }
    }
  }

  // Group the date axis by gameweek visually (shaded bands), without
  // changing the axis itself away from real calendar dates.
  const datesByGameweek = new Map<number, string[]>();
  for (const points of Object.values(data.ratings_history)) {
    for (const point of points) {
      if (point.gameweek == null) continue;
      const existing = datesByGameweek.get(point.gameweek);
      if (existing) existing.push(point.date);
      else datesByGameweek.set(point.gameweek, [point.date]);
    }
  }
  const gameweekBands = [...datesByGameweek.entries()]
    .map(([gameweek, gwDates]) => {
      const sorted = [...gwDates].sort();
      return { gameweek, start: sorted[0], end: sorted[sorted.length - 1] };
    })
    .sort((a, b) => a.gameweek - b.gameweek);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="mb-1 flex items-center gap-1.5 text-sm text-pl-text-dim">
          By attack and defence strength
          <InfoTooltip text={GLOSSARY.powerRankings} align="left" />
        </h3>
        <p className="mb-2 text-xs text-pl-text-faint">
          All scores 0–100, 50 = league average, higher is better. <b className="text-pl-text-dim">Rating</b> sets the order and
          blends last season with this one; <b className="text-pl-text-dim">Attack</b> and <b className="text-pl-text-dim">Defence</b> are this season only,
          so a team can sit below one with smaller bars.
        </p>
        <div className="mb-2 grid grid-cols-[1.25rem_1.5rem_minmax(5rem,1fr)_auto_2.25rem_minmax(4rem,1fr)_1px_minmax(4rem,1fr)] gap-2 px-3 text-xs font-semibold uppercase tracking-wide text-pl-text-faint">
          <span className="col-start-5 text-center text-pl-text">Rating</span>
          <span className="col-start-6 flex items-center justify-center gap-1 text-center">
            Attack
            <InfoTooltip text="Fixed 0–100 conversion of the model's attacking-strength value. 50 is typical league-level attack; higher means stronger." />
          </span>
          <span className="col-start-8 flex items-center justify-center gap-1 text-center">
            Defence
            <InfoTooltip text="Fixed 0–100 conversion of the model's defensive-strength value. 50 is typical league-level defence; higher means stronger." />
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          {data.rankings.map((r, i) => (
            <RankingRow
              key={r.team}
              rank={i + 1}
              team={r.team}
              rating={ratingScore(r.net_strength)}
              attackScore={attackScore(r.attack)}
              defenceScore={defenceScore(r.defence)}
              confidence={r.confidence}
              fitted={r.fitted}
            />
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-pl-text-dim">
          Elo rating this season
          <InfoTooltip text={GLOSSARY.ratingsTrend} align="left" />
          <span className="font-normal text-pl-text-faint">· tap a team to pick out its line{focusTeam && <> · <button type="button" className="underline" onClick={() => setFocusTeam(null)}>show all</button></>}</span>
        </h3>
        {teams.length === 0 ? (
          <p className="text-xs text-pl-text-faint">
            No matches played yet this season — the trend will fill in once the season kicks off.
          </p>
        ) : (
          <div className="clip-corner-lg h-[28rem] rounded-xl border border-pl-border bg-pl-850/70 p-2 sm:h-[38rem] sm:p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 30, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--color-pl-border)" strokeDasharray="3 3" />
                {gameweekBands.map(
                  (band, i) =>
                    band.start !== band.end && (
                      <ReferenceArea
                        key={band.gameweek}
                        x1={band.start}
                        x2={band.end}
                        fill={i % 2 === 0 ? "var(--color-pl-text-faint)" : "transparent"}
                        fillOpacity={i % 2 === 0 ? 0.1 : 0}
                        stroke="var(--color-pl-border)"
                        strokeOpacity={0.6}
                        ifOverflow="visible"
                        label={{ value: `GW${band.gameweek}`, position: "insideTop", fill: "var(--color-pl-text-faint)", fontSize: 9 }}
                      />
                    ),
                )}
                <XAxis dataKey="date" tick={{ fill: "var(--color-pl-text-faint)", fontSize: 10 }} />
                <YAxis domain={["auto", "auto"]} tick={{ fill: "var(--color-pl-text-faint)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: "var(--color-pl-900)", border: "1px solid var(--color-pl-border)", borderRadius: 8 }}
                  labelStyle={{ color: "var(--color-pl-text-faint)" }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 10, cursor: "pointer" }}
                  onClick={(entry) => setFocusTeam((current) => (current === entry.value ? null : String(entry.value)))}
                />
                {teams.map((team) => (
                  <Line
                    key={team}
                    type="monotone"
                    dataKey={team}
                    stroke={teamColor(team)}
                    strokeWidth={focusTeam === team ? 3.5 : 1.5}
                    strokeOpacity={focusTeam && focusTeam !== team ? 0.12 : 1}
                    onClick={() => setFocusTeam((current) => (current === team ? null : team))}
                    connectNulls
                    dot={(dotProps: { key?: Key | null; cx?: number; cy?: number; index?: number }) => (
                      <TeamCrestDot key={dotProps.key ?? `${team}-${dotProps.index}`} {...dotProps} team={team} lastIndex={lastIndexByTeam[team] ?? -1} />
                    )}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
