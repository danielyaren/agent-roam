export interface FormatToolbarProps {
  onFormat: (left: string, right: string) => void;
}

export function FormatToolbar(props: FormatToolbarProps) {
  // Keep textarea focused and its selection intact until onClick reads selectionStart/End.
  const keepSelection = (e: MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div class="format-toolbar">
      <button
        type="button"
        class="format-btn format-bold"
        title="Bold"
        onMouseDown={keepSelection}
        onClick={() => props.onFormat("**", "**")}
      >
        B
      </button>
      <button
        type="button"
        class="format-btn format-italic"
        title="Italic"
        onMouseDown={keepSelection}
        onClick={() => props.onFormat("*", "*")}
      >
        I
      </button>
      <button
        type="button"
        class="format-btn format-underline"
        title="Underline"
        onMouseDown={keepSelection}
        onClick={() => props.onFormat("__", "__")}
      >
        U
      </button>
    </div>
  );
}
