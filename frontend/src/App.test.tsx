import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";

vi.mock("./api/client", () => {
  const pending = () => new Promise(() => {});
  return { api: new Proxy({}, { get: () => pending }) };
});

afterEach(() => vi.restoreAllMocks());

describe("App family frame", () => {
  it("carries the family wordmark, the PL accent and a switcher to every sport", () => {
    const { container } = render(<App />);
    expect(screen.getByRole("heading", { name: "PL Predictor" })).toBeInTheDocument();
    expect(container.querySelector("[data-sport='pl']")).not.toBeNull();
    const sports = screen.getByRole("navigation", { name: "Sports" });
    expect(within(sports).getByRole("link", { name: "Premier League" })).toHaveAttribute("aria-current", "page");
    expect(within(sports).getByRole("link", { name: "F1" }).getAttribute("href")).toMatch(/^https:\/\/f1\./);
    expect(within(sports).getByRole("link", { name: "Paper Trading" })).toBeInTheDocument();
  });

  it("switches pages with the page tabs, mounting each page on first visit", () => {
    render(<App />);
    const pages = screen.getByRole("tablist", { name: "Pages" });
    const labels = within(pages).getAllByRole("tab").map((b) => b.textContent);
    expect(labels.slice(0, 5)).toEqual(["Fixtures", "Table", "Players", "Rankings", "Track record"]);
    expect(within(pages).getByRole("tab", { name: "Fixtures" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByTestId("page-table")).not.toBeInTheDocument();
    fireEvent.click(within(pages).getByRole("tab", { name: "Table" }));
    expect(within(pages).getByRole("tab", { name: "Table" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("page-table")).toBeVisible();
    expect(screen.getByTestId("page-fixtures")).not.toBeVisible();
  });

  it("mounts a tab reached by the URL hash alone (back/forward, links)", () => {
    window.location.hash = "";
    render(<App />);
    expect(screen.queryByTestId("page-table")).not.toBeInTheDocument();
    act(() => {
      window.location.hash = "#projected-table";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    // An old Projected table link lands on the merged Table tab.
    expect(screen.getByTestId("page-table")).toBeVisible();
    window.location.hash = "";
  });
});
