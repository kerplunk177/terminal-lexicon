import { getCategory } from "../config.js";
import { GlossaryDB } from "../db.js";
import { CodexDB } from "../codex-db.js";
import { DecryptFX } from "../ui/decrypt-fx.js";
import { LexiconMatrixApp } from "./lexicon-matrix.js";
import { CampaignCodexApp } from "./campaign-codex.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class LexiconViewerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(termKey, options = {}) {
    super(options);
    this.termKey = termKey;
    this.externalDoc = options.externalDoc || null;
    this.atlasMeta = options.atlasMeta || null;
  }

  static DEFAULT_OPTIONS = {
    id: "lexicon-viewer",
    classes: ["lex-matrix-window", "lex-viewer-window"],
    tag: "div",
    window: {
      title: "Terminal Lexicon // Entry Readout",
      icon: "fa-solid fa-book-open-reader",
      resizable: true
    },
    position: {
      width: 580,
      height: 540
    },
    actions: {
      toggleLock: LexiconViewerApp.prototype._onToggleLock,
      editEntry: LexiconViewerApp.prototype._onEditEntry,
      copyTag: LexiconViewerApp.prototype._onCopyTag,
      openNativeJournal: LexiconViewerApp.prototype._onOpenNativeJournal,
      locateOnAtlas: LexiconViewerApp.prototype._onLocateOnAtlas,
      pinToCodex: LexiconViewerApp.prototype._onPinToCodex
    }
  };

  static PARTS = {
    main: {
      template: "modules/terminal-lexicon/templates/lexicon-viewer.hbs",
      scrollable: [".lex-viewer-shell"]
    }
  };

  static open(termKey, atlasMeta = null) {
    const entry = window.TerminalLexicon.lookup(termKey);
    if (!entry) return null;

    const existing = foundry.applications.instances.get("lexicon-viewer");
    if (existing) {
      existing.termKey = entry.key;
      existing.externalDoc = null;
      existing.atlasMeta = atlasMeta;
      existing.render({ force: true });
      return existing;
    }

    return new this(entry.key, { atlasMeta }).render({ force: true });
  }

  static openExternalJournalPage(pageDoc, atlasMeta = null) {
    if (!pageDoc) return null;

    const matchingEntry = window.TerminalLexicon.lookup(pageDoc.name);
    if (matchingEntry) {
      return this.open(matchingEntry.key, atlasMeta);
    }

    const existing = foundry.applications.instances.get("lexicon-viewer");
    if (existing) {
      existing.termKey = null;
      existing.externalDoc = pageDoc;
      existing.atlasMeta = atlasMeta;
      existing.render({ force: true });
      return existing;
    }

    return new this(null, { externalDoc: pageDoc, atlasMeta }).render({ force: true });
  }

  _hasAtlasLocation(name, key) {
    if (!window.AtlasApplication) return false;
    const atlasJournal = game.journal?.getName("Atlas Database");
    if (!atlasJournal) return false;

    const cleanName = (name || "").trim().toLowerCase();
    const cleanKey = (key || "").trim().toLowerCase();

    for (const page of atlasJournal.pages) {
      const regions = page.getFlag("atlas", "regions") || [];
      const pins = page.getFlag("atlas", "pins") || [];
      const matchRegion = regions.some(
        (r) =>
          r.name?.trim().toLowerCase() === cleanName ||
          r.journalTarget?.trim().toLowerCase() === cleanKey ||
          r.journalTarget?.trim().toLowerCase() === cleanName
      );
      if (matchRegion) return true;

      const matchPin = pins.some(
        (p) =>
          p.name?.trim().toLowerCase() === cleanName ||
          p.journalTarget?.trim().toLowerCase() === cleanKey ||
          p.journalTarget?.trim().toLowerCase() === cleanName
      );
      if (matchPin) return true;
    }
    return false;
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

  async _prepareContext() {
    const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;

    // MODE 1: Rendering an external JournalEntryPage directly (e.g. from Atlas)
    if (this.externalDoc && !this.termKey) {
      const page = this.externalDoc;
      const category = getCategory("location")
      const rawHtml = GlossaryDB.formatProseToHtml(page.text?.content || "");
      const enrichedDescription = rawHtml
        ? await TextEditorImpl.enrichHTML(rawHtml, { async: true })
        : "";
      const slugKey = page.name.trim().toLowerCase().replace(/[\s\-]+/g, "_");

      return {
        isExternal: true,
        key: slugKey,
        pageId: page.id,
        name: page.name,
        category,
        displayIcon: category.icon,
        encrypted: false,
        aliases: [],
        tags: this.atlasMeta?.regionType ? [this.atlasMeta.regionType.toUpperCase()] : ["ATLAS"],
        atlasStats: this.atlasMeta?.stats || [],
        enrichedBlurb: "",
        enrichedDescription,
        hasDescription: Boolean(enrichedDescription),
        canLocateOnAtlas: true,
        isGM: game.user.isGM
      };
    }

    // MODE 2: Standard Terminal Lexicon Entry
    const entry = window.TerminalLexicon.lookup(this.termKey);
    if (!entry) {
      return { notFound: true };
    }

    const category = getCategory(entry.category) || LEXICON_CATEGORIES.faction;
    const displayIcon = entry.customIcon || category.icon;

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

    // If an external Journal Page is linked, pull its rich HTML content directly!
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

    return {
      isExternal: false,
      key: entry.key,
      pageId: page?.id || "",
      linkedJournalUuid,
      name: entry.name,
      category,
      displayIcon,
      encrypted: entry.encrypted,
      aliases: entry.aliases || [],
      tags: entry.tags || [],
      atlasStats: this.atlasMeta?.stats || [],
      enrichedBlurb,
      enrichedDescription,
      hasDescription: Boolean(formattedDesc && formattedDesc.trim()),
      canLocateOnAtlas: Boolean(this.atlasMeta) || this._hasAtlasLocation(entry.name, entry.key),
      isGM: game.user.isGM
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const html = this.element;

    window.TerminalLexicon.patchPendingElements(html);

    const cipherTarget = html.querySelector(".lex-encrypted-cipher");
    if (cipherTarget) {
      DecryptFX.renderEncrypted(cipherTarget, 160);
    }
  }

  async _onToggleLock(event, target) {
    if (!game.user.isGM || !this.termKey) return;
    const entry = window.TerminalLexicon.lookup(this.termKey);
    if (!entry) return;

    await GlossaryDB.toggleEncryption(this.termKey, !entry.encrypted);
    this.render();
    foundry.applications.instances.get("lexicon-matrix")?.render();
  }

  async _onEditEntry(event, target) {
    if (!game.user.isGM) return;

    // If viewing an external Atlas journal page, link it directly into the Lexicon!
    if (this.externalDoc && !this.termKey) {
      const page = this.externalDoc;
      const slugKey = page.name.trim().toLowerCase().replace(/[\s\-]+/g, "_");
      await GlossaryDB.setTerm(slugKey, {
        name: page.name.trim(),
        category: "location",
        customIcon: "fa-solid fa-location-crosshairs",
        aliases: [],
        tags: ["Atlas"],
        blurb: this.atlasMeta?.summary || `Sector record linked from World Atlas.`,
        description: "",
        linkedJournalUuid: page.uuid,
        encrypted: false
      });
      this.termKey = slugKey;
      this.externalDoc = null;
      this.render();
      LexiconMatrixApp.open(slugKey);
      return;
    }

    if (this.termKey) {
      LexiconMatrixApp.open(this.termKey);
    }
  }

  _onCopyTag(event, target) {
    const key = this.termKey || this.externalDoc?.name?.trim().toLowerCase().replace(/[\s\-]+/g, "_");
    if (!key) return;
    const tag = `@g[${key}]`;
    game.clipboard.copyPlainText(tag);
    ui.notifications.info(`Terminal Lexicon: Copied ${tag} to clipboard.`);
  }

  async _onOpenNativeJournal(event, target) {
    if (this.externalDoc) {
      if (this.externalDoc.parent) {
        this.externalDoc.parent.sheet.render(true, { pageId: this.externalDoc.id });
      } else {
        this.externalDoc.sheet?.render(true);
      }
      return;
    }

    const entry = window.TerminalLexicon.lookup(this.termKey);
    if (entry?.linkedJournalUuid) {
      const linkedPage = await this._resolveLinkedJournalPage(entry.linkedJournalUuid);
      if (linkedPage) {
        if (linkedPage.parent) {
          linkedPage.parent.sheet.render(true, { pageId: linkedPage.id });
        } else {
          linkedPage.sheet?.render(true);
        }
        return;
      }
    }

    const archive = await GlossaryDB.getArchiveJournal();
    if (!archive) return;
    archive.sheet.render(true, { pageId: entry?.pageId });
  }

  async _onLocateOnAtlas(event, target) {
    if (typeof window.AtlasApplication?.focusLocation === "function") {
      const query = this.termKey || this.externalDoc?.name;
      const entry = window.TerminalLexicon.lookup(this.termKey);
      await window.AtlasApplication.focusLocation(entry?.name || query, this.atlasMeta?.mapId);
    }
  }

  async _onPinToCodex(event, target) {
    if (!game.user.isGM) return;
    const entry = this.termKey ? window.TerminalLexicon.lookup(this.termKey) : null;
    const name = entry ? entry.name : this.externalDoc?.name || "Location";
    const key = (this.termKey || name).trim().toLowerCase().replace(/[\s\-]+/g, "_");

    let description = "";
    if (this.externalDoc) {
      description = this.externalDoc.text?.content || "";
    } else if (entry?.linkedJournalUuid) {
      const linkedPage = await this._resolveLinkedJournalPage(entry.linkedJournalUuid);
      description = linkedPage?.text?.content || `<p>@UUID[${entry.linkedJournalUuid}]</p>`;
    } else {
      const archive = await GlossaryDB.getArchiveJournal();
      const page = archive?.pages.get(entry?.pageId);
      description = GlossaryDB.formatProseToHtml(
        page?.getFlag(GlossaryDB.FLAG_SCOPE, "termData")?.description || ""
      );
    }

    const codexApp = foundry.applications.instances.get("campaign-codex");
    const targetBoard = codexApp && codexApp.activeBoard !== "all" ? codexApp.activeBoard : "session-prep";

    await CodexDB.saveEntity(key, {
      key,
      name,
      type: "location",
      board: targetBoard,
      customIcon: entry?.customIcon || "fa-solid fa-location-crosshairs",
      x: 60,
      y: 60,
      width: 380,
      baseWidth: 380,
      fontScale: 1,
      z: 50,
      collapsed: false,
      imageUrl: this.atlasMeta?.dossierImage || "",
      hideImage: !this.atlasMeta?.dossierImage,
      metadata: {
        tags: entry?.tags?.length ? entry.tags : ["Atlas"],
        origin: this.atlasMeta?.summary || "",
        allegiance: "",
        pillar: ""
      },
      frontmatter: {
        pitch: entry?.blurb || `<p>@g[${key}]{${name}}</p>`,
        hooks: []
      },
      deepLore: description,
      exportToLexicon: false
    });

    ui.notifications.info(`Pinned "${name}" to Campaign Codex (${targetBoard}).`);
    CampaignCodexApp.open();
  }
}