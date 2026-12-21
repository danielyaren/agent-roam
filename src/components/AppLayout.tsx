import type { RouteSectionProps } from "@solidjs/router";
import { createEffect, onSettled } from "solid-js";
import { useRoam } from "../roam/state.tsx";
import { Header } from "./Header.tsx";

export function AppLayout(props: RouteSectionProps) {
  const roam = useRoam();

  createEffect(
    () => roam.theme(),
    (theme) => {
      document.body.classList.toggle("light", theme === "light");
    },
  );

  onSettled(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && roam.zoomedBlockUid() !== null) {
        e.preventDefault();
        roam.zoomBlock(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div
      class={[
        "app-root",
        roam.theme() === "dark" ? "theme-dark" : "theme-light",
      ]}
    >
      <div class="grid-overlay" />
      <Header />
      {props.children}
    </div>
  );
}
