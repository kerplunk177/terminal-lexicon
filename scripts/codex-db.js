import { GM_SCREEN_PRESETS, CODEX_BOARD_TEMPLATES } from "./config.js";

export class CodexDB {
  static FLAG_SCOPE = "terminal-lexicon";
  static JOURNAL_NAME = ".world-codex-data";
  static SHARED_JOURNAL_NAME = ".world-codex-shared";
  static PLAYER_JOURNAL_PREFIX = ".world-codex-user-";

  static DEFAULT_PRIVATE_BOARDS = [
    { id: "session-prep", name: "Session Prep", icon: "fa-solid fa-clipboard-list", defaultTemplate: "prep", visibility: "gm", shared: false, stageWidth: 2400, stageHeight: 1600 },
    { id: "combat-screen", name: "Combat Screen", icon: "fa-solid fa-skull-crossbones", defaultTemplate: "combat", visibility: "gm", shared: false, stageWidth: 2400, stageHeight: 1600 },
    { id: "exploration-screen", name: "Exploration & Downtime", icon: "fa-solid fa-compass", defaultTemplate: "exploration", visibility: "gm", shared: false, stageWidth: 2400, stageHeight: 1600 },
    { id: "world-lore", name: "World & Factions", icon: "fa-solid fa-globe", defaultTemplate: "blank", visibility: "gm", shared: false, stageWidth: 2400, stageHeight: 1600 }
  ];

  static DEFAULT_SHARED_BOARDS = [
    {
      id: "party-board",
      name: "Party Corkboard",
      icon: "fa-solid fa-people-group",
      defaultTemplate: "blank",
      visibility: "party",
      shared: true,
      stageWidth: 2400,
      stageHeight: 1600
    }
  ];

  static DEFAULT_CALENDAR = {
    day: 1,
    dateLabel: "Campaign Start",
    timeOfDay: "Morning",
    weather: "Clear",
    events: []
  };

  /**
   * Private GM JournalEntry (Ownership: NONE - Invisible to all players).
   */
  static async getPrivateJournal() {
    if (!game.user.isGM) return null;
    let journal = game.journal.find((j) => j.getFlag(this.FLAG_SCOPE, "isCodexDatabase"));
    if (!journal) {
      journal = await JournalEntry.create({
        name: this.JOURNAL_NAME,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        flags: {
          [this.FLAG_SCOPE]: {
            isCodexDatabase: true,
            version: "2.4",
            boards: this.DEFAULT_PRIVATE_BOARDS,
            activeBoard: "session-prep"
          }
        }
      });
    }
    return journal;
  }

  /**
   * Shared Collaborative JournalEntry (Ownership: OWNER - All players & GM).
   */
  static async getSharedJournal() {
    let journal = game.journal.find((j) => j.getFlag(this.FLAG_SCOPE, "isSharedCodexDatabase"));
    if (!journal && game.user.isGM) {
      journal = await JournalEntry.create({
        name: this.SHARED_JOURNAL_NAME,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
        flags: {
          [this.FLAG_SCOPE]: {
            isSharedCodexDatabase: true,
            version: "2.4",
            boards: this.DEFAULT_SHARED_BOARDS
          }
        }
      });

      await journal.createEmbeddedDocuments("JournalEntryPage", [
        {
          name: "Party Corkboard Guide",
          type: "text",
          text: {
            content:
              "<p>[ ] Track leads, rumors, and suspect connections</p>\n<p>[ ] Double-click empty space to drop a quick note</p>\n<p>[ ] Right-click any card to string connection threads!</p>",
            format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML
          },
          flags: {
            [this.FLAG_SCOPE]: {
              entityData: {
                key: "party_conspiracy_welcome",
                name: "Party Corkboard Guide",
                type: "note",
                board: "party-board",
                customIcon: "fa-solid fa-diagram-project",
                customColor: "#00d2ff",
                x: 40,
                y: 40,
                width: 400,
                baseWidth: 400,
                fontScale: 1,
                z: 10,
                collapsed: false,
                metadata: { tags: ["Party"], origin: "", allegiance: "", pillar: "" },
                frontmatter: {
                  pitch: "Shared party workspace. Double-click empty space to create a note, or drag Actors, Items, and Clues here.",
                  hooks: []
                }
              }
            }
          }
        }
      ]);
    }
    return journal;
  }

  /**
   * Player-Specific Private JournalEntry (Ownership: NONE default, OWNER for the assigned player).
   * Only the GM and that specific player ever receive this journal from the server.
   */
  static async getPlayerJournal(userId, createIfMissing = false) {
    if (!userId) return null;
    let journal = game.journal.find(
      (j) =>
        j.getFlag(this.FLAG_SCOPE, "isPlayerCodexDatabase") &&
        j.getFlag(this.FLAG_SCOPE, "ownerUserId") === userId
    );

    if (!journal && createIfMissing && game.user.isGM) {
      const targetUser = game.users.get(userId);
      const label = targetUser ? targetUser.name : userId;
      journal = await JournalEntry.create({
        name: `${this.PLAYER_JOURNAL_PREFIX}${label}`,
        ownership: {
          default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE,
          [userId]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER
        },
        flags: {
          [this.FLAG_SCOPE]: {
            isPlayerCodexDatabase: true,
            ownerUserId: userId,
            version: "2.4",
            boards: []
          }
        }
      });
    }
    return journal;
  }

  /**
   * Returns all Codex journals visible to the current user.
   */
  static async getAccessibleJournals() {
    const journals = [];
    if (game.user.isGM) {
      const priv = await this.getPrivateJournal();
      if (priv) journals.push(priv);
    }

    const shared = await this.getSharedJournal();
    if (shared) journals.push(shared);

    if (game.user.isGM) {
      for (const j of game.journal.contents) {
        if (j.getFlag(this.FLAG_SCOPE, "isPlayerCodexDatabase")) {
          journals.push(j);
        }
      }
    } else {
      const mine = await this.getPlayerJournal(game.user.id, false);
      if (mine) journals.push(mine);
    }

    return journals;
  }

  static _findPageByKey(journal, rawKey) {
    if (!journal || !rawKey) return null;
    const cleanKey = rawKey.trim().toLowerCase().replace(/[\s\-]+/g, "_");
    return journal.pages.find(
      (p) => p.getFlag(this.FLAG_SCOPE, "entityData")?.key === cleanKey
    );
  }

  static async _locatePageAcrossJournals(rawKey) {
    const journals = await this.getAccessibleJournals();
    for (const journal of journals) {
      const page = this._findPageByKey(journal, rawKey);
      if (page) return { journal, page };
    }
    return { journal: null, page: null };
  }

  /**
   * Resolves which JournalEntry a board's visible (non-hidden) cards belong in.
   */
  static async getJournalForBoard(boardObjOrId, createPlayerJournal = false) {
    let board = typeof boardObjOrId === "object" ? boardObjOrId : null;
    if (!board && typeof boardObjOrId === "string") {
      const allBoards = await this.getBoards();
      board = allBoards.find((b) => b.id === boardObjOrId) || null;
    }

    if (!board) {
      return game.user.isGM ? await this.getPrivateJournal() : await this.getSharedJournal();
    }

    const vis = board.visibility || (board.shared ? "party" : "gm");
    if (vis === "party") {
      return await this.getSharedJournal();
    }
    if (vis === "player" && board.ownerUserId) {
      return await this.getPlayerJournal(board.ownerUserId, createPlayerJournal);
    }
    return game.user.isGM ? await this.getPrivateJournal() : await this.getSharedJournal();
  }

  static async getCalendar() {
    const shared = await this.getSharedJournal();
    if (!shared) return foundry.utils.deepClone(this.DEFAULT_CALENDAR);
    const cal = shared.getFlag(this.FLAG_SCOPE, "calendar");
    return cal
      ? foundry.utils.mergeObject(foundry.utils.deepClone(this.DEFAULT_CALENDAR), cal)
      : foundry.utils.deepClone(this.DEFAULT_CALENDAR);
  }

  static async saveCalendar(calData) {
    const shared = await this.getSharedJournal();
    if (!shared) return;
    await shared.setFlag(this.FLAG_SCOPE, "calendar", calData);
  }

  static async migrateLegacyEntitiesIfNeeded() {
    if (!game.user.isGM) return;
    const journal = await this.getPrivateJournal();
    await this.getSharedJournal();
    if (!journal) return;

    const alreadyMigrated = journal.getFlag(this.FLAG_SCOPE, "migratedToPagesV2");
    if (!alreadyMigrated) {
      const legacyEntities = journal.getFlag(this.FLAG_SCOPE, "entities") || {};
      const entries = Object.entries(legacyEntities);

      if (entries.length > 0) {
        await this.importEntities(legacyEntities);
        ui.notifications.info(`Campaign Codex: Migrated ${entries.length} records to native Journal Pages.`);
      }
      await journal.unsetFlag(this.FLAG_SCOPE, "entities");
      await journal.setFlag(this.FLAG_SCOPE, "migratedToPagesV2", true);
    }

    const seededTemplates = journal.getFlag(this.FLAG_SCOPE, "seededDefaultBoardsV21");
    if (!seededTemplates) {
      const currentBoards = foundry.utils.deepClone(journal.getFlag(this.FLAG_SCOPE, "boards") || []);
      for (const defBoard of this.DEFAULT_PRIVATE_BOARDS) {
        if (!currentBoards.some((b) => b.id === defBoard.id)) {
          currentBoards.push(defBoard);
        }
      }
      const hasGmScreenCards = journal.pages.some(
        (p) => p.getFlag(this.FLAG_SCOPE, "entityData")?.board === "gm-screen"
      );
      const cleanedBoards = hasGmScreenCards
        ? currentBoards
        : currentBoards.filter((b) => b.id !== "gm-screen");

      await journal.setFlag(this.FLAG_SCOPE, "boards", cleanedBoards);

      for (const defBoard of this.DEFAULT_PRIVATE_BOARDS) {
        if (defBoard.defaultTemplate && defBoard.defaultTemplate !== "blank") {
          const hasCardsOnBoard = journal.pages.some(
            (p) => p.getFlag(this.FLAG_SCOPE, "entityData")?.board === defBoard.id
          );
          if (!hasCardsOnBoard) {
            await this.populateBoardFromTemplate(defBoard.id, defBoard.defaultTemplate);
          }
        }
      }

      await journal.setFlag(this.FLAG_SCOPE, "seededDefaultBoardsV21", true);
    }
  }

  static async populateBoardFromTemplate(boardId, templateId) {
    const template = CODEX_BOARD_TEMPLATES[templateId];
    if (!template || !Array.isArray(template.cards) || !template.cards.length) return;

    const batch = {};
    let z = 15;

    for (const item of template.cards) {
      if (item.presetId) {
        const preset = GM_SCREEN_PRESETS[item.presetId];
        if (!preset) continue;
        const key = `${item.presetId}_${boardId}`.replace(/[\s\-]+/g, "_");
        batch[key] = {
          key,
          name: preset.name,
          type: "rule",
          board: boardId,
          customIcon: preset.customIcon || "fa-solid fa-scale-balanced",
          x: item.x ?? 20,
          y: item.y ?? 20,
          width: item.width ?? preset.width ?? 360,
          baseWidth: item.width ?? preset.width ?? 360,
          fontScale: 1,
          z: z++,
          collapsed: false,
          metadata: { tags: ["GM Screen", "Rules"], origin: "", allegiance: "", pillar: "" },
          frontmatter: { pitch: preset.pitch || "", hooks: [] },
          deepLore: preset.deepLore || "",
          exportToLexicon: false
        };
      } else {
        const slug = item.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
        const key = `${slug}_${boardId}`.replace(/[\s\-]+/g, "_");
        batch[key] = {
          key,
          name: item.name,
          type: item.type || "note",
          board: boardId,
          customIcon: item.customIcon || "fa-solid fa-note-sticky",
          customColor: item.customColor || "",
          x: item.x ?? 20,
          y: item.y ?? 20,
          width: item.width ?? 350,
          baseWidth: item.width ?? 350,
          fontScale: 1,
          z: z++,
          collapsed: false,
          metadata: { tags: ["Prep"], origin: "", allegiance: "", pillar: "" },
          frontmatter: { pitch: item.pitch || "", hooks: [] },
          deepLore: item.deepLore || "",
          exportToLexicon: false
        };
      }
    }

    await this.importEntities(batch);
  }

  /**
   * Returns all accessible boards across GM-Private, Player-Private, and Party-Shared containers.
   */
  static async getBoards() {
    const result = [];
    const seenIds = new Set();

    const pushBoards = (list, defaultVis, defaultOwner = null) => {
      if (!Array.isArray(list)) return;
      for (const b of list) {
        if (!b || !b.id || seenIds.has(b.id)) continue;
        seenIds.add(b.id);
        const vis = b.visibility || defaultVis;
        const ownerId = b.ownerUserId || defaultOwner || null;
        const ownerUser = ownerId ? game.users.get(ownerId) : null;
        result.push({
          ...b,
          visibility: vis,
          shared: vis === "party",
          ownerUserId: ownerId,
          ownerName: ownerUser ? ownerUser.name : "",
          isPersonal: vis === "player",
          canTogglePartyShare:
            game.user.isGM || (Boolean(ownerId) && ownerId === game.user.id)
        });
      }
    };

    if (game.user.isGM) {
      const priv = await this.getPrivateJournal();
      const privBoards = priv?.getFlag(this.FLAG_SCOPE, "boards") || this.DEFAULT_PRIVATE_BOARDS;
      pushBoards(privBoards, "gm", null);

      // Include all player-assigned private boards
      for (const j of game.journal.contents) {
        if (!j.getFlag(this.FLAG_SCOPE, "isPlayerCodexDatabase")) continue;
        const ownerId = j.getFlag(this.FLAG_SCOPE, "ownerUserId");
        const pBoards = j.getFlag(this.FLAG_SCOPE, "boards") || [];
        pushBoards(pBoards, "player", ownerId);
      }
    } else {
      // Players see their own private boards first
      const myJournal = await this.getPlayerJournal(game.user.id, false);
      if (myJournal) {
        const myBoards = myJournal.getFlag(this.FLAG_SCOPE, "boards") || [];
        pushBoards(myBoards, "player", game.user.id);
      }
    }

    const shared = await this.getSharedJournal();
    const sharedBoards = shared?.getFlag(this.FLAG_SCOPE, "boards") || this.DEFAULT_SHARED_BOARDS;
    pushBoards(sharedBoards, "party", null);

    return result;
  }

  /**
   * Persists board definitions into their respective storage journals based on visibility & ownerUserId.
   */
  static async saveBoards(boards) {
    const gmList = [];
    const partyList = [];
    const byPlayer = new Map();

    for (const b of boards) {
      const vis = b.visibility || (b.shared ? "party" : "gm");
      const clean = {
        id: b.id,
        name: b.name,
        icon: b.icon || "fa-solid fa-thumbtack",
        visibility: vis,
        shared: vis === "party",
        ownerUserId: b.ownerUserId || null,
        isCorkboard: Boolean(b.isCorkboard),
        stageWidth: b.stageWidth || 2400,
        stageHeight: b.stageHeight || 1600,
        zones: Array.isArray(b.zones) ? b.zones : []
      };

      if (vis === "party") {
        partyList.push(clean);
      } else if (vis === "player" && clean.ownerUserId) {
        if (!byPlayer.has(clean.ownerUserId)) byPlayer.set(clean.ownerUserId, []);
        byPlayer.get(clean.ownerUserId).push(clean);
      } else if (game.user.isGM) {
        gmList.push(clean);
      }
    }

    const sharedJournal = await this.getSharedJournal();
    if (sharedJournal) {
      await sharedJournal.setFlag(this.FLAG_SCOPE, "boards", partyList);
    }

    if (game.user.isGM) {
      const privJournal = await this.getPrivateJournal();
      if (privJournal) {
        await privJournal.setFlag(this.FLAG_SCOPE, "boards", gmList);
      }
      // Update all existing player journals (including clearing boards if a board was shared/deleted)
      for (const j of game.journal.contents) {
        if (!j.getFlag(this.FLAG_SCOPE, "isPlayerCodexDatabase")) continue;
        const uid = j.getFlag(this.FLAG_SCOPE, "ownerUserId");
        const list = byPlayer.get(uid) || [];
        await j.setFlag(this.FLAG_SCOPE, "boards", list);
        byPlayer.delete(uid);
      }
      // Provision any brand-new player journals needed
      for (const [uid, list] of byPlayer.entries()) {
        const pj = await this.getPlayerJournal(uid, true);
        if (pj) await pj.setFlag(this.FLAG_SCOPE, "boards", list);
      }
    } else {
      // Non-GM player updating their own personal journal
      const myJournal = await this.getPlayerJournal(game.user.id, false);
      if (myJournal) {
        const myList = byPlayer.get(game.user.id) || [];
        await myJournal.setFlag(this.FLAG_SCOPE, "boards", myList);
      }
    }
  }

  /**
   * Persists the Section Zones array for a single board.
   */
  static async saveBoardZones(boardId, zones) {
    if (!boardId || boardId === "all") return;
    const allBoards = foundry.utils.deepClone(await this.getBoards());
    const target = allBoards.find((b) => b.id === boardId);
    if (!target) return;
    target.zones = Array.isArray(zones) ? zones : [];
    await this.saveBoards(allBoards);
  }

  /**
   * Changes a board's visibility ("gm", "player", or "party") and migrates all non-hidden cards
   * into the appropriate journal container. Hidden GM clues stay securely in .world-codex-data!
   */
  static async setBoardVisibility(boardId, nextVisibility, ownerUserId = null) {
    const allBoards = foundry.utils.deepClone(await this.getBoards());
    const board = allBoards.find((b) => b.id === boardId);
    if (!board) return null;

    const effectiveOwner = ownerUserId !== undefined && ownerUserId !== null ? ownerUserId : board.ownerUserId;

    // Permission check: non-GMs can only toggle their own assigned board between "player" and "party"
    if (!game.user.isGM) {
      if (board.ownerUserId !== game.user.id) return null;
      if (!["player", "party"].includes(nextVisibility)) return null;
    }

    const fromJournal = await this.getJournalForBoard(board, false);

    board.visibility = nextVisibility;
    board.shared = nextVisibility === "party";
    if (effectiveOwner) board.ownerUserId = effectiveOwner;
    if (nextVisibility === "gm") board.ownerUserId = null;

    // Ensure destination journal exists before saving boards and migrating pages
    const toJournal = await this.getJournalForBoard(board, game.user.isGM);
    await this.saveBoards(allBoards);

    if (fromJournal && toJournal && fromJournal.id !== toJournal.id) {
      const pagesToMove = fromJournal.pages.filter((p) => {
        const meta = p.getFlag(this.FLAG_SCOPE, "entityData");
        return meta?.board === boardId && !meta?.hidden;
      });

      if (pagesToMove.length) {
        const createData = pagesToMove.map((p) => {
          const obj = p.toObject();
          delete obj._id;
          delete obj.ownership;
          return obj;
        });
        await toJournal.createEmbeddedDocuments("JournalEntryPage", createData);
        await fromJournal.deleteEmbeddedDocuments(
          "JournalEntryPage",
          pagesToMove.map((p) => p.id)
        );
      }
    }

    return board;
  }

  /**
   * Backwards-compatible wrapper for toggling a board between private and party-shared.
   */
  static async toggleBoardShared(boardId) {
    const allBoards = await this.getBoards();
    const board = allBoards.find((b) => b.id === boardId);
    if (!board) return false;

    let nextVis = "party";
    if (board.visibility === "party") {
      nextVis = board.ownerUserId ? "player" : "gm";
    }
    const updated = await this.setBoardVisibility(boardId, nextVis, board.ownerUserId);
    return updated?.visibility === "party";
  }

  static async getAllEntities() {
    if (game.user.isGM) {
      await this.migrateLegacyEntitiesIfNeeded();
    }

    const entities = {};
    const journals = await this.getAccessibleJournals();

    for (const journal of journals) {
      const isSharedJournal = Boolean(journal.getFlag(this.FLAG_SCOPE, "isSharedCodexDatabase"));
      const isPlayerJournal = Boolean(journal.getFlag(this.FLAG_SCOPE, "isPlayerCodexDatabase"));

      for (const page of journal.pages) {
        const data = page.getFlag(this.FLAG_SCOPE, "entityData");
        if (!data || !data.key) continue;

        entities[data.key] = {
          ...data,
          pageId: page.id,
          isShared: isSharedJournal,
          isPlayerOwned: isPlayerJournal,
          hidden: Boolean(data.hidden),
          name: page.name,
          deepLore: page.text?.content ?? data.deepLore ?? ""
        };
      }
    }
    return entities;
  }

  /**
   * Saves or updates a card, automatically routing hidden GM clues into .world-codex-data
   * and visible cards into the board's assigned container (GM, Player Private, or Party Shared).
   */
  static async saveEntity(key, data) {
    const cleanKey = key.trim().toLowerCase().replace(/[\s\-]+/g, "_");
    const targetBoard = data.board || (game.user.isGM ? "session-prep" : "party-board");
    const isHidden = Boolean(data.hidden) && game.user.isGM;

    const targetJournal = isHidden
      ? await this.getPrivateJournal()
      : await this.getJournalForBoard(targetBoard, game.user.isGM);

    if (!targetJournal) return;

    // Remove any stale copy from other accessible journals (e.g. when revealing a hidden clue or moving boards)
    const accessible = await this.getAccessibleJournals();
    for (const j of accessible) {
      if (j.id === targetJournal.id) continue;
      const oldPage = this._findPageByKey(j, cleanKey);
      if (oldPage) await oldPage.delete();
    }

    const deepLore = data.deepLore || "";
    const metaCopy = foundry.utils.deepClone(data);
    metaCopy.key = cleanKey;
    metaCopy.board = targetBoard;
    metaCopy.hidden = isHidden;
    delete metaCopy.deepLore;

    const existingPage = this._findPageByKey(targetJournal, cleanKey);

    if (existingPage) {
      await existingPage.update({
        name: data.name || cleanKey,
        "text.content": deepLore,
        [`flags.${this.FLAG_SCOPE}.entityData`]: metaCopy
      });
    } else {
      await targetJournal.createEmbeddedDocuments("JournalEntryPage", [
        {
          name: data.name || cleanKey,
          type: "text",
          text: {
            content: deepLore,
            format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML
          },
          flags: {
            [this.FLAG_SCOPE]: {
              entityData: metaCopy
            }
          }
        }
      ]);
    }
  }

  /**
   * GM-only: Flips a card between Hidden (stored in .world-codex-data) and Revealed
   * (migrated into the board's player or shared journal so it pops live onto their corkboard).
   */
  static async toggleCardHidden(key) {
    if (!game.user.isGM) return null;
    const all = await this.getAllEntities();
    const entity = all[key];
    if (!entity) return null;

    const nextHidden = !entity.hidden;
    await this.saveEntity(key, {
      ...entity,
      hidden: nextHidden
    });
    return nextHidden;
  }

  static async updateEntityQuickProps(key, partialProps) {
    // If hidden status or board assignment is changing, route through full saveEntity so journal migration happens
    if ("hidden" in partialProps || "board" in partialProps) {
      const all = await this.getAllEntities();
      if (!all[key]) return;
      await this.saveEntity(key, foundry.utils.mergeObject(foundry.utils.deepClone(all[key]), partialProps));
      return;
    }

    const { page } = await this._locatePageAcrossJournals(key);
    if (!page) return;

    const currentMeta = page.getFlag(this.FLAG_SCOPE, "entityData") || {};
    const updatedMeta = foundry.utils.mergeObject(foundry.utils.deepClone(currentMeta), partialProps);

    await page.update({
      [`flags.${this.FLAG_SCOPE}.entityData`]: updatedMeta
    });
  }

  static async batchUpdateQuickProps(updatesByKey) {
    if (!updatesByKey || typeof updatesByKey !== "object") return;

    const updatesByJournal = new Map();

    for (const [key, partialProps] of Object.entries(updatesByKey)) {
      const { journal, page } = await this._locatePageAcrossJournals(key);
      if (!journal || !page) continue;

      const currentMeta = page.getFlag(this.FLAG_SCOPE, "entityData") || {};
      const updatedMeta = foundry.utils.mergeObject(foundry.utils.deepClone(currentMeta), partialProps);

      if (!updatesByJournal.has(journal)) updatesByJournal.set(journal, []);
      updatesByJournal.get(journal).push({
        _id: page.id,
        [`flags.${this.FLAG_SCOPE}.entityData`]: updatedMeta
      });
    }

    for (const [journal, embeddedUpdates] of updatesByJournal.entries()) {
      if (embeddedUpdates.length) {
        await journal.updateEmbeddedDocuments("JournalEntryPage", embeddedUpdates);
      }
    }
  }

  static async importEntities(entitiesObject) {
    if (!entitiesObject || typeof entitiesObject !== "object") return;
    for (const [rawKey, item] of Object.entries(entitiesObject)) {
      if (!item || typeof item !== "object") continue;
      const cleanKey = rawKey.trim().toLowerCase().replace(/[\s\-]+/g, "_");
      await this.saveEntity(cleanKey, { ...item, key: cleanKey });
    }
  }

  static async deleteEntity(key) {
    const { page } = await this._locatePageAcrossJournals(key);
    if (page) {
      await page.delete();
    }
  }
}