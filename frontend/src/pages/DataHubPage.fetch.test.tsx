import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { DataHubPage } from "./DataHubPage";

const calls: string[] = [];
vi.mock("../api/client", () => ({
  api: new Proxy({}, {
    get: (_t, name: string) => () => { calls.push(name); return new Promise(() => {}); },
  }),
}));

describe("DataHubPage", () => {
  it("fetches only the panels its tab shows", () => {
    render(<DataHubPage initialTab="Table" />);
    expect(calls).toEqual(["projectedTable", "teamHub"]);
  });
});
