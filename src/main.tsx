import { render } from "@solidjs/web";
import { RoamProvider } from "./roam/state.tsx";
import { AppRouter } from "./router.tsx";
import "./styles.css";

const root = document.getElementById("app");
if (root) {
  render(
    () => (
      <RoamProvider>
        <AppRouter />
      </RoamProvider>
    ),
    root,
  );
}
