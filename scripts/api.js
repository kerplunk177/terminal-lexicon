import { CodexDB } from "./codex-db.js";
import { CodexEditorApp } from "./apps/codex-editor.js";
import { LexiconViewerApp } from "./apps/lexicon-viewer.js";
import { LexiconMatrixApp } from "./apps/lexicon-matrix.js";
import { TooltipManager } from "./ui/tooltip-manager.js";

export class CodexAPI {
  /**
   * ==========================================
   * ATLAS SVG MAP INTEGRATION BRIDGE
   * ==========================================
   * Call these directly from your Atlas module's SVG region listeners:
   * const lexApi = game.modules.get("terminal-lexicon")?.api;
   */

  /**
   * Spawns a Terminal Lexicon hover card anchored to an SVG map element or mouse event.
   */
  static async hoverAtlasRegion(eventOrElement, lexiconKey) {
    if (!lexiconKey) return;
    const anchor = eventOrElement?.currentTarget || eventOrElement?.target || eventOrElement;
    const entry = window.TerminalLexicon.lookup(lexiconKey);
    if (!entry || !anchor) return;

    clearTimeout(TooltipManager.closeTimer);
    TooltipManager.pruneStack(0);
    await TooltipManager.spawnCard(entry, entry.key, anchor, 0);
  }

  /**
   * Dismisses active hover cards when the cursor leaves an Atlas SVG region.
   */
  static leaveAtlasRegion() {
    clearTimeout(TooltipManager.closeTimer);
    TooltipManager.closeTimer = setTimeout(() => {
      TooltipManager.clearAll();
    }, TooltipManager.GRACE_PERIOD_MS);
  }

  /**
   * Left-click handler for Atlas SVG regions: Opens the Dossier readout for players/GMs.
   * Returns true if the record existed in Terminal Lexicon, or false so Atlas can fall back.
   */
  static openAtlasRegion(lexiconKey) {
    if (!lexiconKey) return false;
    const entry = window.TerminalLexicon.lookup(lexiconKey);
    if (!entry) return false;

    TooltipManager.clearAll();
    LexiconViewerApp.open(entry.key);
    return true;
  }

  /**
   * Right-click handler for Atlas SVG regions (GM): Opens the Lexicon Matrix editor
   * (or pre-fills a new Location entry if the region hasn't been written yet).
   */
  static editAtlasRegion(lexiconKey, defaultRegionName = "") {
    if (!game.user.isGM || !lexiconKey) return false;
    TooltipManager.clearAll();
    LexiconMatrixApp.open(lexiconKey, defaultRegionName);
    return true;
  }

  /**
   * ==========================================
   * PF2E NPC ARCHITECT INTEGRATION BRIDGE
   * ==========================================
   */
  static async establishLoreLink(payload) {
    if (!payload.architectId) {
      ui.notifications.error("Codex API: Missing Architect ID.");
      return null;
    }

    const allEntities = await CodexDB.getAllEntities();
    const existing = Object.values(allEntities).find((e) => e.linkedArchitectId === payload.architectId);
    if (existing) {
      ui.notifications.info(`Codex: Lore file already exists for ${payload.name}. Opening...`);
      new CodexEditorApp(existing).render({ force: true });
      return existing.key;
    }

    const saveKey = payload.name.trim().toLowerCase().replace(/[\s\-]+/g, "_");
    const newLoreEntity = {
      key: saveKey,
      name: payload.name,
      type: payload.entityType,
      linkedArchitectId: payload.architectId,
      metadata: {
        tags: payload.metadata?.tags || [],
        origin: "",
        allegiance: payload.metadata?.parentFaction || "",
        pillar: ""
      },
      frontmatter: {
        pitch: payload.shortPitch || "",
        hooks: []
      },
      deepLore: "<p>Initial records established from Architect database...</p>",
      exportToLexicon: false
    };

    await CodexDB.saveEntity(saveKey, newLoreEntity);
    ui.notifications.success(`Codex: Established secure lore file for ${payload.name}`);
    new CodexEditorApp(newLoreEntity).render({ force: true });
    return saveKey;
  }

  static async manifestToArchitect(codexKey) {
    const entity = (await CodexDB.getAllEntities())[codexKey];
    if (!entity) return;

    const architectAPI = game.modules.get("pf2e-npc-architect")?.api;
    if (!architectAPI) {
      return ui.notifications.error("Codex API: NPC Architect module is missing or inactive.");
    }

    const payload = {
      codexId: entity.key,
      entityType: entity.type,
      name: entity.name,
      shortPitch: entity.frontmatter?.pitch || "",
      thumbnail: "icons/svg/book.svg",
      metadata: {
        parentFaction: entity.metadata?.allegiance || "Unaligned",
        affiliation: "Neutral",
        tags: entity.metadata?.tags || []
      }
    };

    const newArchitectId = await architectAPI.manifestEntity(payload);
    if (newArchitectId) {
      entity.linkedArchitectId = newArchitectId;
      await CodexDB.saveEntity(entity.key, entity);
      ui.notifications.success("Codex: Successfully bound lore file to new Architect entity.");
    }
  }
  /**
   * Universal handoff for Bespoke Atlas Regions & Pins:
   * 1) Checks if targetId or regionName exists in Terminal Lexicon.
   * 2) Otherwise, if a Foundry JournalEntryPage was resolved, opens it inside LexiconViewerApp!
   */
  static openAtlasTarget({ targetId, name, pageDoc, atlasMeta } = {}) {
    TooltipManager.clearAll();

    // Check by targetId first (handles @g[key], raw key, or page title)
    if (targetId) {
      const cleanId = targetId.replace(/^@g\[|\]$/gi, "").trim();
      const byId = window.TerminalLexicon.lookup(cleanId);
      if (byId) {
        LexiconViewerApp.open(byId.key, atlasMeta);
        return true;
      }
    }

    // Check by Region / Pin Name
    if (name) {
      const byName = window.TerminalLexicon.lookup(name);
      if (byName) {
        LexiconViewerApp.open(byName.key, atlasMeta);
        return true;
      }
    }

    // Fallback: Render the resolved JournalEntryPage inside our Terminal Lexicon Dossier window
    if (pageDoc) {
      LexiconViewerApp.openExternalJournalPage(pageDoc, atlasMeta);
      return true;
    }

    return false;
  }
}