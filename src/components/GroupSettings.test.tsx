// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

  describe("People", () => {
    it("lists each person with a Rename button", () => {
      render(<GroupSettings group={group} onSave={vi.fn()} />);
      const list = screen.getByTestId("people-list");
      expect(list.textContent).toContain("Ada");
      expect(list.textContent).toContain("Bayo");
      expect(screen.getByRole("button", { name: "Rename Ada" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Rename Bayo" })).toBeTruthy();
    });

    it("turns the row into a focused text field, then saves the trimmed name and stays", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={group} onSave={onSave} />);

      fireEvent.click(screen.getByRole("button", { name: "Rename Ada" }));
      const input = screen.getByLabelText("New name for Ada") as HTMLInputElement;
      expect(input.value).toBe("Ada");
      expect(document.activeElement).toBe(input);

      fireEvent.change(input, { target: { value: "  Adaeze  " } });
      const form = screen.getByRole("form", { name: "Rename Ada" });
      fireEvent.click(within(form).getByRole("button", { name: "Save" }));

      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledWith(
        {
          ...group,
          people: [
            { id: "p1", name: "Adaeze" },
            { id: "p2", name: "Bayo" },
          ],
        },
        { stayOnSettings: true },
      );
      expect(screen.queryByLabelText("New name for Ada")).toBeNull();
    });

    it("refuses a duplicate name, keeps the field open, and does not save", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={group} onSave={onSave} />);

      fireEvent.click(screen.getByRole("button", { name: "Rename Bayo" }));
      const input = screen.getByLabelText("New name for Bayo");
      fireEvent.change(input, { target: { value: "ada" } });
      fireEvent.submit(screen.getByRole("form", { name: "Rename Bayo" }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe(
        '"Ada" is already in this group. Give each person a different name.',
      );
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(input);
    });

    it("Cancel puts the name back and returns focus to its Rename button", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={group} onSave={onSave} />);

      fireEvent.click(screen.getByRole("button", { name: "Rename Ada" }));
      fireEvent.change(screen.getByLabelText("New name for Ada"), { target: { value: "Zed" } });
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("New name for Ada")).toBeNull();
      expect(screen.getByTestId("people-list").textContent).toContain("Ada");
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Rename Ada" }));
    });

    it("keeps the field open when the browser refuses to store the name", () => {
      render(
        <GroupSettings
          group={group}
          onSave={() => {
            throw new Error("QuotaExceededError");
          }}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Rename Ada" }));
      fireEvent.change(screen.getByLabelText("New name for Ada"), {
        target: { value: "Adaeze" },
      });
      fireEvent.submit(screen.getByRole("form", { name: "Rename Ada" }));

      expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
      expect((screen.getByLabelText("New name for Ada") as HTMLInputElement).value).toBe("Adaeze");
    });
  });
});
