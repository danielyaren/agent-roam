import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import { agentRoamApiPlugin } from "./server/apiPlugin.ts";

export default defineConfig({
  plugins: [solid(), agentRoamApiPlugin()],
});
