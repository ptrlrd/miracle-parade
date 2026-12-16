---
version: 1
slug: "app"
primary_target: "app"
related_targets: []
---

# Surface brief: the whole site (app/)

## Scope and mode

Every route under app/[locale]. Operate for directories, search and tools; Read for entity articles; the home page is the one surface where personality leads.

## Audience, job, constraints

- A player with the game open, one-handed on a phone, wants one fact: where and when, what they love, what it needs.
- A player planning on desktop wants to scan and compare many entries.
- The answer comes first on every entity page. Unknown values are shown as unknown. Unverified entries never appear.
- Game art is served from the CDN, never committed. Placeholder art is original, drawn, and replaceable without changing the frame around it.
- Sign-in, editing and page history are planned, not built. Nothing may look pressable that does nothing.

## Direction (owner decisions, 2026-12-15)

This replaces the earlier pinned contract (brown bar, yellow action, "must not flag" list). A critique scored the site 26/40 and found the frame around the game's art read as a generic template. The owner decided to fix every finding toward the direction below. Critique and polish refine within it.

THESIS: A game-themed community wiki, Nookipedia-style with a modern hand. Rounded, friendly and cozy, clearly a fan wiki for a cozy game. Distinction comes from the art, the drawn iconography and the composition, not from template parts.

WORLD:
- Ground: the starry night sky stays (a pale day sky in the light theme). Sky decoration is sparse and varied: no repeating star stripes, no doodle clusters, nothing over the footer.
- Paper: content sits on dotted-paper sheets with big radii (30px), a pale border and a solid offset drop edge; panels and tiles group content inside a sheet. The palette warms up: warm cream paper sheets and warm oat panels replace the cool blue-white and blue-gray. The slate menu bar and the green action buttons stay.
- Type: Baloo 2 for headings, navigation and buttons; Nunito for text; Zen Maru Gothic for Japanese.
- Action: one planet green for pressing and for the current thing. Chips are pale pills; selected is green. Static tags must not look pressable.
- Section hues: Neighbors pink, Omni Gallery leaf green, Furniture plum, Recipes coral, Starsea blue; used for leaf markers and the infobox band.
- Headings: article and panel headings carry the leaf marker in the section hue. No icon on a heading, and never one fallback icon shared by unrelated sections.
- Icons: no stock icon chips (Lucide glyphs on pastel squares) on headings, titles or cards. Where an icon is genuinely needed (tool cards, the phone tab bar, page titles), it comes from one custom-drawn family in the style of the home page Browse art. Lucide stays for small functional glyphs inside controls (chevrons, close, search, copy, external link).
- Art: game art from the CDN where approved, original drawings otherwise, on pastel rounded tiles; neighbors in round portraits. No glow blobs: art sits on a solid pastel tile with an offset edge.
- Entity pages are wiki articles that answer first: breadcrumb on the sky, folder tabs, big title, chips, a per-kind lead block (a neighbor's Loves row under the portrait, a recipe's formula, a fish's where and when, a furniture piece's price and size), contents, leaf-marked sections, rounded wiki tables, and a section-colored infobox (right column on desktop, directly after the title on phones).
- Directories: one sheet with title and count, filter chips, a grid of rounded tiles and a wiki-table view.

Still deliberate, not to be flagged: rounded cards and pills, cream and warm paper, playful rounded display type, pastel tiles, the starry background, solid offset shadows, dotted paper texture, leaf markers beside headings, the dashed Unknown slip.

STORY: The visitor lands on a wiki that feels like the game, searches or browses, and reads the answer in the lead block or the infobox.

## What review should look for

Spacing and rhythm, hierarchy, hover/focus/disabled/empty/loading states, 390px layout and tap targets, consistency between pages, contrast and keyboard access, both themes, both locales (eng, jpn).
