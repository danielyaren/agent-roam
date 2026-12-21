import {
  browserHistory,
  createRouter,
  type RouterHistory,
} from "@solidjs/router";
import { AccountPage } from "./components/AccountPage.tsx";
import { AppLayout } from "./components/AppLayout.tsx";
import { NotesView } from "./components/NotesView.tsx";
import { RoamView } from "./components/roam/RoamView.tsx";

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    history: history ?? browserHistory(),
    routes: [
      {
        path: "/",
        component: AppLayout,
        children: [
          { path: "/", component: NotesView },
          { path: "/roam", component: RoamView },
          { path: "/account", component: AccountPage },
          { path: "*404", component: NotesView },
        ],
      },
    ],
  });
}

export const AppRouter = createAppRouter();
