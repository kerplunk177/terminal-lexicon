# Terminal Lexicon & Campaign Codex

A Foundry VTT module built around two connected tools:

1. **Terminal Lexicon:** An inline hover glossary for your setting's lore, factions, NPCs, and locations. You tag words inside journals, chat, or cards, and players can hover over them for a quick refresher without losing their place.
2. **Campaign Codex:** A multi-tab spatial pinboard inside Foundry. Use it as a custom GM screen, a shared party whiteboard, or a private investigation corkboard where you can pre-write hidden clues and reveal them live at the table.

The glossary, spatial boards, privacy tiers, tagging, checklists, clocks, and calendar work in any Foundry system. The **Party Tracker**, **Quick Check** roller, **Encounter XP calculator**, and built-in **GM Rule Tables** are built specifically for **Pathfinder 2e** and **Starfinder 2e**.

<!-- ![Main Workspace](docs/hero-corkboard.png) -->

---

## Installation

Install directly through Foundry's Module Browser using the manifest URL:

```text
https://github.com/kerplunk177/terminal-lexicon/releases/latest/download/module.json
```

---

## How to Use It (Quick Start)

### 1. Creating & Linking Lore with `@g[...]`

`@g[...]` is a custom inline text tag (similar to Foundry's built-in `@UUID[...]` or `@Check[...]` syntax) that turns any word or phrase into an interactive glossary link. When players see a linked term in a journal, chat message, or pinboard card, they can **hover** over it for a 2-sentence summary or **left-click** it to open the full write-up.

1. **Open the Glossary Manager:** Press **`L`** (GM only) or click **Lexicon (L)** in the Journal Directory sidebar.
2. **Add an entry:** Click **+ New Entry**. Give it a short `Key` (e.g., `sterling`), a `Display Name` (e.g., `Sterling Interstellar`), a category, a short **Hover Tooltip Summary**, and a **Full Description**.
   * *Already wrote a formatted Foundry Journal Page for this topic?* Skip re-typing it. Pick that page from the **Link Existing Journal Page** dropdown (or drag-and-drop it from the Journal sidebar into the editor). Clicking the glossary link will pull directly from your existing formatted page.
3. **Link it anywhere:** Go to any Journal, Chat box, or Codex card and type **`@g`**.
   * As the GM, typing `@g` automatically inserts brackets and parks your cursor inside (`@g[|]`), opening a live autocomplete dropdown.
   * Type a couple letters of the entry's name, key, or alias and press **`Tab`** or **`Enter`**. It finishes the tag (`@g[sterling] `) and jumps your cursor outside the closing bracket so you can keep typing.
   * Use **`Shift + Enter`** if you want to include custom display text (`@g[sterling]{Sterling Interstellar}`).
4. **Hide spoilers until players earn them:** Click the **Lock** icon next to any entry in the Glossary Manager (or right on its hover tooltip). Locked entries render as scrambled gibberish to players and hide their full descriptions until you unlock them.
5. **Quick-create missing links:** If you type `@g[new_npc]` while prepping and haven't made that entry yet, it highlights as a pending tag. Right-click it as the GM to open a pre-filled entry form for it immediately.
<img width="721" height="509" alt="image" src="https://github.com/user-attachments/assets/009d3b0e-523a-40e7-9ef6-f92f2dfe258e" />
<img width="416" height="245" alt="image" src="https://github.com/user-attachments/assets/2c1a9093-ad42-4bf5-972e-2f763076e618" />


---

### 2. Running a Session on the Campaign Codex

The Codex is a freeform canvas where you arrange notes, handouts, rule tables, and live Foundry documents across multiple tabs.

1. **Open the Codex:** Press **`K`** (works for both GMs and players) or click **Codex (K)** / **Party Board (K)** in the Journal Directory.
2. **Pick or create a board:** Use the top tab ribbon to jump between starter boards (**Session Prep**, **Combat Screen**, **Exploration & Downtime**, **World & Factions**, and **Party Corkboard**), or click **+ New Board** to build your own.
3. **Drop anything onto the canvas:**
   * **Double-click** empty canvas space to drop a quick Note card.
   * **Drag from Foundry's sidebar:** Drag Actors, Items, Effects, Spells, Macros, RollTables, Playlists/Sounds, or Journals onto empty space to pin them as cards. Drag them onto an *existing* card to append a clickable `@UUID` link into that card's body.
   * **Double-click a card's body** to edit its text directly on the board (`Ctrl + Enter` to save, `Esc` to cancel).
4. **Add live tools to your GM screen:** Click **`+ Party`**, **`+ Check`**, **`+ Calendar`**, or pick a **Rule Table** from the toolbar to pin interactive widgets onto any board.
5. **Make room as your board grows:** Drag a card's bottom-right corner to resize it (text and tables scale up proportionally with the box). Need more canvas space? Click **`+Width`** or **`+Height`** in the toolbar, or click the expansion bars along the right and bottom edges of the board.
<img width="1244" height="850" alt="image" src="https://github.com/user-attachments/assets/d3b395e2-49d0-4fc6-a92c-93b3177e3596" />

---

### 3. Running a Private Player Investigation Board

If you have a player who wants to track suspects, clues, and theories on their own corkboard (without cluttering the general party board or spoiling their notes for everyone else until they're ready):

1. **Assign a private board:** Click **+ New Board**, set **Board Visibility** to **Assigned to Specific Player**, choose the player, and check **Red-Yarn Corkboard Style**.
   * Only you and that player can see or edit this board. Other players never receive it from the server.
   * Once assigned, that player can also spin up additional private case boards of their own.
2. **Plant Hidden Clues ahead of time:** On their board, click **`+ Hidden Clue`** in the top bar (or right-click empty space -> **New Hidden Clue**).
   * Hidden cards appear to you with a dashed orange border and a `HIDDEN` badge. They are stored in your private GM database, so the player cannot see or inspect them.
3. **Reveal clues live at the table:** When the player makes their check or finds the evidence, click **Reveal** on the hidden card's header. The card migrates immediately into their board's database and appears live on their screen. They can freely move it, edit it, tag it, and tie threads to it.
4. **Tie and label red yarn:** Right-click any card -> **Connect / Unlink Thread to Card...**, then click a second card. Click directly on the thread line afterward to change its color, add a midpoint label (like *Blackmailing* or *Seen Together*), or unlink it.
5. **Filter with the Tag Spotlight Strip:** Every `#tag` used on a board automatically populates a clickable pill bar above the canvas. Click `#Gideon` to light up matching cards and dim everything else to 20% opacity so you don't lose track of where things sit on the wall. Click a second tag to narrow down the overlap, or click **`+ Tag`** on any card footer to tag on the fly.
6. **Share when ready:** When the player wants to present their board to the rest of the group, they click **Share with Party** in the top bar (and can flip it back to private anytime).

---

## Feature Reference

### Terminal Lexicon
* **Custom Categories:** Click **`+`** next to Categories in the left rail (or `+ New Category` in the editor) to create categories with custom badge codes, icons, and hex colors. Inline `@g` links, tooltips, and entry windows adopt those colors automatically. Right-click any custom category to edit or delete it.
* **External Journal Linking & Auto-Formatting:** Link any existing Foundry Journal Page as an entry's full description, or write plain text directly in the editor (double line breaks automatically format into clean `<p>` paragraphs in Foundry's `Terminal Lexicon // Public Archive` journal).
* **Auto-Link `@g` Scanner:** Available in the Glossary Manager, Card Editor, and inline card editor. Scans text and wraps unlinked mentions of known glossary terms and aliases in `@g[key]` tags while ignoring existing HTML and `@UUID` tags.
* **Plain-Text Blurb Enrichment:** A DOM observer watches for raw `@g[...]` tags rendered inside truncated previews or external module windows that skip Foundry's standard text enricher, turning them into live hoverable links automatically.

### Campaign Codex
* **3-Tier Board Privacy:**
  * **GM Private (`.world-codex-data`):** `NONE` default ownership. Invisible to players.
  * **Player-Assigned Private (`.world-codex-user-<Name>`):** `OWNER` for the assigned player, `NONE` for everyone else.
  * **Party Shared (`.world-codex-shared`):** `OWNER` for all players, with live multi-user sync.
* **Tag Hover Directory & Drag-to-Pin:** Hovering over any `#tag` pill opens a two-tier index (**On This Board** vs. **Other Boards & Archive**) with **Unique**, **All**, and **By Board / A-Z** toggles. Click a row to jump to that card, or drag any row straight out of the tooltip onto your active board to pin a copy at your cursor.
* **Board Drag-and-Drop:** Drag any Board tab from the top ribbon or left sidebar onto your current canvas to copy its cards into your active workspace.
* **Interactive Card Content:**
  * Type `[ ]` or `[x]` for clickable checkboxes right on the card face.
  * Type `[clock:0/4:Alert Level]` for interactive SVG pie clocks (left-click `+1`, right-click `-1`, chat icon to post to chat).
  * Left-clicking a linked **Macro** executes it; left-clicking a **RollTable** rolls it to chat; left-clicking a **Playlist / Sound** toggles playback.
  * Drag the chess pawn handle on an Actor or Item card back onto the Foundry battlemap to spawn a token.
* **Card Styling & Layout:** Separate right-click color pickers for **Border/Icon Color** and **Header Banner Fill**, optional body tinting, Shift-drag lasso selection for moving card clusters together, and a non-destructive **Tidy** button that packs cards neatly while preserving custom sizes and font scales.
* **Window & Camera Persistence:** Remembers your window size, screen position, active board, scroll offsets, and zoom level per user across closes and reloads.

### Pathfinder 2e & Starfinder 2e Table Tools
* **Party Tracker:** Live unit frames showing each PC's character portrait, level, class, Hero Points, color-coded HP bar, AC (with Shield Raised highlight), Perception DC, Stealth DC, Fort/Ref/Will DCs, and active Conditions/Effects.
  * Click a player's row to open their sheet; **drag their row onto the battlemap** to spawn their token.
  * **Drag any Effect or Item** (from the sidebar, a `@UUID` link, or a pinned Effect card by its header) and drop it directly onto a player's row to apply it.
  * Click **`+`** on a row for a 1-click Condition picker, or left-click (`+1`) / right-click (`-1` / remove) active condition and effect badges directly on the row.
  * Use the top bar to whisper a secret party skill or save roll against an optional DC.
* **Quick Check:** Build and post clickable `@Check` prompts to chat with skill/save pickers, level and simple DC presets, `-5 / -2 / +2 / +5` modifiers, and Secret/Basic toggles. Clicking any row in a pinned **DCs by Level** rule table automatically loads that DC into the Quick Check card.
* **Campaign Calendar:** Tracks Campaign Day, time-of-day watch cycle, custom date/weather labels, and upcoming deadline countdowns (`5d left`, `Tomorrow`, `TODAY!`). Includes `+10m`, `+1h`, `+4h Watch`, `+1 Day`, and `+1 Wk` buttons synced with Foundry's `game.time` clock so PF2e/SF2e effect and Treat Wounds timers tick down automatically.
* **Encounter Math & Combat Launcher:** Any card containing one or more linked NPC or Hazard `@UUID`s calculates total XP and threat tier (`TRIVIAL` through `EXTREME`) against your party's level and size, with a **Roll Combat** button to load those enemies into the Combat Tracker.
* **Built-in Rule Tables:** Pin pre-formatted cards for DCs by Level (0-25), Combat Maneuvers, Dying & Treat Wounds, DC Adjustments & Cover, Detection & Visibility, Overland Travel Speeds, Exploration & Downtime Activities, and Encounter XP Budgets.

---

## Controls & Shortcuts

| Input | Action |
| :--- | :--- |
| **`K`** | Toggle Campaign Codex / Party Board (GM & Players) |
| **`L`** | Toggle Terminal Lexicon Glossary Manager (GM only) |
| **Type `@g` (GM only)** | Auto-insert `@g[|]` and open live glossary autocomplete |
| **Middle-Click + Drag** | Pan the canvas |
| **`Ctrl` + Mouse Wheel** | Zoom canvas (`50%` to `150%`) |
| **`Shift` + Left-Drag (Empty Space)** | Lasso multi-select cards to move as a group |
| **`Shift` + Left-Click (Card Header)** | Add or remove a card from the current group selection |
| **Double-Click (Empty Space)** | Create a new Note card at cursor |
| **Double-Click (Card Header)** | Minimize or expand card |
| **Double-Click (Card Body)** | Edit card text in place (`Ctrl + Enter` save, `Esc` cancel) |
| **`Shift` + Click `X`** | Remove card without confirmation prompt |
| **Click Thread Line / Label** | Edit thread color, midpoint label, or unlink |
| **Right-Click (Canvas / Card / Board Tab)** | Open context menu |

---

## Storage, Backups & Settings

* **LevelDB-Friendly Persistence:** Every Codex card and Lexicon entry is stored as an individual `JournalEntryPage` (with body HTML in native `page.text.content`), rather than stuffing an entire campaign into a single monolithic world flag. Dragging a card updates only that single page; bulk moves (`Tidy`, lasso drags) commit in one batched transaction.
* **JSON Backups:** Both the Glossary Manager and Campaign Codex include one-click JSON export and import buttons.
* **Themes & Client Settings:** Switch between **CRT Terminal**, **Bronze & Starlight**, and **Arcane Grimoire** in module settings or via the Codex toolbar. Client settings also include **Low-Spec Mode** (disables decrypt animations, scanlines, and shadows) and **Tooltip Scale** (`85%` to `150%`).
