// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Group } from "../lib/groups";
import { NewGroup } from "./NewGroup";

afterEach(cleanup);

function fill(name: string, people: string[]) {
  fireEvent.change(screen.getByLabelText("Group name"), { target: { value: name } });
  people.forEach((person, i) => {
    fireEvent.change(screen.getByLabelText(`Person ${i + 1}`), { target: { value: person } });
  });
}

const save = () => fireEvent.click(screen.getByRole("button", { name: "Save group" }));

describe("NewGroup", () => {
  it("hands over the group with the currency picked and the people named", () => {
    const onCreate = vi.fn<(group: Group) => void>();
    render(<NewGroup onCreate={onCreate} />);
    fill("Paris", ["Ada", "Bayo"]);
    fireEvent.click(screen.getByRole("radio", { name: /EUR/ }));
    save();

    expect(onCreate).toHaveBeenCalledTimes(1);
    const group = onCreate.mock.calls[0]?.[0];
    expect(group?.name).toBe("Paris");
    expect(group?.currency).toBe("EUR");
    expect(group?.people.map((p) => p.name)).toEqual(["Ada", "Bayo"]);
    expect(new Set([group?.id, ...(group?.people.map((p) => p.id) ?? [])]).size).toBe(3);
  });

  it("adds a row for another person and focuses it", () => {
    render(<NewGroup onCreate={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add another person" }));
    const fourth = screen.getByLabelText("Person 4");
    expect(document.activeElement).toBe(fourth);
  });

  it("says what to fix and does not save when the draft is invalid", () => {
    const onCreate = vi.fn();
    render(<NewGroup onCreate={onCreate} />);
    fill("  ", ["Ada", "ADA "]);
    save();

    expect(onCreate).not.toHaveBeenCalled();
    const alerts = screen.getAllByRole("alert").map((a) => a.textContent);
    expect(alerts).toEqual([
      "Give the group a name.",
      '"Ada" is named twice. Give each person a different name.',
    ]);
    expect(screen.getByLabelText("Group name").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(screen.getByLabelText("Group name"));
  });

  it("tells the person when the browser refuses to store the group", () => {
    render(
      <NewGroup
        onCreate={() => {
          throw new Error("QuotaExceededError");
        }}
      />,
    );
    fill("Flat", ["Dee", "Eze"]);
    save();
    expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
  });
});
