import { getAllCategories, getCategory } from "../config.js";
import { GlossaryDB } from "../db.js";
import { CodexDB } from "../codex-db.js";
import { CampaignCodexApp } from "./campaign-codex.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class LexiconEncyclopediaApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.selectedCategory = "all";
    this.selectedTag = "";
    this.selectedKey = null;
    this.searchQuery = "";
  }

  static DEFAULT_OPTIONS = {
    id: "lexicon-encyclopedia",
    classes: ["lex-matrix-window", "lex-encyclopedia-window"],
    tag: "div",
    window: {
      title: "Campaign Lexicon // Player Encyclopedia",
      icon: "fa-solid fa-book-atlas",
      resizable: true
    },
    position: {
      width: 940,
      height: 640
    }
  };

  static PARTS = {
    main: {
      template: "modules/terminal-lexicon/templates/lexicon-encyclopedia.hbs",
      scrollable: [".lex-rail", ".lex-term-list", ".lex-editor-pane"]
    }
  };

  static open(targetKey = null) {
    const existing = foundry.applications.instances.get("lexicon-encyclopedia");
    const app = existing || new this();

    if (targetKey) {
      const entry = window.TerminalLexicon.lookup(targetKey);
      if (entry && !entry.encrypted) {
        app.selectedKey = entry.key;
      }
    }

    app.render({ force: true });
    return app;
  }

  async _resolveLinkedJournalPage(uuid) {
    if (!uuid) return null;
    try {
      const doc = await fromUuid(uuid);
      if (!doc) return null;
      if (doc.documentName === "JournalEntryPage") return doc;
      if (doc.documentName === "JournalEntry") return doc.pages?.contents?.[0] || null;
    } catch {}
    return null;
  }

  async _findUnlockedBacklinks(targetKey, unlockedMap) {
    const backlinks = [];
    if (!targetKey) return backlinks;

    const targetEntry = unlockedMap.get(targetKey);
    const matchKeys = new Set([targetKey.toLowerCase()]);
    if (targetEntry?.aliases) {
      for (const a of targetEntry.aliases) {
        const clean = a.trim().toLowerCase();
        if (clean) {
          matchKeys.add(clean);
          matchKeys.add(clean.replace(/\s+/g, "_"));
        }
      }
    }

    const pattern = /@g\[([^\]]+)\]/gi;
    const textMatchesTarget = (txt) => {
      if (!txt || !txt.toLowerCase().includes("@g[")) return false;
      pattern.lastIndex = 0;
      let m;
      while ((m = pattern.exec(txt)) !== null) {
        const found = m[1].trim().toLowerCase();
        if (matchKeys.has(found) || matchKeys.has(found.replace(/\s+/g, "_"))) {
          return true;
        }
      }
      return false;
    };

    // 1. Scan other unlocked Lexicon entries
    const archive = await GlossaryDB.getArchiveJournal();
    for (const [k, item] of unlockedMap.entries()) {
      if (k === targetKey) continue;
      let fullText = item.blurb || "";
      const page = archive?.pages.get(item.pageId);
      if (page) {
        const fd = page.getFlag(GlossaryDB.FLAG_SCOPE, "termData") || {};
        fullText += " " + (fd.description || "");
      }
      if (textMatchesTarget(fullText)) {
        const cat = getCategory(item.category);
        backlinks.push({
          source: "lexicon",
          key: k,
          name: item.name,
          icon: item.customIcon || cat.icon,
          color: cat.accentColor,
          badge: cat.terminalCode
        });
      }
    }

    // 2. Scan Codex cards accessible to this player (Party & Personal boards only)
    const allCards = await CodexDB.getAllEntities();
    const boards = await CodexDB.getBoards();
    const boardMap = Object.fromEntries(boards.map((b) => [b.id, b.name]));

    for (const [cKey, ent] of Object.entries(allCards)) {
      if (ent.hidden) continue;
      const combined = `${ent.frontmatter?.pitch || ""} ${ent.deepLore || ""}`;
      if (textMatchesTarget(combined)) {
        const meta = CampaignCodexApp.TYPE_META[ent.type] || CampaignCodexApp.TYPE_META.note;
        backlinks.push({
          source: "codex",
          key: cKey,
          boardId: ent.board,
          name: ent.name,
          icon: ent.customIcon || meta.icon,
          color: ent.customColor || meta.color,
          badge: boardMap[ent.board] || "Board"
        });
      }
    }

    backlinks.sort((a, b) => a.name.localeCompare(b.name));
    return backlinks;
  }

  async _prepareContext() {
    const allCategories = getAllCategories();
    const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;

    // Collect strictly unlocked entries from the hydrated public registry
    const unlockedMap = new Map();
    const categoryCounts = {};
    const tagCounts = new Map();

    for (const [key, item] of window.TerminalLexicon.registry.entries()) {
      if (item.encrypted) continue;
      unlockedMap.set(key, item);

      const catId = item.category || "faction";
      categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;

      if (Array.isArray(item.tags)) {
        for (const t of item.tags) {
          const clean = String(t || "").trim();
          if (!clean) continue;
          const lower = clean.toLowerCase();
          if (!tagCounts.has(lower)) tagCounts.set(lower, { tag: clean, lower, count: 0 });
          tagCounts.get(lower).count++;
        }
      }
    }

    const termsArray = [];
    for (const [key, item] of unlockedMap.entries()) {
      if (this.selectedCategory !== "all" && item.category !== this.selectedCategory) {
        continue;
      }
      if (this.selectedTag) {
        const itemTagsLower = (item.tags || []).map((t) => String(t).trim().toLowerCase());
        if (!itemTagsLower.includes(this.selectedTag)) continue;
      }

      const catObj = getCategory(item.category);
      const displayIcon = item.customIcon || catObj.icon;
      const searchBlob = [
        key,
        item.name || "",
        ...(item.aliases || []),
        ...(item.tags || [])
      ].join(" ").toLowerCase();

      termsArray.push({
        key,
        ...item,
        displayIcon,
        categoryObj: catObj,
        searchBlob
      });
    }

    termsArray.sort((a, b) => a.name.localeCompare(b.name));

    // Auto-select first unlocked entry if nothing is selected yet
    if ((!this.selectedKey || !unlockedMap.has(this.selectedKey)) && termsArray.length > 0) {
      this.selectedKey = termsArray[0].key;
    }

    let activeEntry = null;
    if (this.selectedKey && unlockedMap.has(this.selectedKey)) {
      const entry = unlockedMap.get(this.selectedKey);
      const catObj = getCategory(entry.category);

      let rawDescription = "";
      let linkedJournalUuid = entry.linkedJournalUuid || "";
      const archive = await GlossaryDB.getArchiveJournal();
      const page =
        archive?.pages.get(entry.pageId) ||
        archive?.pages.find((p) => p.getFlag(GlossaryDB.FLAG_SCOPE, "termData")?.key === entry.key);

      if (page) {
        const flagData = page.getFlag(GlossaryDB.FLAG_SCOPE, "termData") || {};
        rawDescription = flagData.description || "";
        if (!linkedJournalUuid && flagData.linkedJournalUuid) {
          linkedJournalUuid = flagData.linkedJournalUuid;
        }
      }

      if (linkedJournalUuid) {
        const linkedPage = await this._resolveLinkedJournalPage(linkedJournalUuid);
        if (linkedPage?.text?.content) {
          rawDescription = linkedPage.text.content;
        }
      }

      const formattedBlurb = GlossaryDB.formatProseToHtml(entry.blurb || "");
      const formattedDesc = GlossaryDB.formatProseToHtml(rawDescription || "");

      const enrichedBlurb = formattedBlurb
        ? await TextEditorImpl.enrichHTML(formattedBlurb, { async: true })
        : "";
      const enrichedDescription = formattedDesc
        ? await TextEditorImpl.enrichHTML(formattedDesc, { async: true })
        : "";

      const backlinks = await this._findUnlockedBacklinks(this.selectedKey, unlockedMap);

      activeEntry = {
        key: entry.key,
        pageId: page?.id || "",
        linkedJournalUuid,
        name: entry.name,
        category: catObj,
        displayIcon: entry.customIcon || catObj.icon,
        aliases: entry.aliases || [],
        tags: entry.tags || [],
        enrichedBlurb,
        enrichedDescription,
        hasDescription: Boolean(formattedDesc && formattedDesc.trim()),
        backlinks
      };
    }

    const categories = Object.values(allCategories)
      .map((c) => ({
        ...c,
        count: categoryCounts[c.id] || 0
      }))
      .filter((c) => c.count > 0 || this.selectedCategory === c.id);

    const allTags = [...tagCounts.values()]
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .map((t) => ({
        ...t,
        active: this.selectedTag === t.lower
      }));

    return {
      totalUnlocked: unlockedMap.size,
      categories,
      allTags,
      selectedCategory: this.selectedCategory,
      selectedTag: this.selectedTag,
      searchQuery: this.searchQuery,
      terms: termsArray,
      activeEntry
    };
  }

  _applySearchFilter(html) {
    const q = (this.searchQuery || "").trim().toLowerCase();
    html.querySelectorAll(".lex-term-row").forEach((row) => {
      const blob = row.dataset.search || "";
      row.style.display = !q || blob.includes(q) ? "" : "none";
    });
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const html = this.element;

    window.TerminalLexicon.patchPendingElements(html);
    this._applySearchFilter(html);

    html.querySelectorAll(".lex-filter-item").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        this.selectedCategory = e.currentTarget.dataset.category;
        this.render();
      });
    });

    html.querySelectorAll(".lex-encyc-tag-filter").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const tag = e.currentTarget.dataset.tagLower || "";
        this.selectedTag = this.selectedTag === tag ? "" : tag;
        this.render();
      });
    });

    html.querySelector(".lex-search-input")?.addEventListener("input", (e) => {
      this.searchQuery = e.target.value;
      this._applySearchFilter(html);
    });

    html.querySelectorAll(".lex-term-row").forEach((row) => {
      row.addEventListener("click", () => {
        this.selectedKey = row.dataset.key;
        this.render();
      });
    });

    // Clickable Backlinks inside the Reading Pane
    html.querySelectorAll(".lex-backlink-item").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const source = btn.dataset.source;
        const targetKey = btn.dataset.key;

        if (source === "lexicon") {
          this.selectedCategory = "all";
          this.selectedTag = "";
          this.selectedKey = targetKey;
          this.render();
        } else if (source === "codex") {
          const boardId = btn.dataset.boardId;
          const codexApp = CampaignCodexApp.open();
          if (boardId && codexApp.activeBoard !== "all" && codexApp.activeBoard !== boardId) {
            codexApp.activeBoard = boardId;
            await game.user?.setFlag("terminal-lexicon", "lastBoard", boardId);
            await codexApp.render({ force: true });
          }
          setTimeout(() => {
            codexApp._onFocusCard(e, { dataset: { entityKey: targetKey } });
          }, 80);
        }
      });
    });

    // Open in Native Foundry Journal
    html.querySelector(".lex-encyc-open-journal")?.addEventListener("click", async () => {
      const entry = window.TerminalLexicon.lookup(this.selectedKey);
      if (!entry) return;
      if (entry.linkedJournalUuid) {
        const linked = await this._resolveLinkedJournalPage(entry.linkedJournalUuid);
        if (linked) {
          if (linked.parent) linked.parent.sheet.render(true, { pageId: linked.id });
          else linked.sheet?.render(true);
          return;
        }
      }
      const archive = await GlossaryDB.getArchiveJournal();
      if (archive) window.TerminalLexicon.openNativeJournal(archive, { pageId: entry.pageId });
    });
  }
}