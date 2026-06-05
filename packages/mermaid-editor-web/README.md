# @mermaid-js/mermaid-editor-web

**Bun + React + TypeScript** editor with:

- **Canvas** ([@xyflow/react](https://reactflow.dev/)): drag nodes, connect edges (handles), delete with Backspace/Delete. The graph is the source of truth for structure.
- **Mermaid source** (left): auto-generated `flowchart TD` text from the canvas. Read-only by default.
- **Mermaid preview** (bottom): same `mermaid.run` preview as before, driven by the generated text (or your draft while editing text).
- **Toolbar**: Add node, Reset, Copy Mermaid, Download `.mmd`, and **Edit Mermaid text** / **Apply** / **Cancel** for a minimal text round-trip.

## Text edit mode (limited parser)

**Apply** accepts only:

- Optional header line `flowchart TD`
- Rect nodes: `id[label]` or `id["quoted label"]`
- Diamond nodes: `id{text}` or `id{"quoted"}`
- Edges: `a --> b` and `a -->|label| b`

Unknown lines are rejected with an error. Parsed nodes get positions merged from the current canvas when ids match.

## Prerequisites

[Bun](https://bun.sh) only — Node.js is not required.

## Install

```bash
bun install
```

## Develop

```bash
bun run dev
```

The dev server runs on port **5174**.

## Production build

```bash
bun run build
bun run preview
```

## Notes

- The bundled **Mermaid** graph is still **re-laid out by Mermaid** in the preview; canvas positions are **not** written into the Mermaid string (only node ids, labels, shapes, and edges are).
- Full Mermaid syntax (subgraphs, `classDef`, etc.) is **not** supported by the visual editor or the minimal parser.
