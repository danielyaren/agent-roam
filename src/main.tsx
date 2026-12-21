import { render } from "@solidjs/web";
import { AppRouter } from "./router.tsx";
import { SlipboxProvider } from "./state/slipbox.tsx";
import "./styles.css";

const root = document.getElementById("app");
if (root) {
  render(
    () => (
      <SlipboxProvider>
        <AppRouter />
      </SlipboxProvider>
    ),
    root,
  );
}
