import {
  browserHistory,
  createRouter,
  type RouterHistory,
} from "@solidjs/router";
import { AppLayout } from "./components/AppLayout.tsx";
import { RoamView } from "./components/roam/RoamView.tsx";

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    history: history ?? browserHistory(),
    routes: [
      {
        path: "/",
        component: AppLayout,
        children: [
          { path: "/", component: RoamView },
          { path: "*404", component: RoamView },
        ],
      },
    ],
  });
}

export const AppRouter = createAppRouter();
