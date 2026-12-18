---
name: Miracle Parade
description: An unofficial game wiki for a tiny planet. Warm paper sheets on a starry night sky, under a slate menu bar, with leaf-marked headings and one drawn icon family.
colors:
  action-green: "#2f7d49"
  action-green-press: "#276a3e"
  action-ink: "#ffffff"
  action-green-bright: "#58b25a"
  action-green-bright-press: "#4c9f4e"
  action-bright-ink: "#12151c"
  highlight-gold: "#f0c27a"
  bar: "#414d60"
  bar-raise: "#2f3a4b"
  bar-ink: "#f5f8fc"
  night-sea: "#1c1727"
  night-sea-mid: "#2b2440"
  night-sea-ink: "#fbf3e6"
  night-sea-muted: "#cfc1ae"
  sky-top: "#1c1727"
  sky-mid: "#211b2d"
  sky-low: "#272033"
  sky-ink: "#fbf3e6"
  sky-muted: "#cfc1ae"
  sky-link: "#f5a8b8"
  day-sky: "#dbe5ef"
  day-sun: "#f7eedc"
  day-accent: "#a8305b"
  sheet: "#f8f1e2"
  sheet-border: "#fffbf2"
  paper: "#fffcf5"
  chip: "#fffaf0"
  panel: "#efe6d3"
  panel-edge: "#e3d6bc"
  line: "#dccdb0"
  line-strong: "#7a6650"
  sheet-ink: "#1d1812"
  sheet-muted: "#574b3e"
  sheet-link: "#a12d55"
  note: "#fbe7bd"
  neighbors-bright: "#f48aa6"
  neighbors-deep: "#c2416b"
  gallery-bright: "#6dbb5c"
  gallery-deep: "#37803d"
  furniture-bright: "#a67be0"
  furniture-deep: "#7d4fc4"
  recipes-bright: "#f2815b"
  recipes-deep: "#c2502a"
  starsea-bright: "#4f7fe6"
  starsea-deep: "#2f62cf"
  tag-positive: "#d9f0cf"
  tag-notice: "#d5e6f7"
  tag-warning: "#fbe6c2"
  danger: "#c41c2b"
  tile-pink: "#ffe1ea"
  tile-blue: "#a9cff0"
  tile-green: "#dff3d6"
  tile-plum: "#efe3ff"
  tile-yellow: "#fbe6c2"
  tile-coral: "#ffe3d6"
  hour-on: "#c2416b"
  art-ink: "#3b2e27"
  planet-light: "#b7ef8f"
  planet: "#58b25a"
  planet-shade: "#2f7d49"
typography:
  hero:
    fontFamily: "Baloo 2, Nunito, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 1.3rem + 4.2vw, 3.75rem)"
    fontWeight: 800
    lineHeight: 0.98
  title:
    fontFamily: "Baloo 2, Nunito, system-ui, sans-serif"
    fontSize: "clamp(2rem, 1.5rem + 2.2vw, 2.875rem)"
    fontWeight: 800
    lineHeight: 1.02
  heading:
    fontFamily: "Baloo 2, Nunito, system-ui, sans-serif"
    fontSize: "clamp(1.375rem, 1.25rem + 0.6vw, 1.6875rem)"
    fontWeight: 800
    lineHeight: 1.12
  headline:
    fontFamily: "Baloo 2, Nunito, system-ui, sans-serif"
    fontSize: "clamp(1.3125rem, 1.22rem + 0.4vw, 1.5rem)"
    fontWeight: 800
    lineHeight: 1.1
  subhead:
    fontFamily: "Baloo 2, Nunito, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 800
    lineHeight: 1.15
  lead:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.6
  small:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.45
  body:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  fine:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.84375rem"
    fontWeight: 600
    lineHeight: 1.42
  micro:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    fontFeature: "tnum"
rounded:
  tag: "8px"
  control: "16px"
  tile: "20px"
  panel: "22px"
  sheet: "30px"
  pill: "999px"
  leaf: "18px 18px 18px 5px"
  leaf-sm: "14px 14px 14px 4px"
  leaf-mark: "60% 10% 60% 10%"
spacing:
  gutter: "clamp(0.75rem, 0.1rem + 2.8vw, 1.5rem)"
  block: "20px"
  sheet-padding: "26px"
  header: "60px"
  tabbar: "64px"
components:
  button-primary:
    backgroundColor: "{colors.action-green}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.leaf}"
    padding: "0 18px"
    height: "40px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.leaf}"
    padding: "0 18px"
    height: "40px"
  chip:
    backgroundColor: "{colors.chip}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.pill}"
    padding: "0 11px"
    height: "32px"
  chip-selected:
    backgroundColor: "{colors.action-green}"
    textColor: "{colors.action-ink}"
  nav-pill-current:
    backgroundColor: "{colors.action-green}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.pill}"
    height: "38px"
  sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.sheet}"
    padding: "26px"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.panel}"
    padding: "16px"
  infobox-header:
    backgroundColor: "{colors.gallery-bright}"
    textColor: "{colors.sheet-ink}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.pill}"
    height: "40px"
---

# Design System: Miracle Parade

## Overview

**Creative North Star: "A game wiki on a starry sky"**

Miracle Parade looks like a wiki that belongs to its game: rounded, friendly and cozy, in the spirit of Nookipedia with a modern hand. The page is the sky: a deep plum night with warm starlight, drawn stars and a few small outlined Kookoos in the open spaces. A slate menu bar hangs from the top with rounded bottom corners. All content sits on dotted paper sheets with big radii, a pale border and a solid drop edge; panels and tiles group things inside a sheet. A light version (`data-theme="light"`) swaps the night for a pale day sky warmed by a soft sun at the top right, and keeps the cream sheets and everything on them; the site follows the system setting until the visitor picks Dark or Light in the More menu.

**Direction (owner decisions, 2026-12-15).** A critique found that the frame around the game's art read as a generic template: a stock icon in a pastel square on every heading, title and card, one gray infobox for every kind of entry, glow blobs, and a cool palette close to a default UI kit. The owner decided:

- The starry sky ground stays.
- The palette warms up: sheets become warm cream paper and panels warm oat, replacing the cool blue-white and blue-gray. The slate menu bar and the green action buttons stay.
- Article headings carry the leaf marker, never an icon.
- Where an icon is genuinely needed (tool cards, the phone tab bar, page titles), it comes from one custom-drawn icon family in the style of the home page Browse art. Stock Lucide glyphs are only for small functional marks inside controls.
- Each entity kind leads with the fact a player opens it for, in its own lead block, and its infobox wears the section color.
- No glow blobs. Sky decoration is sparse and varied.

The system before this one (the "Collection Album": pine-teal cloth, bone plates, a serif display face, stamps and catalogue numbers) is gone, and a test keeps its utilities out.

**Key Characteristics:**
- Cream paper sheets on the sky; oat panels and tiles on the sheets; nothing else is a container.
- One planet green for pressing and for "this one": buttons, the current nav pill, a selected tab or chip, the found mark. Gold is only a highlight: search matches, text selection, map markers.
- Baloo 2 for headings, navigation and buttons; Nunito for text. Japanese uses Zen Maru Gothic for both.
- Solid drop edges instead of blurred shadows.
- Leaf markers on headings; one drawn icon family where an icon is needed; original art on pastel rounded tiles; neighbors in round portraits.
- Entity pages are wiki articles that answer first: a per-kind lead block, a section-colored infobox, leaf-marked sections.

## Colors

Tokens live in `app/globals.css` and are named by purpose. Components use token utilities only; raw hex and Tailwind palette classes fail `lib/design-tokens.test.ts`.

### Primary
- **Planet Green** (`action-green`, `action-green-bright`): the one action color. On paper it is the deep green with white text; on the sky and the menu bar it is the brighter planet green with ink text, so a filled control stands 3:1 off the bar. The `-press` steps are hover, pressed and borders. Filled buttons have no edge or shadow.

### Secondary
- **Section hues** (`neighbors-*`, `gallery-*`, `furniture-*`, `recipes-*`, `starsea-*`, plus clothing, currencies, shops and items): each database section has a bright hue (leaf markers, tints, the infobox band and border, which carry sheet ink at 4.6:1 or better), a deep hue that carries white text and a dark text hue for labels on tinted paper, set by `section-<key>`. Neighbors pink, Omni Gallery leaf green, Furniture plum, Recipes coral, Starsea blue.

### Tertiary
- **Tassel Gold** (`highlight-gold`): search matches, text selection, map markers and the `action` leaf tone. Never a control.

### Neutral
- **Night Sky** (`sky-top`, `sky-mid`, `sky-low`): the dark theme's ground, a deep plum night rather than blue-gray, with a soft violet glow at the top right. Text on it is warm cream `--ground-ink`, secondary parchment `--ground-muted`, links horn pink `--ground-link`. Stars are warm starlight (`--ground-star`) and the Kookoo doodles a dusky violet line.
- **Day Sky** (`day-sky`, `day-sun`): the light theme's ground, a pale clear blue with a warm sun glow at the top right. Ink and secondary text are the same warm browns as on paper; the hero accent and links are a deep horn pink (`day-accent`) that holds 4.5:1 on every sky step.
- **Night Sea** (`night-sea`, `night-sea-mid`, `night-sea-ink`, `night-sea-muted`): the Starsea map's water. It stays the plum night in both themes, so the glowing zone art and the cream islet labels read the same by day; its caption uses `night-sea-muted`.
- **Slate Bar** (`bar`, `bar-raise`): the menu bar and the phone tab bar, in both themes. Text is `--bar-ink`. The one cool neutral that stays.
- **Cream paper** (`sheet`, `sheet-border`, `paper`, `chip`): warm cream sheets, a little yellow, never white-blue, with a warm-white rim and oat dots. `paper` (fields, cards on a panel) and `chip` are the lighter cream steps. The sheets are cream in both themes; the light theme's sheet is a touch lighter.
- **Panel oat** (`panel`, `panel-edge`, `line`): warm oat with a darker oat edge and rule, so panels read as grain on the cream, not as cool UI gray. `rarity-common` uses the same oat.
- **Sheet ink** (`sheet-ink`, `sheet-muted`, `line-strong`): warm near-black, a warm gray-brown secondary (5.4:1 or better on every paper step, including `panel-edge`) and a brown control outline at 3:1.
- **Note** (`note`): the butter-yellow callout fill, a clear step warmer than the sheet.

### Status and danger
Status tags are small pale pills that describe the state of data: green (added), blue (verified, curated), yellow (updated, corrected, sample); the word carries the meaning. Static facts such as seasons and weather are quiet outlined chips (paper fill, section-tone outline, ink text), never a filled green that looks pressable; an option that does not apply is dashed and muted, and when every option applies one chip says so ("Any season"). `--danger` is the one red, for controls that report or take something down. It is text and icon color on sheet surfaces only, never a fill and never on the sky or the bar.

### Tiles and art
Art sits on six pastels (`tile-pink`, `-blue`, `-green`, `-plum`, `-yellow`, `-coral`) with a white edge. `tileTone()` picks one per type; neighbors spread over all six. Drawings keep their own fixed fills (`--art-*`) and one brown ink (`art-ink`).

**The Warm Paper Rule.** Paper and panels are warm (cream, oat); cool color belongs to the sky, the bar and the Starsea section only. A blue-gray panel on a sheet is a bug.

**The Contrast Rule.** Every text and surface pair in `lib/design-tokens.test.ts` meets WCAG AA (4.5:1); focus rings, control outlines and the hour strip meet 3:1. The hero accent is held to 4.5:1 because it also colors small text such as the home season link. A new color is added to `app/globals.css` and to that test together.

## Typography

**Display Font:** Baloo 2 (with Nunito, system-ui)
**Body Font:** Nunito (with system-ui)

**Character:** A round, chunky display face over a soft rounded sans: friendly and game-like without being childish.

**CJK and Thai.** The Latin faces carry no CJK glyphs, so the language of the page picks the fallback. Japanese pages add Zen Maru Gothic (downloaded in slices, only when a page has Japanese text) and the Japanese system faces. Simplified Chinese, Traditional Chinese, Korean and Thai pages use their own system faces (PingFang, Microsoft YaHei or JhengHei, Apple SD Gothic Neo or Malgun Gothic, Noto Sans CJK) and never a Japanese font. Every other page ends in `system-ui`, so CJK text on it takes the visitor's own regional glyphs; text whose language is known carries a `lang` attribute so it resolves to its own stack.

### Hierarchy
- **Hero** (800, clamp(2.25rem to 3.75rem), 0.98): the home page headline only.
- **Title** (800, clamp(2rem to 2.875rem), 1.02): `h1` on articles, directories and tools.
- **Heading** (800, clamp(1.375rem to 1.6875rem), 1.12): article `h2`, with the leaf marker.
- **Headline** (800, clamp(1.3125rem to 1.5rem), 1.1): panel and card headings, the wordmark.
- **Subhead** (800, 1.1875rem, 1.15): `h3`, tile names.
- **Lead** (600, 1.0625rem, 1.6): descriptions and article prose, capped by the `measure` token (`max-w-measure`, 31em, about 70 Latin characters; 38em for Chinese, Japanese and Korean).
- **Body** (600, 1rem, 1.5), **Small** (0.9375rem), **Fine** (0.84375rem), **Micro** (0.75rem, tabular figures).

Chinese (both scripts), Korean and Thai use the reader's system font after the two Latin fonts, at weight 500. Russian headings fall to Nunito, which has Cyrillic. Japanese text breaks between phrases everywhere (`word-break: auto-phrase`), and Chinese, Japanese and Korean text wraps with `text-wrap: pretty`, so a label never strands one character on its own line. Text shown in English inside another locale (site changes) carries `lang="en"`; the home page shows only translated site changes outside English. Tables, definition lists, times and `kbd` use tabular figures.

**The Named Step Rule.** Components use the `text-*` steps above, never literal sizes.

**Sentence case.** Every label, button, heading and menu group is in sentence case ("Daily tracker", "Neighbor planner"); names from the game keep the game's own capitals ("Omnidex", "Starsea Call", "Chef Level"). No uppercase label styling.

## Layout

One centered column, about 1240px of content, with a fluid gutter. The bar is sticky. From 1280px it holds the wordmark, nav pills, the search pill, language and theme. Below that it holds the wordmark, search and a menu button; the five sections sit in a fixed bottom tab bar and the rest in a bottom sheet.

- **Home**: the hero on the sky names the live season and shows the creatures that come out only in this season, then the one search; beside it on desktop, the Today card (it shows "Today on your planet" instead of the market when nothing is posted). Below: daily reset, next birthday and the three newest codes, then the running Starsea Call pools in one row; the five main sections as large Browse art; every other section grouped by job in one sheet with four hero tools; the neighbors row and recent changes. On phones the Today facts are one stacked list of one-line rows, never a carousel.
- **Tools**: four hero tools as large tiles with their drawings, then the rest grouped by player job (Today, Plan your planet, Collect, With other players, Look it up) as compact rows.
- **Footer**: four labeled columns (Explore, Popular guides, Site, Community), then the disclaimer.
- **Directories**: one sheet. Title with the section's leaf, count badges, search, sort, view toggle, a filter panel (a bottom sheet below 1024px), then the grid of tiles or the wiki table. The panel shows the two filters players reach for most plus Found; the rest sit behind "More filters", and Clear all appears once anything is picked. Tiles spell facts out in words ("Any season", "Spring and Summer"), never as bare glyphs. A name prefix every tile in a row shares ("Inspo Card:") is shown once as the row's label.
- **Segmented control** (`Segmented`, the only one): one pill track of radio buttons with 44px segments, the current one green; for any choice of two to four options, such as a tool's mode, a season or a server, placed above the pickers it changes. Filter chips are never used for modes; chips stay for filters that combine.
- **Articles**: breadcrumb on the sky, folder tabs, then one sheet in two columns: the article and a 320px infobox. On a phone the infobox comes straight after the title and chips. Each kind opens with its own lead block: a neighbor's Loves row under the portrait, a recipe's formula, a fish's where and when, a furniture piece's price and size.

## Elevation & Depth

Depth is a solid offset edge with no blur: `shadow-sheet` (10px), `shadow-drop` (6px), `shadow-bar`. Tiles carry a 4 to 5px bottom border instead. Only the search modal and hover cards add a soft shadow (`shadow-pop`).

**The Solid Edge Rule.** No blurred card shadows and no glow blobs. Art behind an infobox sits on a solid pastel tile with an offset edge, not a radial glow.

## Shapes

Radii are large: sheets 30px (22px on phones), panels 22px, art tiles 20px, tables and controls 16px, tags 8px. Chips, inputs and nav pills are full pills; buttons are leaf shaped (three rounded corners and a tucked bottom-left). A dashed border always means "not recorded yet" or "planned".

The **leaf marker** (`leaf-mark` utility, `SectionMark`) is the site's heading glyph: a small two-pointed leaf in the section's bright hue with a pale midrib and a soft inner shade. It is a shape, not an icon, and carries no meaning beyond "a section starts here, in this color".

## Components

### Buttons
- **Shape:** leaf (18px 18px 18px 5px; small 14px 14px 14px 4px). Round icon buttons stay round.
- **Primary:** flat planet green, white text on paper, ink text on the sky.
- **Secondary / Quiet:** a clear fill with a thin rule ring; quiet has no fill.
- **Press:** darkens and shrinks slightly.
- **Sign in:** always the primary button (`buttonClasses`); the bar uses the `compact` size. On the slate bar the green is the bright step with ink text, on paper the deep step with white text; the shape, weight and label are the same everywhere.

### Chips
- **Style:** pale pill with a line border (`chipClasses`); used for filters and the planners' radio groups.
- **State:** selected is planet green with a tick. **Tag** is the static chip and must not look pressable; **Badge** is a filled count.

### Cards / Containers
- **Sheet** (`sheet` utility): dotted paper, white border, solid drop edge, 30px.
- **Panel** and **tile** utilities: oat grouping inside a sheet; tiles add a bottom edge.

### Inputs / Fields
- **Selects:** always the `Select` pill with its own chevron, never the browser's native look; `compact` for small pickers inside cards (the server picker).
- **Style:** paper pill, line ring, 40px high; the search pill in the bar and the hero both open the modal (Ctrl K). While the hero search is on screen the bar's search pill is hidden, so a page never shows two search fields.

### Navigation
- **Bar:** slate, hanging, rounded bottom corners; current pill green.
- **Phone tab bar:** slate, five sections, current tab green. Each tab shows its section's Browse art at 32px.
- **Helper launcher:** on phones the question helper docks in the bar as a 36px face beside search, clear of the tab bar's thumb zone. From 640px it floats bottom right at 56px, and the footer keeps 6rem of room below its last links so nothing sits under it.

### LeafHeading
A heading with the leaf marker; `panel` variant for panels, `article` variant on a dotted rule. The leaf takes the section hue when the block belongs to a section (Starsea Call blue, Neighbors pink), and gold `action` for everything that does not (daily reset, codes, recent changes, menus). It takes no icon.

### Title marks and the icon family
Page titles, tool cards, system cards, the menu entries and the phone tab bar carry a picture from one family, never a stock glyph in a pastel square. A section that has Browse art uses it (`SectionArt`, served from the CDN). Everything else uses a drawing from `app/components/icons/drawn.tsx`, drawn to match: a 48-unit grid, filled shapes in the `--art-*` colors, one warm ink outline (`--art-line`, 2.25 units, round joins), a small four-point sparkle, on a squircle tile in one of eight muted Browse tones (`--art-tile-*`, 28% radius, a soft inner lip). `ArtMark` picks the right one; `TitleMark` is the 40-44px size beside an h1. The art keeps its colors in both themes, as the Browse art does. Each name means one thing: a tool and its game system may share a drawing, unrelated pages never do. The leaf (`SectionMark`) stays for headings and list rows.

### Infobox
A band in the section's bright hue with the name in sheet ink, a 3px border in the same hue, the art on a solid pastel tile, grouped label and value rows. A neighbor's birthday and Loves row (gift icons) sit directly under the portrait and are not repeated in the rows or the body. On desktop the compact Contents box sits under the infobox and sticks below the menu bar, marking the section being read.

### Lead blocks
Under the title and chips each kind opens with its answer. A **fact strip** is a row of label and value cells joined by thin section-hue rules (wrapping to two per row on a phone): where, season, time and weather for fish, bugs and animals; where, season and sell price for forage; how to get, shop price, size and sell price for furniture; plant in, growth time and sell price for crops. A **formula** shows a recipe as ingredient tiles joined by plus signs, an arrow and the result tile, with the station, sell price or unlock in a bare fact strip below a dashed rule. An unknown value is one Unknown slip in the strip, never repeated as an empty section. A fact says itself once: whatever the lead block states, the infobox rows, the opening sentences and More details leave out, and a section with nothing recorded is dropped rather than shown empty.

### Article tables
Tables wrap their headers and fade at the edge that has more to scroll. A table with one row becomes a label and value list; when an article has several, they gather in one "More details" section of small panels whose titles link to the full table. "See the full table" appears only when rows were cut.

### Signature details
- **UnknownSlip:** the dashed slip for a value nobody has recorded.
- **FoundToggle:** a star until pressed, a green tick after; a labelled pill on articles, a 40px dot on tiles and rows. Saved to the account. A signed-out press opens a small sign-in card at the bottom of the screen (Sign in / Not now) and leaves the visitor where they were; found counts and the Found filter show only once signed in.
- **HourStrip**, state chips for seasons and weather, the yellow **Note** callout, **EntityTile**, **RelTile** with a hover card, the rounded **wiki table**.

## Do's and Don'ts

### Do:
- **Do** put content on a sheet, and group inside it with panels or tiles.
- **Do** use token utilities, and add any new color to `app/globals.css` and to the contrast test.
- **Do** keep the answer first on an article: the per-kind lead block and the infobox before anything else.
- **Do** mark article and panel headings with the leaf in the section's hue.
- **Do** draw any needed icon in the one custom family, in the style of the home Browse art.
- **Do** keep sky decoration sparse and varied: no repeating stripes, no clusters, nothing over the footer.
- **Do** show a missing value as the dashed Unknown slip.

### Don't:
- **Don't** put a stock icon (Lucide or any other set) in a pastel square on a heading, page title or card. Lucide is only for small functional glyphs inside controls: chevrons, close, search, copy, external link and the like.
- **Don't** reuse one fallback icon across unrelated sections.
- **Don't** use radial glow blobs behind art or anywhere else.
- **Don't** use cool blue-gray for paper or panels.
- **Don't** render a control for a feature that is not built. Planned tabs are visibly disabled and say so.
- **Don't** print catalogue numbers, stamps or seals.
- **Don't** use emoji or the game's logo, and never commit game art to the repo: approved game art is served from the CDN, and placeholder art is original.
- **Don't** invent data or statistics. Counts come from the data layer.
- **Don't** use blurred card shadows, gradients on text, or serif type.
