# Agent Roam

An experiment in multi-graph Roam-style outlining where agents traverse `[[wikilinks]]`, `((block-refs))`, and backlinks across mounted graphs and provision worktrees for linked repositories.

## Highlights

- **Multi-graph outliner** — daily notes, nested blocks, block zooming, inline `[[wikilinks]]`, `((block-refs))`, `#tags`, and linked references.
- **Graph ↔ repo bindings** — mount/unmount graphs, link Git repositories (`rw` / `ro`), and inspect the active repo scope.
- **Live graph agents** — dispatch concurrent agents from any block, watch hop-by-hop traversal on the SVG graph map, and synthesize findings back into the outline.

## Development

```bash
pnpm install
pnpm dev
```

| Script | Description |
| --- | --- |
| `pnpm dev` | Start Vite dev server |
| `pnpm test` | Run Vitest suite |
| `pnpm typecheck` | Run `tsc --noEmit` |
| `pnpm build` | Production bundle |

## Structure

```text
src/roam/         # types, BFS graph traversal, seed data, Solid 2.0 store
src/components/   # layout, header, Roam outliner, SVG graph canvas
```
