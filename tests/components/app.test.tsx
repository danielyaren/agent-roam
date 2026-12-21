import { captureArtifact, expectNoDiagnostics } from "@solidjs/diagnostics";
import { memoryHistory } from "@solidjs/router";
import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { beforeEach, describe, expect, it } from "vitest";
import { MockAgentRuntimeAdapter } from "../../src/domain/agentRuntime.ts";
import { MemoryStorageAdapter } from "../../src/domain/storage.ts";
import { createAppRouter } from "../../src/router.tsx";
import { SlipboxProvider } from "../../src/state/slipbox.tsx";

function renderApp(initialPath = "/") {
  const history = memoryHistory(initialPath);
  const Router = createAppRouter(history);
  return {
    history,
    ...render(() => (
      <SlipboxProvider
        initialWorkspace="engineering"
        storage={new MemoryStorageAdapter()}
        runtime={new MockAgentRuntimeAdapter(20)}
      >
        <Router />
      </SlipboxProvider>
    )),
  };
}

describe("Luhmann Agent Outliner app integration", () => {
  beforeEach(() => {
    document.body.className = "";
  });

  it("supports Context Compiler toggles, draft accept/discard, Structure Note transclusion, and zero Solid 2.0 diagnostics", async () => {
    const { artifact } = await captureArtifact(() => {
      const { container } = renderApp("/");
      flush();

      // Context Compiler Inspector is active for default selected node 4a2
      const budgetEl = screen.getByTestId("token-budget-value");
      const initialBudget = budgetEl.textContent!;
      expect(initialBudget).toMatch(/tokens/);

      // Toggling a context item checkbox immediately updates token budget
      const refCheckbox = container.querySelector(
        '[data-ctx-item="ref:n-2c1"] input[type="checkbox"]',
      ) as HTMLInputElement;
      expect(refCheckbox).not.toBeNull();
      expect(refCheckbox.checked).toBe(true);
      fireEvent.click(refCheckbox);
      flush();
      expect(screen.getByTestId("token-budget-value").textContent).not.toBe(
        initialBudget,
      );

      // Accept first provisional draft under 4a3 -> mints 4a3a
      const draftRow = document.getElementById("note-n-draft-1")!;
      expect(draftRow).not.toBeNull();
      fireEvent.click(within(draftRow).getByText("Accept"));
      flush();
      expect(document.getElementById("note-4a3a")).not.toBeNull();

      // Discard second provisional draft -> removed cleanly
      const draftRow2 = document.getElementById("note-n-draft-2")!;
      fireEvent.click(within(draftRow2).getByText("Discard"));
      flush();
      expect(document.getElementById("note-n-draft-2")).toBeNull();

      // Expand Structure Note S-24 -> edit transcluded 9b2 title -> reflects live on canonical 9b2 row
      const rowS24 = document.getElementById("row-S-24")!;
      fireEvent.click(rowS24);
      flush();

      const board = container.querySelector(
        '[data-structure-board="n-s24"]',
      ) as HTMLElement;
      expect(board).not.toBeNull();
      const titleInput9b2 = within(board).getByLabelText(
        "Title for 9b2",
      ) as HTMLInputElement;
      fireEvent.input(titleInput9b2, {
        target: { value: "Safari SameSite cookie fix (live)" },
      });
      flush();

      const canonical9b2 = document.getElementById("row-9b2")!;
      expect(canonical9b2.textContent).toContain(
        "Safari SameSite cookie fix (live)",
      );
      expect(canonical9b2.textContent).toContain("9b2");

      // Theme toggle & collapse all
      fireEvent.click(screen.getByTitle("Switch to light mode"));
      flush();
      expect(container.querySelector(".app-root")).toHaveClass("theme-light");
      expect(document.body.classList.contains("light")).toBe(true);

      fireEvent.click(screen.getByTitle("Collapse all"));
      flush();
      expect(document.querySelector(".note-expanded")).toBeNull();
    });

    expectNoDiagnostics(artifact);
  });

  it("supports 'g' quick-jump modal and routing between / and /account", async () => {
    const { artifact } = await captureArtifact(() => {
      const { history } = renderApp("/");
      flush();

      fireEvent.keyDown(window, { key: "g" });
      flush();
      const gotoInput = document.getElementById("goto-input") as HTMLInputElement;
      expect(gotoInput).not.toBeNull();

      fireEvent.input(gotoInput, { target: { value: "2c1" } });
      flush();
      fireEvent.keyDown(gotoInput, { key: "Enter" });
      flush();
      expect(document.getElementById("goto-input")).toBeNull();
      expect(document.querySelector("#note-2c1 .note-expanded")).not.toBeNull();

      fireEvent.click(screen.getByTitle("Account & workspace stats"));
      flush();
      expect(history.get()).toBe("/account");
      expect(screen.getByText("Daniel Yaren")).toBeInTheDocument();

      fireEvent.keyDown(window, { key: "Escape" });
      flush();
      expect(history.get()).toBe("/");
      expect(screen.getByText("Jump in:")).toBeInTheDocument();
    });

    expectNoDiagnostics(artifact);
  });
});
