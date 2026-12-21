import { createMemo, For, Match, Show, Switch } from "solid-js";
import { tokenize, type Token } from "../domain/markdown.ts";
import { useSlipbox } from "../state/slipbox.tsx";

export interface NoteTextProps {
  text: string;
  onFollow: (target: string) => void;
}

function RefToken(props: { text: string; onFollow: (target: string) => void }) {
  const slipbox = useSlipbox();
  const exists = createMemo(() => slipbox.hasNodeById(props.text));

  return (
    <Show
      when={exists()}
      fallback={
        <span class="note-ref is-broken" title="no node at this address">
          {props.text}
        </span>
      }
    >
      <button
        type="button"
        class="note-ref"
        title={`Go to ${props.text}`}
        onClick={(e) => {
          e.stopPropagation();
          props.onFollow(props.text);
        }}
      >
        {props.text}
      </button>
    </Show>
  );
}

function TokenView(props: {
  token: Token;
  onFollow: (target: string) => void;
}) {
  return (
    <Switch>
      <Match when={props.token.kind === "bold"}>
        <strong>{(props.token as Extract<Token, { kind: "bold" }>).text}</strong>
      </Match>
      <Match when={props.token.kind === "italic"}>
        <em>{(props.token as Extract<Token, { kind: "italic" }>).text}</em>
      </Match>
      <Match when={props.token.kind === "underline"}>
        <u>{(props.token as Extract<Token, { kind: "underline" }>).text}</u>
      </Match>
      <Match when={props.token.kind === "code"}>
        <code>{(props.token as Extract<Token, { kind: "code" }>).text}</code>
      </Match>
      <Match when={props.token.kind === "break"}>
        <br />
      </Match>
      <Match when={props.token.kind === "plain"}>
        {(props.token as Extract<Token, { kind: "plain" }>).text}
      </Match>
      <Match when={props.token.kind === "ref"}>
        <RefToken
          text={(props.token as Extract<Token, { kind: "ref" }>).text}
          onFollow={props.onFollow}
        />
      </Match>
    </Switch>
  );
}

export function NoteText(props: NoteTextProps) {
  const tokens = createMemo(() => tokenize(props.text));

  return (
    <For each={tokens()} keyed={false}>
      {(token) => <TokenView token={token()} onFollow={props.onFollow} />}
    </For>
  );
}
