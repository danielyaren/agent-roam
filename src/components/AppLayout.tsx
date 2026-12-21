import { useLocation, useNavigate, type RouteSectionProps } from "@solidjs/router";
import { createEffect, onSettled, Show } from "solid-js";
import { RoamProvider } from "../roam/state.tsx";
import { useSlipbox } from "../state/slipbox.tsx";
import { GotoModal } from "./GotoModal.tsx";
import { Header } from "./Header.tsx";

function isTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function AppLayout(props: RouteSectionProps) {
  const slipbox = useSlipbox();
  const location = useLocation();
  const navigate = useNavigate();

  createEffect(
    () => slipbox.theme(),
    (theme) => {
      document.body.classList.toggle("light", theme === "light");
    },
  );

  onSettled(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Cmd/Ctrl+K quick-jump palette
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (slipbox.gotoQuery() !== null) slipbox.closeGoto();
        else slipbox.openGoto();
        return;
      }

      if (e.key === "g" && slipbox.gotoQuery() === null && !isTextInput(e.target)) {
        e.preventDefault();
        slipbox.openGoto();
        return;
      }

      // Keyboard navigation when not typing in an input
      if (!isTextInput(e.target) && slipbox.gotoQuery() === null && location.pathname === "/") {
        if (e.key === "ArrowDown" || e.key === "j") {
          const entries = slipbox.outlineEntries();
          if (entries.length > 0) {
            e.preventDefault();
            const cur = slipbox.selectedUuid();
            const idx = cur ? entries.findIndex((x) => x.uuid === cur) : -1;
            const next = entries[Math.min(entries.length - 1, idx + 1)];
            if (next) slipbox.selectNode(next.uuid);
          }
          return;
        }
        if (e.key === "ArrowUp" || e.key === "k") {
          const entries = slipbox.outlineEntries();
          if (entries.length > 0) {
            e.preventDefault();
            const cur = slipbox.selectedUuid();
            const idx = cur ? entries.findIndex((x) => x.uuid === cur) : entries.length;
            const prev = entries[Math.max(0, idx - 1)];
            if (prev) slipbox.selectNode(prev.uuid);
          }
          return;
        }
        if (e.key === "]") {
          const sel = slipbox.selectedUuid();
          if (sel) {
            e.preventDefault();
            slipbox.hoistNode(sel);
          }
          return;
        }
        if (e.key === "[") {
          if (slipbox.hoistedUuid() !== null) {
            e.preventDefault();
            slipbox.hoistNode(null);
          }
          return;
        }
      }

      if (e.key === "Escape") {
        if (slipbox.gotoQuery() !== null) {
          e.preventDefault();
          slipbox.closeGoto();
        } else if (slipbox.editingTextFor() !== null) {
          e.preventDefault();
          slipbox.stopEditText();
        } else if (slipbox.hoistedUuid() !== null) {
          e.preventDefault();
          slipbox.hoistNode(null);
        } else if (location.pathname === "/account") {
          e.preventDefault();
          navigate("/");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <RoamProvider>
      <div
        class={[
          "app-root",
          slipbox.theme() === "dark" ? "theme-dark" : "theme-light",
        ]}
      >
        <div class="grid-overlay" />
        <Header />
        {props.children}
        <Show when={slipbox.gotoQuery() !== null}>
          <GotoModal />
        </Show>
      </div>
    </RoamProvider>
  );
}
