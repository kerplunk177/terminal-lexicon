import { getCategory } from "../config.js";
import { DecryptFX } from "./decrypt-fx.js";
import { GlossaryDB } from "../db.js";
import { CodexDB } from "../codex-db.js";
import { LexiconViewerApp } from "../apps/lexicon-viewer.js";
import { LexiconMatrixApp } from "../apps/lexicon-matrix.js";
import { CampaignCodexApp } from "../apps/campaign-codex.js";
import { CodexEditorApp } from "../apps/codex-editor.js";

export class TooltipManager {
  static activeStack = []; // Active DOM tooltip elements
  static closeTimer = null;
  static MAX_DEPTH = 2;
  static GRACE_PERIOD_MS = 220;

  static init() {
    document.body.addEventListener("mouseover", this.handleMouseOver.bind(this));
    document.body.addEventListener("mouseout", this.handleMouseOut.bind(this));
    document.body.addEventListener("click", this.handleClick.bind(this), { capture: true });
    document.body.addEventListener("contextmenu", this.handleContextMenu.bind(this), { capture: true });
  }

  static handleClick(event) {
    if (event.target.closest(".lex-tag-nav-item") || event.target.closest(".lex-tag-sort-btn")) return;

    const tagTrigger = event.target.closest("[data-lex-tag]");
    if (tagTrigger) {
      const codexWin = tagTrigger.closest("#campaign-codex");
      if (codexWin) {
        event.preventDefault();
        event.stopPropagation();
        const tag = tagTrigger.dataset.lexTag;
        const app = foundry.applications.instances.get("campaign-codex");
        const input = codexWin.querySelector(".codex-search-input");
        if (app && input) {
          const nextQuery = app.searchQuery.toLowerCase() === tag.toLowerCase() ? "" : tag;
          input.value = nextQuery;
          app.searchQuery = nextQuery;
          app._applySearchFilter(codexWin);
        }
        return;
      }
    }

    const trigger = event.target.closest(".lex-term");
    if (!trigger) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const key = trigger.dataset.lexKey;
    const entry = window.TerminalLexicon.lookup(key);
    if (!entry) {
      if (game.user.isGM) {
        ui.notifications.info(`Terminal Lexicon: "${key}" is not in the database yet. Right-click it to create the record.`);
      }
      return;
    }

    clearTimeout(this.closeTimer);
    this.clearAll();
    LexiconViewerApp.open(entry.key);
  }

  static handleContextMenu(event) {
    if (event.target.closest(".lex-tag-nav-item") || event.target.closest(".lex-tag-sort-btn")) return;

    const trigger = event.target.closest(".lex-term");
    if (!trigger || !game.user.isGM) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const key = trigger.dataset.lexKey;
    clearTimeout(this.closeTimer);
    this.clearAll();

    LexiconMatrixApp.open(key);
  }

  static async handleMouseOver(event) {
    const termTrigger = event.target.closest(".lex-term");
    const tagTrigger = event.target.closest("[data-lex-tag]");
    const activeCard = event.target.closest(".lex-card");

    if (termTrigger || tagTrigger || activeCard) {
      clearTimeout(this.closeTimer);
    }

    const trigger = termTrigger || tagTrigger;
    if (!trigger) return;

    const parentCard = trigger.closest(".lex-card");
    const currentDepth = parentCard ? parseInt(parentCard.dataset.depth, 10) + 1 : 0;
    if (currentDepth > this.MAX_DEPTH) return;

    this.pruneStack(currentDepth);

    if (tagTrigger) {
      const rawTag = (tagTrigger.dataset.lexTag || "").trim();
      if (!rawTag) return;
      const stackKey = `tag:${rawTag.toLowerCase()}`;
      if (this.activeStack[currentDepth]?.dataset.key === stackKey) return;

      await this.spawnTagCard(rawTag, tagTrigger, currentDepth);
      return;
    }

    const key = termTrigger.dataset.lexKey;
    const entry = window.TerminalLexicon.lookup(key);
    if (!entry) return;

    if (this.activeStack[currentDepth]?.dataset.key === key) return;
    await this.spawnCard(entry, key, termTrigger, currentDepth);
  }

  static handleMouseOut(event) {
    const toElement = event.relatedTarget;
    if (
      toElement &&
      (toElement.closest(".lex-card") ||
        toElement.closest(".lex-term") ||
        toElement.closest("[data-lex-tag]"))
    ) {
      return;
    }

    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      this.clearAll();
    }, this.GRACE_PERIOD_MS);
  }

  /**
   * Spawns a 2-Tier Cross-Reference Directory Tooltip for a hovered #Tag.
   * Rows are draggable directly onto the Campaign Codex Pinboard canvas!
   */
  static async spawnTagCard(rawTag, anchorElement, depth) {
    const cleanTag = rawTag.trim().toLowerCase();
    const stackKey = `tag:${cleanTag}`;

    const activeCodex = foundry.applications.instances.get("campaign-codex");
    const currentBoard = activeCodex?.activeBoard || "session-prep";

    // 1. Gather matching Lexicon Archive Entries
    const lexiconMatches = [];
    for (const [key, item] of window.TerminalLexicon.registry.entries()) {
      const itemTags = Array.isArray(item.tags) ? item.tags.map((t) => t.toLowerCase()) : [];
      const cat = getCategory(item.category);
      const catMatch =
        cat.id.toLowerCase() === cleanTag || cat.label.toLowerCase().includes(cleanTag);

      if (!itemTags.includes(cleanTag) && !catMatch) continue;
      if (item.encrypted && !game.user.isGM) continue;

      lexiconMatches.push({
        key,
        name: item.name,
        normName: (item.name || key).trim().toLowerCase(),
        navSource: "lexicon",
        boardId: "lexicon",
        boardLabel: "Lexicon",
        isCurrentBoard: false,
        icon: item.customIcon || cat.icon,
        color: cat.accentColor,
        encrypted: Boolean(item.encrypted)
      });
    }

    // 2. Gather matching Codex Pinboard Cards (Split into Active Board vs Other Boards)
    const onBoardCards = [];
    const otherBoardCards = [];
    const activeBoardNames = new Set();

    if (game.user.isGM) {
      const allEntities = await CodexDB.getAllEntities();
      const boards = await CodexDB.getBoards();
      const boardNames = Object.fromEntries(boards.map((b) => [b.id, b.name]));

      for (const [key, ent] of Object.entries(allEntities)) {
        const entTags = Array.isArray(ent.metadata?.tags)
          ? ent.metadata.tags.map((t) => t.toLowerCase())
          : [];
        if (!entTags.includes(cleanTag)) continue;

        const meta = CampaignCodexApp.TYPE_META[ent.type] || CampaignCodexApp.TYPE_META.note;
        const boardId = ent.board || "session-prep";
        const normName = (ent.name || key).trim().toLowerCase();
        const isCurrentBoard = currentBoard !== "all" && boardId === currentBoard;

        const itemObj = {
          key,
          name: ent.name,
          normName,
          navSource: "codex",
          boardId,
          boardLabel: boardNames[boardId] || boardId,
          isCurrentBoard,
          icon: ent.customIcon || meta.icon,
          color: ent.customColor || meta.color,
          encrypted: false
        };

        if (isCurrentBoard) {
          onBoardCards.push(itemObj);
          activeBoardNames.add(normName);
        } else {
          otherBoardCards.push(itemObj);
        }
      }
    }

    onBoardCards.sort((a, b) => a.name.localeCompare(b.name));
    const combinedGlobal = [...lexiconMatches, ...otherBoardCards];

    const renderRow = (m) => `
      <button type="button" 
              class="lex-tag-nav-item" 
              draggable="true"
              data-nav-source="${m.navSource}" 
              data-key="${m.key}" 
              data-board="${m.boardId}" 
              title="Drag onto Corkboard to Pin Here // Left-Click: Jump // Right-Click: Edit">
        <i class="fa-solid fa-grip-vertical lex-tag-drag-grip"></i>
        <i class="${m.icon}" style="color: ${m.color};"></i>
        <span class="lex-tag-nav-name">${m.name}</span>
        ${m.encrypted ? '<i class="fa-solid fa-lock" style="color: #ff3344; font-size: 0.75em;"></i>' : ""}
        <span class="lex-tag-board-pill ${m.navSource === "lexicon" ? "is-lexicon-pill" : ""}">${m.boardLabel}</span>
      </button>
    `;

    const onBoardHtml = game.user.isGM
      ? `
        <div class="lex-tag-section">
          <div class="lex-tag-group-header">
            <span class="lex-tag-group-label"><i class="fa-solid fa-thumbtack"></i> ON THIS BOARD (${onBoardCards.length})</span>
          </div>
          ${
            onBoardCards.length
              ? `<div class="lex-tag-nav-list">${onBoardCards.map(renderRow).join("")}</div>`
              : `<div class="lex-empty" style="font-size: 0.78em; padding: 3px 0 6px 0; opacity: 0.6;">None on current board. Drag from below to pin!</div>`
          }
        </div>
      `
      : "";

    const card = document.createElement("div");
    card.className = "lex-card lex-tag-index-card";
    card.dataset.key = stackKey;
    card.dataset.depth = String(depth);

    card.innerHTML = `
      <div class="lex-card-header">
        <div class="lex-badge">
          <i class="fa-solid fa-tags"></i>
          <span class="lex-code">TAG INDEX</span>
        </div>
        <span class="lex-title">#${rawTag}</span>
      </div>
      <div class="lex-card-body">
        ${onBoardHtml}
        <div class="lex-tag-section" style="margin-top: ${game.user.isGM ? "8px" : "0"}; padding-top: ${game.user.isGM ? "6px" : "0"}; border-top: ${game.user.isGM ? "1px dashed var(--lex-border)" : "none"};">
          <div class="lex-tag-group-header">
            <span class="lex-tag-group-label" id="lex-global-tag-count">ALL TAGGED</span>
            <div class="lex-tag-sorter-bar">
              <button type="button" class="lex-tag-sort-btn active" data-filter-mode="unique" title="Show only unique records not already on this board">Unique</button>
              <button type="button" class="lex-tag-sort-btn" data-filter-mode="all" title="Show all instances across all boards & Lexicon">All</button>
              <button type="button" class="lex-tag-sort-btn" data-sort-by="board" title="Toggle Sort: A-Z vs Board">By Board</button>
            </div>
          </div>
          <div class="lex-tag-nav-list" id="lex-global-tag-list"></div>
        </div>
      </div>
      <div class="lex-card-footer">
        <span>Drag onto board to pin // Left-click: jump // Right-click: edit</span>
      </div>
    `;

    document.body.appendChild(card);
    this.activeStack[depth] = card;

    let filterMode = "unique";
    let sortBy = "alpha";

    const globalListEl = card.querySelector("#lex-global-tag-list");
    const globalCountEl = card.querySelector("#lex-global-tag-count");

    const bindRowInteractions = (container) => {
      container.querySelectorAll(".lex-tag-nav-item").forEach((btn) => {
        // Drag-and-Drop onto Pinboard Canvas
        btn.addEventListener("dragstart", (e) => {
          const payload = {
            type: "CodexTagDrop",
            navSource: btn.dataset.navSource,
            key: btn.dataset.key,
            boardId: btn.dataset.board
          };
          e.dataTransfer.setData("text/plain", JSON.stringify(payload));
          e.dataTransfer.effectAllowed = "copy";
          // Hide tooltip after drag starts so it doesn't block the drop target on the canvas
          setTimeout(() => this.clearAll(), 40);
        });

        // Left-Click: Jump to Card or Open Dossier
        btn.addEventListener("click", async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const source = btn.dataset.navSource;
          const targetKey = btn.dataset.key;
          this.clearAll();

          if (source === "lexicon") {
            LexiconViewerApp.open(targetKey);
          } else if (source === "codex") {
            const boardId = btn.dataset.board;
            const codexApp = CampaignCodexApp.open();
            if (boardId && codexApp.activeBoard !== "all" && codexApp.activeBoard !== boardId) {
              codexApp.activeBoard = boardId;
              await game.user.setFlag("terminal-lexicon", "lastBoard", boardId);
              await codexApp.render({ force: true });
            }
            setTimeout(() => {
              codexApp._onFocusCard(e, { dataset: { entityKey: targetKey } });
            }, 80);
          }
        });

        // Right-Click: Edit Record
        btn.addEventListener("contextmenu", async (e) => {
          if (!game.user.isGM) return;
          e.preventDefault();
          e.stopPropagation();
          const source = btn.dataset.navSource;
          const targetKey = btn.dataset.key;
          this.clearAll();

          if (source === "lexicon") {
            LexiconMatrixApp.open(targetKey);
          } else if (source === "codex") {
            const all = await CodexDB.getAllEntities();
            if (all[targetKey]) new CodexEditorApp(all[targetKey]).render({ force: true });
          }
        });
      });
    };

    const renderGlobalSection = () => {
      let list = [];
      if (filterMode === "unique") {
        const seen = new Set(activeBoardNames);
        for (const item of combinedGlobal) {
          if (seen.has(item.normName)) continue;
          seen.add(item.normName);
          list.push(item);
        }
      } else {
        list = [...onBoardCards, ...combinedGlobal];
      }

      list.sort((a, b) => {
        if (sortBy === "board") {
          const cmp = a.boardLabel.localeCompare(b.boardLabel);
          if (cmp !== 0) return cmp;
        }
        return a.name.localeCompare(b.name);
      });

      if (globalCountEl) {
        globalCountEl.innerHTML = `<i class="fa-solid fa-globe"></i> ${filterMode === "unique" ? "OTHER BOARDS & ARCHIVE" : "EVERYWHERE"} (${list.length})`;
      }

      if (globalListEl) {
        globalListEl.innerHTML = list.length
          ? list.map(renderRow).join("")
          : `<div class="lex-empty" style="font-size: 0.78em; padding: 4px 0; opacity: 0.6;">No other unique records outside this board. (Click "All" to view duplicates.)</div>`;
        bindRowInteractions(globalListEl);
      }
    };

    bindRowInteractions(card);
    renderGlobalSection();
    this.positionCard(card, anchorElement, depth);

    card.querySelectorAll("[data-filter-mode]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        filterMode = btn.dataset.filterMode;
        card.querySelectorAll("[data-filter-mode]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderGlobalSection();
      });
    });

    const sortBtn = card.querySelector("[data-sort-by]");
    sortBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      sortBy = sortBy === "alpha" ? "board" : "alpha";
      sortBtn.classList.toggle("active", sortBy === "board");
      sortBtn.textContent = sortBy === "board" ? "By Board" : "A-Z";
      renderGlobalSection();
    });
  }

  static async spawnCard(entry, key, anchorElement, depth) {
    const baseCategory = getCategory(entry.category);
    const category = {
      ...baseCategory,
      icon: entry.customIcon || baseCategory.icon
    };

    const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
    const enrichedBlurb = await TextEditorImpl.enrichHTML(entry.blurb, { async: true });

    const templateData = {
      key,
      name: entry.name,
      category,
      depth,
      encrypted: entry.encrypted,
      aliases: entry.aliases || [],
      tags: entry.tags || [],
      enrichedBlurb,
      isGM: game.user.isGM
    };

    const renderTemplateImpl = foundry.applications.handlebars.renderTemplate;
    const htmlString = await renderTemplateImpl("modules/terminal-lexicon/templates/tooltip.hbs", templateData);
    const tempWrapper = document.createElement("div");
    tempWrapper.innerHTML = htmlString.trim();
    const card = tempWrapper.firstElementChild;

    document.body.appendChild(card);
    this.activeStack[depth] = card;

    this.positionCard(card, anchorElement, depth);

    if (game.user.isGM) {
      card.querySelector(".lex-gm-decrypt-btn")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        await GlossaryDB.toggleEncryption(key, false);
        this.clearAll();
      });
      card.querySelector(".lex-gm-lock-btn")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        await GlossaryDB.toggleEncryption(key, true);
        this.clearAll();
      });
    }

    if (entry.encrypted) {
      const cipherTarget = card.querySelector(".lex-encrypted-cipher");
      if (cipherTarget) DecryptFX.renderEncrypted(cipherTarget, 48);
    } else {
      const contentTarget = card.querySelector(".lex-content");
      if (contentTarget) {
        DecryptFX.run(contentTarget, contentTarget.textContent, key, 450);
      }
    }
  }

  static positionCard(card, anchor, depth) {
    const rect = anchor.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const spacing = 8;
    const cascadeOffset = depth * 14;

    let left = rect.left + cascadeOffset;
    let top = rect.bottom + spacing;

    if (left + cardRect.width > window.innerWidth - 16) {
      left = window.innerWidth - cardRect.width - 16;
    }
    if (left < 16) left = 16;

    if (top + cardRect.height > window.innerHeight - 16) {
      top = rect.top - cardRect.height - spacing;
    }

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  static pruneStack(fromDepth) {
    while (this.activeStack.length > fromDepth) {
      const el = this.activeStack.pop();
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
  }

  static clearAll() {
    this.pruneStack(0);
  }
}