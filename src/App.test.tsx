// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { App } from "./App";

afterEach(cleanup);

describe("App", () => {
  it("states what the product does", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeTruthy();
  });

  it("shows the empty state when there are no groups", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: /no groups yet/i })).toBeTruthy();
  });
});
