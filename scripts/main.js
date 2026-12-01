import { LEXICON_CATEGORIES, getAllCategories, getCategory, syncDynamicCategoryStyles } from "./config.js";
import { GlossaryDB } from "./db.js";
import { TooltipManager } from "./ui/tooltip-manager.js";
import { LexAutocomplete } from "./ui/lex-autocomplete.js";
import { LexiconMatrixApp } from "./apps/lexicon-matrix.js";
import { LexiconEncyclopediaApp } from "./apps/lexicon-encyclopedia.js";
import { LexiconViewerApp } from "./apps/lexicon-viewer.js";
import { CampaignCodexApp } from "./apps/campaign-codex.js";
import { CodexDB } from "./codex-db.js";
import { CodexAPI } from "./api.js";
import { JournalAutoLinker } from "./ui/journal-autolinker.js";

window.TerminalLexicon = {
  registry: new Map(),
  aliasMap: new Map(),
  _observerTimer: null,
  _bypassNativeJournalUntil: 0,

  /**
   * Opens a native Foundry JournalEntry sheet while temporarily bypassing the Quick Insert redirect.
   */
  openNativeJournal(journal, options = {}) {
    if (!journal?.sheet) return null;
    this._bypassNativeJournalUntil = Date.now() + 1500;
    journal.sheet._lexAllowNativeSession = true;
    return journal.sheet.render(true, options);
  },

  isNativeJournalBypassed(app = null) {
    if (Date.now() < this._bypassNativeJournalUntil) return true;
    if (app?._lexAllowNativeSession) return true;
    if (app?.document?.parent?.sheet?._lexAllowNativeSession) return true;
    return false;
  },

  hydrate(data) {
    this.registry.clear();
    this.aliasMap.clear();

    for (const [key, item] of Object.entries(data)) {
      const cleanKey = key.toLowerCase();
      this.registry.set(cleanKey, { key: cleanKey, ...item });

      this.aliasMap.set(cleanKey, cleanKey);
      this.aliasMap.set(cleanKey.replace(/_/g, " "), cleanKey);
      this.aliasMap.set(cleanKey.replace(/\s+/g, "_"), cleanKey);

      if (Array.isArray(item.aliases)) {
        for (const alias of item.aliases) {
          const cleanAlias = alias.trim().toLowerCase();
          this.aliasMap.set(cleanAlias, cleanKey);
          this.aliasMap.set(cleanAlias.replace(/_/g, " "), cleanKey);
          this.aliasMap.set(cleanAlias.replace(/\s+/g, "_"), cleanKey);
        }
      }
    }

    this.patchPendingElements(document.body);
  },

  lookup(query) {
    if (!query) return null;
    const clean = query.trim().toLowerCase();

    const canonicalKey =
      this.aliasMap.get(clean) ||
      this.aliasMap.get(clean.replace(/_/g, " ")) ||
      this.aliasMap.get(clean.replace(/\s+/g, "_"));

    return canonicalKey ? this.registry.get(canonicalKey) : null;
  },

  /**
   * Builds a live .lex-term <span> element for a given key and optional custom label.
   */
  createTermSpan(rawKey, customLabel = null) {
    const cleanKey = (rawKey || "").trim().toLowerCase();
    const label = customLabel?.trim() || null;
    const entry = this.lookup(cleanKey);

    const span = document.createElement("span");
    span.classList.add("lex-term");
    span.dataset.lexKey = cleanKey;
    if (label) span.dataset.customLabel = "true";
    span.textContent = label || (entry ? entry.name : rawKey);

    if (!entry) {
      span.classList.add("lex-pending");
      return span;
    }

    const category = getCategory(entry.category);
    span.classList.add(category.cssClass);
    span.dataset.encrypted = String(Boolean(entry.encrypted));

    if (entry.encrypted) {
      span.classList.add("lex-is-encrypted");
    }

    return span;
  },

  /**
   * Scans plain-text DOM nodes (like truncated Campaign Dossier blurbs) for raw @g[key] tags
   * and converts them in-place into interactive .lex-term spans, while ignoring active text editors.
   */
  _upgradeRawTextNodes(root = document.body) {
    if (!root) return;
    const targetRoot = root instanceof Document ? root.body : root;
    if (!targetRoot) return;

    const walker = document.createTreeWalker(targetRoot, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const val = node.nodeValue;
        if (!val || !val.toLowerCase().includes("@g[")) return NodeFilter.FILTER_REJECT;

        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;

        const tag = parent.tagName;
        if (
          tag === "TEXTAREA" ||
          tag === "INPUT" ||
          tag === "SCRIPT" ||
          tag === "STYLE" ||
          tag === "CODE" ||
          tag === "PRE"
        ) {
          return NodeFilter.FILTER_REJECT;
        }

        if (
          parent.isContentEditable ||
          parent.closest('[contenteditable="true"], .ProseMirror, .lex-autocomplete-menu, .lex-term')
        ) {
          return NodeFilter.FILTER_REJECT;
        }

        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodesToReplace = [];
    let currentNode = walker.nextNode();
    while (currentNode) {
      textNodesToReplace.push(currentNode);
      currentNode = walker.nextNode();
    }

    const pattern = /@g\[([^\]]+)\](?:\{([^}]+)\})?/gi;

    for (const textNode of textNodesToReplace) {
      const text = textNode.nodeValue;
      pattern.lastIndex = 0;
      if (!pattern.test(text)) continue;

      pattern.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let match;

      while ((match = pattern.exec(text)) !== null) {
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
        }
        const rawKey = match[1];
        const customLabel = match[2];
        frag.appendChild(this.createTermSpan(rawKey, customLabel));
        lastIdx = pattern.lastIndex;
      }

      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }

      textNode.parentNode?.replaceChild(frag, textNode);
    }
  },

  patchPendingElements(html = document.body) {
    if (!html) return;
    this._upgradeRawTextNodes(html);

    if (!html.querySelectorAll) return;
    const allCategories = getAllCategories();
    const categoryClasses = Object.values(allCategories).map((c) => c.cssClass);

    html.querySelectorAll(".lex-term").forEach((span) => {
      const key = span.dataset.lexKey;
      const item = this.lookup(key);

      if (item) {
        span.classList.remove("lex-pending", "lex-is-encrypted", ...categoryClasses);
        const category = getCategory(item.category);
        span.classList.add(category.cssClass);
        span.dataset.encrypted = String(Boolean(item.encrypted));
        if (item.encrypted) span.classList.add("lex-is-encrypted");
        if (!span.dataset.customLabel) span.textContent = item.name;
      } else {
        span.classList.remove("lex-is-encrypted", ...categoryClasses);
        span.classList.add("lex-pending");
      }
    });
  },

  /**
   * Watches the DOM so any external module (like Campaign Dossier or NPC Architect)
   * that renders or expands raw @g[key] blurbs gets enriched automatically.
   */
  startDOMObserver() {
    if (!document.body) return;
    const observer = new MutationObserver((mutations) => {
      let shouldPatch = false;
      for (const m of mutations) {
        if (m.addedNodes.length > 0) {
          for (const node of m.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE && !node.classList?.contains("lex-card") && !node.classList?.contains("lex-autocomplete-menu")) {
              if (node.textContent?.toLowerCase().includes("@g[")) {
                shouldPatch = true;
                break;
              }
            } else if (node.nodeType === Node.TEXT_NODE && node.nodeValue?.toLowerCase().includes("@g[")) {
              shouldPatch = true;
              break;
            }
          }
        }
        if (shouldPatch) break;
      }

      if (shouldPatch) {
        cancelAnimationFrame(this._observerTimer);
        this._observerTimer = requestAnimationFrame(() => {
          this.patchPendingElements(document.body);
        });
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  },

  autoLinkText(rawText, excludeKey = null) {
    if (!rawText || typeof rawText !== "string") return { text: rawText || "", count: 0 };

    const protectedTokens = [];
    const protect = (match) => {
      const token = `__LEX_PROTECTED_${protectedTokens.length}__`;
      protectedTokens.push(match);
      return token;
    };

    let working = rawText
      .replace(/@[a-zA-Z]+\[[^\]]*\](?:\{[^}]*\})?/g, protect)
      .replace(/\[clock:[^\]]+\]/gi, protect)
      .replace(/<[^>]+>/g, protect);

    const phraseMap = new Map();
    for (const [key, item] of this.registry.entries()) {
      if (excludeKey && key === excludeKey.toLowerCase()) continue;
      if (item.name && item.name.trim().length >= 3) {
        phraseMap.set(item.name.trim(), key);
      }
      if (Array.isArray(item.aliases)) {
        for (const alias of item.aliases) {
          if (alias && alias.trim().length >= 3) {
            phraseMap.set(alias.trim(), key);
          }
        }
      }
    }

    const sortedPhrases = [...phraseMap.keys()].sort((a, b) => b.length - a.length);
    let count = 0;

    for (const phrase of sortedPhrases) {
      const canonicalKey = phraseMap.get(phrase);
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`\\b(${escaped})\\b`, "gi");

      working = working.replace(regex, (match) => {
        count++;
        const entry = this.registry.get(canonicalKey);
        const replacement =
          entry && entry.name.toLowerCase() === match.toLowerCase() && entry.name === match
            ? `@g[${canonicalKey}]`
            : `@g[${canonicalKey}]{${match}}`;
        return protect(replacement);
      });
    }

    working = working.replace(/__LEX_PROTECTED_(\d+)__/g, (_, idx) => protectedTokens[Number(idx)]);
    return { text: working, count };
  },

  /**
   * Builds an inline [redact:...] span. Players get solid block characters (never the raw text),
   * while GMs see crimson text they can click to unredact live.
   */
  createRedactedSpan(secretText) {
    const raw = (secretText || "").trim();
    const span = document.createElement("span");
    span.classList.add("lex-redacted");

    if (game.user?.isGM) {
      span.classList.add("is-gm");
      span.dataset.redactRaw = raw;
      span.textContent = raw;
      span.title = "Redacted for Players (Click to Unredact Live)";
    } else {
      span.classList.add("is-player");
      const plain = raw.replace(/<[^>]+>/g, "");
      span.textContent = plain.replace(/\S/g, "\u2588") || "\u2588\u2588\u2588\u2588";
      span.title = "Classified / Redacted";
    }
    return span;
  },

  /**
   * GM-only click handler that strips a single [redact:...] tag directly in its source
   * (Lexicon entry, linked Journal page, Codex card, or open Foundry Journal) and syncs live.
   */
  initRedactionClickHandler() {
    if (!game.user?.isGM) return;

    document.addEventListener("click", async (e) => {
      const target = e.target.closest?.(".lex-redacted.is-gm");
      if (!target) return;

      const raw = target.dataset.redactRaw;
      if (!raw) return;

      e.preventDefault();
      e.stopPropagation();

      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const redactRegex = new RegExp(`\\[redact:\\s*${escaped}\\s*\\]`, "i");

      // Case 1: Inside LexiconViewerApp
      if (target.closest("#lexicon-viewer")) {
        const viewer = foundry.applications.instances.get("lexicon-viewer");
        if (!viewer) return;

        // External journal page mode
        if (viewer.externalDoc && !viewer.termKey) {
          const content = viewer.externalDoc.text?.content || "";
          if (redactRegex.test(content)) {
            await viewer.externalDoc.update({ "text.content": content.replace(redactRegex, raw) });
            ui.notifications.info(`Unredacted "${raw}".`);
            viewer.render();
          }
          return;
        }

        // Standard Lexicon term (blurb, description, or linked external journal page)
        if (viewer.termKey) {
          const allTerms = await GlossaryDB.getAllTerms();
          const term = allTerms[viewer.termKey];
          if (!term) return;

          let changed = false;
          if (term.linkedJournalUuid) {
            const linkedPage = await viewer._resolveLinkedJournalPage(term.linkedJournalUuid);
            const linkedHtml = linkedPage?.text?.content || "";
            if (redactRegex.test(linkedHtml)) {
              await linkedPage.update({ "text.content": linkedHtml.replace(redactRegex, raw) });
              changed = true;
            }
          }

          const updatedTerm = foundry.utils.deepClone(term);
          if (redactRegex.test(updatedTerm.blurb || "")) {
            updatedTerm.blurb = updatedTerm.blurb.replace(redactRegex, raw);
            changed = true;
          }
          if (redactRegex.test(updatedTerm.description || "")) {
            updatedTerm.description = updatedTerm.description.replace(redactRegex, raw);
            changed = true;
          }

          if (changed) {
            await GlossaryDB.setTerm(viewer.termKey, updatedTerm);
            ui.notifications.info(`Unredacted "${raw}" in ${term.name}.`);
            viewer.render();
          }
        }
        return;
      }

      // Case 2: Inside a Campaign Codex Card
      const codexCard = target.closest(".codex-pin-card[data-entity-key]");
      if (codexCard) {
        const key = codexCard.dataset.entityKey;
        const all = await CodexDB.getAllEntities();
        const ent = all[key];
        if (!ent) return;

        let changed = false;
        const nextPitch = ent.frontmatter?.pitch || "";
        const nextLore = ent.deepLore || "";
        const updated = foundry.utils.deepClone(ent);

        if (redactRegex.test(nextPitch)) {
          updated.frontmatter = { ...(updated.frontmatter || {}), pitch: nextPitch.replace(redactRegex, raw) };
          changed = true;
        }
        if (redactRegex.test(nextLore)) {
          updated.deepLore = nextLore.replace(redactRegex, raw);
          changed = true;
        }

        if (changed) {
          await CodexDB.saveEntity(key, updated);
          ui.notifications.info(`Unredacted "${raw}" in ${ent.name}.`);
          foundry.applications.instances.get("campaign-codex")?.render();
        }
        return;
      }

      // Case 3: Inside a native Foundry Journal Page
      const pageEl = target.closest("[data-page-id]");
      if (pageEl) {
        const pageId = pageEl.dataset.pageId;
        for (const j of game.journal.contents) {
          const page = j.pages.get(pageId);
          if (!page) continue;
          const content = page.text?.content || "";
          if (redactRegex.test(content)) {
            await page.update({ "text.content": content.replace(redactRegex, raw) });
            ui.notifications.info(`Unredacted "${raw}" in ${page.name}.`);
          }
          break;
        }
      }
    });
  },

  /**
   * Ensures locked Lexicon Archive pages have default ownership NONE (hidden from player Quick Insert)
   * and unlocked pages have default ownership OBSERVER (searchable in player Quick Insert).
   */
  async syncArchivePageOwnership() {
    if (!game.user?.isGM) return;
    const archive = await GlossaryDB.getArchiveJournal();
    if (!archive) return;

    const updates = [];
    for (const page of archive.pages) {
      const termData = page.getFlag("terminal-lexicon", "termData");
      if (!termData) continue;

      const desiredDefault = termData.encrypted
        ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
        : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
      const currentDefault = page.ownership?.default;

      if (currentDefault !== desiredDefault) {
        updates.push({
          _id: page.id,
          "ownership.default": desiredDefault
        });
      }
    }

    if (updates.length) {
      await archive.updateEmbeddedDocuments("JournalEntryPage", updates);
    }
  },

  /**
   * Intercepts raw JournalEntry / JournalEntryPage opens (such as Quick Insert results)
   * for Lexicon Archive pages and Codex Board cards, routing them into LexiconViewerApp
   * or CampaignCodexApp with zero flicker.
   */
  handleQuickInsertJournalRedirect(app, htmlOrEl, options = {}) {
    if (!game.settings.get("terminal-lexicon", "redirectQuickInsert")) return false;
    if (this.isNativeJournalBypassed(app)) return false;

    const doc = app?.document;
    if (!doc) return false;

    const el = htmlOrEl instanceof HTMLElement ? htmlOrEl : htmlOrEl?.[0] || app.element;
    const isPageSheet = doc.documentName === "JournalEntryPage";
    const journal = isPageSheet ? doc.parent : doc;
    if (!journal || journal.documentName !== "JournalEntry") return false;

    const isArchive = Boolean(journal.getFlag("terminal-lexicon", "isLexiconArchive"));
    const isCodex = Boolean(
      journal.getFlag("terminal-lexicon", "isCodexDatabase") ||
        journal.getFlag("terminal-lexicon", "isSharedCodexDatabase") ||
        journal.getFlag("terminal-lexicon", "isPlayerCodexDatabase")
    );

    if (!isArchive && !isCodex) return false;

    let targetPage = null;
    if (isPageSheet) {
      targetPage = doc;
    } else {
      const requestedPageId = options?.pageId || app?.options?.pageId || null;
      if (requestedPageId) {
        targetPage = journal.pages.get(requestedPageId) || null;
      }
    }

    // 1. Lexicon Archive Redirect
    if (isArchive) {
      // Opening the root Archive journal without a specific pageId (e.g. from Journal Directory)
      // stays native so users can browse the full book if they want.
      if (!targetPage) {
        app._lexAllowNativeSession = true;
        return false;
      }

      const termData = targetPage.getFlag("terminal-lexicon", "termData");
      if (!termData?.key) return false;

      const entry = this.lookup(termData.key);
      if (el?.style) el.style.display = "none";
      queueMicrotask(() => app.close({ animate: false }));

      if (entry?.encrypted && !game.user.isGM) {
        ui.notifications.warn("That Lexicon entry is locked.");
        return true;
      }

      LexiconViewerApp.open(termData.key);
      return true;
    }

    // 2. Campaign Codex Board Card Redirect
    if (isCodex) {
      if (el?.style) el.style.display = "none";
      queueMicrotask(() => app.close({ animate: false }));

      const entityData = targetPage?.getFlag("terminal-lexicon", "entityData") || null;
      const codexApp = CampaignCodexApp.open();

      if (entityData?.key) {
        const targetBoard = entityData.board;
        (async () => {
          if (targetBoard && codexApp.activeBoard !== "all" && codexApp.activeBoard !== targetBoard) {
            codexApp.activeBoard = targetBoard;
            await game.user?.setFlag("terminal-lexicon", "lastBoard", targetBoard);
            await codexApp.render({ force: true });
          }
          setTimeout(() => {
            codexApp._onFocusCard(null, { dataset: { entityKey: entityData.key } });
          }, 120);
        })();
      }
      return true;
    }

    return false;
  },

  initQuickInsertBridge() {
    // AppV2 JournalEntrySheet & PageSheet hooks (Foundry v13/v14)
    Hooks.on("renderJournalEntrySheet", (app, element, context, options) => {
      this.handleQuickInsertJournalRedirect(app, element, options);
    });
    Hooks.on("renderJournalEntryPageSheet", (app, element, context, options) => {
      this.handleQuickInsertJournalRedirect(app, element, options);
    });
    // Legacy AppV1 fallbacks
    Hooks.on("renderJournalSheet", (app, html) => {
      this.handleQuickInsertJournalRedirect(app, html, app?.options || {});
    });
    Hooks.on("renderJournalPageSheet", (app, html) => {
      this.handleQuickInsertJournalRedirect(app, html, app?.options || {});
    });

    // Clear native-session flag whenever an Archive Journal window is closed
    for (const closeHook of ["closeJournalEntrySheet", "closeJournalSheet"]) {
      Hooks.on(closeHook, (app) => {
        if (app?._lexAllowNativeSession) delete app._lexAllowNativeSession;
      });
    }

   // Keep Archive page ownership synced and re-decorate Quick Insert when pages change
   for (const pageHook of ["createJournalEntryPage", "updateJournalEntryPage"]) {
    Hooks.on(pageHook, (page, changes, options, userId) => {
      const isArchive = Boolean(page.parent?.getFlag("terminal-lexicon", "isLexiconArchive"));
      const isCodex = Boolean(
        page.parent?.getFlag("terminal-lexicon", "isCodexDatabase") ||
          page.parent?.getFlag("terminal-lexicon", "isSharedCodexDatabase") ||
          page.parent?.getFlag("terminal-lexicon", "isPlayerCodexDatabase")
      );

      if (game.user?.isGM && userId === game.user.id && isArchive) {
        const termData = page.getFlag("terminal-lexicon", "termData");
        if (termData) {
          const desiredDefault = termData.encrypted
            ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
            : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;

          if (page.ownership?.default !== desiredDefault) {
            page.update({ "ownership.default": desiredDefault });
          }
        }
      }

      if (isArchive || isCodex) {
        clearTimeout(this._qiSyncTimer);
        this._qiSyncTimer = setTimeout(() => this.syncQuickInsertIndex(), 200);
      }
    });
  }

  this._hookQuickInsertLifecycle();
},

/**
 * Hooks Quick Insert v3 open/toggle/forceIndex so Lexicon & Codex entries stay
 * deduplicated, cleanly named, and styled with their real icons automatically.
 */
_hookQuickInsertLifecycle() {
  const attach = () => {
    const QI = window.QuickInsert;
    if (!QI) return false;

    if (!QI._lexPatched) {
      QI._lexPatched = true;

      for (const methodName of ["open", "toggle"]) {
        if (typeof QI[methodName] === "function") {
          const orig = QI[methodName].bind(QI);
          QI[methodName] = (...args) => {
            try {
              this.syncQuickInsertIndex();
            } catch (err) {
              console.warn("Terminal Lexicon | Quick Insert sync failed:", err);
            }
            return orig(...args);
          };
        }
      }

      if (typeof QI.forceIndex === "function") {
        const origForce = QI.forceIndex.bind(QI);
        QI.forceIndex = (...args) => {
          const res = origForce(...args);
          Promise.resolve(res).finally(() => {
            setTimeout(() => this.syncQuickInsertIndex(), 150);
          });
          return res;
        };
      }
    }

    if (QI.hasIndex) {
      this.syncQuickInsertIndex();
      return true;
    }
    return false;
  };

  if (attach()) return;

  let attempts = 0;
  const poll = setInterval(() => {
    attempts++;
    if (attach() || attempts >= 25) {
      clearInterval(poll);
    }
  }, 400);
},

/**
 * Synchronous O(N) pass over Quick Insert's SearchLib index:
 * - Deduplicates external journal pages already linked to an accessible Lexicon entry.
 * - Shortens Lexicon & Codex page names so FuzzySort ranks them first.
 * - Applies custom Lexicon/Codex icons, colors, taglines, tooltips, and @g[...] links.
 */
syncQuickInsertIndex() {
  const QI = window.QuickInsert;
  const lib = QI?.searchLib;
  const everything = lib?.index?.everything;
  if (!QI || !lib || !Array.isArray(everything) || !everything.length) return;
  if (!game.settings.get("terminal-lexicon", "redirectQuickInsert")) return;

  const hasRegistry = this.registry.size > 0;
  const archive = game.journal.find((j) => j.getFlag("terminal-lexicon", "isLexiconArchive"));
  const archivePrefix = archive ? `${archive.uuid}.JournalEntryPage.` : null;

  const linkedUuidsToHide = new Set();
  const entryByPageUuid = new Map();

  if (hasRegistry) {
    for (const entry of this.registry.values()) {
      if (archivePrefix && entry.pageId) {
        entryByPageUuid.set(`${archivePrefix}${entry.pageId}`, entry);
      }
      if (entry.linkedJournalUuid && (!entry.encrypted || game.user?.isGM)) {
        linkedUuidsToHide.add(entry.linkedJournalUuid);
        try {
          const linkedDoc = fromUuidSync(entry.linkedJournalUuid);
          if (linkedDoc?.documentName === "JournalEntry") {
            const firstPage = linkedDoc.pages?.contents?.[0];
            if (firstPage?.uuid) linkedUuidsToHide.add(firstPage.uuid);
          }
        } catch {}
      }
    }
  }

  const codexJournals = game.journal.filter(
    (j) =>
      j.getFlag("terminal-lexicon", "isCodexDatabase") ||
      j.getFlag("terminal-lexicon", "isSharedCodexDatabase") ||
      j.getFlag("terminal-lexicon", "isPlayerCodexDatabase")
  );
  const boardNameMap = new Map();
  for (const cj of codexJournals) {
    const boards = cj.getFlag("terminal-lexicon", "boards") || [];
    for (const b of boards) {
      if (b?.id && b?.name) boardNameMap.set(b.id, b.name);
    }
  }

  const codexCardByUuid = new Map();
  for (const cj of codexJournals) {
    for (const page of cj.pages) {
      const entityData = page.getFlag("terminal-lexicon", "entityData");
      if (entityData?.key) {
        codexCardByUuid.set(page.uuid, {
          entity: entityData,
          boardName: boardNameMap.get(entityData.board) || "Board"
        });
      }
    }
  }

  if (!hasRegistry && !codexCardByUuid.size) return;

  const toRemove = [];
  const toReplace = [];

  for (const item of everything) {
    const uuid = item?.uuid;
    if (!uuid) continue;

    // 1. Hide duplicate external journal pages that back a Lexicon entry
    if (linkedUuidsToHide.has(uuid)) {
      toRemove.push(uuid);
      continue;
    }

    // 2. Decorate Lexicon Archive entries
    if (hasRegistry && archivePrefix && uuid.startsWith(archivePrefix)) {
      const entry = entryByPageUuid.get(uuid);
      if (!entry || (entry.encrypted && !game.user?.isGM)) {
        toRemove.push(uuid);
        continue;
      }

      const cat = getCategory(entry.category);
      const iconClass = entry.customIcon || cat.icon || "fa-solid fa-terminal";
      const accentColor = entry.encrypted ? "#ff3344" : cat.accentColor || "#00d2ff";
      const badgeText = entry.encrypted
        ? `Lexicon (Locked) · ${cat.label}`
        : `Lexicon · ${cat.label}`;
      const sig = `lex|${entry.name}|${iconClass}|${accentColor}|${badgeText}|${entry.key}`;

      if (item._lexQuickInsertSig !== sig) {
        item.name = entry.name;
        item._lexQuickInsertSig = sig;
        Object.defineProperty(item, "icon", {
          configurable: true,
          enumerable: true,
          get: () => `<i class="${iconClass} entity-icon" style="color: ${accentColor};"></i>`
        });
        Object.defineProperty(item, "tagline", {
          configurable: true,
          enumerable: true,
          get: () => badgeText
        });
        Object.defineProperty(item, "tooltip", {
          configurable: true,
          enumerable: true,
          get: () => {
            const cleanBlurb = String(entry.blurb || "").replace(/<[^>]+>/g, "").trim();
            return cleanBlurb ? `${badgeText} · ${cleanBlurb.slice(0, 140)}` : badgeText;
          }
        });
        Object.defineProperty(item, "journalLink", {
          configurable: true,
          enumerable: true,
          get: () => `@g[${entry.key}]`
        });
        toReplace.push(item);
      }
      continue;
    }

    // 3. Decorate Campaign Codex cards
    const codexHit = codexCardByUuid.get(uuid);
    if (codexHit) {
      const { entity, boardName } = codexHit;
      if (entity.hidden && !game.user?.isGM) {
        toRemove.push(uuid);
        continue;
      }

      const meta = CampaignCodexApp.TYPE_META[entity.type] || CampaignCodexApp.TYPE_META.note;
      const iconClass = entity.customIcon || meta.icon || "fa-solid fa-thumbtack";
      const accentColor = entity.customColor || meta.color || "#00d2ff";
      const badgeText = `Codex · ${boardName}`;
      const displayName = entity.name || item.name;
      const sig = `codex|${displayName}|${iconClass}|${accentColor}|${badgeText}`;

      if (item._lexQuickInsertSig !== sig) {
        item.name = displayName;
        item._lexQuickInsertSig = sig;
        Object.defineProperty(item, "icon", {
          configurable: true,
          enumerable: true,
          get: () => `<i class="${iconClass} entity-icon" style="color: ${accentColor};"></i>`
        });
        Object.defineProperty(item, "tagline", {
          configurable: true,
          enumerable: true,
          get: () => badgeText
        });
        Object.defineProperty(item, "tooltip", {
          configurable: true,
          enumerable: true,
          get: () => `Campaign Codex · ${boardName}`
        });
        toReplace.push(item);
      }
    }
  }

  for (const uuid of toRemove) {
    lib.removeItem(uuid);
  }
  for (const item of toReplace) {
    lib.replaceItem(item);
  }
}
};

Hooks.once("init", () => {
  game.modules.get("terminal-lexicon").api = CodexAPI;

  Handlebars.registerHelper("join", function (array, separator) {
    if (!Array.isArray(array)) return "";
    return array.join(typeof separator === "string" ? separator : ", ");
  });

  // Global Hotkey: K -> Toggle Campaign Codex / Pinboard (Available to GM & Players)
  game.keybindings.register("terminal-lexicon", "toggle-codex", {
    name: "Toggle Campaign Codex / Pinboard",
    hint: "Opens or closes the Tactical Pinboard & Party Corkboard.",
    editable: [{ key: "KeyK" }],
    onDown: () => {
      const existing = foundry.applications.instances.get("campaign-codex");
      if (existing && existing.rendered) {
        existing.close();
      } else {
        CampaignCodexApp.open();
      }
      return true;
    },
    restricted: false,
    precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL
  });

  // Global Hotkey: L -> GM opens Lexicon Matrix, Players open Read-Only Encyclopedia
  game.keybindings.register("terminal-lexicon", "toggle-lexicon", {
    name: "Toggle Terminal Lexicon / Player Encyclopedia",
    hint: "GMs toggle the Glossary Manager; Players toggle the Read-Only Encyclopedia.",
    editable: [{ key: "KeyL" }],
    onDown: () => {
      if (game.user.isGM) {
        const existing = foundry.applications.instances.get("lexicon-matrix");
        if (existing && existing.rendered) existing.close();
        else LexiconMatrixApp.open();
      } else {
        const existing = foundry.applications.instances.get("lexicon-encyclopedia");
        if (existing && existing.rendered) existing.close();
        else LexiconEncyclopediaApp.open();
      }
      return true;
    },
    restricted: false,
    precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL
  });

  game.settings.register("terminal-lexicon", "publicDictionary", {
    scope: "world",
    config: false,
    restricted: false,
    type: Object,
    default: {},
    onChange: (payload) => {
      window.TerminalLexicon.hydrate(payload || {});
      window.TerminalLexicon.syncQuickInsertIndex();
      foundry.applications.instances.get("lexicon-encyclopedia")?.render();
      foundry.applications.instances.get("lexicon-viewer")?.render();
    }
  });

  game.settings.register("terminal-lexicon", "customCategories", {
    scope: "world",
    config: false,
    restricted: true,
    type: Object,
    default: {},
    onChange: () => {
      syncDynamicCategoryStyles();
      window.TerminalLexicon.patchPendingElements(document.body);
      foundry.applications.instances.get("lexicon-matrix")?.render();
    }
  });

  game.settings.register("terminal-lexicon", "cardTemplates", {
    scope: "world",
    config: false,
    restricted: true,
    type: Object,
    default: {}
  });

  game.settings.register("terminal-lexicon", "redirectQuickInsert", {
    name: "Open Lexicon & Codex Results in Custom Viewers (Quick Insert)",
    hint: "Redirects Quick Insert and journal page links for Lexicon entries and Codex cards into the Lexicon Viewer or Campaign Codex instead of raw journal tabs.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register("terminal-lexicon", "disableTerminalFx", {
    name: "Low-Spec Mode (Disable UI Animations)",
    hint: "Kills glyph decryptions, CRT scanlines, and box shadows.",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (val) => {
      document.body.classList.toggle("lex-potato-mode", val);
    }
  });

  game.settings.register("terminal-lexicon", "alwaysAnimate", {
    name: "Always Play Decrypt Animation",
    hint: "Plays the terminal scramble on every hover instead of caching after the first view.",
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register("terminal-lexicon", "tooltipScale", {
    name: "Tooltip Scale & Font Size",
    hint: "Adjusts card width and text size for readability.",
    scope: "client",
    config: true,
    type: String,
    choices: {
      compact: "Compact (85%)",
      standard: "Standard (100%)",
      large: "Large (125%)",
      huge: "Extra Large (150%)"
    },
    default: "standard",
    onChange: (scale) => {
      document.body.classList.remove("lex-scale-compact", "lex-scale-standard", "lex-scale-large", "lex-scale-huge");
      document.body.classList.add(`lex-scale-${scale}`);
    }
  });

  game.settings.register("terminal-lexicon", "activeTheme", {
    name: "Visual Theme",
    hint: "Swaps UI styling between CRT Terminal, Bronze & Starlight, and Arcane Grimoire.",
    scope: "client",
    config: true,
    type: String,
    choices: {
      scifi: "Sci-Fi // CRT Terminal",
      astral: "Astral // Bronze & Starlight",
      fantasy: "Fantasy // Arcane Grimoire"
    },
    default: "scifi",
    onChange: (theme) => {
      document.body.classList.remove("lex-theme-scifi", "lex-theme-astral", "lex-theme-fantasy");
      document.body.classList.add(`lex-theme-${theme}`);
    }
  });

  CONFIG.TextEditor.enrichers.push(
    {
      pattern: /@g\[(?<key>[^\]]+)\](?:\{(?<label>[^}]+)\})?/gi,
      enricher: (match) => {
        return window.TerminalLexicon.createTermSpan(match.groups.key, match.groups.label);
      }
    },
    {
      pattern: /\[redact:(?<secret>[^\]]+)\]/gi,
      enricher: (match) => {
        return window.TerminalLexicon.createRedactedSpan(match.groups.secret);
      }
    }
  );
});

Hooks.once("ready", () => {
  syncDynamicCategoryStyles();

  if (game.settings.get("terminal-lexicon", "disableTerminalFx")) {
    document.body.classList.add("lex-potato-mode");
  }

  const activeTheme = game.settings.get("terminal-lexicon", "activeTheme") || "scifi";
  document.body.classList.remove("lex-theme-scifi", "lex-theme-astral", "lex-theme-fantasy");
  document.body.classList.add(`lex-theme-${activeTheme}`);

  const scale = game.settings.get("terminal-lexicon", "tooltipScale") || "standard";
  document.body.classList.add(`lex-scale-${scale}`);

  const payload = game.settings.get("terminal-lexicon", "publicDictionary") || {};
  window.TerminalLexicon.hydrate(payload);

  if (game.user.isGM) {
    GlossaryDB.migrateLegacyTermsIfNeeded()
      .then(() => window.TerminalLexicon.syncArchivePageOwnership())
      .then(() => GlossaryDB.getSanitizedPayload())
      .then((truePayload) => {
        window.TerminalLexicon.hydrate(truePayload);
        GlossaryDB.broadcastSync();
      });
  }

  TooltipManager.init();
  LexAutocomplete.init();
  window.TerminalLexicon.startDOMObserver();
  window.TerminalLexicon.initRedactionClickHandler();
  window.TerminalLexicon.initQuickInsertBridge();
  JournalAutoLinker.init();

  // Native Socket Listener: GM "Show to Players" Push-to-Table
  game.socket.on("module.terminal-lexicon", (data) => {
    if (!data || data.action !== "pushDossier" || !data.termKey) return;
    const entry = window.TerminalLexicon.lookup(data.termKey);
    if (!entry) return;
    if (entry.encrypted && !game.user.isGM) return;

    LexiconViewerApp.open(entry.key, null, { playDecrypt: true });
  });
});

Hooks.on("renderChatMessageHTML", async (message, html) => {
  const content = html.querySelector(".message-content");
  if (!content) return;
  const lower = content.innerHTML.toLowerCase();
  if (!lower.includes("@g[") && !lower.includes("[redact:")) return;

  const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
  content.innerHTML = await TextEditorImpl.enrichHTML(content.innerHTML, { async: true });
  window.TerminalLexicon.patchPendingElements(html);
});

Hooks.on("renderJournalDirectory", (app, html) => {
  const root = html instanceof HTMLElement ? html : html[0];
  const headerActions = root?.querySelector(".header-actions");
  if (!headerActions) return;

  const buttonGroup = document.createElement("div");
  buttonGroup.style.display = "flex";
  buttonGroup.style.gap = "4px";

  const lexButton = document.createElement("button");
  lexButton.type = "button";
  lexButton.classList.add("lex-matrix-launch-btn");
  if (game.user.isGM) {
    lexButton.innerHTML = '<i class="fa-solid fa-terminal"></i> Lexicon (L)';
    lexButton.addEventListener("click", () => LexiconMatrixApp.open());
  } else {
    lexButton.innerHTML = '<i class="fa-solid fa-book-atlas"></i> Lexicon (L)';
    lexButton.addEventListener("click", () => LexiconEncyclopediaApp.open());
  }
  buttonGroup.appendChild(lexButton);

  const codexButton = document.createElement("button");
  codexButton.type = "button";
  codexButton.classList.add("lex-matrix-launch-btn");
  codexButton.innerHTML = `<i class="fa-solid fa-book-journal-whills"></i> ${game.user.isGM ? "Codex (K)" : "Party Board (K)"}`;
  codexButton.addEventListener("click", () => CampaignCodexApp.open());
  buttonGroup.appendChild(codexButton);

  headerActions.appendChild(buttonGroup);
});