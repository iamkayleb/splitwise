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

  describe("Add a person", () => {
    it("adds the trimmed name last, stays on settings, then clears the field and keeps focus in it", () => {
      const onSave = vi.fn<(updated: Group, options?: { stayOnSettings?: boolean }) => void>();
      render(<GroupSettings group={group} onSave={onSave} />);

      const input = screen.getByLabelText("Add a person") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "  Chi  " } });
      fireEvent.click(screen.getByRole("button", { name: "Add person" }));

      expect(onSave).toHaveBeenCalledTimes(1);
      const [saved, options] = onSave.mock.calls[0]!;
      expect(options).toEqual({ stayOnSettings: true });
      expect(saved.people.map((person) => person.name)).toEqual(["Ada", "Bayo", "Chi"]);
      expect(saved.people.slice(0, 2)).toEqual(group.people);
      expect(["p1", "p2"]).not.toContain(saved.people[2]!.id);
      expect(saved.expenses).toEqual(group.expenses);

      expect(input.value).toBe("");
      expect(document.activeElement).toBe(input);
    });

    it("refuses a duplicate name, keeps what was typed and focus in the field, and does not save", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={group} onSave={onSave} />);

      const input = screen.getByLabelText("Add a person") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "bayo" } });
      fireEvent.submit(screen.getByRole("form", { name: "New person" }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe(
        '"Bayo" is already in this group. Give each person a different name.',
      );
      expect(input.value).toBe("bayo");
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(input);
    });

    it("refuses a blank name and does not save", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={group} onSave={onSave} />);

      fireEvent.change(screen.getByLabelText("Add a person"), { target: { value: "   " } });
      fireEvent.submit(screen.getByRole("form", { name: "New person" }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe("Give this person a name.");
    });

    it("keeps the typed name when the browser refuses to store it", () => {
      render(
        <GroupSettings
          group={group}
          onSave={() => {
            throw new Error("QuotaExceededError");
          }}
        />,
      );

      fireEvent.change(screen.getByLabelText("Add a person"), { target: { value: "Chi" } });
      fireEvent.submit(screen.getByRole("form", { name: "New person" }));

      expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
      expect((screen.getByLabelText("Add a person") as HTMLInputElement).value).toBe("Chi");
    });
  });

  describe("Remove a person", () => {
    const withDinner: Group = {
      ...group,
      people: [
        { id: "p1", name: "Ada" },
        { id: "p2", name: "Bayo" },
        { id: "p3", name: "Chi" },
      ],
      expenses: [
        {
          id: "e1",
          description: "Dinner",
          amountMinor: 900000,
          paidBy: "p1",
          splitBetween: ["p1", "p2"],
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    };

    function row(name: string) {
      const item = within(screen.getByTestId("people-list"))
        .getAllByRole("listitem")
        .find((li) => li.textContent?.startsWith(name));
      if (!item) throw new Error(`No row for ${name}`);
      return item;
    }

    it("shows why someone in an expense can't be removed, instead of a Remove button", () => {
      render(<GroupSettings group={withDinner} onSave={vi.fn()} />);

      for (const name of ["Ada", "Bayo"]) {
        expect(row(name).textContent).toContain(
          `${name} is in an expense, so they can't be removed.`,
        );
        expect(within(row(name)).queryByRole("button", { name: /Remove/ })).toBeNull();
      }
      expect(within(row("Chi")).getByRole("button", { name: "Remove Chi" })).toBeTruthy();
    });

    it("asks on the row first, then removes the person and stays on settings", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={withDinner} onSave={onSave} />);

      fireEvent.click(screen.getByRole("button", { name: "Remove Chi" }));
      const question = screen.getByRole("group", { name: "Remove Chi from Lagos trip?" });
      expect(onSave).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(within(question).getByRole("button", { name: "Cancel" }));

      fireEvent.click(within(question).getByRole("button", { name: "Remove" }));

      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledWith(
        { ...withDinner, people: withDinner.people.slice(0, 2) },
        { stayOnSettings: true },
      );
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "People" }));
    });

    it("Cancel keeps the person and returns focus to their Remove button", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={withDinner} onSave={onSave} />);

      fireEvent.click(screen.getByRole("button", { name: "Remove Chi" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: "Remove Chi from Lagos trip?" })).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove Chi" }));
    });

    it("refuses at once, without asking, to leave fewer than 2 people", () => {
      const onSave = vi.fn();
      render(<GroupSettings group={group} onSave={onSave} />);

      fireEvent.click(screen.getByRole("button", { name: "Remove Bayo" }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: /Remove Bayo/ })).toBeNull();
      expect(within(row("Bayo")).getByRole("alert").textContent).toBe(
        "A group needs at least 2 people.",
      );
    });

    it("keeps the question open when the browser refuses to store the change", () => {
      render(
        <GroupSettings
          group={withDinner}
          onSave={() => {
            throw new Error("QuotaExceededError");
          }}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Remove Chi" }));
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));

      expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
      expect(screen.getByRole("group", { name: "Remove Chi from Lagos trip?" })).toBeTruthy();
    });
  });
});
