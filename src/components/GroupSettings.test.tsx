// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Group } from "../lib/groups";
import { GroupSettings } from "./GroupSettings";

afterEach(cleanup);

const group: Group = {
  id: "g1",
  name: "Lagos trip",
  currency: "NGN",
  people: [
    { id: "p1", name: "Ada" },
    { id: "p2", name: "Bayo" },
  ],
  expenses: [],
};

describe("GroupSettings", () => {
  it("shows Group not found with a link home when group is missing", () => {
    render(<GroupSettings group={undefined} onSave={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Group not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "All groups" }).getAttribute("href")).toBe("#/");
  });

  it("pre-fills the group name and links back to the group", () => {
    render(<GroupSettings group={group} onSave={vi.fn()} />);
    expect((screen.getByLabelText("Group name") as HTMLInputElement).value).toBe("Lagos trip");
    expect(screen.getByRole("link", { name: "Back to group" }).getAttribute("href")).toBe(
      "#/groups/g1",
    );
  });

  it("saves the trimmed group name when valid", () => {
    const onSave = vi.fn<(updated: Group) => void>();
    render(<GroupSettings group={group} onSave={onSave} />);

    fireEvent.change(screen.getByLabelText("Group name"), {
      target: { value: "  Lagos trip 2027  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ ...group, name: "Lagos trip 2027" });
  });

  it("refuses a blank name, focuses the input, and does not save", () => {
    const onSave = vi.fn();
    render(<GroupSettings group={group} onSave={onSave} />);

    fireEvent.change(screen.getByLabelText("Group name"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Give the group a name.");
    const input = screen.getByLabelText("Group name");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(input);
  });

  it("tells the person when the browser refuses to store the changes", () => {
    render(
      <GroupSettings
        group={group}
        onSave={() => {
          throw new Error("QuotaExceededError");
        }}
      />,
    );

    fireEvent.change(screen.getByLabelText("Group name"), { target: { value: "Flat" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
  });
});
