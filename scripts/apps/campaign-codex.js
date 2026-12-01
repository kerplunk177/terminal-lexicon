import { CodexDB } from "../codex-db.js";
import { GlossaryDB } from "../db.js";
import { CodexEditorApp } from "./codex-editor.js";
import { CodexMinimap } from "../ui/codex-minimap.js";
import { GM_SCREEN_PRESETS, CODEX_BOARD_TEMPLATES, LEXICON_ICON_LIBRARY } from "../config.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export class CampaignCodexApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static activeContextMenu = null;

  static COMMON_CONDITIONS = [
    { slug: "off-guard", label: "Off-Guard" },
    { slug: "frightened", label: "Frightened" },
    { slug: "prone", label: "Prone" },
    { slug: "grabbed", label: "Grabbed" },
    { slug: "restrained", label: "Restrained" },
    { slug: "slowed", label: "Slowed" },
    { slug: "stunned", label: "Stunned" },
    { slug: "sickened", label: "Sickened" },
    { slug: "clumsy", label: "Clumsy" },
    { slug: "enfeebled", label: "Enfeebled" },
    { slug: "stupefied", label: "Stupefied" },
    { slug: "dazzled", label: "Dazzled" },
    { slug: "blinded", label: "Blinded" },
    { slug: "unconscious", label: "Unconscious" }
  ];

  static THREAD_COLORS = [
    { color: "#e03c3c", label: "Red Yarn (Lead / Suspect)" },
    { color: "#e3b341", label: "Gold (Money / Motive)" },
    { color: "#00d2ff", label: "Cyan (Intel / Route)" },
    { color: "#2ecc71", label: "Green (Confirmed / Ally)" },
    { color: "#a370f7", label: "Violet (Arcane / VIP)" },
    { color: "#dbe2ea", label: "White (Neutral)" }
  ];

  constructor(options = {}) {
    super(options);
    const savedBoard = game.user?.getFlag("terminal-lexicon", "lastBoard");
    const savedDrawer = game.user?.getFlag("terminal-lexicon", "drawerOpen");
    const savedMinimap = game.user?.getFlag("terminal-lexicon", "minimapOpen");
    this.activeBoard = savedBoard || (game.user?.isGM ? "session-prep" : "party-board");
    this.searchQuery = "";
    this.typeFilter = "all";
    this.activeTags = new Set();
    this.tagFilterMode = "spotlight"; // "spotlight" (dims others) | "hide" (hides others)
    this.topZ = 10;
    this.zoomScale = 1.0;
    this.drawerOpen = savedDrawer !== undefined ? Boolean(savedDrawer) : true;
    this.minimapOpen = savedMinimap !== undefined ? Boolean(savedMinimap) : false;
    this.linkingFromKey = null;
    this.selectedKeys = new Set();
    this.undoStack = [];
    this.redoStack = [];
    this._boundHistoryKeyDown = null;
    this._threadMetaCache = new Map();
    this._activeBoardIsCorkboard = false;
    this._isInteracting = false;
    this._posSaveTimer = null;
    this._camSaveTimer = null;
  }

  static DEFAULT_OPTIONS = {
    id: "campaign-codex",
    classes: ["lex-matrix-window", "codex-window"],
    title: "Campaign Codex // Pinboard & Case Boards",
    window: {
      icon: "fa-solid fa-book-journal-whills",
      resizable: true
    },
    position: {
      width: 1240,
      height: 820
    },
    actions: {
      toggleDrawer: CampaignCodexApp.prototype._onToggleDrawer,
      toggleMinimap: CampaignCodexApp.prototype._onToggleMinimap,
      createZone: CampaignCodexApp.prototype._onCreateZone,
      editZone: CampaignCodexApp.prototype._onEditZone,
      deleteZone: CampaignCodexApp.prototype._onDeleteZone,
      switchBoard: CampaignCodexApp.prototype._onSwitchBoard,
      createBoard: CampaignCodexApp.prototype._onCreateBoard,
      deleteBoard: CampaignCodexApp.prototype._onDeleteBoard,
      toggleActiveBoardShare: CampaignCodexApp.prototype._onToggleActiveBoardShare,
      expandBoardRight: CampaignCodexApp.prototype._onExpandBoardRight,
      expandBoardDown: CampaignCodexApp.prototype._onExpandBoardDown,
      resetBoardSize: CampaignCodexApp.prototype._onResetBoardSize,
      toggleSpotlightTag: CampaignCodexApp.prototype._onToggleSpotlightTag,
      clearSpotlightTags: CampaignCodexApp.prototype._onClearSpotlightTags,
      toggleTagFilterMode: CampaignCodexApp.prototype._onToggleTagFilterMode,
      quickAddTag: CampaignCodexApp.prototype._onQuickAddTag,
      focusCard: CampaignCodexApp.prototype._onFocusCard,
      quickPinRule: CampaignCodexApp.prototype._onQuickPinRule,
      pinPartyCard: CampaignCodexApp.prototype._onPinPartyCard,
      pinCheckCard: CampaignCodexApp.prototype._onPinCheckCard,
      pinCalendarCard: CampaignCodexApp.prototype._onPinCalendarCard,
      stepCalendarDay: CampaignCodexApp.prototype._onStepCalendarDay,
      stepWorldClock: CampaignCodexApp.prototype._onStepWorldClock,
      cycleTimeOfDay: CampaignCodexApp.prototype._onCycleTimeOfDay,
      addCalendarEvent: CampaignCodexApp.prototype._onAddCalendarEvent,
      removeCalendarEvent: CampaignCodexApp.prototype._onRemoveCalendarEvent,
      throwQuickCheck: CampaignCodexApp.prototype._onThrowQuickCheck,
      copyQuickCheck: CampaignCodexApp.prototype._onCopyQuickCheck,
      rollPartyBlind: CampaignCodexApp.prototype._onRollPartyBlind,
      openActorSheet: CampaignCodexApp.prototype._onOpenActorSheet,
      openConditionMenu: CampaignCodexApp.prototype._onOpenConditionMenu,
      launchEncounter: CampaignCodexApp.prototype._onLaunchEncounter,
      createCard: CampaignCodexApp.prototype._onCreateCard,
      editEntity: CampaignCodexApp.prototype._onEditEntity,
      toggleCollapse: CampaignCodexApp.prototype._onToggleCollapse,
      toggleCardHidden: CampaignCodexApp.prototype._onToggleCardHidden,
      toggleCardLock: CampaignCodexApp.prototype._onToggleCardLock,
      undoAction: CampaignCodexApp.prototype._onUndoAction,
      redoAction: CampaignCodexApp.prototype._onRedoAction,
      removeCard: CampaignCodexApp.prototype._onRemoveCard,
      broadcastCard: CampaignCodexApp.prototype._onBroadcastCard,
      execCardMacro: CampaignCodexApp.prototype._onExecCardMacro,
      toggleCardAudio: CampaignCodexApp.prototype._onToggleCardAudio,
      rollCardTable: CampaignCodexApp.prototype._onRollCardTable,
      tidyBoard: CampaignCodexApp.prototype._onTidyBoard,
      resetZoom: CampaignCodexApp.prototype._onResetZoom,
      cycleTheme: CampaignCodexApp.prototype._onCycleTheme,
      shareImage: CampaignCodexApp.prototype._onShareImage,
      exportCodex: CampaignCodexApp.prototype._onExportCodex,
      importCodex: CampaignCodexApp.prototype._onImportCodex
    }
  };

  static PARTS = {
    dashboard: {
      template: "modules/terminal-lexicon/templates/codex-pillars.hbs",
      scrollable: [".codex-pinboard-canvas", ".codex-drawer-scroll"]
    }
  };

  static TYPE_META = {
    note: { label: "Note", icon: "fa-solid fa-note-sticky", color: "#e3b341" },
    handout: { label: "Image", icon: "fa-solid fa-image", color: "#ff7b00" },
    rule: { label: "Rules", icon: "fa-solid fa-scale-balanced", color: "#2ecc71" },
    check: { label: "Quick Check", icon: "fa-solid fa-dice-d20", color: "#00d2ff" },
    party: { label: "Party", icon: "fa-solid fa-users", color: "#00d2ff" },
    calendar: { label: "Calendar", icon: "fa-solid fa-calendar-days", color: "#e3b341" },
    npc: { label: "NPC", icon: "fa-solid fa-id-badge", color: "#a370f7" },
    faction: { label: "Faction", icon: "fa-solid fa-building-columns", color: "#00d2ff" },
    location: { label: "Location", icon: "fa-solid fa-location-crosshairs", color: "#2ecc71" },
    pillar: { label: "Pillar", icon: "fa-solid fa-monument", color: "#d4af37" }
  };

  static SWATCH_PALETTE = [
    { color: "#ff3344", label: "Crimson / Hostile" },
    { color: "#ff7b00", label: "Amber" },
    { color: "#e3b341", label: "Gold / Lead" },
    { color: "#2ecc71", label: "Emerald / Confirmed" },
    { color: "#00d2ff", label: "Cyan / Intel" },
    { color: "#a370f7", label: "Violet / VIP" },
    { color: "#d49b54", label: "Bronze" },
    { color: "", label: "Reset to Default" }
  ];

  _initializeApplicationOptions(options) {
    const opts = super._initializeApplicationOptions(options);
    const savedPos = game.user?.getFlag("terminal-lexicon", "codexWindowPos");
    if (savedPos) {
      if (savedPos.width) opts.position.width = savedPos.width;
      if (savedPos.height) opts.position.height = savedPos.height;
      if (Number.isFinite(savedPos.top)) opts.position.top = savedPos.top;
      if (Number.isFinite(savedPos.left)) opts.position.left = savedPos.left;
    }
    return opts;
  }

  setPosition(position) {
    const pos = super.setPosition(position);
    if (pos && game.user) {
      clearTimeout(this._posSaveTimer);
      this._posSaveTimer = setTimeout(() => {
        game.user.setFlag("terminal-lexicon", "codexWindowPos", {
          width: pos.width,
          height: pos.height,
          top: pos.top,
          left: pos.left
        });
      }, 300);
    }
    return pos;
  }

  async close(options) {
    clearTimeout(this._posSaveTimer);
    clearTimeout(this._camSaveTimer);
    if (this._boundHistoryKeyDown) {
      window.removeEventListener("keydown", this._boundHistoryKeyDown, true);
      this._boundHistoryKeyDown = null;
    }
    if (this.position && game.user) {
      await game.user.setFlag("terminal-lexicon", "codexWindowPos", {
        width: this.position.width,
        height: this.position.height,
        top: this.position.top,
        left: this.position.left
      });
    }
    await this._saveCameraStateImmediate();
    await game.user?.setFlag("terminal-lexicon", "lastBoard", this.activeBoard);
    return super.close(options);
  }

  _scheduleSaveCameraState() {
    clearTimeout(this._camSaveTimer);
    this._camSaveTimer = setTimeout(() => {
      this._saveCameraStateImmediate();
    }, 250);
  }

  async _saveCameraStateImmediate() {
    if (!this.element || !game.user) return;
    const canvas = this.element.querySelector(".codex-pinboard-canvas");
    if (!canvas) return;
    const allCams = foundry.utils.deepClone(game.user.getFlag("terminal-lexicon", "codexCameras") || {});
    allCams[this.activeBoard] = {
      scrollLeft: Math.round(canvas.scrollLeft || 0),
      scrollTop: Math.round(canvas.scrollTop || 0),
      zoom: this.zoomScale
    };
    await game.user.setFlag("terminal-lexicon", "codexCameras", allCams);
  }

  static open() {
    const existing = foundry.applications.instances.get("campaign-codex");
    if (existing) {
      existing.render({ force: true });
      return existing;
    }
    return new this().render({ force: true });
  }

  _isDefaultPlaceholderImg(img) {
    if (!img || typeof img !== "string") return true;
    const lower = img.toLowerCase();
    return (
      lower.includes("mystery-man") ||
      lower.startsWith("icons/svg/") ||
      lower.includes("/default-icons/") ||
      lower.includes("systems/pf2e/icons/default-icons")
    );
  }

  _injectInteractiveWidgets(rawText) {
    if (!rawText) return "";
    let todoIdx = 0;
    let clockIdx = 0;

    let processed = rawText.replace(/\[clock:(\d+)\/(\d+)(?::([^\]]*))?\]/gi, (match, curStr, maxStr, labelStr) => {
      const current = Math.max(0, parseInt(curStr, 10) || 0);
      const max = Math.max(1, parseInt(maxStr, 10) || 4);
      const clamped = Math.min(current, max);
      const label = (labelStr || "Progress Clock").trim();
      const idx = clockIdx++;
      const svg = this._buildClockSVG(clamped, max, 28);

      return `
        <span class="codex-clock-widget" data-clock-idx="${idx}" data-current="${clamped}" data-max="${max}" data-label="${label}" title="Left-Click: +1 Segment // Right-Click: -1 Segment">
          <span class="codex-clock-svg-wrap">${svg}</span>
          <span class="codex-clock-meta">
            <strong class="codex-clock-title">${label}</strong>
            <span class="codex-clock-count">${clamped} / ${max}</span>
          </span>
          <button type="button" class="codex-clock-chat-btn" data-clock-idx="${idx}" title="Post Clock to Chat">
            <i class="fa-solid fa-comment-dots"></i>
          </button>
        </span>
      `.trim();
    });

    processed = processed.replace(/(?<!@[a-zA-Z]+)\[([ xX])\]/g, (match, state) => {
      const checked = state.toLowerCase() === "x" ? "checked" : "";
      const currentIdx = todoIdx++;
      return `<input type="checkbox" class="codex-inline-checkbox" data-todo-idx="${currentIdx}" ${checked} />`;
    });

    return processed;
  }

  _buildClockSVG(current, max, size = 28) {
    const r = 12;
    const cx = 14;
    const cy = 14;
    let slices = "";

    for (let i = 0; i < max; i++) {
      const startAngle = (i * 2 * Math.PI) / max - Math.PI / 2;
      const endAngle = ((i + 1) * 2 * Math.PI) / max - Math.PI / 2;
      const x1 = (cx + r * Math.cos(startAngle)).toFixed(2);
      const y1 = (cy + r * Math.sin(startAngle)).toFixed(2);
      const x2 = (cx + r * Math.cos(endAngle)).toFixed(2);
      const y2 = (cy + r * Math.sin(endAngle)).toFixed(2);
      const largeArc = max === 1 ? 1 : 0;
      const filled = i < current;
      const fill = filled ? "var(--lex-accent, #00d2ff)" : "rgba(255,255,255,0.06)";

      const d =
        max === 1
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
          : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;

      slices += `<path d="${d}" fill="${fill}" stroke="#0b0e14" stroke-width="1.2"></path>`;
    }

    return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" class="codex-clock-svg">${slices}<circle cx="14" cy="14" r="12" fill="none" stroke="var(--lex-accent, #00d2ff)" stroke-width="1.4"></circle></svg>`;
  }

  _getPartyTelemetry() {
    let pcs = [];
    if (game.actors?.party?.members) {
      pcs = game.actors.party.members.filter((a) => a && a.type === "character");
    }
    if (!pcs.length && game.actors) {
      pcs = game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
    }

    return pcs.map((actor) => {
      const sys = actor.system || {};
      const hpVal = sys.attributes?.hp?.value ?? 0;
      const hpMax = Math.max(1, sys.attributes?.hp?.max ?? 1);
      const hpTemp = sys.attributes?.hp?.temp ?? 0;
      const hpPct = Math.max(0, Math.min(100, Math.round((hpVal / hpMax) * 100)));
      const hpState = hpPct <= 25 ? "critical" : hpPct <= 55 ? "bloodied" : "healthy";

      const ac = sys.attributes?.ac?.value ?? 10;
      const shieldRaised = Boolean(sys.attributes?.shield?.raised);
      const heroPoints = sys.resources?.heroPoints?.value ?? null;
      const className = actor.class?.name || sys.details?.class?.name || "";

      const percMod =
        actor.perception?.mod ?? sys.perception?.totalModifier ?? sys.attributes?.perception?.totalModifier ?? 0;
      const percDC = 10 + Number(percMod);

      const fortMod = actor.saves?.fortitude?.mod ?? sys.saves?.fortitude?.totalModifier ?? 0;
      const refMod = actor.saves?.reflex?.mod ?? sys.saves?.reflex?.totalModifier ?? 0;
      const willMod = actor.saves?.will?.mod ?? sys.saves?.will?.totalModifier ?? 0;

      const stealthMod =
        actor.skills?.stealth?.mod ?? sys.skills?.stealth?.totalModifier ?? sys.skills?.ste?.totalModifier ?? 0;

      const rawConditions = actor.conditions?.active || actor.itemTypes?.condition || [];
      const rawEffects = actor.itemTypes?.effect || [];

      const conditions = [
        ...rawConditions.map((c) => ({
          id: c.id,
          slug: c.slug || c.system?.slug || c.name.toLowerCase(),
          isEffect: false,
          name: c.name,
          img: c.img,
          value: c.value ?? c.system?.value?.value ?? null
        })),
        ...rawEffects.map((e) => ({
          id: e.id,
          slug: "",
          isEffect: true,
          name: e.name,
          img: e.img,
          value: e.system?.badge?.value ?? null
        }))
      ].slice(0, 8);

      const portraitImg = actor.img || "icons/svg/mystery-man.svg";

      return {
        id: actor.id,
        uuid: actor.uuid,
        name: actor.name,
        className,
        img: portraitImg,
        level: sys.details?.level?.value ?? 1,
        hpVal,
        hpMax,
        hpTemp,
        hpPct,
        hpState,
        ac,
        shieldRaised,
        heroPoints,
        percMod: percMod >= 0 ? `+${percMod}` : `${percMod}`,
        percDC,
        stealthDC: 10 + Number(stealthMod),
        fortDC: 10 + Number(fortMod),
        refDC: 10 + Number(refMod),
        willDC: 10 + Number(willMod),
        conditions
      };
    });
  }

  _extractPrimaryUuid(entity) {
    if (entity.sourceUuid) {
      return {
        uuid: entity.sourceUuid,
        docType: entity.sourceType || this._inferDocTypeFromUuid(entity.sourceUuid)
      };
    }
    const combined = `${entity.frontmatter?.pitch || ""} ${entity.deepLore || ""}`;
    const match = combined.match(/@UUID\[([^\]]+)\]/i);
    if (!match) return null;

    const uuid = match[1].trim();
    const docType = this._inferDocTypeFromUuid(uuid);
    return docType ? { uuid, docType } : null;
  }

  _inferDocTypeFromUuid(uuid) {
    if (!uuid) return null;
    if (uuid.includes("Actor.")) return "Actor";
    if (uuid.includes("Item.")) return "Item";
    if (uuid.includes("Macro.")) return "Macro";
    if (uuid.includes("PlaylistSound.")) return "PlaylistSound";
    if (uuid.includes("Playlist.")) return "Playlist";
    if (uuid.includes("RollTable.")) return "RollTable";
    if (uuid.includes("JournalEntry.")) return "JournalEntry";
    return null;
  }

  async _calculateEncounterMetrics(entity) {
    const combined = `${entity.frontmatter?.pitch || ""} ${entity.deepLore || ""}`;
    const matches = [...combined.matchAll(/@UUID\[([^\]]+)\]/gi)].map((m) => m[1].trim());
    if (!matches.length && entity.sourceUuid) {
      matches.push(entity.sourceUuid);
    }

    const actorUuids = matches.filter((u) => u.includes("Actor."));
    if (!actorUuids.length) return null;

    let pcs = [];
    if (game.actors?.party?.members) {
      pcs = game.actors.party.members.filter((a) => a.type === "character");
    }
    if (!pcs.length && game.actors) {
      pcs = game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
    }

    const partySize = pcs.length || 4;
    const partyLevel = pcs.length
      ? Math.round(pcs.reduce((sum, a) => sum + (Number(a.system?.details?.level?.value) || 1), 0) / pcs.length)
      : 1;

    const xpTable = {
      "-4": 10,
      "-3": 15,
      "-2": 20,
      "-1": 30,
      "0": 40,
      "1": 60,
      "2": 80,
      "3": 120,
      "4": 160
    };

    let totalXp = 0;
    let foeCount = 0;

    for (const uuid of actorUuids) {
      try {
        const doc = await fromUuid(uuid);
        if (!doc || !["npc", "hazard"].includes(doc.type)) continue;
        const lvl = Number(doc.system?.details?.level?.value ?? doc.system?.level?.value ?? 0);
        const diff = Math.max(-4, Math.min(4, lvl - partyLevel));
        let xp = xpTable[String(diff)] || 40;

        if (doc.type === "hazard" && doc.system?.details?.isComplex === false) {
          xp = Math.round(xp / 5);
        }
        totalXp += xp;
        foeCount++;
      } catch {}
    }

    if (!foeCount) return null;

    const sizeDiff = partySize - 4;
    const low = Math.max(15, 60 + sizeDiff * 15);
    const mod = Math.max(20, 80 + sizeDiff * 20);
    const sev = Math.max(30, 120 + sizeDiff * 30);
    const ext = Math.max(40, 160 + sizeDiff * 40);

    let label = "TRIVIAL";
    let color = "#8b949e";

    if (totalXp >= ext) {
      label = "EXTREME";
      color = "#ff3344";
    } else if (totalXp >= sev) {
      label = "SEVERE";
      color = "#ff7b00";
    } else if (totalXp >= mod) {
      label = "MODERATE";
      color = "#e3b341";
    } else if (totalXp >= low) {
      label = "LOW";
      color = "#2ecc71";
    }

    return {
      count: foeCount,
      xp: totalXp,
      partyLevel,
      label,
      color
    };
  }

  async _prepareContext(options) {
    const rawBoards = await CodexDB.getBoards();
    const allEntities = await CodexDB.getAllEntities();
    const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;

    if (this.activeBoard !== "all" && !rawBoards.some((b) => b.id === this.activeBoard)) {
      this.activeBoard = rawBoards[0]?.id || (game.user.isGM ? "session-prep" : "party-board");
    }

    const allCams = game.user?.getFlag("terminal-lexicon", "codexCameras") || {};
    const savedCam = allCams[this.activeBoard];
    if (savedCam && Number.isFinite(savedCam.zoom)) {
      this.zoomScale = savedCam.zoom;
    }

    const boardCounts = {};
    let totalCount = 0;
    for (const ent of Object.values(allEntities)) {
      const bId = ent.board || (ent.type === "rule" ? "combat-screen" : "world-lore");
      boardCounts[bId] = (boardCounts[bId] || 0) + 1;
      totalCount++;
    }

    const boards = rawBoards.map((b) => ({
      ...b,
      count: boardCounts[b.id] || 0
    }));

    const activeBoardObj = boards.find((b) => b.id === this.activeBoard) || null;
    this._activeBoardIsCorkboard = Boolean(activeBoardObj?.isCorkboard);
    let stageWidth = activeBoardObj?.stageWidth || 2400;
    let stageHeight = activeBoardObj?.stageHeight || 1600;

    const rawZones =
      this.activeBoard !== "all" && Array.isArray(activeBoardObj?.zones)
        ? activeBoardObj.zones
        : [];
    const zones = rawZones.map((z) => {
      const zx = Number.isFinite(z.x) ? z.x : 40;
      const zy = Number.isFinite(z.y) ? z.y : 40;
      const zw = Math.max(240, Number.isFinite(z.width) ? z.width : 540);
      const zh = Math.max(180, Number.isFinite(z.height) ? z.height : 400);
      if (zx + zw + 120 > stageWidth) stageWidth = zx + zw + 300;
      if (zy + zh + 120 > stageHeight) stageHeight = zy + zh + 300;
      return {
        id: z.id,
        title: z.title || "Section Zone",
        color: z.color || "#00d2ff",
        x: zx,
        y: zy,
        width: zw,
        height: zh
      };
    });

    // Calendar state
    const rawCalendar = await CodexDB.getCalendar();
    const calendarState = {
      ...rawCalendar,
      events: (rawCalendar.events || []).map((ev, idx) => {
        const diff = (Number(ev.targetDay) || 1) - (Number(rawCalendar.day) || 1);
        let statusLabel = `${diff}d left`;
        let statusColor = "#00d2ff";
        if (diff === 0) {
          statusLabel = "TODAY!";
          statusColor = "#ff3344";
        } else if (diff === 1) {
          statusLabel = "Tomorrow";
          statusColor = "#e3b341";
        } else if (diff < 0) {
          statusLabel = `${Math.abs(diff)}d ago`;
          statusColor = "#8b949e";
        }
        return { ...ev, idx, diff, statusLabel, statusColor };
      })
    };

    const partyMembers = this._getPartyTelemetry();
    const cards = [];
    const tagCountMap = new Map();
    this._threadMetaCache.clear();
    let autoIndex = 0;

    for (const [key, entity] of Object.entries(allEntities)) {
      const entityBoard = entity.board || (entity.type === "rule" ? "combat-screen" : "world-lore");
      if (this.activeBoard !== "all" && entityBoard !== this.activeBoard) continue;
      if (this.typeFilter !== "all" && entity.type !== this.typeFilter) continue;

      const meta = CampaignCodexApp.TYPE_META[entity.type] || CampaignCodexApp.TYPE_META.note;
      const displayIcon = entity.customIcon || meta.icon;
      const accentColor = entity.customColor || meta.color;
      const bannerColor = entity.bannerColor || "";
      const tintBody = Boolean(entity.tintBody);
      const isHidden = Boolean(entity.hidden);

      const rawPitch = entity.frontmatter?.pitch || "";
      const enrichedPitch = rawPitch
        ? await TextEditorImpl.enrichHTML(rawPitch, { async: true })
        : "";

      const rawLore = entity.deepLore || "";
      const widgetLore = this._injectInteractiveWidgets(rawLore);
      const enrichedLore = widgetLore
        ? await TextEditorImpl.enrichHTML(widgetLore, { async: true })
        : "";

      const linkedEntities = this._findAnchors(key, allEntities);
      const parentEntity = entity.metadata?.pillar ? allEntities[entity.metadata.pillar] : null;
      const dragInfo = this._extractPrimaryUuid(entity);
      const encounterBadge = await this._calculateEncounterMetrics(entity);

      const isMacroCard = dragInfo?.docType === "Macro";
      const isAudioCard = dragInfo?.docType === "Playlist" || dragInfo?.docType === "PlaylistSound";
      const isTableCard = dragInfo?.docType === "RollTable";
      const isPartyCard = entity.type === "party";
      const isCheckCard = entity.type === "check";
      const isCalendarCard = entity.type === "calendar";

      let isAudioPlaying = false;
      if (isAudioCard && dragInfo?.uuid) {
        try {
          const audioDoc = await fromUuid(dragInfo.uuid);
          isAudioPlaying = Boolean(audioDoc?.playing);
        } catch {}
      }

      const col = autoIndex % 3;
      const row = Math.floor(autoIndex / 3);
      const defaultWidth = entity.span === 3 ? 980 : entity.span === 2 ? 620 : 350;
      const x = Number.isFinite(entity.x) ? entity.x : 20 + col * 370;
      const y = Number.isFinite(entity.y) ? entity.y : 20 + row * 280;
      const width = Number.isFinite(entity.width) ? entity.width : defaultWidth;
      const baseWidth = Number.isFinite(entity.baseWidth) ? entity.baseWidth : defaultWidth;
      const height = Number.isFinite(entity.height) ? entity.height : null;
      const fontScale = Number.isFinite(entity.fontScale) ? entity.fontScale : 1;
      const z = Number.isFinite(entity.z) ? entity.z : 10 + autoIndex;
      if (z > this.topZ) this.topZ = z;
      autoIndex++;

      if (x + width + 200 > stageWidth) stageWidth = x + width + 400;
      if (y + (height || 300) + 200 > stageHeight) stageHeight = y + (height || 300) + 400;

      const hideImage = Boolean(entity.hideImage);
      const showImage = Boolean(entity.imageUrl && !hideImage);

      const threadTargets = new Set(Array.isArray(entity.links) ? entity.links : []);
      if (entity.metadata?.pillar) threadTargets.add(entity.metadata.pillar);

      // Cache per-thread color & label metadata keyed by canonical sorted pair ID
      if (entity.linkMeta && typeof entity.linkMeta === "object") {
        for (const [targetKey, metaObj] of Object.entries(entity.linkMeta)) {
          if (!metaObj) continue;
          const pairId = [key, targetKey].sort().join("::");
          this._threadMetaCache.set(pairId, {
            color: metaObj.color || "",
            label: metaObj.label || ""
          });
        }
      }

      // Collect board-level tags for the Tag Spotlight Strip
      const cardTags = Array.isArray(entity.metadata?.tags) ? entity.metadata.tags : [];
      const cardTagsLower = [];
      for (const rawT of cardTags) {
        const cleanT = String(rawT || "").trim();
        if (!cleanT) continue;
        const lowerT = cleanT.toLowerCase();
        cardTagsLower.push(lowerT);
        if (!tagCountMap.has(lowerT)) {
          tagCountMap.set(lowerT, { tag: cleanT, lower: lowerT, count: 0 });
        }
        tagCountMap.get(lowerT).count++;
      }

      const cleanDisplayName =
        entity.name === "Party Telemetry & Blind Roll Radar"
          ? "Party Tracker"
          : entity.name === "Quick @Check Dispatcher"
          ? "Quick Check"
          : entity.name;

      const searchBlob = [
        key,
        cleanDisplayName || "",
        entity.type || "",
        rawPitch,
        ...cardTags,
        entity.metadata?.origin || "",
        entity.metadata?.allegiance || ""
      ].join(" ").toLowerCase();

      cards.push({
        key,
        name: cleanDisplayName,
        type: entity.type || "note",
        typeLabel: meta.label,
        accentColor,
        bannerColor,
        hasBanner: Boolean(bannerColor),
        tintBody,
        isHidden,
        displayIcon,
        board: entityBoard,
        x,
        y,
        width,
        baseWidth,
        height,
        fontScale,
        z,
        isSelected: this.selectedKeys.has(key),
        locked: Boolean(entity.locked),
        collapsed: Boolean(entity.collapsed),
        imageUrl: entity.imageUrl || "",
        hideImage,
        showImage,
        dragUuid: dragInfo?.uuid || "",
        dragDocType: dragInfo?.docType || "",
        isMacroCard,
        isAudioCard,
        isTableCard,
        isPartyCard,
        isCheckCard,
        isCalendarCard,
        partyMembers: isPartyCard ? partyMembers : [],
        calendarState: isCalendarCard ? calendarState : null,
        isAudioPlaying,
        encounterBadge,
        threadTargets: [...threadTargets].join(","),
        tagsCsv: cardTagsLower.join(","),
        metadata: entity.metadata || {},
        hooks: Array.isArray(entity.frontmatter?.hooks) ? entity.frontmatter.hooks : [],
        enrichedPitch,
        enrichedLore,
        hasLore: Boolean(rawLore && rawLore.trim()),
        linkedEntities,
        parentName: parentEntity?.name || "",
        parentKey: parentEntity?.key || "",
        searchBlob
      });
    }

    // Build sorted Tag Spotlight Strip
    const boardTags = [...tagCountMap.values()]
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .map((t) => ({
        ...t,
        active: this.activeTags.has(t.lower)
      }));

    // Drop any stale selected tags that no longer exist on this board
    for (const activeT of [...this.activeTags]) {
      if (!tagCountMap.has(activeT)) this.activeTags.delete(activeT);
    }

    const rulePresets = Object.entries(GM_SCREEN_PRESETS).map(([id, preset]) => ({
      id,
      name: preset.name,
      icon: preset.customIcon || "fa-solid fa-table"
    }));

    const currentTheme = game.settings.get("terminal-lexicon", "activeTheme") || "scifi";
    const themeLabels = {
      scifi: "CRT Terminal",
      astral: "Bronze & Starlight",
      fantasy: "Arcane Grimoire"
    };

    const hSectors = Math.max(1, Math.round(stageWidth / 1400));
    const vSectors = Math.max(1, Math.round(stageHeight / 1000));

    return {
      isGM: game.user.isGM,
      boards,
      activeBoardObj,
      activeBoardIsCorkboard: this._activeBoardIsCorkboard,
      canShareActiveBoard: Boolean(activeBoardObj?.canTogglePartyShare),
      activeBoardIsPartyShared: activeBoardObj?.visibility === "party",
      activeBoardIsPersonal: activeBoardObj?.visibility === "player",
      activeBoardOwnerName: activeBoardObj?.ownerName || "",
      totalCount,
      activeBoard: this.activeBoard,
      stageWidth,
      stageHeight,
      sectorLabel: `${hSectors}x${vSectors} Sectors (${stageWidth}x${stageHeight}px)`,
      drawerOpen: this.drawerOpen,
      linkingFromKey: this.linkingFromKey,
      typeFilter: this.typeFilter,
      searchQuery: this.searchQuery,
      boardTags,
      hasActiveTags: this.activeTags.size > 0,
      tagFilterMode: this.tagFilterMode,
      cards,
      rulePresets,
      zoomPercent: Math.round(this.zoomScale * 100),
      zoomScale: this.zoomScale,
      currentThemeLabel: themeLabels[currentTheme] || "CRT Terminal",
      zones,
      minimapOpen: this.minimapOpen,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      undoLabel: this.undoStack[this.undoStack.length - 1]?.label || "",
      redoLabel: this.redoStack[this.redoStack.length - 1]?.label || ""
    };
  }

  _findAnchors(parentKey, allEntities) {
    const anchors = [];
    for (const [key, entity] of Object.entries(allEntities)) {
      if (key !== parentKey && entity.metadata?.pillar === parentKey) {
        anchors.push({
          key: entity.key || key,
          name: entity.name,
          type: entity.type
        });
      }
    }
    return anchors;
  }

  /**
   * Applies both text search AND the Tag Spotlight / Hide filter strip.
   */
  _applySearchFilter(html) {
    if (!html) return;
    const q = (this.searchQuery || "").trim().toLowerCase();
    const hasTags = this.activeTags.size > 0;

    html.querySelectorAll(".codex-pin-card").forEach((card) => {
      const blob = card.dataset.search || "";
      const textMatch = !q || blob.includes(q);

      let tagMatch = true;
      if (hasTags) {
        const cardTagSet = new Set((card.dataset.tags || "").split(",").filter(Boolean));
        // Card matches if it contains ALL selected spotlight tags (cross-reference narrowing)
        for (const reqTag of this.activeTags) {
          if (!cardTagSet.has(reqTag)) {
            tagMatch = false;
            break;
          }
        }
      }

      if (!textMatch) {
        card.style.display = "none";
        card.classList.remove("is-tag-dimmed", "is-tag-spotlight");
      } else if (hasTags && !tagMatch) {
        if (this.tagFilterMode === "hide") {
          card.style.display = "none";
          card.classList.remove("is-tag-dimmed", "is-tag-spotlight");
        } else {
          card.style.display = "";
          card.classList.add("is-tag-dimmed");
          card.classList.remove("is-tag-spotlight");
        }
      } else {
        card.style.display = "";
        card.classList.remove("is-tag-dimmed");
        card.classList.toggle("is-tag-spotlight", hasTags && tagMatch);
      }
    });

    this._drawThreads(html);
  }

  _onToggleSpotlightTag(event, target) {
    const lowerTag = (target.dataset.tagLower || "").trim().toLowerCase();
    if (!lowerTag) return;

    if (this.activeTags.has(lowerTag)) {
      this.activeTags.delete(lowerTag);
    } else {
      this.activeTags.add(lowerTag);
    }

    target.classList.toggle("active", this.activeTags.has(lowerTag));
    const clearBtn = this.element.querySelector(".codex-tag-clear-btn");
    if (clearBtn) clearBtn.style.display = this.activeTags.size > 0 ? "" : "none";
    this._applySearchFilter(this.element);
  }

  _onClearSpotlightTags(event, target) {
    this.activeTags.clear();
    this.element.querySelectorAll(".codex-strip-tag-btn.active").forEach((b) => b.classList.remove("active"));
    if (target) target.style.display = "none";
    this._applySearchFilter(this.element);
  }

  _onToggleTagFilterMode(event, target) {
    this.tagFilterMode = this.tagFilterMode === "spotlight" ? "hide" : "spotlight";
    target.innerHTML =
      this.tagFilterMode === "spotlight"
        ? '<i class="fa-solid fa-lightbulb"></i> Spotlight'
        : '<i class="fa-solid fa-filter"></i> Hide Others';
    this._applySearchFilter(this.element);
  }

  /**
   * 1-Click Quick-Tag Adder right on the bottom of any card.
   */
  async _onQuickAddTag(event, target) {
    event.stopPropagation();
    const card = target.closest(".codex-pin-card");
    if (!card) return;
    const key = card.dataset.entityKey;

    const rawInput = await DialogV2.prompt({
      window: { title: "Add Tag(s) to Card" },
      content: `
        <div class="lex-form-group">
          <label>Tag Name(s) (Comma-separated for multiple)</label>
          <input type="text" name="newTags" placeholder="e.g. Gideon, Dockyard, Motive" autofocus required />
        </div>
      `,
      ok: {
        label: "Add Tag",
        callback: (ev, button) => button.form.elements.newTags.value.trim()
      },
      rejectClose: false
    });

    if (!rawInput) return;
    const additions = rawInput
      .split(",")
      .map((t) => t.replace(/^#/, "").trim())
      .filter(Boolean);
    if (!additions.length) return;

    const all = await CodexDB.getAllEntities();
    const entity = all[key];
    if (!entity) return;

    const existing = Array.isArray(entity.metadata?.tags) ? [...entity.metadata.tags] : [];
    const existingLower = new Set(existing.map((t) => t.toLowerCase()));
    for (const tag of additions) {
      if (!existingLower.has(tag.toLowerCase())) {
        existing.push(tag);
        existingLower.add(tag.toLowerCase());
      }
    }

    await CodexDB.updateEntityQuickProps(key, {
      metadata: { ...(entity.metadata || {}), tags: existing }
    });
    this.render();
  }

  /**
   * GM-only: Toggles a card between Hidden (stored privately in .world-codex-data)
   * and Revealed (migrated live onto the player/party board).
   */
  async _onToggleCardHidden(event, target) {
    event.stopPropagation();
    if (!game.user.isGM) return;
    const card = target.closest("[data-entity-key]");
    if (!card) return;
    const key = card.dataset.entityKey;

    const isNowHidden = await CodexDB.toggleCardHidden(key);
    if (isNowHidden === false) {
      ui.notifications.info("Clue revealed on the board!");
    } else if (isNowHidden === true) {
      ui.notifications.info("Card hidden (GM only).");
    }
    this.render();
  }

  _pushUndo(entry) {
    this.undoStack.push(entry);
    if (this.undoStack.length > 25) this.undoStack.shift();
    this.redoStack = [];
    this._syncHistoryButtons();
  }

  _syncHistoryButtons() {
    if (!this.element) return;
    const undoBtn = this.element.querySelector('[data-action="undoAction"]');
    const redoBtn = this.element.querySelector('[data-action="redoAction"]');

    if (undoBtn) {
      const topUndo = this.undoStack[this.undoStack.length - 1];
      undoBtn.disabled = !topUndo;
      undoBtn.title = topUndo ? `Undo: ${topUndo.label} (Ctrl+Z)` : "Nothing to Undo (Ctrl+Z)";
    }
    if (redoBtn) {
      const topRedo = this.redoStack[this.redoStack.length - 1];
      redoBtn.disabled = !topRedo;
      redoBtn.title = topRedo ? `Redo: ${topRedo.label} (Ctrl+Y)` : "Nothing to Redo (Ctrl+Y)";
    }
  }

  _ensureHistoryShortcuts() {
    if (this._boundHistoryKeyDown) return;
    this._boundHistoryKeyDown = (e) => {
      if (!this.rendered || !this.element) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;

      const active = document.activeElement;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.isContentEditable ||
          active.closest?.('[contenteditable="true"]'))
      ) {
        return;
      }

      const inCodex = this.element.contains(active) || this.element.matches(":hover");
      if (!inCodex) return;

      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        if (this.undoStack.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          this._onUndoAction();
        }
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        if (this.redoStack.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          this._onRedoAction();
        }
      }
    };
    window.addEventListener("keydown", this._boundHistoryKeyDown, true);
  }

  async _onUndoAction(event, target) {
    event?.stopPropagation();
    const entry = this.undoStack.pop();
    if (!entry) return;

    this.redoStack.push(entry);

    if (entry.type === "layout" && entry.before) {
      await CodexDB.batchUpdateQuickProps(entry.before);
    } else if (entry.type === "delete" && entry.entity) {
      await CodexDB.saveEntity(entry.entity.key, foundry.utils.deepClone(entry.entity));
    } else if (entry.type === "zone") {
      if (entry.zonesBefore && entry.board) {
        await CodexDB.saveBoardZones(entry.board, foundry.utils.deepClone(entry.zonesBefore));
      }
      if (entry.cardsBefore && Object.keys(entry.cardsBefore).length) {
        await CodexDB.batchUpdateQuickProps(entry.cardsBefore);
      }
    }

    if (entry.board && this.activeBoard !== "all" && this.activeBoard !== entry.board) {
      this.activeBoard = entry.board;
      await game.user?.setFlag("terminal-lexicon", "lastBoard", entry.board);
    }

    ui.notifications.info(`Undid: ${entry.label}`);
    this.render();
  }

  async _onRedoAction(event, target) {
    event?.stopPropagation();
    const entry = this.redoStack.pop();
    if (!entry) return;

    this.undoStack.push(entry);

    if (entry.type === "layout" && entry.after) {
      await CodexDB.batchUpdateQuickProps(entry.after);
    } else if (entry.type === "delete" && entry.entity) {
      await CodexDB.deleteEntity(entry.entity.key);
    } else if (entry.type === "zone") {
      if (entry.zonesAfter && entry.board) {
        await CodexDB.saveBoardZones(entry.board, foundry.utils.deepClone(entry.zonesAfter));
      }
      if (entry.cardsAfter && Object.keys(entry.cardsAfter).length) {
        await CodexDB.batchUpdateQuickProps(entry.cardsAfter);
      }
    }

    if (entry.board && this.activeBoard !== "all" && this.activeBoard !== entry.board) {
      this.activeBoard = entry.board;
      await game.user?.setFlag("terminal-lexicon", "lastBoard", entry.board);
    }

    ui.notifications.info(`Redid: ${entry.label}`);
    this.render();
  }

  async _onToggleCardLock(event, target) {
    event?.stopPropagation();
    const card = target.closest("[data-entity-key]");
    if (!card) return;
    const key = card.dataset.entityKey;

    const all = await CodexDB.getAllEntities();
    const entity = all[key];
    if (!entity) return;

    const nextLocked = !entity.locked;
    if (nextLocked) this.selectedKeys.delete(key);

    await CodexDB.updateEntityQuickProps(key, { locked: nextLocked });
    ui.notifications.info(
      nextLocked ? `Locked "${entity.name}" in place.` : `Unlocked "${entity.name}".`
    );
    this.render();
  }

  /**
   * Toggles the currently active board between Private (Owner + GM) and Shared with Party.
   */
  async _onToggleActiveBoardShare(event, target) {
    if (this.activeBoard === "all") return;
    const boards = await CodexDB.getBoards();
    const board = boards.find((b) => b.id === this.activeBoard);
    if (!board || !board.canTogglePartyShare) return;

    const isNowShared = await CodexDB.toggleBoardShared(board.id);
    ui.notifications.info(
      isNowShared
        ? `"${board.name}" is now shared with the whole party!`
        : `"${board.name}" is now private (${board.ownerName ? `${board.ownerName} & GM` : "GM Only"}).`
    );
    this.render();
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const html = this.element;

    window.TerminalLexicon.patchPendingElements(html);
    this._applySearchFilter(html);
    this._bindFreeformCanvas(html);
    this._bindPanZoomAndLasso(html);
    this._bindDragAndDrop(html);
    this._bindPartyRowDropsAndConditions(html);
    this._bindChecklistsAndClocks(html);
    this._bindInlineBodyEdit(html);
    this._bindMacroAudioAndTableLinks(html);
    this._bindContextMenu(html);
    this._bindBoardTabContextMenu(html);
    this._bindQuickCheckCards(html);
    this._bindZones(html);
    this._drawThreads(html);
    CodexMinimap.mount(this, html);
    this._ensureHistoryShortcuts();
    this._syncHistoryButtons();

    // Auto-save Calendar Date / Weather fields
    html.querySelectorAll(".codex-cal-date-input, .codex-cal-weather-input").forEach((inp) => {
      inp.addEventListener("change", async (e) => {
        const cal = await CodexDB.getCalendar();
        if (inp.classList.contains("codex-cal-date-input")) {
          cal.dateLabel = e.target.value.trim();
        } else {
          cal.weather = e.target.value.trim();
        }
        await CodexDB.saveCalendar(cal);
      });
    });

    const canvas = html.querySelector(".codex-pinboard-canvas");
    const allCams = game.user?.getFlag("terminal-lexicon", "codexCameras") || {};
    const savedCam = allCams[this.activeBoard];
    if (canvas && savedCam) {
      requestAnimationFrame(() => {
        canvas.scrollLeft = savedCam.scrollLeft || 0;
        canvas.scrollTop = savedCam.scrollTop || 0;
      });
    }

    html.querySelector(".codex-search-input")?.addEventListener("input", (e) => {
      this.searchQuery = e.target.value;
      this._applySearchFilter(html);
    });

    html.querySelector(".codex-type-filter")?.addEventListener("change", (e) => {
      this.typeFilter = e.target.value;
      this.render();
    });

    html.querySelector(".codex-rule-preset-select")?.addEventListener("change", async (e) => {
      const presetId = e.target.value;
      if (!presetId) return;
      e.target.value = "";

      const offset = (Object.keys(await CodexDB.getAllEntities()).length % 6) * 28;
      await this._pinRulePreset(presetId, 40 + offset, 40 + offset);
    });
  }

  /**
   * Draws interactive cubic-bezier connection threads (with custom colors & midpoint labels).
   * Clicking any thread line or label pill opens the Thread Color / Label / Unlink editor.
   */
  _drawThreads(html = this.element) {
    if (!html) return;
    const svg = html.querySelector(".codex-thread-layer");
    const stage = html.querySelector(".codex-pinboard-stage");
    if (!svg || !stage) return;

    let labelsLayer = stage.querySelector(".codex-thread-labels");
    if (!labelsLayer) {
      labelsLayer = document.createElement("div");
      labelsLayer.className = "codex-thread-labels";
      stage.appendChild(labelsLayer);
    }

    svg.innerHTML = "";
    labelsLayer.innerHTML = "";

    const cardMap = new Map();
    html.querySelectorAll(".codex-pin-card").forEach((el) => {
      if (el.style.display !== "none") {
        cardMap.set(el.dataset.entityKey, el);
      }
    });

    const drawnPairs = new Set();
    const defaultThreadColor = this._activeBoardIsCorkboard ? "#e03c3c" : "";

    for (const [sourceKey, sourceEl] of cardMap.entries()) {
      const rawTargets = (sourceEl.dataset.links || "").split(",").filter(Boolean);
      for (const targetKey of rawTargets) {
        const targetEl = cardMap.get(targetKey);
        if (!targetEl || sourceKey === targetKey) continue;

        const pairId = [sourceKey, targetKey].sort().join("::");
        if (drawnPairs.has(pairId)) continue;
        drawnPairs.add(pairId);

        const x1 = (parseInt(sourceEl.style.left, 10) || 0) + sourceEl.offsetWidth / 2;
        const y1 = (parseInt(sourceEl.style.top, 10) || 0) + 18;
        const x2 = (parseInt(targetEl.style.left, 10) || 0) + targetEl.offsetWidth / 2;
        const y2 = (parseInt(targetEl.style.top, 10) || 0) + 18;

        const dx = Math.abs(x2 - x1) * 0.35;
        const sag = Math.min(95, Math.hypot(x2 - x1, y2 - y1) * 0.16);
        const d = `M ${x1} ${y1} C ${x1 + dx} ${y1 + sag}, ${x2 - dx} ${y2 + sag}, ${x2} ${y2}`;

        const meta = this._threadMetaCache.get(pairId) || {};
        const strokeColor = meta.color || defaultThreadColor;
        const isHiddenThread =
          sourceEl.classList.contains("is-hidden-clue") || targetEl.classList.contains("is-hidden-clue");
        const isDimmedThread =
          sourceEl.classList.contains("is-tag-dimmed") && targetEl.classList.contains("is-tag-dimmed");

        // Visible Bezier Line
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d);
        path.setAttribute(
          "class",
          `codex-thread-line ${isHiddenThread ? "is-hidden-thread" : ""} ${isDimmedThread ? "is-dimmed-thread" : ""}`
        );
        if (strokeColor) {
          path.style.stroke = strokeColor;
          path.style.filter = `drop-shadow(0 0 5px ${strokeColor})`;
        }
        svg.appendChild(path);

        // Wide Invisible Hit-Target Path for Clicking the Thread
        const hitPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        hitPath.setAttribute("d", d);
        hitPath.setAttribute("class", "codex-thread-hit");
        hitPath.innerHTML = `<title>${meta.label ? `${meta.label} // ` : ""}Click thread to edit color, add label, or unlink</title>`;
        hitPath.addEventListener("click", (e) => {
          e.stopPropagation();
          this._editThreadDialog(sourceKey, targetKey);
        });
        svg.appendChild(hitPath);

        // Pushpin Anchor Dots
        for (const [cx, cy] of [[x1, y1], [x2, y2]]) {
          const pin = document.createElementNS("http://www.w3.org/2000/svg", "circle");
          pin.setAttribute("cx", String(cx));
          pin.setAttribute("cy", String(cy));
          pin.setAttribute("r", "4.5");
          pin.setAttribute("class", "codex-thread-pin");
          if (strokeColor) pin.style.fill = strokeColor;
          svg.appendChild(pin);
        }

        // Midpoint Label Pill (Exact Cubic Bezier B(0.5))
        if (meta.label) {
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2 + 0.75 * sag;
          const pill = document.createElement("button");
          pill.type = "button";
          pill.className = `codex-thread-label-pill ${isHiddenThread ? "is-hidden-thread" : ""} ${isDimmedThread ? "is-dimmed-thread" : ""}`;
          pill.style.left = `${midX}px`;
          pill.style.top = `${midY}px`;
          if (strokeColor) {
            pill.style.borderColor = strokeColor;
            pill.style.color = strokeColor;
          }
          pill.textContent = meta.label;
          pill.title = "Click to edit thread label, color, or unlink";
          pill.addEventListener("click", (e) => {
            e.stopPropagation();
            this._editThreadDialog(sourceKey, targetKey);
          });
          labelsLayer.appendChild(pill);
        }
      }
    }

    CodexMinimap.refresh(this, html);
  }

  /**
   * Opens an inline dialog to customize a thread's color, set a midpoint label, or unlink it.
   */
  async _editThreadDialog(keyA, keyB) {
    const all = await CodexDB.getAllEntities();
    const entA = all[keyA];
    const entB = all[keyB];
    if (!entA || !entB) return;

    const pairId = [keyA, keyB].sort().join("::");
    const existingMeta = this._threadMetaCache.get(pairId) || {};
    const defaultColor = existingMeta.color || (this._activeBoardIsCorkboard ? "#e03c3c" : "#00d2ff");

    const colorOptionsHtml = CampaignCodexApp.THREAD_COLORS.map(
      (c) => `<option value="${c.color}" ${defaultColor.toLowerCase() === c.color.toLowerCase() ? "selected" : ""}>${c.label}</option>`
    ).join("");

    const result = await DialogV2.prompt({
      window: { title: `Thread: ${entA.name} <-> ${entB.name}` },
      content: `
        <div class="lex-form-group">
          <label>Connection Label (Shown on middle of string)</label>
          <input type="text" name="tLabel" value="${existingMeta.label || ""}" placeholder="e.g. Blackmailing, Seen Together, Owns Warehouse" autofocus />
        </div>
        <div style="display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: end; margin-top: 8px;">
          <div class="lex-form-group" style="margin: 0;">
            <label>Thread Preset Color</label>
            <select name="tPreset">${colorOptionsHtml}</select>
          </div>
          <div class="lex-form-group" style="margin: 0;">
            <label>Custom Hex</label>
            <input type="color" name="tCustom" value="${defaultColor}" style="width: 44px; height: 31px; padding: 2px; cursor: pointer;" />
          </div>
        </div>
        <div class="lex-form-group-checkbox" style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed #30363d;">
          <label style="color: #ff3344; cursor: pointer; display: flex; align-items: center; gap: 6px;">
            <input type="checkbox" name="tUnlink" />
            <span>Remove / Unlink this thread</span>
          </label>
        </div>
      `,
      ok: {
        label: "Save Thread",
        callback: (ev, btn) => {
          const preset = btn.form.elements.tPreset.value;
          const custom = btn.form.elements.tCustom.value;
          const finalColor = custom !== defaultColor ? custom : preset;
          return {
            label: btn.form.elements.tLabel.value.trim(),
            color: finalColor,
            unlink: Boolean(btn.form.elements.tUnlink.checked)
          };
        }
      },
      rejectClose: false
    });

    if (!result) return;

    if (result.unlink) {
      const updates = {};
      const linksA = (Array.isArray(entA.links) ? entA.links : []).filter((k) => k !== keyB);
      const linksB = (Array.isArray(entB.links) ? entB.links : []).filter((k) => k !== keyA);
      const metaA = foundry.utils.deepClone(entA.linkMeta || {});
      const metaB = foundry.utils.deepClone(entB.linkMeta || {});
      delete metaA[keyB];
      delete metaB[keyA];

      updates[keyA] = {
        links: linksA,
        linkMeta: metaA,
        ...(entA.metadata?.pillar === keyB ? { metadata: { ...(entA.metadata || {}), pillar: "" } } : {})
      };
      updates[keyB] = {
        links: linksB,
        linkMeta: metaB,
        ...(entB.metadata?.pillar === keyA ? { metadata: { ...(entB.metadata || {}), pillar: "" } } : {})
      };

      await CodexDB.batchUpdateQuickProps(updates);
      ui.notifications.info("Thread removed.");
      this.render();
      return;
    }

    // Store thread label & color on entA (and clear any conflicting entry on entB)
    const metaA = foundry.utils.deepClone(entA.linkMeta || {});
    metaA[keyB] = { color: result.color, label: result.label };
    const metaB = foundry.utils.deepClone(entB.linkMeta || {});
    delete metaB[keyA];

    await CodexDB.batchUpdateQuickProps({
      [keyA]: { linkMeta: metaA },
      [keyB]: { linkMeta: metaB }
    });
    this.render();
  }

  async _applyUuidToActor(actorUuid, effectUuid) {
    if (!actorUuid || !effectUuid) return false;
    const actor = await fromUuid(actorUuid);
    const doc = await fromUuid(effectUuid);
    if (!actor || !doc) return false;

    if (doc.documentName === "Item") {
      await actor.createEmbeddedDocuments("Item", [doc.toObject()]);
      ui.notifications.info(`Applied "${doc.name}" to ${actor.name}!`);
      this.render();
      return true;
    }
    return false;
  }

  _bindPartyRowDropsAndConditions(html) {
    html.querySelectorAll(".codex-pin-card .content-link").forEach((link) => {
      link.setAttribute("draggable", "true");
      link.addEventListener("dragstart", (e) => {
        const uuid = link.dataset.uuid;
        const docType = link.dataset.type || this._inferDocTypeFromUuid(uuid) || "Item";
        if (!uuid) return;
        e.stopPropagation();
        e.dataTransfer.setData("text/plain", JSON.stringify({ type: docType, uuid }));
      });
    });

    html.querySelectorAll(".codex-unit-frame").forEach((row) => {
      const actorUuid = row.dataset.actorUuid;
      if (!actorUuid) return;

      row.setAttribute("draggable", "true");
      row.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
      });
      row.addEventListener("dragstart", (e) => {
        if (e.target.closest("button") || e.target.closest(".codex-uf-cond-chip")) {
          e.preventDefault();
          return;
        }
        e.stopPropagation();
        e.dataTransfer.setData(
          "text/plain",
          JSON.stringify({
            type: "Actor",
            uuid: actorUuid
          })
        );
        e.dataTransfer.effectAllowed = "copy";
      });

      row.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.stopPropagation();
        row.classList.add("is-drop-target");
      });

      row.addEventListener("dragleave", () => {
        row.classList.remove("is-drop-target");
      });

      row.addEventListener("drop", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        row.classList.remove("is-drop-target");

        const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
        const data = TextEditorImpl.getDragEventData(e);
        if (!data?.uuid || data.uuid === actorUuid) return;

        await this._applyUuidToActor(actorUuid, data.uuid);
      });
    });

    html.querySelectorAll(".codex-uf-cond-chip").forEach((chip) => {
      chip.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const actorUuid = chip.closest(".codex-unit-frame")?.dataset.actorUuid;
        const slug = chip.dataset.condSlug;
        const condId = chip.dataset.condId;
        if (!actorUuid) return;
        const actor = await fromUuid(actorUuid);
        if (!actor) return;

        if (slug && typeof actor.increaseCondition === "function") {
          await actor.increaseCondition(slug);
          this.render();
        } else if (condId) {
          const item = actor.items.get(condId);
          if (item?.system?.badge && typeof item.system.badge.value === "number") {
            await item.update({ "system.badge.value": item.system.badge.value + 1 });
            this.render();
          } else {
            item?.sheet?.render(true);
          }
        }
      });

      chip.addEventListener("contextmenu", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const actorUuid = chip.closest(".codex-unit-frame")?.dataset.actorUuid;
        const slug = chip.dataset.condSlug;
        const condId = chip.dataset.condId;
        if (!actorUuid) return;
        const actor = await fromUuid(actorUuid);
        if (!actor) return;

        if (slug && typeof actor.decreaseCondition === "function") {
          await actor.decreaseCondition(slug);
          this.render();
        } else if (condId) {
          const item = actor.items.get(condId);
          if (item?.system?.badge && typeof item.system.badge.value === "number" && item.system.badge.value > 1) {
            await item.update({ "system.badge.value": item.system.badge.value - 1 });
          } else {
            await actor.deleteEmbeddedDocuments("Item", [condId]);
          }
          this.render();
        }
      });
    });
  }

  async _onOpenConditionMenu(event, target) {
    event.preventDefault();
    event.stopPropagation();
    CampaignCodexApp.closeContextMenu();

    const row = target.closest(".codex-unit-frame");
    const actorUuid = row?.dataset.actorUuid;
    if (!actorUuid) return;
    const actor = await fromUuid(actorUuid);
    if (!actor) return;

    const menu = document.createElement("div");
    menu.className = "codex-context-menu";
    menu.style.minWidth = "260px";

    const condButtonsHtml = CampaignCodexApp.COMMON_CONDITIONS.map(
      (c) => `
      <button type="button" class="codex-cond-grid-btn" data-cond-slug="${c.slug}" title="Left-Click: Apply / +1 // Right-Click: Decrease / Remove">
        <span>${c.label}</span>
      </button>`
    ).join("");

    menu.innerHTML = `
      <div class="codex-ctx-group-title">ADD CONDITION: ${actor.name}</div>
      <div class="codex-cond-dispenser-grid">
        ${condButtonsHtml}
      </div>
      <div class="codex-ctx-divider"></div>
      <button type="button" class="codex-ctx-item codex-ctx-danger" data-clear-all-conds="true">
        <i class="fa-solid fa-broom"></i>
        <span>Clear All Conditions & Effects on ${actor.name}</span>
      </button>
    `;

    this._mountAndPositionMenu(menu, event.clientX, event.clientY);

    menu.querySelectorAll("[data-cond-slug]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const slug = btn.dataset.condSlug;
        if (typeof actor.increaseCondition === "function") {
          await actor.increaseCondition(slug);
        } else if (typeof actor.toggleCondition === "function") {
          await actor.toggleCondition(slug);
        }
        this.render();
      });

      btn.addEventListener("contextmenu", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const slug = btn.dataset.condSlug;
        if (typeof actor.decreaseCondition === "function") {
          await actor.decreaseCondition(slug);
        }
        this.render();
      });
    });

    menu.querySelector("[data-clear-all-conds]")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      CampaignCodexApp.closeContextMenu();
      const idsToRemove = [
        ...(actor.itemTypes?.condition || []).map((c) => c.id),
        ...(actor.itemTypes?.effect || []).map((ef) => ef.id)
      ];
      if (idsToRemove.length) {
        await actor.deleteEmbeddedDocuments("Item", idsToRemove);
        ui.notifications.info(`Cleared conditions and effects on ${actor.name}.`);
        this.render();
      }
    });
  }

  async _onExpandBoardRight(event, target) {
    await this._resizeBoardStage(1400, 0);
  }

  async _onExpandBoardDown(event, target) {
    await this._resizeBoardStage(0, 1000);
  }

  async _onResetBoardSize(event, target) {
    const boards = foundry.utils.deepClone(await CodexDB.getBoards());
    const board = boards.find((b) => b.id === this.activeBoard);
    if (board) {
      board.stageWidth = 2400;
      board.stageHeight = 1600;
      await CodexDB.saveBoards(boards);
      ui.notifications.info(`Reset "${board.name}" size to default (2400x1600px).`);
      this.render();
    }
  }

  async _resizeBoardStage(addWidth = 0, addHeight = 0) {
    const boards = foundry.utils.deepClone(await CodexDB.getBoards());
    let board = boards.find((b) => b.id === this.activeBoard);
    if (!board && boards.length) board = boards[0];
    if (!board) return;

    const currentW = board.stageWidth || 2400;
    const currentH = board.stageHeight || 1600;
    board.stageWidth = Math.max(1600, currentW + addWidth);
    board.stageHeight = Math.max(1200, currentH + addHeight);

    await CodexDB.saveBoards(boards);
    await this._saveCameraStateImmediate();
    ui.notifications.info(`Expanded "${board.name}" to ${board.stageWidth} x ${board.stageHeight}px.`);
    await this.render();

    const canvas = this.element?.querySelector(".codex-pinboard-canvas");
    if (canvas) {
      setTimeout(() => {
        if (addWidth > 0) {
          canvas.scrollTo({ left: canvas.scrollLeft + 450, behavior: "smooth" });
        } else if (addHeight > 0) {
          canvas.scrollTo({ top: canvas.scrollTop + 350, behavior: "smooth" });
        }
      }, 60);
    }
  }

  async _onPinCalendarCard(event, target) {
    const targetBoard =
      this.activeBoard === "all" ? (game.user.isGM ? "session-prep" : "party-board") : this.activeBoard;
    const saveKey = `campaign_calendar_${targetBoard}`.replace(/[\s\-]+/g, "_");

    await CodexDB.saveEntity(saveKey, {
      key: saveKey,
      name: "Campaign Calendar",
      type: "calendar",
      board: targetBoard,
      customIcon: "fa-solid fa-calendar-days",
      customColor: "#e3b341",
      bannerColor: "",
      x: 40,
      y: 40,
      width: 420,
      baseWidth: 420,
      fontScale: 1,
      z: ++this.topZ,
      collapsed: false,
      metadata: { tags: ["Calendar", "GM Screen"], origin: "", allegiance: "", pillar: "" },
      frontmatter: { pitch: "", hooks: [] },
      deepLore: "",
      exportToLexicon: false
    });

    ui.notifications.info("Pinned Campaign Calendar to board.");
    this.render();
  }

  async _onStepCalendarDay(event, target) {
    event.stopPropagation();
    const delta = parseInt(target.dataset.delta, 10) || 0;
    const cal = await CodexDB.getCalendar();
    cal.day = Math.max(1, (Number(cal.day) || 1) + delta);

    const card = target.closest(".codex-pin-card");
    if (card) {
      const dateInp = card.querySelector(".codex-cal-date-input");
      const weathInp = card.querySelector(".codex-cal-weather-input");
      if (dateInp) cal.dateLabel = dateInp.value.trim();
      if (weathInp) cal.weather = weathInp.value.trim();
    }

    await CodexDB.saveCalendar(cal);
    if (game.user.isGM && game.time && delta !== 0) {
      await game.time.advance(delta * 86400);
    }
    this.render();
  }

  async _onStepWorldClock(event, target) {
    event.stopPropagation();
    const seconds = parseInt(target.dataset.seconds, 10) || 600;
    const cal = await CodexDB.getCalendar();

    if (seconds >= 14400) {
      const phases = ["Dawn", "Morning", "Afternoon", "Dusk", "Night", "Late Night"];
      const idx = Math.max(0, phases.indexOf(cal.timeOfDay));
      const nextIdx = idx + 1;
      if (nextIdx >= phases.length) {
        cal.timeOfDay = phases[0];
        cal.day = (Number(cal.day) || 1) + 1;
      } else {
        cal.timeOfDay = phases[nextIdx];
      }
      await CodexDB.saveCalendar(cal);
    }

    if (game.user.isGM && game.time) {
      await game.time.advance(seconds);
    }
    const mins = Math.round(seconds / 60);
    ui.notifications.info(
      mins >= 60 ? `Advanced time by ${mins / 60} hour(s).` : `Advanced time by ${mins} minutes.`
    );
    this.render();
  }

  async _onCycleTimeOfDay(event, target) {
    event.stopPropagation();
    const phases = ["Dawn", "Morning", "Afternoon", "Dusk", "Night", "Late Night"];
    const cal = await CodexDB.getCalendar();
    const idx = Math.max(0, phases.indexOf(cal.timeOfDay));
    cal.timeOfDay = phases[(idx + 1) % phases.length];
    await CodexDB.saveCalendar(cal);
    this.render();
  }

  async _onAddCalendarEvent(event, target) {
    event.stopPropagation();
    const card = target.closest(".codex-pin-card");
    if (!card) return;

    const cal = await CodexDB.getCalendar();
    const dayInput = card.querySelector(".codex-cal-ev-day");
    const nameInput = card.querySelector(".codex-cal-ev-name");

    const targetDay = parseInt(dayInput?.value, 10) || cal.day + 1;
    const title = nameInput?.value?.trim();
    if (!title) return;

    cal.events = Array.isArray(cal.events) ? cal.events : [];
    cal.events.push({ targetDay, title });
    cal.events.sort((a, b) => a.targetDay - b.targetDay);

    await CodexDB.saveCalendar(cal);
    this.render();
  }

  async _onRemoveCalendarEvent(event, target) {
    event.stopPropagation();
    const idx = parseInt(target.dataset.evIdx, 10);
    if (Number.isNaN(idx)) return;

    const cal = await CodexDB.getCalendar();
    if (Array.isArray(cal.events)) {
      cal.events.splice(idx, 1);
      await CodexDB.saveCalendar(cal);
      this.render();
    }
  }

  async _onPinCheckCard(event, target) {
    const targetBoard = this.activeBoard === "all" ? "session-prep" : this.activeBoard;
    const saveKey = `quick_check_${targetBoard}`.replace(/[\s\-]+/g, "_");

    await CodexDB.saveEntity(saveKey, {
      key: saveKey,
      name: "Quick Check",
      type: "check",
      board: targetBoard,
      customIcon: "fa-solid fa-dice-d20",
      customColor: "#00d2ff",
      bannerColor: "",
      x: 40,
      y: 40,
      width: 440,
      baseWidth: 440,
      fontScale: 1,
      z: ++this.topZ,
      collapsed: false,
      metadata: { tags: ["GM Screen", "Checks"], origin: "", allegiance: "", pillar: "" },
      frontmatter: { pitch: "", hooks: [] },
      deepLore: "",
      exportToLexicon: false
    });

    ui.notifications.info("Pinned Quick Check to board.");
    this.render();
  }

  _bindQuickCheckCards(html) {
    html.querySelectorAll(".codex-check-widget").forEach((widget) => {
      const lvlSelect = widget.querySelector(".codex-qc-level");
      const dcInput = widget.querySelector(".codex-qc-dc");

      lvlSelect?.addEventListener("change", (e) => {
        const val = parseInt(e.target.value, 10);
        if (!Number.isNaN(val) && dcInput) {
          dcInput.value = String(val);
        }
        e.target.value = "";
      });

      widget.querySelectorAll(".codex-qc-adj-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const delta = parseInt(btn.dataset.adj, 10) || 0;
          if (!dcInput) return;
          const cur = parseInt(dcInput.value, 10) || 15;
          dcInput.value = String(Math.max(1, cur + delta));
        });
      });
    });

    html.querySelectorAll(".codex-rule-table tbody tr").forEach((row) => {
      row.addEventListener("click", () => {
        if (row.classList.contains("codex-pc-row")) return;
        const dcInput = html.querySelector(".codex-check-widget .codex-qc-dc");
        if (!dcInput) return;

        const text = row.textContent || "";
        const dcMatch = text.match(/\b(?:DC\s*)?(\d{2})\b/i);
        if (dcMatch) {
          dcInput.value = dcMatch[1];
          const checkCard = dcInput.closest(".codex-pin-card");
          if (checkCard) {
            checkCard.classList.remove("codex-card-pulse");
            void checkCard.offsetWidth;
            checkCard.classList.add("codex-card-pulse");
          }
          ui.notifications.info(`Loaded DC ${dcMatch[1]} into Quick Check.`);
        }
      });
    });
  }

  _buildQuickCheckTag(targetEl) {
    const scope = targetEl?.closest(".codex-check-widget") || this.element;
    const type = scope.querySelector(".codex-qc-type")?.value || "arcana";
    const dc = parseInt(scope.querySelector(".codex-qc-dc")?.value, 10) || 15;
    const label = scope.querySelector(".codex-qc-name")?.value?.trim() || "";
    const isSecret = scope.querySelector(".codex-qc-secret")?.checked;
    const isBasic = scope.querySelector(".codex-qc-basic")?.checked;

    const parts = [`type:${type}`, `dc:${dc}`];
    if (isBasic) parts.push("basic:true");
    if (isSecret) parts.push("traits:secret");
    if (label) parts.push(`name:${label}`);

    const tag = `@Check[${parts.join("|")}]`;
    return { tag, type, dc, label, isSecret, isBasic };
  }

  async _onThrowQuickCheck(event, target) {
    event.stopPropagation();
    const { tag, type, dc, label, isSecret } = this._buildQuickCheckTag(target);
    const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
    const enriched = await TextEditorImpl.enrichHTML(tag, { async: true });

    const headerTitle = label || `${type.toUpperCase()} CHECK`;
    const secretBadge = isSecret
      ? `<span style="font-size: 0.7em; color: #ff3344; border: 1px solid #ff3344; padding: 1px 5px; border-radius: 3px;">SECRET</span>`
      : `<span style="font-size: 0.7em; color: var(--lex-accent, #00d2ff); font-family: monospace;">DC ${dc}</span>`;

    await ChatMessage.create({
      user: game.user.id,
      speaker: ChatMessage.getSpeaker({ alias: "Skill Check" }),
      content: `
        <div style="background: #0b0e14; border: 1px solid #30363d; border-left: 3px solid var(--lex-accent, #00d2ff); padding: 10px 12px; border-radius: 4px; color: #dbe2ea;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 4px;">
            <strong style="text-transform: uppercase; letter-spacing: 0.05em; color: #fff;">
              <i class="fa-solid fa-dice-d20" style="color: var(--lex-accent, #00d2ff);"></i> ${headerTitle}
            </strong>
            ${secretBadge}
          </div>
          <div style="font-size: 1.02em;">${enriched}</div>
        </div>
      `
    });
  }

  _onCopyQuickCheck(event, target) {
    event.stopPropagation();
    const { tag } = this._buildQuickCheckTag(target);
    game.clipboard.copyPlainText(tag);
    ui.notifications.info(`Copied ${tag} to clipboard.`);
  }

  _bindInlineBodyEdit(html) {
    html.querySelectorAll(".codex-pin-body").forEach((bodyEl) => {
      bodyEl.addEventListener("dblclick", async (e) => {
        if (
          e.target.closest("button") ||
          e.target.closest("input") ||
          e.target.closest("select") ||
          e.target.closest("a") ||
          e.target.closest(".content-link") ||
          e.target.closest(".lex-term") ||
          e.target.closest(".codex-clock-widget") ||
          e.target.closest(".codex-check-widget") ||
          e.target.closest(".codex-calendar-widget") ||
          e.target.closest(".codex-tag") ||
          bodyEl.querySelector(".codex-inline-edit-wrap")
        ) {
          return;
        }

        const card = bodyEl.closest(".codex-pin-card");
        if (!card) return;
        const key = card.dataset.entityKey;
        const all = await CodexDB.getAllEntities();
        const entity = all[key];
        if (!entity || ["party", "check", "calendar"].includes(entity.type)) return;

        e.preventDefault();
        e.stopPropagation();

        const loreContainer = bodyEl.querySelector(".codex-pin-lore") || bodyEl;
        const rawText = entity.deepLore || "";

        const wrap = document.createElement("div");
        wrap.className = "codex-inline-edit-wrap";
        wrap.innerHTML = `
          <textarea class="codex-inline-textarea" rows="6" placeholder="Type notes, [ ] tasks, [clock:0/4:Alert], or @g[terms]..."></textarea>
          <div class="codex-inline-actions">
            <button type="button" class="lex-save-btn codex-inline-save"><i class="fa-solid fa-check"></i> Save (Ctrl+Enter)</button>
            <button type="button" class="lex-io-btn codex-inline-autolink" title="Auto-wrap known Lexicon terms in @g[key]"><i class="fa-solid fa-wand-magic-sparkles"></i> Auto-Link @g</button>
            <button type="button" class="lex-io-btn codex-inline-cancel">Cancel</button>
          </div>
        `;

        const textarea = wrap.querySelector(".codex-inline-textarea");
        textarea.value = rawText;

        if (bodyEl.querySelector(".codex-pin-lore")) {
          loreContainer.replaceWith(wrap);
        } else {
          bodyEl.appendChild(wrap);
        }

        textarea.focus();

        const commitInline = async () => {
          await CodexDB.saveEntity(key, {
            ...entity,
            deepLore: textarea.value
          });
          this.render();
        };

        wrap.querySelector(".codex-inline-save")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          commitInline();
        });

        wrap.querySelector(".codex-inline-autolink")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const res = window.TerminalLexicon.autoLinkText(textarea.value);
          textarea.value = res.text;
          ui.notifications.info(`Auto-linked ${res.count} glossary reference(s).`);
          textarea.focus();
        });

        wrap.querySelector(".codex-inline-cancel")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.render();
        });

        textarea.addEventListener("keydown", (ev) => {
          if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
            ev.preventDefault();
            commitInline();
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            this.render();
          }
        });
      });
    });
  }

  _bindChecklistsAndClocks(html) {
    html.querySelectorAll(".codex-inline-checkbox").forEach((box) => {
      box.addEventListener("change", async (e) => {
        e.stopPropagation();
        const card = box.closest(".codex-pin-card");
        if (!card) return;

        const key = card.dataset.entityKey;
        const targetIdx = Number(box.dataset.todoIdx);
        const isChecked = box.checked;

        const all = await CodexDB.getAllEntities();
        const entity = all[key];
        if (!entity || !entity.deepLore) return;

        let currentIdx = 0;
        const updatedLore = entity.deepLore.replace(/(?<!@[a-zA-Z]+)\[([ xX])\]/g, (match) => {
          if (currentIdx++ === targetIdx) {
            return isChecked ? "[x]" : "[ ]";
          }
          return match;
        });

        await CodexDB.saveEntity(key, {
          ...entity,
          deepLore: updatedLore
        });
      });
    });

    html.querySelectorAll(".codex-clock-widget").forEach((clockEl) => {
      const updateClock = async (delta) => {
        const card = clockEl.closest(".codex-pin-card");
        if (!card) return;
        const key = card.dataset.entityKey;
        const targetIdx = Number(clockEl.dataset.clockIdx);

        const all = await CodexDB.getAllEntities();
        const entity = all[key];
        if (!entity || !entity.deepLore) return;

        let currentIdx = 0;
        const updatedLore = entity.deepLore.replace(
          /\[clock:(\d+)\/(\d+)(?::([^\]]*))?\]/gi,
          (match, curStr, maxStr, labelStr) => {
            if (currentIdx++ === targetIdx) {
              const cur = parseInt(curStr, 10) || 0;
              const max = Math.max(1, parseInt(maxStr, 10) || 4);
              const next = Math.max(0, Math.min(max, cur + delta));
              return labelStr !== undefined ? `[clock:${next}/${max}:${labelStr}]` : `[clock:${next}/${max}]`;
            }
            return match;
          }
        );

        await CodexDB.saveEntity(key, {
          ...entity,
          deepLore: updatedLore
        });
        this.render();
      };

      clockEl.addEventListener("click", (e) => {
        if (e.target.closest(".codex-clock-chat-btn")) return;
        e.preventDefault();
        e.stopPropagation();
        updateClock(1);
      });

      clockEl.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        updateClock(-1);
      });

      clockEl.querySelector(".codex-clock-chat-btn")?.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = Number(clockEl.dataset.current) || 0;
        const max = Number(clockEl.dataset.max) || 4;
        const label = clockEl.dataset.label || "Progress Clock";
        const svg = this._buildClockSVG(cur, max, 44);

        await ChatMessage.create({
          user: game.user.id,
          speaker: ChatMessage.getSpeaker({ alias: "Progress Clock" }),
          content: `
            <div style="display: flex; align-items: center; gap: 12px; background: #0b0e14; border: 1px solid #30363d; border-left: 3px solid var(--lex-accent, #00d2ff); padding: 10px 12px; border-radius: 4px; color: #dbe2ea;">
              ${svg}
              <div>
                <div style="font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #fff;">${label}</div>
                <div style="font-family: monospace; font-size: 0.9em; color: #00d2ff;">Segments: ${cur} / ${max}</div>
              </div>
            </div>
          `
        });
      });
    });
  }

  async _onPinPartyCard(event, target) {
    const targetBoard = this.activeBoard === "all" ? "session-prep" : this.activeBoard;
    const saveKey = `party_radar_${targetBoard}`.replace(/[\s\-]+/g, "_");

    await CodexDB.saveEntity(saveKey, {
      key: saveKey,
      name: "Party Tracker",
      type: "party",
      board: targetBoard,
      customIcon: "fa-solid fa-users",
      customColor: "#00d2ff",
      bannerColor: "",
      x: 30,
      y: 30,
      width: 580,
      baseWidth: 580,
      fontScale: 1,
      z: ++this.topZ,
      collapsed: false,
      metadata: { tags: ["Party", "GM Screen"], origin: "", allegiance: "", pillar: "" },
      frontmatter: { pitch: "", hooks: [] },
      deepLore: "",
      exportToLexicon: false
    });

    ui.notifications.info("Pinned Party Tracker to board.");
    this.render();
  }

  async _onRollPartyBlind(event, target) {
    event.stopPropagation();
    const card = target.closest(".codex-pin-card");
    if (!card) return;

    const stat = card.querySelector(".codex-party-skill-select")?.value || "perception";
    const dcVal = parseInt(card.querySelector(".codex-party-dc-input")?.value, 10) || 0;

    let pcs = [];
    if (game.actors?.party?.members) {
      pcs = game.actors.party.members.filter((a) => a && a.type === "character");
    }
    if (!pcs.length && game.actors) {
      pcs = game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
    }
    if (!pcs.length) {
      return ui.notifications.warn("No Player Characters found in Party.");
    }

    const rowsHtml = [];
    for (const actor of pcs) {
      const sys = actor.system || {};
      let mod = 0;

      if (stat === "perception") {
        mod = actor.perception?.mod ?? sys.perception?.totalModifier ?? sys.attributes?.perception?.totalModifier ?? 0;
      } else if (["fortitude", "reflex", "will"].includes(stat)) {
        mod = actor.saves?.[stat]?.mod ?? sys.saves?.[stat]?.totalModifier ?? 0;
      } else {
        mod = actor.skills?.[stat]?.mod ?? sys.skills?.[stat]?.totalModifier ?? 0;
      }

      const roll = await new Roll("1d20 + @mod", { mod: Number(mod) || 0 }).evaluate();
      const die = roll.dice[0]?.total ?? 10;
      const total = roll.total;

      let outcomeLabel = `${total}`;
      let outcomeColor = "#dbe2ea";

      if (dcVal > 0) {
        let deg = 1;
        if (total >= dcVal + 10) deg = 3;
        else if (total >= dcVal) deg = 2;
        else if (total <= dcVal - 10) deg = 0;

        if (die === 20 && deg < 3) deg++;
        if (die === 1 && deg > 0) deg--;

        const labels = ["CRIT FAIL", "FAILURE", "SUCCESS", "CRIT SUCCESS"];
        const colors = ["#ff3344", "#d29922", "#2ecc71", "#00d2ff"];
        outcomeLabel = `<strong>${total}</strong> (${labels[deg]})`;
        outcomeColor = colors[deg];
      }

      const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
      rowsHtml.push(`
        <tr>
          <td style="padding: 4px 6px;"><strong>${actor.name}</strong></td>
          <td style="padding: 4px 6px; font-family: monospace; color: #8b949e;">d20(${die}) ${modStr}</td>
          <td style="padding: 4px 6px; color: ${outcomeColor};">${outcomeLabel}</td>
        </tr>
      `);
    }

    const dcHeader = dcVal > 0 ? ` vs. DC ${dcVal}` : "";
    const gmIds = ChatMessage.getWhisperRecipients("GM").map((u) => u.id);

    await ChatMessage.create({
      user: game.user.id,
      whisper: gmIds,
      blind: true,
      speaker: ChatMessage.getSpeaker({ alias: "Secret Party Roll" }),
      content: `
        <div style="background: #0b0e14; border: 1px solid #30363d; border-left: 3px solid #00d2ff; padding: 10px; border-radius: 3px; color: #dbe2ea;">
          <div style="font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #00d2ff; margin-bottom: 6px; border-bottom: 1px solid #21262d; padding-bottom: 4px;">
            <i class="fa-solid fa-eye-low-vision"></i> Secret Party ${stat.toUpperCase()}${dcHeader}
          </div>
          <table style="width: 100%; border-collapse: collapse; font-size: 0.88em;">
            <tbody>${rowsHtml.join("")}</tbody>
          </table>
        </div>
      `
    });
  }

  async _onOpenActorSheet(event, target) {
    if (event.target.closest(".codex-uf-cond-chip") || event.target.closest(".codex-uf-add-cond-btn")) return;
    event.stopPropagation();
    const uuid = target.closest("[data-actor-uuid]")?.dataset.actorUuid;
    if (!uuid) return;
    const doc = await fromUuid(uuid);
    doc?.sheet?.render(true);
  }

  async _onLaunchEncounter(event, target) {
    event.stopPropagation();
    const cardEl = target.closest("[data-entity-key]");
    if (!cardEl) return;

    const key = cardEl.dataset.entityKey;
    const all = await CodexDB.getAllEntities();
    const entity = all[key];
    if (!entity) return;

    const combined = `${entity.frontmatter?.pitch || ""} ${entity.deepLore || ""}`;
    const matches = [...combined.matchAll(/@UUID\[([^\]]+)\]/gi)].map((m) => m[1].trim());
    if (!matches.length && entity.sourceUuid) matches.push(entity.sourceUuid);

    const actorUuids = matches.filter((u) => u.includes("Actor."));
    if (!actorUuids.length) return;

    let combat = game.combat;
    if (!combat) {
      combat = await Combat.create({ scene: canvas.scene?.id || null, active: true });
    }

    const combatantsToCreate = [];
    for (const uuid of actorUuids) {
      const doc = await fromUuid(uuid);
      if (!doc || doc.documentName !== "Actor") continue;

      const existingToken = canvas.tokens?.placeables?.find(
        (t) => t.actor?.id === doc.id && !t.inCombat
      );

      combatantsToCreate.push({
        actorId: doc.id,
        tokenId: existingToken?.id || null,
        sceneId: canvas.scene?.id || null,
        hidden: false
      });
    }

    if (combatantsToCreate.length) {
      await combat.createEmbeddedDocuments("Combatant", combatantsToCreate);
      ui.combat?.render(true);
      ui.notifications.info(`Added ${combatantsToCreate.length} combatant(s) to the Combat Tracker!`);
    }
  }

  _bindMacroAudioAndTableLinks(html) {
    html.querySelectorAll('.codex-pin-card .content-link[data-type="Macro"]').forEach((link) => {
      link.classList.add("codex-macro-chip");
      link.title = "Left-Click: Run Macro // Right-Click: Edit Macro";

      link.addEventListener(
        "click",
        async (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const doc = await fromUuid(link.dataset.uuid);
          if (doc && typeof doc.execute === "function") {
            ui.notifications.info(`Running Macro: ${doc.name}`);
            await doc.execute();
          }
        },
        { capture: true }
      );

      link.addEventListener(
        "contextmenu",
        async (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const doc = await fromUuid(link.dataset.uuid);
          doc?.sheet?.render(true);
        },
        { capture: true }
      );
    });

    html.querySelectorAll('.codex-pin-card .content-link[data-type="RollTable"]').forEach((link) => {
      link.classList.add("codex-table-chip");
      link.title = "Left-Click: Roll Table // Right-Click: Open RollTable";

      link.addEventListener(
        "click",
        async (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const doc = await fromUuid(link.dataset.uuid);
          if (doc && typeof doc.draw === "function") {
            await doc.draw({ displayChat: true });
          }
        },
        { capture: true }
      );

      link.addEventListener(
        "contextmenu",
        async (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const doc = await fromUuid(link.dataset.uuid);
          doc?.sheet?.render(true);
        },
        { capture: true }
      );
    });

    html
      .querySelectorAll(
        '.codex-pin-card .content-link[data-type="Playlist"], .codex-pin-card .content-link[data-type="PlaylistSound"]'
      )
      .forEach(async (link) => {
        link.classList.add("codex-audio-chip");
        link.title = "Left-Click: Play / Stop Audio // Right-Click: Open Audio";

        try {
          const doc = await fromUuid(link.dataset.uuid);
          if (doc?.playing) link.classList.add("is-playing");
        } catch {}

        link.addEventListener(
          "click",
          async (e) => {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            await this._toggleAudioByUuid(link.dataset.uuid);
            this.render();
          },
          { capture: true }
        );
      });
  }

  async _onExecCardMacro(event, target) {
    event.stopPropagation();
    const uuid = target.dataset.uuid;
    if (!uuid) return;
    const doc = await fromUuid(uuid);
    if (doc && typeof doc.execute === "function") {
      ui.notifications.info(`Running Macro: ${doc.name}`);
      await doc.execute();
    }
  }

  async _onRollCardTable(event, target) {
    event.stopPropagation();
    const uuid = target.dataset.uuid;
    if (!uuid) return;
    const doc = await fromUuid(uuid);
    if (doc && typeof doc.draw === "function") {
      await doc.draw({ displayChat: true });
    }
  }

  async _onToggleCardAudio(event, target) {
    event.stopPropagation();
    const uuid = target.dataset.uuid;
    if (!uuid) return;
    await this._toggleAudioByUuid(uuid);
    this.render();
  }

  async _toggleAudioByUuid(uuid) {
    const doc = await fromUuid(uuid);
    if (!doc) return;

    if (doc.documentName === "PlaylistSound") {
      const playlist = doc.parent;
      if (!playlist) return;
      if (doc.playing) {
        await playlist.stopSound(doc);
        ui.notifications.info(`Stopped Audio: ${doc.name}`);
      } else {
        await playlist.playSound(doc);
        ui.notifications.info(`Playing Audio: ${doc.name}`);
      }
    } else if (doc.documentName === "Playlist") {
      if (doc.playing) {
        await doc.stopAll();
        ui.notifications.info(`Stopped Playlist: ${doc.name}`);
      } else {
        await doc.playAll();
        ui.notifications.info(`Playing Playlist: ${doc.name}`);
      }
    }
  }

  async _onBroadcastCard(event, target) {
    event.stopPropagation();
    const cardEl = target.closest("[data-entity-key]");
    if (!cardEl) return;

    const key = cardEl.dataset.entityKey;
    const all = await CodexDB.getAllEntities();
    const entity = all[key];
    if (!entity) return;

    const meta = CampaignCodexApp.TYPE_META[entity.type] || CampaignCodexApp.TYPE_META.note;
    const accent = entity.bannerColor || entity.customColor || meta.color;
    const imgHtml =
      entity.imageUrl && !entity.hideImage
        ? `<img src="${entity.imageUrl}" style="width: 100%; max-height: 220px; object-fit: cover; border-radius: 3px; border: 1px solid #30363d; margin-bottom: 8px;" />`
        : "";
    const pitchHtml = entity.frontmatter?.pitch
      ? `<div style="border-left: 2px solid ${accent}; padding-left: 8px; margin-bottom: 6px; color: #e6edf3;">${entity.frontmatter.pitch}</div>`
      : "";
    const bodyHtml = entity.deepLore ? `<div style="font-size: 0.92em;">${entity.deepLore}</div>` : "";

    const content = `
      <div class="codex-chat-transmission" style="background: #0b0e14; border: 1px solid #30363d; border-left: 3px solid ${accent}; padding: 10px 12px; border-radius: 3px; color: #dbe2ea;">
        <div style="display: flex; align-items: center; gap: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px; margin-bottom: 8px;">
          <i class="${entity.customIcon || meta.icon}" style="color: ${accent};"></i>
          <strong style="text-transform: uppercase; letter-spacing: 0.05em; color: #fff;">${entity.name}</strong>
        </div>
        ${imgHtml}
        ${pitchHtml}
        ${bodyHtml}
      </div>
    `;

    await ChatMessage.create({
      user: game.user.id,
      speaker: ChatMessage.getSpeaker({ alias: game.user.name }),
      content
    });
    ui.notifications.info(`Posted "${entity.name}" to chat.`);
  }

  _onToggleDrawer(event, target) {
    this.drawerOpen = !this.drawerOpen;
    game.user?.setFlag("terminal-lexicon", "drawerOpen", this.drawerOpen);
    const drawer = this.element.querySelector(".codex-left-drawer");
    const toggleBtn = this.element.querySelector(".codex-drawer-toggle-btn");
    if (drawer) drawer.classList.toggle("is-collapsed", !this.drawerOpen);
    if (toggleBtn) toggleBtn.classList.toggle("active", this.drawerOpen);
  }

  _onToggleMinimap(event, target) {
    event?.stopPropagation();
    this.minimapOpen = !this.minimapOpen;
    game.user?.setFlag("terminal-lexicon", "minimapOpen", this.minimapOpen);
    const shell = this.element?.querySelector(".codex-minimap-shell");
    const btn = this.element?.querySelector(".codex-minimap-toggle-btn");
    if (shell) shell.classList.toggle("is-hidden", !this.minimapOpen);
    if (btn) btn.classList.toggle("active", this.minimapOpen);
    if (this.minimapOpen) {
      requestAnimationFrame(() => CodexMinimap.refresh(this, this.element));
    }
  }

  async _onCreateZone(event, target) {
    event?.stopPropagation();
    if (this.activeBoard === "all") {
      return ui.notifications.warn("Switch to a specific board to add a Section Zone.");
    }
    const canvas = this.element?.querySelector(".codex-pinboard-canvas");
    const x = canvas ? Math.max(24, Math.round(canvas.scrollLeft / this.zoomScale + 60)) : 60;
    const y = canvas ? Math.max(24, Math.round(canvas.scrollTop / this.zoomScale + 60)) : 60;
    await this._openZoneDialog(null, x, y);
  }

  async _onEditZone(event, target) {
    event?.stopPropagation();
    const zoneId = target.dataset.zoneId || target.closest(".codex-zone")?.dataset.zoneId;
    if (!zoneId || this.activeBoard === "all") return;

    const boards = await CodexDB.getBoards();
    const board = boards.find((b) => b.id === this.activeBoard);
    const existing = (board?.zones || []).find((z) => z.id === zoneId);
    if (existing) await this._openZoneDialog(existing);
  }

  async _onDeleteZone(event, target) {
    event?.stopPropagation();
    const zoneId = target.dataset.zoneId || target.closest(".codex-zone")?.dataset.zoneId;
    if (!zoneId || this.activeBoard === "all") return;

    const boards = await CodexDB.getBoards();
    const board = boards.find((b) => b.id === this.activeBoard);
    const zonesBefore = foundry.utils.deepClone(board?.zones || []);
    const victim = zonesBefore.find((z) => z.id === zoneId);
    if (!victim) return;

    const zonesAfter = zonesBefore.filter((z) => z.id !== zoneId);
    this._pushUndo({
      type: "zone",
      board: this.activeBoard,
      label: `Delete Zone "${victim.title}"`,
      zonesBefore,
      zonesAfter
    });

    await CodexDB.saveBoardZones(this.activeBoard, zonesAfter);
    ui.notifications.info(`Removed zone "${victim.title}" (cards inside remain intact).`);
    this.render();
  }

  async _openZoneDialog(existingZone = null, defaultX = 60, defaultY = 60) {
    if (this.activeBoard === "all") return;
    const isEdit = Boolean(existingZone);
    const startColor = existingZone?.color || "#00d2ff";

    const swatchOptions = CampaignCodexApp.SWATCH_PALETTE.filter((s) => s.color)
      .map(
        (s) =>
          `<option value="${s.color}" ${s.color.toLowerCase() === startColor.toLowerCase() ? "selected" : ""}>${s.label}</option>`
      )
      .join("");

    const result = await DialogV2.prompt({
      window: { title: isEdit ? `Edit Zone: ${existingZone.title}` : "Create Section Zone" },
      content: `
        <div class="lex-form-group">
          <label>Zone Title</label>
          <input type="text" name="zTitle" value="${existingZone?.title || ""}" placeholder="e.g. Act I: Docks / Primary Suspects / Loot" autofocus required />
        </div>
        <div style="display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: end; margin-top: 8px;">
          <div class="lex-form-group" style="margin: 0;">
            <label>Preset Accent Color</label>
            <select name="zPreset">${swatchOptions}</select>
          </div>
          <div class="lex-form-group" style="margin: 0;">
            <label>Custom Hex</label>
            <input type="color" name="zCustom" value="${startColor}" style="width: 44px; height: 31px; padding: 2px; cursor: pointer;" />
          </div>
        </div>
      `,
      ok: {
        label: isEdit ? "Save Zone" : "Create Zone",
        callback: (ev, btn) => {
          const preset = btn.form.elements.zPreset.value;
          const custom = btn.form.elements.zCustom.value;
          const finalColor = custom.toLowerCase() !== startColor.toLowerCase() ? custom : preset;
          return {
            title: btn.form.elements.zTitle.value.trim(),
            color: finalColor
          };
        }
      },
      rejectClose: false
    });

    if (!result || !result.title) return;

    const boards = await CodexDB.getBoards();
    const board = boards.find((b) => b.id === this.activeBoard);
    if (!board) return;

    const zonesBefore = foundry.utils.deepClone(board.zones || []);
    const zonesAfter = foundry.utils.deepClone(zonesBefore);

    if (isEdit) {
      const target = zonesAfter.find((z) => z.id === existingZone.id);
      if (target) {
        target.title = result.title;
        target.color = result.color;
      }
    } else {
      zonesAfter.push({
        id: `zone_${Date.now().toString(36)}`,
        title: result.title,
        color: result.color,
        x: defaultX,
        y: defaultY,
        width: 560,
        height: 420
      });
    }

    this._pushUndo({
      type: "zone",
      board: this.activeBoard,
      label: isEdit ? `Edit Zone "${result.title}"` : `Add Zone "${result.title}"`,
      zonesBefore,
      zonesAfter
    });

    await CodexDB.saveBoardZones(this.activeBoard, zonesAfter);
    this.render();
  }

  /**
   * Binds Miro-style dragging (sweeping all unlocked cards centered inside the zone)
   * and bottom-right corner resizing for Section Zones.
   */
  _bindZones(html) {
    html.querySelectorAll(".codex-zone").forEach((zoneEl) => {
      const zoneId = zoneEl.dataset.zoneId;
      const header = zoneEl.querySelector(".codex-zone-header");
      const resizeHandle = zoneEl.querySelector(".codex-zone-resize");

      header?.addEventListener("dblclick", (e) => {
        if (e.target.closest("button")) return;
        e.preventDefault();
        e.stopPropagation();
        this._onEditZone(e, { dataset: { zoneId } });
      });

      header?.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.target.closest("button")) return;
        e.preventDefault();
        e.stopPropagation();
        header.setPointerCapture(e.pointerId);
        this._isInteracting = true;

        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = parseInt(zoneEl.style.left, 10) || 0;
        const origTop = parseInt(zoneEl.style.top, 10) || 0;
        const zoneW = zoneEl.offsetWidth || parseInt(zoneEl.style.width, 10) || 540;
        const zoneH = zoneEl.offsetHeight || parseInt(zoneEl.style.height, 10) || 400;
        const zoneTitle = zoneEl.querySelector(".codex-zone-title")?.textContent?.trim() || "Zone";
        const sweepCards = !e.altKey;

        // Capture every visible, unlocked card whose center sits inside this zone
        const containedCards = [];
        if (sweepCards) {
          html.querySelectorAll(".codex-pin-card").forEach((cardEl) => {
            if (cardEl.style.display === "none" || cardEl.dataset.locked === "true") return;
            const cx = (parseInt(cardEl.style.left, 10) || 0) + (cardEl.offsetWidth || 350) / 2;
            const cy = (parseInt(cardEl.style.top, 10) || 0) + (cardEl.offsetHeight || 160) / 2;
            if (cx >= origLeft && cx <= origLeft + zoneW && cy >= origTop && cy <= origTop + zoneH) {
              containedCards.push({
                key: cardEl.dataset.entityKey,
                el: cardEl,
                origLeft: parseInt(cardEl.style.left, 10) || 0,
                origTop: parseInt(cardEl.style.top, 10) || 0
              });
            }
          });
        }

        zoneEl.classList.add("is-dragging");
        let moved = false;

        const onMove = (moveEv) => {
          const dx = (moveEv.clientX - startX) / this.zoomScale;
          const dy = (moveEv.clientY - startY) / this.zoomScale;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;

          const nextZoneX = Math.max(8, Math.round(origLeft + dx));
          const nextZoneY = Math.max(8, Math.round(origTop + dy));
          const clampedDx = nextZoneX - origLeft;
          const clampedDy = nextZoneY - origTop;

          zoneEl.style.left = `${nextZoneX}px`;
          zoneEl.style.top = `${nextZoneY}px`;

          for (const item of containedCards) {
            item.el.style.left = `${Math.max(8, item.origLeft + clampedDx)}px`;
            item.el.style.top = `${Math.max(8, item.origTop + clampedDy)}px`;
          }

          this._drawThreads(html);
        };

        const onUp = async (upEv) => {
          this._isInteracting = false;
          zoneEl.classList.remove("is-dragging");
          header.releasePointerCapture(upEv.pointerId);
          header.removeEventListener("pointermove", onMove);
          header.removeEventListener("pointerup", onUp);

          if (!moved) return;

          const finalLeft = parseInt(zoneEl.style.left, 10) || origLeft;
          const finalTop = parseInt(zoneEl.style.top, 10) || origTop;

          const boards = await CodexDB.getBoards();
          const board = boards.find((b) => b.id === this.activeBoard);
          if (!board) return;

          const zonesBefore = foundry.utils.deepClone(board.zones || []);
          const zBefore = zonesBefore.find((z) => z.id === zoneId);
          if (zBefore) {
            zBefore.x = origLeft;
            zBefore.y = origTop;
          }

          const zonesAfter = foundry.utils.deepClone(zonesBefore);
          const zAfter = zonesAfter.find((z) => z.id === zoneId);
          if (zAfter) {
            zAfter.x = finalLeft;
            zAfter.y = finalTop;
          }

          const cardsBefore = {};
          const cardsAfter = {};
          for (const item of containedCards) {
            cardsBefore[item.key] = { x: item.origLeft, y: item.origTop };
            cardsAfter[item.key] = {
              x: parseInt(item.el.style.left, 10) || item.origLeft,
              y: parseInt(item.el.style.top, 10) || item.origTop
            };
          }

          this._pushUndo({
            type: "zone",
            board: this.activeBoard,
            label: containedCards.length
              ? `Move Zone "${zoneTitle}" (+${containedCards.length} Cards)`
              : `Move Zone "${zoneTitle}"`,
            zonesBefore,
            zonesAfter,
            cardsBefore,
            cardsAfter
          });

          await CodexDB.saveBoardZones(this.activeBoard, zonesAfter);
          if (Object.keys(cardsAfter).length) {
            await CodexDB.batchUpdateQuickProps(cardsAfter);
          }
          CodexMinimap.refresh(this, html);
        };

        header.addEventListener("pointermove", onMove);
        header.addEventListener("pointerup", onUp);
      });

      resizeHandle?.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        resizeHandle.setPointerCapture(e.pointerId);
        this._isInteracting = true;

        const startX = e.clientX;
        const startY = e.clientY;
        const origW = zoneEl.offsetWidth || 540;
        const origH = zoneEl.offsetHeight || 400;
        const zoneTitle = zoneEl.querySelector(".codex-zone-title")?.textContent?.trim() || "Zone";
        let resized = false;

        const onMove = (moveEv) => {
          const dx = (moveEv.clientX - startX) / this.zoomScale;
          const dy = (moveEv.clientY - startY) / this.zoomScale;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) resized = true;

          zoneEl.style.width = `${Math.max(240, Math.round(origW + dx))}px`;
          zoneEl.style.height = `${Math.max(180, Math.round(origH + dy))}px`;
          CodexMinimap.refresh(this, html);
        };

        const onUp = async (upEv) => {
          this._isInteracting = false;
          resizeHandle.releasePointerCapture(upEv.pointerId);
          resizeHandle.removeEventListener("pointermove", onMove);
          resizeHandle.removeEventListener("pointerup", onUp);

          if (!resized) return;

          const finalW = parseInt(zoneEl.style.width, 10) || origW;
          const finalH = parseInt(zoneEl.style.height, 10) || origH;

          const boards = await CodexDB.getBoards();
          const board = boards.find((b) => b.id === this.activeBoard);
          if (!board) return;

          const zonesBefore = foundry.utils.deepClone(board.zones || []);
          const zBefore = zonesBefore.find((z) => z.id === zoneId);
          if (zBefore) {
            zBefore.width = origW;
            zBefore.height = origH;
          }

          const zonesAfter = foundry.utils.deepClone(zonesBefore);
          const zAfter = zonesAfter.find((z) => z.id === zoneId);
          if (zAfter) {
            zAfter.width = finalW;
            zAfter.height = finalH;
          }

          this._pushUndo({
            type: "zone",
            board: this.activeBoard,
            label: `Resize Zone "${zoneTitle}"`,
            zonesBefore,
            zonesAfter
          });

          await CodexDB.saveBoardZones(this.activeBoard, zonesAfter);
        };

        resizeHandle.addEventListener("pointermove", onMove);
        resizeHandle.addEventListener("pointerup", onUp);
      });
    });
  }

  /**
   * GM-only: Saves a styled card's layout, colors, and body text as a reusable template.
   */
  async _saveCardAsTemplate(entity) {
    if (!game.user.isGM || !entity) return;

    const templateName = await DialogV2.prompt({
      window: { title: "Save Card as Reusable Template" },
      content: `
        <div class="lex-form-group">
          <label>Template Name</label>
          <input type="text" name="tplName" value="${entity.name || ""}" placeholder="e.g. Boss Phase Tracker / Suspect Dossier" autofocus required />
        </div>
      `,
      ok: {
        label: "Save Template",
        callback: (ev, btn) => btn.form.elements.tplName.value.trim()
      },
      rejectClose: false
    });

    if (!templateName) return;

    const id =
      templateName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") ||
      `tpl_${Date.now()}`;

    const templates = foundry.utils.deepClone(
      game.settings.get("terminal-lexicon", "cardTemplates") || {}
    );

    templates[id] = {
      id,
      templateName,
      name: entity.name || templateName,
      type: entity.type || "note",
      width: entity.width || 350,
      baseWidth: entity.baseWidth || entity.width || 350,
      height: entity.height || null,
      fontScale: entity.fontScale || 1,
      customIcon: entity.customIcon || "",
      customColor: entity.customColor || "",
      bannerColor: entity.bannerColor || "",
      tintBody: Boolean(entity.tintBody),
      imageUrl: entity.imageUrl || "",
      hideImage: Boolean(entity.hideImage),
      sourceUuid: entity.sourceUuid || "",
      sourceType: entity.sourceType || "",
      metadata: foundry.utils.deepClone(entity.metadata || { tags: [], origin: "", allegiance: "", pillar: "" }),
      frontmatter: foundry.utils.deepClone(entity.frontmatter || { pitch: "", hooks: [] }),
      deepLore: entity.deepLore || ""
    };

    await game.settings.set("terminal-lexicon", "cardTemplates", templates);
    ui.notifications.info(`Saved card template "${templateName}".`);
  }

  /**
   * Spawns a new card from a saved template at the clicked coordinates.
   */
  async _spawnFromTemplate(templateId, x = 40, y = 40) {
    const templates = game.settings.get("terminal-lexicon", "cardTemplates") || {};
    const tpl = templates[templateId];
    if (!tpl) return;

    const targetBoard =
      this.activeBoard === "all" ? (game.user.isGM ? "session-prep" : "party-board") : this.activeBoard;
    const saveKey = `${tpl.id}_${Date.now().toString().slice(-4)}`.replace(/[\s\-]+/g, "_");

    await CodexDB.saveEntity(saveKey, {
      key: saveKey,
      name: tpl.name || tpl.templateName,
      type: tpl.type || "note",
      board: targetBoard,
      x,
      y,
      width: tpl.width || 350,
      baseWidth: tpl.baseWidth || tpl.width || 350,
      height: tpl.height || null,
      fontScale: tpl.fontScale || 1,
      z: ++this.topZ,
      collapsed: false,
      locked: false,
      hidden: false,
      customIcon: tpl.customIcon || "",
      customColor: tpl.customColor || "",
      bannerColor: tpl.bannerColor || "",
      tintBody: Boolean(tpl.tintBody),
      imageUrl: tpl.imageUrl || "",
      hideImage: Boolean(tpl.hideImage),
      sourceUuid: tpl.sourceUuid || "",
      sourceType: tpl.sourceType || "",
      links: [],
      linkMeta: {},
      metadata: foundry.utils.deepClone(tpl.metadata || { tags: [], origin: "", allegiance: "", pillar: "" }),
      frontmatter: foundry.utils.deepClone(tpl.frontmatter || { pitch: "", hooks: [] }),
      deepLore: tpl.deepLore || "",
      exportToLexicon: false
    });

    ui.notifications.info(`Spawned "${tpl.templateName}" on board.`);
    this.render();
  }

  async _deleteCardTemplate(templateId) {
    if (!game.user.isGM || !templateId) return;
    const templates = foundry.utils.deepClone(
      game.settings.get("terminal-lexicon", "cardTemplates") || {}
    );
    const victim = templates[templateId];
    if (!victim) return;

    delete templates[templateId];
    await game.settings.set("terminal-lexicon", "cardTemplates", templates);
    ui.notifications.info(`Deleted template "${victim.templateName}".`);
  }

  async _onFocusCard(event, target) {
    const key = target.dataset.entityKey;
    if (!key) return;

    const canvas = this.element.querySelector(".codex-pinboard-canvas");
    const card = this.element.querySelector(`.codex-pin-card[data-entity-key="${key}"]`);
    if (!canvas || !card) return;

    card.style.zIndex = String(++this.topZ);
    card.classList.remove("codex-card-pulse");
    void card.offsetWidth;
    card.classList.add("codex-card-pulse");

    const cardLeft = (parseInt(card.style.left, 10) || 0) * this.zoomScale;
    const cardTop = (parseInt(card.style.top, 10) || 0) * this.zoomScale;

    canvas.scrollTo({
      left: Math.max(0, cardLeft - 60),
      top: Math.max(0, cardTop - 60),
      behavior: "smooth"
    });

    await CodexDB.updateEntityQuickProps(key, { z: this.topZ, collapsed: false });
    this._scheduleSaveCameraState();
  }

  async _onQuickPinRule(event, target) {
    const presetId = target.dataset.presetId;
    if (!presetId) return;
    const offset = (Object.keys(await CodexDB.getAllEntities()).length % 6) * 28;
    await this._pinRulePreset(presetId, 40 + offset, 40 + offset);
  }

  /**
   * Board Tab Right-Click Menu: supports 3-tier visibility (GM Private, Player Assigned, Party Shared)
   * and lets assigned players toggle their own board between Private and Party Shared.
   */
  _bindBoardTabContextMenu(html) {
    html.querySelectorAll("[data-board-id]").forEach((tab) => {
      const boardId = tab.dataset.boardId;
      if (!boardId || boardId === "all") return;

      tab.setAttribute("draggable", "true");
      tab.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData(
          "text/plain",
          JSON.stringify({
            type: "CodexBoardDrop",
            boardId
          })
        );
      });
    });

    html.querySelectorAll(".codex-scene-pill[data-board-id]").forEach((tab) => {
      const boardId = tab.dataset.boardId;
      if (!boardId || boardId === "all") return;

      tab.addEventListener("contextmenu", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        CampaignCodexApp.closeContextMenu();

        const boards = await CodexDB.getBoards();
        const board = boards.find((b) => b.id === boardId);
        if (!board) return;

        let privacyItemsHtml = "";
        if (game.user.isGM) {
          privacyItemsHtml = `
            <button type="button" class="codex-ctx-item" data-b-action="assignPlayer">
              <i class="fa-solid fa-user-secret" style="color: #e3b341;"></i>
              <span>Assign Private Board to Player...</span>
            </button>
            <button type="button" class="codex-ctx-item" data-b-action="toggleShare">
              <i class="fa-solid ${board.shared ? "fa-user-lock" : "fa-users"}" style="color: #2ecc71;"></i>
              <span>${board.shared ? "Unshare (Make Private)" : "Share with Whole Party"}</span>
            </button>
            <button type="button" class="codex-ctx-item" data-b-action="toggleCorkboard">
              <i class="fa-solid fa-diagram-project" style="color: #e03c3c;"></i>
              <span>${board.isCorkboard ? "Disable Red-Yarn Corkboard Style" : "Enable Red-Yarn Corkboard Style"}</span>
            </button>
          `;
        } else if (board.canTogglePartyShare) {
          privacyItemsHtml = `
            <button type="button" class="codex-ctx-item" data-b-action="toggleShare">
              <i class="fa-solid ${board.shared ? "fa-user-lock" : "fa-users"}" style="color: #2ecc71;"></i>
              <span>${board.shared ? "Make Private (Me & GM Only)" : "Share Board with Party"}</span>
            </button>
            <button type="button" class="codex-ctx-item" data-b-action="toggleCorkboard">
              <i class="fa-solid fa-diagram-project" style="color: #e03c3c;"></i>
              <span>${board.isCorkboard ? "Disable Red-Yarn Corkboard Style" : "Enable Red-Yarn Corkboard Style"}</span>
            </button>
          `;
        }

        const menu = document.createElement("div");
        menu.className = "codex-context-menu";
        menu.innerHTML = `
          <div class="codex-ctx-group-title">BOARD: ${board.name}</div>
          <button type="button" class="codex-ctx-item" data-b-action="rename">
            <i class="fa-solid fa-pen"></i>
            <span>Rename Board</span>
          </button>
          ${privacyItemsHtml}
          <button type="button" class="codex-ctx-item" data-b-action="expandRight">
            <i class="fa-solid fa-arrows-left-right"></i>
            <span>Expand Board Right (+1400px)</span>
          </button>
          <button type="button" class="codex-ctx-item" data-b-action="expandDown">
            <i class="fa-solid fa-arrows-up-down"></i>
            <span>Expand Board Down (+1000px)</span>
          </button>
          ${
            game.user.isGM
              ? `
          <div class="codex-ctx-divider"></div>
          <button type="button" class="codex-ctx-item" data-b-action="seedPrep">
            <i class="fa-solid fa-clipboard-list"></i>
            <span>Load Session Prep Template</span>
          </button>
          <button type="button" class="codex-ctx-item" data-b-action="seedCombat">
            <i class="fa-solid fa-skull-crossbones"></i>
            <span>Load Combat Screen Template</span>
          </button>
          <button type="button" class="codex-ctx-item" data-b-action="seedExploration">
            <i class="fa-solid fa-compass"></i>
            <span>Load Exploration Template</span>
          </button>`
              : ""
          }
          <div class="codex-ctx-divider"></div>
          <button type="button" class="codex-ctx-item codex-ctx-danger" data-b-action="delete">
            <i class="fa-solid fa-trash-can"></i>
            <span>Remove Board Tab</span>
          </button>
        `;

        this._mountAndPositionMenu(menu, e.clientX, e.clientY);

        menu.querySelectorAll("[data-b-action]").forEach((btn) => {
          btn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            const act = btn.dataset.bAction;
            CampaignCodexApp.closeContextMenu();

            if (act === "rename") {
              const newName = await DialogV2.prompt({
                window: { title: "Rename Board" },
                content: `<div class="lex-form-group"><label>Board Name</label><input type="text" name="bName" value="${board.name}" autofocus required /></div>`,
                ok: {
                  label: "Save Name",
                  callback: (event, button) => button.form.elements.bName.value.trim()
                },
                rejectClose: false
              });
              if (newName) {
                const updated = foundry.utils.deepClone(await CodexDB.getBoards());
                const targetB = updated.find((b) => b.id === boardId);
                if (targetB) targetB.name = newName;
                await CodexDB.saveBoards(updated);
                this.render();
              }
            } else if (act === "assignPlayer") {
              const players = game.users.filter((u) => !u.isGM);
              if (!players.length) {
                return ui.notifications.warn("No non-GM player accounts exist in this world.");
              }
              const opts = players
                .map((u) => `<option value="${u.id}" ${board.ownerUserId === u.id ? "selected" : ""}>${u.name}</option>`)
                .join("");

              const chosenUserId = await DialogV2.prompt({
                window: { title: `Assign Board: ${board.name}` },
                content: `
                  <div class="lex-form-group">
                    <label>Select Player (Only you and this player will see the board until they share it)</label>
                    <select name="targetUserId">${opts}</select>
                  </div>
                `,
                ok: {
                  label: "Assign Board",
                  callback: (event, button) => button.form.elements.targetUserId.value
                },
                rejectClose: false
              });

              if (chosenUserId) {
                await CodexDB.setBoardVisibility(boardId, "player", chosenUserId);
                const playerName = game.users.get(chosenUserId)?.name || "Player";
                ui.notifications.info(`Assigned "${board.name}" privately to ${playerName} (and GM).`);
                this.render();
              }
            } else if (act === "toggleShare") {
              const isNowShared = await CodexDB.toggleBoardShared(boardId);
              ui.notifications.info(
                isNowShared
                  ? `Shared "${board.name}" with the Party!`
                  : `"${board.name}" is now private.`
              );
              this.render();
            } else if (act === "toggleCorkboard") {
              const updated = foundry.utils.deepClone(await CodexDB.getBoards());
              const targetB = updated.find((b) => b.id === boardId);
              if (targetB) {
                targetB.isCorkboard = !targetB.isCorkboard;
                await CodexDB.saveBoards(updated);
                this.render();
              }
            } else if (act === "expandRight") {
              this.activeBoard = boardId;
              await this._resizeBoardStage(1400, 0);
            } else if (act === "expandDown") {
              this.activeBoard = boardId;
              await this._resizeBoardStage(0, 1000);
            } else if (act === "seedPrep") {
              await CodexDB.populateBoardFromTemplate(boardId, "prep");
              this.activeBoard = boardId;
              this.render();
            } else if (act === "seedCombat") {
              await CodexDB.populateBoardFromTemplate(boardId, "combat");
              this.activeBoard = boardId;
              this.render();
            } else if (act === "seedExploration") {
              await CodexDB.populateBoardFromTemplate(boardId, "exploration");
              this.activeBoard = boardId;
              this.render();
            } else if (act === "delete") {
              this.activeBoard = boardId;
              await this._onDeleteBoard();
            }
          });
        });
      });
    });
  }

  _bindPanZoomAndLasso(html) {
    const canvas = html.querySelector(".codex-pinboard-canvas");
    const stage = html.querySelector(".codex-pinboard-stage");
    const zoomBtn = html.querySelector(".codex-zoom-pill");
    if (!canvas || !stage) return;

    stage.style.transform = `scale(${this.zoomScale})`;
    stage.style.transformOrigin = "0 0";

    canvas.addEventListener("scroll", () => {
      this._scheduleSaveCameraState();
    });

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button === 1) {
        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);
        canvas.classList.add("is-panning");

        const startX = e.clientX;
        const startY = e.clientY;
        const startScrollLeft = canvas.scrollLeft;
        const startScrollTop = canvas.scrollTop;

        const onMove = (moveEvent) => {
          canvas.scrollLeft = startScrollLeft - (moveEvent.clientX - startX);
          canvas.scrollTop = startScrollTop - (moveEvent.clientY - startY);
        };

        const onUp = (upEvent) => {
          canvas.classList.remove("is-panning");
          canvas.releasePointerCapture(upEvent.pointerId);
          canvas.removeEventListener("pointermove", onMove);
          canvas.removeEventListener("pointerup", onUp);
          this._scheduleSaveCameraState();
        };

        canvas.addEventListener("pointermove", onMove);
        canvas.addEventListener("pointerup", onUp);
        return;
      }

      if (
        e.button === 0 &&
        !e.target.closest(".codex-pin-card") &&
        !e.target.closest(".codex-expand-edge") &&
        !e.target.closest(".codex-thread-label-pill") &&
        !e.target.closest(".codex-thread-hit") &&
        !e.target.closest(".codex-zone-header") &&
        !e.target.closest(".codex-zone-resize") &&
        !e.target.closest(".codex-minimap-shell")
      ) {
        if (!e.shiftKey) {
          if (this.selectedKeys.size > 0) {
            this.selectedKeys.clear();
            html.querySelectorAll(".codex-pin-card.is-lasso-selected").forEach((el) =>
              el.classList.remove("is-lasso-selected")
            );
          }
          return;
        }

        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);
        this._isInteracting = true;

        const stageRect = stage.getBoundingClientRect();
        const startX = (e.clientX - stageRect.left) / this.zoomScale;
        const startY = (e.clientY - stageRect.top) / this.zoomScale;

        const lassoEl = document.createElement("div");
        lassoEl.className = "codex-lasso-box";
        lassoEl.style.left = `${startX}px`;
        lassoEl.style.top = `${startY}px`;
        lassoEl.style.width = "0px";
        lassoEl.style.height = "0px";
        stage.appendChild(lassoEl);

        const cards = Array.from(html.querySelectorAll(".codex-pin-card")).filter(
          (el) => el.style.display !== "none"
        );

        const onLassoMove = (moveEvent) => {
          const curX = (moveEvent.clientX - stageRect.left) / this.zoomScale;
          const curY = (moveEvent.clientY - stageRect.top) / this.zoomScale;

          const minX = Math.min(startX, curX);
          const minY = Math.min(startY, curY);
          const maxX = Math.max(startX, curX);
          const maxY = Math.max(startY, curY);

          lassoEl.style.left = `${minX}px`;
          lassoEl.style.top = `${minY}px`;
          lassoEl.style.width = `${maxX - minX}px`;
          lassoEl.style.height = `${maxY - minY}px`;

          cards.forEach((c) => {
            if (c.dataset.locked === "true") return;
            const cx1 = parseInt(c.style.left, 10) || 0;
            const cy1 = parseInt(c.style.top, 10) || 0;
            const cx2 = cx1 + c.offsetWidth;
            const cy2 = cy1 + c.offsetHeight;

            const intersects = cx1 < maxX && cx2 > minX && cy1 < maxY && cy2 > minY;
            const k = c.dataset.entityKey;
            if (intersects) {
              this.selectedKeys.add(k);
              c.classList.add("is-lasso-selected");
            } else {
              this.selectedKeys.delete(k);
              c.classList.remove("is-lasso-selected");
            }
          });
        };

        const onLassoUp = (upEvent) => {
          this._isInteracting = false;
          canvas.releasePointerCapture(upEvent.pointerId);
          canvas.removeEventListener("pointermove", onLassoMove);
          canvas.removeEventListener("pointerup", onLassoUp);
          lassoEl.remove();
        };

        canvas.addEventListener("pointermove", onLassoMove);
        canvas.addEventListener("pointerup", onLassoUp);
      }
    });

    canvas.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();

        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        this.zoomScale = Math.min(1.5, Math.max(0.5, Math.round((this.zoomScale + delta) * 10) / 10));
        stage.style.transform = `scale(${this.zoomScale})`;
        if (zoomBtn) zoomBtn.textContent = `${Math.round(this.zoomScale * 100)}%`;
        CodexMinimap.refresh(this, html);
        this._scheduleSaveCameraState();
      },
      { passive: false }
    );

    stage.addEventListener("dblclick", (e) => {
      if (
        e.target.closest(".codex-pin-card") ||
        e.target.closest(".codex-expand-edge") ||
        e.target.closest(".codex-thread-label-pill") ||
        e.target.closest(".codex-zone-header") ||
        e.target.closest(".codex-zone-resize") ||
        e.target.closest(".codex-minimap-shell")
      ) {
        return;
      }
      e.preventDefault();
      const stageRect = stage.getBoundingClientRect();
      const boardX = Math.max(16, Math.round((e.clientX - stageRect.left) / this.zoomScale));
      const boardY = Math.max(16, Math.round((e.clientY - stageRect.top) / this.zoomScale));
      this._openNewCardAt("note", boardX, boardY);
    });
  }

  _onResetZoom(event, target) {
    this.zoomScale = 1.0;
    const stage = this.element.querySelector(".codex-pinboard-stage");
    if (stage) stage.style.transform = "scale(1)";
    target.textContent = "100%";
    CodexMinimap.refresh(this, this.element);
    this._scheduleSaveCameraState();
  }

  async _pinRulePreset(presetId, x = 40, y = 40) {
    const preset = GM_SCREEN_PRESETS[presetId];
    if (!preset) return;

    const targetBoard = this.activeBoard === "all" ? "combat-screen" : this.activeBoard;
    const saveKey = `${presetId}_${targetBoard}`.replace(/[\s\-]+/g, "_");
    const defaultW = preset.width || (preset.span === 2 ? 620 : 360);

    await CodexDB.saveEntity(saveKey, {
      key: saveKey,
      name: preset.name,
      type: "rule",
      board: targetBoard,
      customIcon: preset.customIcon || "fa-solid fa-scale-balanced",
      x,
      y,
      width: defaultW,
      baseWidth: defaultW,
      fontScale: 1,
      z: ++this.topZ,
      collapsed: false,
      metadata: { tags: ["GM Screen", "Rules"], origin: "", allegiance: "", pillar: "" },
      frontmatter: { pitch: preset.pitch || "", hooks: [] },
      deepLore: preset.deepLore || "",
      exportToLexicon: false
    });

    ui.notifications.info(`Pinned "${preset.name}" to board.`);
    this.render();
  }

  _bindContextMenu(html) {
    const canvas = html.querySelector(".codex-pinboard-canvas");
    const stage = html.querySelector(".codex-pinboard-stage");
    if (!canvas || !stage) return;

    canvas.addEventListener("contextmenu", async (e) => {
      if (
        e.target.closest(".lex-term") ||
        e.target.closest(".content-link") ||
        e.target.closest(".codex-clock-widget") ||
        e.target.closest(".codex-uf-cond-chip")
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      CampaignCodexApp.closeContextMenu();

      const stageRect = stage.getBoundingClientRect();
      const boardX = Math.max(16, Math.round((e.clientX - stageRect.left) / this.zoomScale));
      const boardY = Math.max(16, Math.round((e.clientY - stageRect.top) / this.zoomScale));

      const clickedCard = e.target.closest(".codex-pin-card");
      if (clickedCard) {
        await this._spawnCardContextMenu(e.clientX, e.clientY, clickedCard.dataset.entityKey, boardX, boardY);
      } else {
        this._spawnCanvasContextMenu(e.clientX, e.clientY, boardX, boardY);
      }
    });
  }

  static closeContextMenu() {
    if (this.activeContextMenu) {
      this.activeContextMenu.remove();
      this.activeContextMenu = null;
    }
  }

  _spawnCanvasContextMenu(clientX, clientY, boardX, boardY) {
    const menu = document.createElement("div");
    menu.className = "codex-context-menu";

    const ruleItemsHtml = Object.entries(GM_SCREEN_PRESETS)
      .map(
        ([id, p]) => `
        <button type="button" class="codex-ctx-item" data-ctx-action="pinRule" data-preset="${id}">
          <i class="${p.customIcon || "fa-solid fa-table"}"></i>
          <span>${p.name}</span>
        </button>`
      )
      .join("");

    const savedTemplates = Object.values(
      game.settings.get("terminal-lexicon", "cardTemplates") || {}
    ).sort((a, b) => (a.templateName || "").localeCompare(b.templateName || ""));

    const templatesSubmenuHtml = savedTemplates.length
      ? `
      <details class="codex-ctx-submenu" open>
        <summary class="codex-ctx-item">
          <i class="fa-solid fa-stamp" style="color: #a370f7;"></i>
          <span>Spawn from Template (${savedTemplates.length})...</span>
        </summary>
        <div class="codex-ctx-sublist">
          ${savedTemplates
            .map(
              (tpl) => `
              <div class="codex-ctx-tpl-row">
                <button type="button" class="codex-ctx-item" style="flex: 1;" data-ctx-action="spawnTemplate" data-tpl-id="${tpl.id}">
                  <i class="${tpl.customIcon || "fa-solid fa-note-sticky"}" style="color: ${tpl.customColor || "#a370f7"};"></i>
                  <span>${tpl.templateName}</span>
                </button>
                ${
                  game.user.isGM
                    ? `<button type="button" class="codex-ctx-tpl-del" data-del-tpl="${tpl.id}" title="Delete Template"><i class="fa-solid fa-trash-can"></i></button>`
                    : ""
                }
              </div>`
            )
            .join("")}
        </div>
      </details>`
      : "";

    const zoneButtonHtml =
      this.activeBoard !== "all"
        ? `
      <button type="button" class="codex-ctx-item" data-ctx-action="newZone">
        <i class="fa-solid fa-vector-square" style="color: #00d2ff;"></i>
        <span>New Section Zone Here</span>
      </button>`
        : "";

    const gmItemsHtml = game.user.isGM
      ? `
      <button type="button" class="codex-ctx-item" data-ctx-action="hiddenClue">
        <i class="fa-solid fa-eye-slash" style="color: #ff7b00;"></i>
        <span>New Hidden Clue (GM Only until Revealed)</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="checkTool">
        <i class="fa-solid fa-dice-d20" style="color: #00d2ff;"></i>
        <span>Pin Quick Check</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="partyRadar">
        <i class="fa-solid fa-users" style="color: #00d2ff;"></i>
        <span>Pin Party Tracker</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="calendarTool">
        <i class="fa-solid fa-calendar-days" style="color: #e3b341;"></i>
        <span>Pin Campaign Calendar</span>
      </button>`
      : "";

    const gmForgeBlock = game.user.isGM
      ? `
      <div class="codex-ctx-divider"></div>
      <div class="codex-ctx-group-title">CREATE & PIN FOUNDRY DOCUMENT</div>
      <button type="button" class="codex-ctx-item" data-ctx-action="forge" data-doc="Actor">
        <i class="fa-solid fa-skull" style="color: #a370f7;"></i>
        <span>Create Actor (NPC / Hazard)</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="forge" data-doc="Effect">
        <i class="fa-solid fa-wand-magic-sparkles" style="color: #00d2ff;"></i>
        <span>Create Effect / Condition</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="forge" data-doc="Item">
        <i class="fa-solid fa-shield-halved" style="color: #2ecc71;"></i>
        <span>Create Item (Action / Feat / Spell / Gear)</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="forge" data-doc="Macro">
        <i class="fa-solid fa-bolt" style="color: #e3b341;"></i>
        <span>Create / Pin Executable Macro</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="forge" data-doc="JournalEntry">
        <i class="fa-solid fa-book-open" style="color: #d4af37;"></i>
        <span>Create Journal Entry</span>
      </button>
      `
      : "";

    menu.innerHTML = `
      <div class="codex-ctx-group-title">ADD CARD HERE</div>
      <button type="button" class="codex-ctx-item" data-ctx-action="card" data-type="note">
        <i class="fa-solid fa-note-sticky" style="color: #e3b341;"></i>
        <span>New Note / Post-It</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="card" data-type="handout">
        <i class="fa-solid fa-image" style="color: #ff7b00;"></i>
        <span>New Image / Handout</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="card" data-type="faction">
        <i class="fa-solid fa-address-book" style="color: #00d2ff;"></i>
        <span>New Lore Card (NPC / Faction / Location)</span>
      </button>
      ${zoneButtonHtml}
      ${gmItemsHtml}
      ${templatesSubmenuHtml}

      <div class="codex-ctx-divider"></div>
      <div class="codex-ctx-group-title">BOARD SIZE</div>
      <button type="button" class="codex-ctx-item" data-ctx-action="expandRight">
        <i class="fa-solid fa-arrows-left-right" style="color: var(--lex-accent);"></i>
        <span>Expand Board Right (+1400px)</span>
      </button>
      <button type="button" class="codex-ctx-item" data-ctx-action="expandDown">
        <i class="fa-solid fa-arrows-up-down" style="color: var(--lex-accent);"></i>
        <span>Expand Board Down (+1000px)</span>
      </button>

      ${gmForgeBlock}

      <div class="codex-ctx-divider"></div>
      <details class="codex-ctx-submenu">
        <summary class="codex-ctx-item">
          <i class="fa-solid fa-scale-balanced" style="color: #2ecc71;"></i>
          <span>Pin Rule Table Here...</span>
        </summary>
        <div class="codex-ctx-sublist">
          ${ruleItemsHtml}
        </div>
      </details>
    `;

    this._mountAndPositionMenu(menu, clientX, clientY);

    menu.querySelectorAll("[data-ctx-action]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const action = btn.dataset.ctxAction;
        CampaignCodexApp.closeContextMenu();

        if (action === "card") {
          this._openNewCardAt(btn.dataset.type, boardX, boardY, false);
        } else if (action === "hiddenClue") {
          this._openNewCardAt("note", boardX, boardY, true);
        } else if (action === "checkTool") {
          await this._onPinCheckCard();
        } else if (action === "partyRadar") {
          await this._onPinPartyCard();
        } else if (action === "calendarTool") {
          await this._onPinCalendarCard();
        } else if (action === "expandRight") {
          await this._resizeBoardStage(1400, 0);
        } else if (action === "expandDown") {
          await this._resizeBoardStage(0, 1000);
        } else if (action === "forge") {
          await this._forgeAndPinDocument(btn.dataset.doc, boardX, boardY);
        } else if (action === "newZone") {
          await this._openZoneDialog(null, boardX, boardY);
        } else if (action === "spawnTemplate") {
          await this._spawnFromTemplate(btn.dataset.tplId, boardX, boardY);
        } else if (action === "pinRule") {
          await this._pinRulePreset(btn.dataset.preset, boardX, boardY);
        }
      });
    });

    menu.querySelectorAll("[data-del-tpl]").forEach((delBtn) => {
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const tplId = delBtn.dataset.delTpl;
        await this._deleteCardTemplate(tplId);
        delBtn.closest(".codex-ctx-tpl-row")?.remove();
      });
    });
  }

  async _spawnCardContextMenu(clientX, clientY, key, boardX, boardY) {
    const all = await CodexDB.getAllEntities();
    const entity = all[key];
    if (!entity) return;

    const menu = document.createElement("div");
    menu.className = "codex-context-menu";

    const hasImage = Boolean(entity.imageUrl);
    const isHidden = Boolean(entity.hideImage);
    const tintBody = Boolean(entity.tintBody);
    const cardIsHidden = Boolean(entity.hidden);
    const isLocked = Boolean(entity.locked);

    const accentSwatchesHtml = CampaignCodexApp.SWATCH_PALETTE.map((s) => {
      const isReset = !s.color;
      const bg = isReset ? "transparent" : s.color;
      const icon = isReset ? '<i class="fa-solid fa-rotate-left" style="font-size: 0.7em;"></i>' : "";
      return `<button type="button" class="codex-swatch-dot ${isReset ? "is-reset" : ""}" data-swatch-target="customColor" data-swatch-color="${s.color}" style="background: ${bg};" title="Border: ${s.label}">${icon}</button>`;
    }).join("");

    const bannerSwatchesHtml = CampaignCodexApp.SWATCH_PALETTE.map((s) => {
      const isReset = !s.color;
      const bg = isReset ? "transparent" : s.color;
      const icon = isReset ? '<i class="fa-solid fa-ban" style="font-size: 0.7em;"></i>' : "";
      return `<button type="button" class="codex-swatch-dot ${isReset ? "is-reset" : ""}" data-swatch-target="bannerColor" data-swatch-color="${s.color}" style="background: ${bg};" title="Banner Fill: ${s.label}">${icon}</button>`;
    }).join("");

    const imageToggleHtml = hasImage
      ? `
        <button type="button" class="codex-ctx-item" data-card-action="toggleImage">
          <i class="fa-solid ${isHidden ? "fa-eye" : "fa-eye-slash"}"></i>
          <span>${isHidden ? "Show Picture" : "Hide Picture"}</span>
        </button>
      `
      : "";

    const gmPrivacyControls = game.user.isGM
      ? `
        <button type="button" class="codex-ctx-item" data-card-action="toggleCardHidden">
          <i class="fa-solid ${cardIsHidden ? "fa-eye" : "fa-eye-slash"}" style="color: ${cardIsHidden ? "#2ecc71" : "#ff7b00"};"></i>
          <span>${cardIsHidden ? "Reveal Clue to Board Owner / Party" : "Hide Card (GM Only)"}</span>
        </button>
        <button type="button" class="codex-ctx-item" data-card-action="sendToBoard">
          <i class="fa-solid fa-share-from-square" style="color: #2ecc71;"></i>
          <span>Send Copy to Another Board...</span>
        </button>
      `
      : "";

    menu.innerHTML = `
      <div class="codex-ctx-group-title" style="display: flex; justify-content: space-between; align-items: center;">
        <span>BORDER & ICON COLOR</span>
        <input type="color" class="codex-mini-color-input" data-color-prop="customColor" value="${entity.customColor || "#00d2ff"}" title="Pick Custom Hex Border Color" />
      </div>
      <div class="codex-swatch-row">
        ${accentSwatchesHtml}
      </div>

      <div class="codex-ctx-group-title" style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
        <span>HEADER BANNER FILL</span>
        <input type="color" class="codex-mini-color-input" data-color-prop="bannerColor" value="${entity.bannerColor || "#ff3344"}" title="Pick Custom Hex Banner Fill Color" />
      </div>
      <div class="codex-swatch-row">
        ${bannerSwatchesHtml}
      </div>

      <button type="button" class="codex-ctx-item" data-card-action="toggleTint">
        <i class="fa-solid fa-fill-drip" style="color: ${entity.bannerColor || entity.customColor || "var(--lex-accent)"};"></i>
        <span>${tintBody ? "Remove Card Body Color Tint" : "Tint Card Body to Match Banner"}</span>
      </button>

      <div class="codex-ctx-divider"></div>
      <div class="codex-ctx-group-title">CARD ACTIONS</div>
      <button type="button" class="codex-ctx-item" data-card-action="edit">
        <i class="fa-solid fa-pen"></i>
        <span>Edit Card</span>
      </button>
      <button type="button" class="codex-ctx-item" data-card-action="connectThread">
        <i class="fa-solid fa-diagram-project" style="color: #e03c3c;"></i>
        <span>Connect / Unlink Thread to Card...</span>
      </button>
      ${gmPrivacyControls}
      <button type="button" class="codex-ctx-item" data-card-action="broadcast">
        <i class="fa-solid fa-comment-dots" style="color: #00d2ff;"></i>
        <span>Post Card to Chat</span>
      </button>
      ${imageToggleHtml}
      <button type="button" class="codex-ctx-item" data-card-action="resetScale">
        <i class="fa-solid fa-text-height"></i>
        <span>Reset Font & Size Scale</span>
      </button>
      <button type="button" class="codex-ctx-item" data-card-action="duplicate">
        <i class="fa-solid fa-clone"></i>
        <span>Duplicate Card Here</span>
      </button>
      ${
        game.user.isGM
          ? `
      <button type="button" class="codex-ctx-item" data-card-action="saveTemplate">
        <i class="fa-solid fa-stamp" style="color: #a370f7;"></i>
        <span>Save as Reusable Template...</span>
      </button>`
          : ""
      }
      <button type="button" class="codex-ctx-item" data-card-action="toggleLock">
        <i class="fa-solid ${isLocked ? "fa-lock-open" : "fa-lock"}" style="color: ${isLocked ? "#2ecc71" : "#e3b341"};"></i>
        <span>${isLocked ? "Unlock Card Position" : "Lock Card Position"}</span>
      </button>
      <button type="button" class="codex-ctx-item" data-card-action="collapse">
        <i class="fa-solid fa-compress"></i>
        <span>Minimize / Expand</span>
      </button>
      <button type="button" class="codex-ctx-item" data-card-action="back">
        <i class="fa-solid fa-layer-group"></i>
        <span>Send to Back</span>
      </button>
      <div class="codex-ctx-divider"></div>
      <button type="button" class="codex-ctx-item codex-ctx-danger" data-card-action="delete">
        <i class="fa-solid fa-trash-can"></i>
        <span>Remove Card</span>
      </button>
    `;

    this._mountAndPositionMenu(menu, clientX, clientY);

    menu.querySelectorAll("[data-swatch-target]").forEach((dot) => {
      dot.addEventListener("click", async (e) => {
        e.stopPropagation();
        const prop = dot.dataset.swatchTarget;
        const chosenColor = dot.dataset.swatchColor || "";
        CampaignCodexApp.closeContextMenu();
        await CodexDB.updateEntityQuickProps(key, { [prop]: chosenColor });
        this.render();
      });
    });

    menu.querySelectorAll(".codex-mini-color-input").forEach((input) => {
      input.addEventListener("change", async (e) => {
        e.stopPropagation();
        const prop = input.dataset.colorProp;
        const chosenColor = e.target.value;
        CampaignCodexApp.closeContextMenu();
        await CodexDB.updateEntityQuickProps(key, { [prop]: chosenColor });
        this.render();
      });
    });

    menu.querySelectorAll("[data-card-action]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const action = btn.dataset.cardAction;
        CampaignCodexApp.closeContextMenu();

        const freshAll = await CodexDB.getAllEntities();
        const freshEntity = freshAll[key];
        if (!freshEntity) return;

        if (action === "edit") {
          new CodexEditorApp(freshEntity).render({ force: true });
        } else if (action === "toggleCardHidden") {
          const nowHidden = await CodexDB.toggleCardHidden(key);
          ui.notifications.info(
            nowHidden ? `"${freshEntity.name}" is now hidden (GM only).` : `Revealed "${freshEntity.name}" on the board!`
          );
          this.render();
        } else if (action === "sendToBoard") {
          const allBoards = await CodexDB.getBoards();
          const optionsHtml = allBoards
            .filter((b) => b.id !== freshEntity.board)
            .map((b) => {
              const badge =
                b.visibility === "party"
                  ? " [Party]"
                  : b.visibility === "player"
                  ? ` [${b.ownerName || "Player"}]`
                  : " [GM]";
              return `<option value="${b.id}">${b.name}${badge}</option>`;
            })
            .join("");

          const dest = await DialogV2.prompt({
            window: { title: `Send Copy of "${freshEntity.name}"` },
            content: `
              <div class="lex-form-group">
                <label>Destination Board</label>
                <select name="destBoard">${optionsHtml}</select>
              </div>
              <div class="lex-form-group-checkbox" style="margin-top: 8px; display: flex; align-items: center; gap: 6px;">
                <input type="checkbox" name="sendHidden" id="sendCopyHidden" />
                <label for="sendCopyHidden" style="margin: 0; cursor: pointer;">Send as Hidden Clue (GM Only until Revealed)</label>
              </div>
            `,
            ok: {
              label: "Send Copy",
              callback: (ev, button) => ({
                boardId: button.form.elements.destBoard.value,
                hidden: Boolean(button.form.elements.sendHidden.checked)
              })
            },
            rejectClose: false
          });

          if (dest && dest.boardId) {
            const copyKey = `${key}_${dest.boardId}_${Date.now().toString().slice(-3)}`.replace(/[\s\-]+/g, "_");
            await CodexDB.saveEntity(copyKey, {
              ...foundry.utils.deepClone(freshEntity),
              key: copyKey,
              board: dest.boardId,
              hidden: dest.hidden,
              x: 60,
              y: 60,
              z: ++this.topZ
            });
            ui.notifications.info(
              `Sent "${freshEntity.name}" to board${dest.hidden ? " (as Hidden Clue)" : ""}!`
            );
            this.render();
          }
        } else if (action === "toggleTint") {
          await CodexDB.updateEntityQuickProps(key, { tintBody: !freshEntity.tintBody });
          this.render();
        } else if (action === "connectThread") {
          this.linkingFromKey = key;
          this.element.querySelector(".codex-pinboard-canvas")?.classList.add("is-linking-thread");
          ui.notifications.info(`Click any second card on the board to tie or remove a thread with "${freshEntity.name}".`);
        } else if (action === "broadcast") {
          const fakeTarget = this.element.querySelector(`.codex-pin-card[data-entity-key="${key}"]`);
          if (fakeTarget) await this._onBroadcastCard(e, fakeTarget);
        } else if (action === "toggleImage") {
          await CodexDB.updateEntityQuickProps(key, {
            hideImage: !freshEntity.hideImage,
            height: null
          });
          this.render();
        } else if (action === "resetScale") {
          const baseW = freshEntity.baseWidth || (freshEntity.span === 2 ? 620 : 350);
          await CodexDB.updateEntityQuickProps(key, {
            width: baseW,
            height: null,
            fontScale: 1
          });
          this.render();
        } else if (action === "duplicate") {
          const copyName = `${freshEntity.name} (Copy)`;
          const copyKey = `${key}_copy_${Date.now().toString().slice(-3)}`;
          await CodexDB.saveEntity(copyKey, {
            ...foundry.utils.deepClone(freshEntity),
            key: copyKey,
            name: copyName,
            x: boardX + 20,
            y: boardY + 20,
            z: ++this.topZ
          });
          this.render();
        } else if (action === "saveTemplate") {
          await this._saveCardAsTemplate(freshEntity);
        } else if (action === "collapse") {
          await CodexDB.updateEntityQuickProps(key, { collapsed: !freshEntity.collapsed });
          this.render();
        } else if (action === "toggleLock") {
          const nextLocked = !freshEntity.locked;
          if (nextLocked) this.selectedKeys.delete(key);
          await CodexDB.updateEntityQuickProps(key, { locked: nextLocked });
          this.render();
        } else if (action === "back") {
          await CodexDB.updateEntityQuickProps(key, { z: 1 });
          this.render();
        } else if (action === "delete") {
          this._pushUndo({
            type: "delete",
            board: freshEntity.board,
            label: `Delete "${freshEntity.name}"`,
            entity: foundry.utils.deepClone(freshEntity)
          });
          await CodexDB.deleteEntity(key);
          this.render();
        }
      });
    });
  }

  _mountAndPositionMenu(menu, clientX, clientY) {
    document.body.appendChild(menu);
    CampaignCodexApp.activeContextMenu = menu;

    const rect = menu.getBoundingClientRect();
    let left = clientX;
    let top = clientY;

    if (left + rect.width > window.innerWidth - 12) {
      left = window.innerWidth - rect.width - 12;
    }
    if (top + rect.height > window.innerHeight - 12) {
      top = Math.max(12, window.innerHeight - rect.height - 12);
    }

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;

    const dismiss = (ev) => {
      if (!menu.contains(ev.target)) {
        CampaignCodexApp.closeContextMenu();
        window.removeEventListener("pointerdown", dismiss, true);
        window.removeEventListener("keydown", onKey, true);
      }
    };
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        CampaignCodexApp.closeContextMenu();
        window.removeEventListener("pointerdown", dismiss, true);
        window.removeEventListener("keydown", onKey, true);
      }
    };

    setTimeout(() => {
      window.addEventListener("pointerdown", dismiss, true);
      window.addEventListener("keydown", onKey, true);
    }, 10);
  }

  _openNewCardAt(cardType, x, y, startHidden = false) {
    const defaultBoard =
      this.activeBoard === "all" ? (game.user.isGM ? "session-prep" : "party-board") : this.activeBoard;
    const defaultTitles = {
      note: startHidden ? "Hidden Clue" : "New Note",
      handout: "New Image / Handout",
      faction: "New Lore Card"
    };

    new CodexEditorApp({
      name: defaultTitles[cardType] || "New Card",
      type: cardType,
      board: defaultBoard,
      hidden: Boolean(startHidden && game.user.isGM),
      x,
      y,
      width: 350,
      baseWidth: 350,
      fontScale: 1,
      height: null,
      z: ++this.topZ,
      collapsed: false,
      imageUrl: "",
      hideImage: false,
      customIcon: startHidden ? "fa-solid fa-magnifying-glass" : "",
      customColor: startHidden ? "#ff7b00" : "",
      bannerColor: "",
      tintBody: false,
      links: [],
      linkMeta: {},
      metadata: { tags: startHidden ? ["Clue"] : [], origin: "", allegiance: "", pillar: "" },
      frontmatter: { pitch: "", hooks: [] },
      deepLore: "",
      exportToLexicon: false
    }).render({ force: true });
  }

  async _forgeAndPinDocument(kind, x, y) {
    const targetBoard = this.activeBoard === "all" ? "session-prep" : this.activeBoard;

    let title = "Create New Document";
    let typeOptionsHtml = "";

    if (kind === "Actor") {
      title = "Create & Pin New Actor";
      const sysTypes = game.system?.documentTypes?.Actor
        ? Object.keys(game.system.documentTypes.Actor)
        : ["npc", "hazard", "character", "loot"];
      const preferred = ["npc", "hazard", "loot", "vehicle", "character"].filter((t) => sysTypes.includes(t));
      const finalTypes = preferred.length ? preferred : sysTypes;

      typeOptionsHtml = `
        <div class="lex-form-group" style="margin-top: 8px;">
          <label>Actor Type</label>
          <select name="subType">
            ${finalTypes.map((t) => `<option value="${t}">${t.toUpperCase()}</option>`).join("")}
          </select>
        </div>`;
    } else if (kind === "Item") {
      title = "Create & Pin New Item";
      const sysTypes = game.system?.documentTypes?.Item
        ? Object.keys(game.system.documentTypes.Item)
        : ["action", "feat", "spell", "equipment", "weapon", "effect"];
      const preferred = ["action", "feat", "spell", "equipment", "weapon", "consumable", "treasure", "effect"].filter(
        (t) => sysTypes.includes(t)
      );
      const finalTypes = preferred.length ? preferred : sysTypes;

      typeOptionsHtml = `
        <div class="lex-form-group" style="margin-top: 8px;">
          <label>Item Category</label>
          <select name="subType">
            ${finalTypes.map((t) => `<option value="${t}">${t.toUpperCase()}</option>`).join("")}
          </select>
        </div>`;
    } else if (kind === "Macro") {
      title = "Create or Pin Macro";
      const existingMacros = game.macros ? Array.from(game.macros) : [];
      typeOptionsHtml = `
        <div class="lex-form-group" style="margin-top: 8px;">
          <label>Or Select Existing World Macro (Leave blank to create new)</label>
          <select name="existingMacroId">
            <option value="">-- Create New Script Macro --</option>
            ${existingMacros.map((m) => `<option value="${m.id}">${m.name}</option>`).join("")}
          </select>
        </div>`;
    } else if (kind === "Effect") {
      title = "Create & Pin New Effect";
    } else if (kind === "JournalEntry") {
      title = "Create & Pin New Journal Entry";
    }

    const result = await DialogV2.prompt({
      window: { title },
      content: `
        <div class="lex-form-group">
          <label>Name (Optional if selecting existing Macro)</label>
          <input type="text" name="docName" placeholder="e.g. Dockyard Guard / Radiation Sickness" autofocus />
        </div>
        ${typeOptionsHtml}
      `,
      ok: {
        label: "Create & Pin",
        callback: (event, button) => ({
          name: button.form.elements.docName.value.trim(),
          subType: button.form.elements.subType?.value,
          existingMacroId: button.form.elements.existingMacroId?.value
        })
      },
      rejectClose: false
    });

    if (!result) return;

    let createdDoc = null;
    let cardType = "note";
    let customIcon = "fa-solid fa-file-lines";

    if (kind === "Macro") {
      if (result.existingMacroId) {
        createdDoc = game.macros.get(result.existingMacroId);
      } else if (result.name) {
        createdDoc = await Macro.create({
          name: result.name,
          type: "script",
          command: `// Write macro script for ${result.name} here\nui.notifications.info("${result.name} triggered!");`
        });
      }
      cardType = "note";
      customIcon = "fa-solid fa-bolt";
    } else {
      if (!result.name) return;
      if (kind === "Actor") {
        createdDoc = await Actor.create({
          name: result.name,
          type: result.subType || "npc"
        });
        cardType = "npc";
        customIcon = "fa-solid fa-skull";
      } else if (kind === "Effect") {
        const sysItemTypes = game.system?.documentTypes?.Item
          ? Object.keys(game.system.documentTypes.Item)
          : ["effect"];
        const effectType = sysItemTypes.includes("effect") ? "effect" : sysItemTypes[0];
        createdDoc = await Item.create({
          name: result.name,
          type: effectType
        });
        cardType = "note";
        customIcon = "fa-solid fa-wand-magic-sparkles";
      } else if (kind === "Item") {
        createdDoc = await Item.create({
          name: result.name,
          type: result.subType || "equipment"
        });
        cardType = "note";
        customIcon = "fa-solid fa-shield-halved";
      } else if (kind === "JournalEntry") {
        createdDoc = await JournalEntry.create({
          name: result.name
        });
        cardType = "note";
        customIcon = "fa-solid fa-book-open";
      }
    }

    if (!createdDoc) return;

    const saveKey = `${createdDoc.name}_${Date.now().toString().slice(-4)}`
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");

    const badge = createdDoc.type ? ` (${createdDoc.type.toUpperCase()})` : ` (${kind.toUpperCase()})`;
    const uuidLink = `@UUID[${createdDoc.uuid}]{${createdDoc.name}}${badge}`;
    const isPlaceholder = this._isDefaultPlaceholderImg(createdDoc.img);

    await CodexDB.saveEntity(saveKey, {
      key: saveKey,
      name: createdDoc.name,
      type: cardType,
      board: targetBoard,
      customIcon,
      customColor: kind === "Macro" ? "#e3b341" : "",
      bannerColor: "",
      sourceUuid: createdDoc.uuid,
      sourceType: kind === "Effect" ? "Item" : kind,
      x,
      y,
      width: 350,
      baseWidth: 350,
      fontScale: 1,
      height: null,
      z: ++this.topZ,
      collapsed: false,
      imageUrl: isPlaceholder ? "" : createdDoc.img,
      hideImage: isPlaceholder,
      metadata: {
        tags: [kind, ...(createdDoc.type ? [createdDoc.type] : [])],
        origin: "",
        allegiance: "",
        pillar: ""
      },
      frontmatter: {
        pitch: `<p>${uuidLink}</p>`,
        hooks: []
      },
      deepLore: "",
      exportToLexicon: false
    });

    this.render();
    if (kind !== "Macro" || !result.existingMacroId) {
      createdDoc.sheet?.render(true);
    }
  }

  _bindFreeformCanvas(html) {
    const stage = html.querySelector(".codex-pinboard-stage");
    if (!stage) return;

    html.querySelectorAll(".codex-pin-card").forEach((card) => {
      const key = card.dataset.entityKey;
      const header = card.querySelector(".codex-pin-header");
      const resizeHandle = card.querySelector(".codex-resize-handle");
      const tokenHandle = card.querySelector(".codex-canvas-drag-handle");

      card.addEventListener("pointerdown", async (e) => {
        if (this.linkingFromKey) {
          e.preventDefault();
          e.stopPropagation();
          const sourceKey = this.linkingFromKey;
          this.linkingFromKey = null;
          html.querySelector(".codex-pinboard-canvas")?.classList.remove("is-linking-thread");

          if (sourceKey !== key) {
            const all = await CodexDB.getAllEntities();
            const sourceEnt = all[sourceKey];
            const targetEnt = all[key];
            if (sourceEnt) {
              const currentLinks = new Set(Array.isArray(sourceEnt.links) ? sourceEnt.links : []);
              const targetLinks = new Set(Array.isArray(targetEnt?.links) ? targetEnt.links : []);

              if (currentLinks.has(key) || targetLinks.has(sourceKey)) {
                currentLinks.delete(key);
                targetLinks.delete(sourceKey);
                await CodexDB.batchUpdateQuickProps({
                  [sourceKey]: { links: [...currentLinks] },
                  ...(targetEnt ? { [key]: { links: [...targetLinks] } } : {})
                });
                ui.notifications.info(`Unlinked thread between "${sourceEnt.name}" and "${targetEnt?.name}".`);
              } else {
                currentLinks.add(key);
                await CodexDB.updateEntityQuickProps(sourceKey, { links: [...currentLinks] });
                ui.notifications.info(`Connected thread between "${sourceEnt.name}" and "${targetEnt?.name}". (Click the line to add a label or color!)`);
              }
              this.render();
            }
          }
          return;
        }
        card.style.zIndex = String(++this.topZ);
      });

      if (tokenHandle) {
        tokenHandle.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
        });
        tokenHandle.addEventListener("dragstart", (e) => {
          const uuid = tokenHandle.dataset.uuid;
          const docType = tokenHandle.dataset.docType;
          if (!uuid || !docType) return;
          e.dataTransfer.setData(
            "text/plain",
            JSON.stringify({
              type: docType,
              uuid
            })
          );
        });
      }

      header?.addEventListener("dblclick", async (e) => {
        if (e.target.closest("button") || e.target.closest(".codex-canvas-drag-handle")) return;
        e.preventDefault();
        e.stopPropagation();
        const allEntities = await CodexDB.getAllEntities();
        const entity = allEntities[key];
        if (!entity) return;
        await CodexDB.updateEntityQuickProps(key, { collapsed: !entity.collapsed });
        this.render();
      });

      header?.addEventListener("pointerdown", (e) => {
        if (
          this.linkingFromKey ||
          e.button !== 0 ||
          e.target.closest("button") ||
          e.target.closest(".codex-canvas-drag-handle")
        ) {
          return;
        }
        if (card.dataset.locked === "true") return;
        e.preventDefault();

        if (e.shiftKey && !this.selectedKeys.has(key)) {
          this.selectedKeys.add(key);
          card.classList.add("is-lasso-selected");
        } else if (!e.shiftKey && !this.selectedKeys.has(key)) {
          this.selectedKeys.clear();
          html.querySelectorAll(".codex-pin-card.is-lasso-selected").forEach((el) =>
            el.classList.remove("is-lasso-selected")
          );
        }

        header.setPointerCapture(e.pointerId);
        this._isInteracting = true;

        const startX = e.clientX;
        const startY = e.clientY;
        let moved = false;

        const activeGroupKeys =
          this.selectedKeys.has(key) && this.selectedKeys.size > 1 ? [...this.selectedKeys] : [key];

        const groupState = activeGroupKeys
          .map((k) => {
            const el = html.querySelector(`.codex-pin-card[data-entity-key="${k}"]`);
            if (!el || el.dataset.locked === "true") return null;
            return {
              key: k,
              el,
              origLeft: parseInt(el.style.left, 10) || 0,
              origTop: parseInt(el.style.top, 10) || 0,
              origZ: parseInt(el.style.zIndex, 10) || this.topZ
            };
          })
          .filter(Boolean);

        if (!groupState.length) {
          this._isInteracting = false;
          header.releasePointerCapture(e.pointerId);
          return;
        }

        const cardTitle = card.querySelector(".pillar-name")?.textContent?.trim() || key;
        const cardDragUuid = tokenHandle?.dataset.uuid || "";
        const cardDragType = tokenHandle?.dataset.docType || "";
        let hoveredUnitFrame = null;

        const onMove = (moveEvent) => {
          const dx = (moveEvent.clientX - startX) / this.zoomScale;
          const dy = (moveEvent.clientY - startY) / this.zoomScale;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;

          for (const item of groupState) {
            const newLeft = Math.max(8, Math.round(item.origLeft + dx));
            const newTop = Math.max(8, Math.round(item.origTop + dy));
            item.el.style.left = `${newLeft}px`;
            item.el.style.top = `${newTop}px`;
          }
          this._drawThreads(html);

          if (activeGroupKeys.length === 1 && cardDragType === "Item" && cardDragUuid) {
            card.style.pointerEvents = "none";
            const underEl = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
            card.style.pointerEvents = "";
            const uf = underEl?.closest(".codex-unit-frame");
            if (hoveredUnitFrame && hoveredUnitFrame !== uf) {
              hoveredUnitFrame.classList.remove("is-drop-target");
            }
            if (uf) uf.classList.add("is-drop-target");
            hoveredUnitFrame = uf;
          }
        };

        const onUp = async (upEvent) => {
          this._isInteracting = false;
          header.releasePointerCapture(upEvent.pointerId);
          header.removeEventListener("pointermove", onMove);
          header.removeEventListener("pointerup", onUp);

          if (hoveredUnitFrame) {
            hoveredUnitFrame.classList.remove("is-drop-target");
            const actorUuid = hoveredUnitFrame.dataset.actorUuid;
            for (const item of groupState) {
              item.el.style.left = `${item.origLeft}px`;
              item.el.style.top = `${item.origTop}px`;
            }
            this._drawThreads(html);
            await this._applyUuidToActor(actorUuid, cardDragUuid);
            return;
          }

          if (moved) {
            const before = {};
            const after = {};
            for (const item of groupState) {
              before[item.key] = { x: item.origLeft, y: item.origTop, z: item.origZ };
              after[item.key] = {
                x: parseInt(item.el.style.left, 10) || 0,
                y: parseInt(item.el.style.top, 10) || 0,
                z: ++this.topZ
              };
            }
            this._pushUndo({
              type: "layout",
              board: this.activeBoard,
              label: groupState.length > 1 ? `Move ${groupState.length} Cards` : `Move "${cardTitle}"`,
              before,
              after
            });
            await CodexDB.batchUpdateQuickProps(after);
          }
        };

        header.addEventListener("pointermove", onMove);
        header.addEventListener("pointerup", onUp);
      });

      resizeHandle?.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || card.dataset.locked === "true") return;
        e.preventDefault();
        e.stopPropagation();
        resizeHandle.setPointerCapture(e.pointerId);
        this._isInteracting = true;

        const startX = e.clientX;
        const startY = e.clientY;
        const origW = card.offsetWidth;
        const origH = card.offsetHeight;
        const origStyleH = card.style.height ? parseInt(card.style.height, 10) : null;
        const baseW = Number(card.dataset.baseWidth) || 350;
        const origScale = parseFloat(card.style.getPropertyValue("--card-scale")) || 1;
        const origZ = parseInt(card.style.zIndex, 10) || this.topZ;
        const baseH = Math.max(140, Math.round(origH / origScale));
        const cardTitle = card.querySelector(".pillar-name")?.textContent?.trim() || key;

        let latestScale = origScale;
        let resized = false;

        const onMove = (moveEvent) => {
          const dx = (moveEvent.clientX - startX) / this.zoomScale;
          const dy = (moveEvent.clientY - startY) / this.zoomScale;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) resized = true;

          const newW = Math.max(240, Math.round(origW + dx));
          const newH = Math.max(110, Math.round(origH + dy));

          const ratioW = newW / baseW;
          const ratioH = newH / baseH;
          const rawScale = Math.sqrt(ratioW * Math.max(0.85, ratioH));
          latestScale = Math.max(0.8, Math.min(2.4, Number(rawScale.toFixed(2))));

          card.style.width = `${newW}px`;
          card.style.height = `${newH}px`;
          card.style.setProperty("--card-scale", String(latestScale));
          this._drawThreads(html);
        };

        const onUp = async (upEvent) => {
          this._isInteracting = false;
          resizeHandle.releasePointerCapture(upEvent.pointerId);
          resizeHandle.removeEventListener("pointermove", onMove);
          resizeHandle.removeEventListener("pointerup", onUp);

          if (!resized) return;

          const finalW = parseInt(card.style.width, 10) || origW;
          const finalH = parseInt(card.style.height, 10) || null;
          const finalZ = parseInt(card.style.zIndex, 10) || this.topZ;

          const before = {
            [key]: { width: origW, height: origStyleH, fontScale: origScale, z: origZ }
          };
          const after = {
            [key]: { width: finalW, height: finalH, fontScale: latestScale, z: finalZ }
          };

          this._pushUndo({
            type: "layout",
            board: this.activeBoard,
            label: `Resize "${cardTitle}"`,
            before,
            after
          });
          await CodexDB.batchUpdateQuickProps(after);
        };

        resizeHandle.addEventListener("pointermove", onMove);
        resizeHandle.addEventListener("pointerup", onUp);
      });
    });
  }

  _bindDragAndDrop(html) {
    const canvas = html.querySelector(".codex-pinboard-canvas");
    const stage = html.querySelector(".codex-pinboard-stage");
    if (!canvas || !stage) return;

    canvas.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    });

    canvas.addEventListener("drop", async (e) => {
      if (e.target.closest(".codex-unit-frame")) return;
      e.preventDefault();
      const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
      const data = TextEditorImpl.getDragEventData(e);
      if (!data) return;

      const stageRect = stage.getBoundingClientRect();
      const dropX = Math.max(16, Math.round((e.clientX - stageRect.left) / this.zoomScale - 140));
      const dropY = Math.max(16, Math.round((e.clientY - stageRect.top) / this.zoomScale - 20));
      const targetBoard =
        this.activeBoard === "all" ? (game.user.isGM ? "session-prep" : "party-board") : this.activeBoard;

      if (data.type === "CodexTagDrop" && data.key) {
        if (data.navSource === "codex") {
          const all = await CodexDB.getAllEntities();
          const sourceCard = all[data.key];
          if (!sourceCard) return;

          if (sourceCard.board === targetBoard) {
            await CodexDB.updateEntityQuickProps(data.key, {
              x: dropX,
              y: dropY,
              collapsed: false,
              z: ++this.topZ
            });
            ui.notifications.info(`Moved "${sourceCard.name}" to cursor.`);
          } else {
            const cloneKey = `${data.key}_${targetBoard}`.replace(/[\s\-]+/g, "_");
            await CodexDB.saveEntity(cloneKey, {
              ...foundry.utils.deepClone(sourceCard),
              key: cloneKey,
              board: targetBoard,
              hidden: false,
              x: dropX,
              y: dropY,
              collapsed: false,
              z: ++this.topZ
            });
            ui.notifications.info(`Pinned "${sourceCard.name}" onto this board!`);
          }
          this.render();
          return;
        }

        if (data.navSource === "lexicon") {
          const allTerms = await GlossaryDB.getAllTerms();
          const term = allTerms[data.key] || window.TerminalLexicon.lookup(data.key);
          if (!term) return;

          const pinKey = `lex_${data.key}_${targetBoard}`.replace(/[\s\-]+/g, "_");
          await CodexDB.saveEntity(pinKey, {
            key: pinKey,
            name: term.name,
            type: term.category === "person" ? "npc" : term.category === "location" ? "location" : "faction",
            board: targetBoard,
            customIcon: term.customIcon || "",
            x: dropX,
            y: dropY,
            width: 360,
            baseWidth: 360,
            fontScale: 1,
            z: ++this.topZ,
            collapsed: false,
            metadata: {
              tags: Array.isArray(term.tags) ? term.tags : [],
              origin: "",
              allegiance: "",
              pillar: ""
            },
            frontmatter: {
              pitch: term.blurb || `<p>@g[${data.key}]{${term.name}}</p>`,
              hooks: []
            },
            deepLore: term.description || "",
            exportToLexicon: false
          });
          ui.notifications.info(`Pinned Lexicon entry "${term.name}" to board!`);
          this.render();
          return;
        }
      }

      if (data.type === "CodexBoardDrop" && data.boardId && data.boardId !== targetBoard) {
        const all = await CodexDB.getAllEntities();
        const sourceCards = Object.values(all).filter((c) => c.board === data.boardId);
        if (!sourceCards.length) {
          return ui.notifications.warn("That board has no cards to copy.");
        }

        const minX = Math.min(...sourceCards.map((c) => (Number.isFinite(c.x) ? c.x : 20)));
        const minY = Math.min(...sourceCards.map((c) => (Number.isFinite(c.y) ? c.y : 20)));

        for (const sc of sourceCards) {
          const cloneKey = `${sc.key}_${targetBoard}`.replace(/[\s\-]+/g, "_");
          const relX = (Number.isFinite(sc.x) ? sc.x : 20) - minX;
          const relY = (Number.isFinite(sc.y) ? sc.y : 20) - minY;
          await CodexDB.saveEntity(cloneKey, {
            ...foundry.utils.deepClone(sc),
            key: cloneKey,
            board: targetBoard,
            x: dropX + relX,
            y: dropY + relY,
            z: ++this.topZ
          });
        }
        ui.notifications.info(`Copied ${sourceCards.length} card(s) onto this board!`);
        this.render();
        return;
      }

      if (!data.uuid) return;
      const doc = await fromUuid(data.uuid);
      if (!doc) return;

      const sys = doc.system || {};
      const levelVal = sys.details?.level?.value ?? sys.level?.value ?? null;
      const docTypeLabel = doc.type ? doc.type.toUpperCase() : data.type.toUpperCase();
      const badgeSuffix = levelVal !== null ? ` (${docTypeLabel} ${levelVal})` : ` (${docTypeLabel})`;
      const uuidLink = `@UUID[${doc.uuid}]{${doc.name}}${badgeSuffix}`;

      const targetCard = e.target.closest(".codex-pin-card");
      if (targetCard) {
        const key = targetCard.dataset.entityKey;
        const all = await CodexDB.getAllEntities();
        const existing = all[key];
        if (!existing) return;

        const currentLore = existing.deepLore ? existing.deepLore.trim() : "";
        const appendedLore = currentLore
          ? `${currentLore}\n<p>${uuidLink}</p>`
          : `<p>${uuidLink}</p>`;

        await CodexDB.saveEntity(key, {
          ...existing,
          deepLore: appendedLore
        });

        ui.notifications.info(`Added "${doc.name}" to "${existing.name}".`);
        this.render();
        return;
      }

      const isActor = data.type === "Actor";
      const isItem = data.type === "Item";
      const isMacro = data.type === "Macro";
      const isAudio = data.type === "Playlist" || data.type === "PlaylistSound";
      const isTable = data.type === "RollTable";

      const saveKey = `${doc.name}_${Date.now().toString().slice(-4)}`
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_");

      const traits = Array.isArray(sys.traits?.value) ? sys.traits.value : [];
      const isPlaceholder = this._isDefaultPlaceholderImg(doc.img);

      let customIcon = "fa-solid fa-file-lines";
      if (isActor) customIcon = "fa-solid fa-skull";
      else if (isItem) customIcon = "fa-solid fa-wand-sparkles";
      else if (isMacro) customIcon = "fa-solid fa-bolt";
      else if (isAudio) customIcon = "fa-solid fa-music";
      else if (isTable) customIcon = "fa-solid fa-dice-d20";

      await CodexDB.saveEntity(saveKey, {
        key: saveKey,
        name: doc.name,
        type: isActor ? "npc" : "note",
        board: targetBoard,
        customIcon,
        customColor: isMacro ? "#e3b341" : isAudio ? "#2ecc71" : isTable ? "#00d2ff" : "",
        bannerColor: "",
        sourceUuid: doc.uuid,
        sourceType: data.type,
        x: dropX,
        y: dropY,
        width: 350,
        baseWidth: 350,
        fontScale: 1,
        height: null,
        z: ++this.topZ,
        collapsed: false,
        imageUrl: doc.img || "",
        hideImage: isPlaceholder,
        metadata: {
          tags: [data.type, ...traits.slice(0, 4)],
          origin: levelVal !== null ? `Level ${levelVal} ${doc.type || ""}`.trim() : "",
          allegiance: "",
          pillar: ""
        },
        frontmatter: {
          pitch: `<p>${uuidLink}</p>`,
          hooks: []
        },
        deepLore: "",
        exportToLexicon: false
      });

      ui.notifications.info(`Pinned "${doc.name}" to board.`);
      this.render();
    });
  }

  async _onSwitchBoard(event, target) {
    const boardId = target.dataset.boardId;
    if (!boardId) return;
    await this._saveCameraStateImmediate();
    this.selectedKeys.clear();
    this.activeTags.clear();
    this.activeBoard = boardId;
    await game.user?.setFlag("terminal-lexicon", "lastBoard", boardId);
    this.render();
  }

  /**
   * Creates a new board with full 3-tier privacy controls:
   * - GM can create GM-Private, Assigned to a Specific Player (with Red-Yarn Corkboard preset), or Party Shared.
   * - Players who have a personal journal provisioned can create either Personal Private (Me & GM) or Party Shared boards.
   */
  async _onCreateBoard(event, target) {
    const templateOptionsHtml = Object.entries(CODEX_BOARD_TEMPLATES)
      .map(([id, tpl]) => `<option value="${id}">${tpl.label}</option>`)
      .join("");

    const iconOptionsHtml = LEXICON_ICON_LIBRARY.slice(0, 18)
      .map((i) => `<option value="${i.icon}">${i.label}</option>`)
      .join("");

    let privacyBlockHtml = "";

    if (game.user.isGM) {
      const players = game.users.filter((u) => !u.isGM);
      const playerOpts = players.length
        ? players.map((u) => `<option value="${u.id}">${u.name}</option>`).join("")
        : `<option value="">(No non-GM players yet)</option>`;

      privacyBlockHtml = `
        <div class="lex-form-group" style="margin-top: 10px;">
          <label>Board Visibility & Ownership</label>
          <select name="boardVisibility" id="codex-new-board-vis">
            <option value="gm">GM Private (Only You)</option>
            <option value="player">Assigned to Specific Player (Private between You & Player)</option>
            <option value="party">Shared with Whole Party</option>
          </select>
        </div>
        <div class="lex-form-group" id="codex-new-board-owner-wrap" style="margin-top: 8px; display: none;">
          <label>Assign to Player</label>
          <select name="boardOwnerUserId">${playerOpts}</select>
        </div>
      `;
    } else {
      const hasMyJournal = Boolean(await CodexDB.getPlayerJournal(game.user.id, false));
      privacyBlockHtml = hasMyJournal
        ? `
          <div class="lex-form-group" style="margin-top: 10px;">
            <label>Board Visibility</label>
            <select name="boardVisibility">
              <option value="player">Private Case Board (Just Me & GM until I share it)</option>
              <option value="party">Shared with Whole Party</option>
            </select>
          </div>
        `
        : `<input type="hidden" name="boardVisibility" value="party" />`;
    }

    const content = `
      <div class="lex-form-group">
        <label>Board Name</label>
        <input type="text" name="boardName" placeholder="e.g. Case 01: Dockyard Conspiracy" autofocus required />
      </div>
      ${privacyBlockHtml}
      <div class="lex-form-group-checkbox" style="margin-top: 10px; display: flex; align-items: center; gap: 6px;">
        <input type="checkbox" name="isCorkboard" id="codexNewBoardCork" />
        <label for="codexNewBoardCork" style="margin: 0; cursor: pointer;">Red-Yarn Corkboard Style (Defaults connection strings to red yarn)</label>
      </div>
      <div class="lex-form-group" style="margin-top: 10px;">
        <label>Starter Template</label>
        <select name="boardTemplate">
          ${templateOptionsHtml}
        </select>
      </div>
      <div class="lex-form-group" style="margin-top: 10px;">
        <label>Tab Icon</label>
        <select name="boardIcon">
          <option value="fa-solid fa-thumbtack">Pin / Default</option>
          <option value="fa-solid fa-magnifying-glass">Case / Investigation</option>
          <option value="fa-solid fa-people-group">Party Corkboard</option>
          <option value="fa-solid fa-clipboard-list">Session Prep</option>
          <option value="fa-solid fa-skull-crossbones">Combat</option>
          <option value="fa-solid fa-compass">Exploration</option>
          ${iconOptionsHtml}
        </select>
      </div>
    `;

    const result = await DialogV2.prompt({
      window: { title: "Create New Board" },
      content,
      render: (ev, dialogEl) => {
        const root = dialogEl instanceof HTMLElement ? dialogEl : dialogEl?.element;
        const visSel = root?.querySelector("#codex-new-board-vis");
        const ownerWrap = root?.querySelector("#codex-new-board-owner-wrap");
        const corkCheck = root?.querySelector("#codexNewBoardCork");
        visSel?.addEventListener("change", () => {
          const isPlayer = visSel.value === "player";
          if (ownerWrap) ownerWrap.style.display = isPlayer ? "block" : "none";
          if (isPlayer && corkCheck) corkCheck.checked = true;
        });
      },
      ok: {
        label: "Create Board",
        callback: (event, button) => ({
          name: button.form.elements.boardName.value.trim(),
          visibility: button.form.elements.boardVisibility?.value || (game.user.isGM ? "gm" : "party"),
          ownerUserId: button.form.elements.boardOwnerUserId?.value || (!game.user.isGM ? game.user.id : null),
          isCorkboard: Boolean(button.form.elements.isCorkboard?.checked),
          template: button.form.elements.boardTemplate.value,
          icon: button.form.elements.boardIcon.value
        })
      },
      rejectClose: false
    });

    if (!result || !result.name) return;
    if (result.visibility === "player" && !result.ownerUserId) {
      return ui.notifications.warn("Please select a player to assign this board to.");
    }

    const id =
      result.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `board-${Date.now()}`;
    const boards = foundry.utils.deepClone(await CodexDB.getBoards());

    const chosenTemplate = CODEX_BOARD_TEMPLATES[result.template];
    const finalIcon =
      result.icon !== "fa-solid fa-thumbtack"
        ? result.icon
        : result.isCorkboard
        ? "fa-solid fa-magnifying-glass"
        : chosenTemplate?.icon || "fa-solid fa-thumbtack";

    if (!boards.some((b) => b.id === id)) {
      boards.push({
        id,
        name: result.name,
        icon: finalIcon,
        visibility: result.visibility,
        shared: result.visibility === "party",
        ownerUserId: result.visibility === "player" ? result.ownerUserId : null,
        isCorkboard: result.isCorkboard,
        stageWidth: 2400,
        stageHeight: 1600
      });
      await CodexDB.saveBoards(boards);
    }

    if (result.template && result.template !== "blank") {
      await CodexDB.populateBoardFromTemplate(id, result.template);
    }

    this.activeBoard = id;
    await game.user?.setFlag("terminal-lexicon", "lastBoard", id);
    this.render();
  }

  async _onDeleteBoard(event, target) {
    if (this.activeBoard === "all") return;
    const boards = foundry.utils.deepClone(await CodexDB.getBoards());
    if (boards.length <= 1) {
      return ui.notifications.warn("Codex: You must keep at least one active board.");
    }

    const current = boards.find((b) => b.id === this.activeBoard);
    const confirmed = await DialogV2.confirm({
      window: { title: "Remove Board Tab" },
      content: `<p>Remove board tab <strong>${current?.name || this.activeBoard}</strong>? (Cards on this board remain safe in "All Cards".)</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    const updated = boards.filter((b) => b.id !== this.activeBoard);
    await CodexDB.saveBoards(updated);
    this.activeBoard = updated[0]?.id || "all";
    await game.user?.setFlag("terminal-lexicon", "lastBoard", this.activeBoard);
    this.render();
  }

  async _onCreateCard(event, target) {
    const cardType = target.dataset.cardType || "note";
    const startHidden = target.dataset.hidden === "true";
    const count = Object.keys(await CodexDB.getAllEntities()).length;
    const offset = (count % 7) * 30;
    this._openNewCardAt(cardType, 30 + offset, 30 + offset, startHidden);
  }

  async _onEditEntity(event, target) {
    event.stopPropagation();
    const keyHolder = target.closest("[data-entity-key]");
    if (!keyHolder) return;

    const key = keyHolder.dataset.entityKey;
    const allEntities = await CodexDB.getAllEntities();
    const entity = allEntities[key];

    if (entity) new CodexEditorApp(entity).render({ force: true });
  }

  async _onToggleCollapse(event, target) {
    event.stopPropagation();
    const card = target.closest("[data-entity-key]");
    if (!card) return;
    const key = card.dataset.entityKey;
    const allEntities = await CodexDB.getAllEntities();
    const entity = allEntities[key];
    if (!entity) return;

    await CodexDB.updateEntityQuickProps(key, { collapsed: !entity.collapsed });
    this.render();
  }

  async _onRemoveCard(event, target) {
    event.stopPropagation();
    const card = target.closest("[data-entity-key]");
    if (!card) return;

    const key = card.dataset.entityKey;
    const allEntities = await CodexDB.getAllEntities();
    const entity = allEntities[key];
    if (!entity) return;

    if (!["rule", "check", "party", "calendar"].includes(entity.type) && !event.shiftKey) {
      const confirmed = await DialogV2.confirm({
        window: { title: "Remove Card" },
        content: `<p>Remove <strong>${entity.name}</strong> from the board? <em>(Tip: Hold Shift when clicking X to skip this prompt.)</em></p>`,
        rejectClose: false,
        modal: true
      });
      if (!confirmed) return;
    }

    this._pushUndo({
      type: "delete",
      board: entity.board,
      label: `Delete "${entity.name}"`,
      entity: foundry.utils.deepClone(entity)
    });

    await CodexDB.deleteEntity(key);
    this.render();
  }

  /**
   * Skyline packer that routes around obstacle rectangles (locked cards and Section Zones)
   * when choosing the lowest available slot.
   */
  _packCardGroup(cardEls, { startX, startY, availWidth, gap, obstacleRects = [] }) {
    const step = 10;
    const numBuckets = Math.max(1, Math.floor(Math.max(240, availWidth) / step));
    const skyline = new Array(numBuckets).fill(startY);

    const sorted = [...cardEls].sort((a, b) => {
      const ay = parseInt(a.style.top, 10) || 0;
      const by = parseInt(b.style.top, 10) || 0;
      if (Math.abs(ay - by) > 60) return ay - by;
      const ax = parseInt(a.style.left, 10) || 0;
      const bx = parseInt(b.style.left, 10) || 0;
      return ax - bx;
    });

    const placements = [];

    for (const el of sorted) {
      const key = el.dataset.entityKey;
      const origX = parseInt(el.style.left, 10) || 0;
      const origY = parseInt(el.style.top, 10) || 0;
      const cardW = el.offsetWidth || 350;
      const cardH = el.offsetHeight || 180;

      const wBuckets = Math.min(numBuckets, Math.max(1, Math.ceil((cardW + gap) / step)));

      let bestBucket = 0;
      let bestY = Infinity;

      for (let b = 0; b <= numBuckets - wBuckets; b++) {
        let candidateY = 0;
        for (let k = b; k < b + wBuckets; k++) {
          if (skyline[k] > candidateY) candidateY = skyline[k];
        }
        const candidateX = startX + b * step;

        let collided = true;
        let guard = 0;
        while (collided && guard < 25) {
          collided = false;
          guard++;
          for (const obs of obstacleRects) {
            const overlapX = candidateX < obs.x + obs.w + gap && candidateX + cardW + gap > obs.x;
            const overlapY = candidateY < obs.y + obs.h + gap && candidateY + cardH + gap > obs.y;
            if (overlapX && overlapY) {
              candidateY = obs.y + obs.h + gap;
              collided = true;
            }
          }
        }

        if (candidateY < bestY) {
          bestY = candidateY;
          bestBucket = b;
        }
      }

      const x = startX + bestBucket * step;
      const y = bestY;

      for (let k = bestBucket; k < bestBucket + wBuckets; k++) {
        skyline[k] = Math.max(skyline[k], y + cardH + gap);
      }

      placements.push({ key, origX, origY, x, y, w: cardW, h: cardH });
    }

    return placements;
  }

  async _onTidyBoard(event, target) {
    const canvas = this.element.querySelector(".codex-pinboard-canvas");
    const visibleCards = Array.from(this.element.querySelectorAll(".codex-pin-card")).filter(
      (el) => el.style.display !== "none"
    );
    if (!canvas || !visibleCards.length) return;

    // 1. Snapshot visible Section Zones (sorted smallest-area first so nested zones match accurately)
    const zoneList = Array.from(this.element.querySelectorAll(".codex-zone")).map((zEl) => {
      const x = parseInt(zEl.style.left, 10) || 0;
      const y = parseInt(zEl.style.top, 10) || 0;
      const w = zEl.offsetWidth || parseInt(zEl.style.width, 10) || 540;
      const h = zEl.offsetHeight || parseInt(zEl.style.height, 10) || 400;
      const headerH = (zEl.querySelector(".codex-zone-header")?.offsetHeight || 34) + 14;
      return {
        id: zEl.dataset.zoneId,
        x,
        y,
        w,
        h,
        origW: w,
        origH: h,
        headerH,
        unlocked: [],
        lockedRects: []
      };
    });
    const zonesBySmallest = [...zoneList].sort((a, b) => a.w * a.h - b.w * b.h);

    // 2. Partition cards into their containing Zone vs. loose board space
    const looseUnlocked = [];
    const looseObstacles = [];
    let totalUnlocked = 0;

    for (const el of visibleCards) {
      const cardX = parseInt(el.style.left, 10) || 0;
      const cardY = parseInt(el.style.top, 10) || 0;
      const cardW = el.offsetWidth || 350;
      const cardH = el.offsetHeight || 180;
      const cx = cardX + cardW / 2;
      const cy = cardY + cardH / 2;
      const isLocked = el.dataset.locked === "true";

      const ownerZone = zonesBySmallest.find(
        (z) => cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h
      );

      if (ownerZone) {
        if (isLocked) {
          ownerZone.lockedRects.push({ x: cardX, y: cardY, w: cardW, h: cardH });
        } else {
          ownerZone.unlocked.push(el);
          totalUnlocked++;
        }
      } else {
        if (isLocked) {
          looseObstacles.push({ x: cardX, y: cardY, w: cardW, h: cardH });
        } else {
          looseUnlocked.push(el);
          totalUnlocked++;
        }
      }
    }

    if (!totalUnlocked) {
      return ui.notifications.info("All visible cards on this board are locked.");
    }

    const beforeUpdates = {};
    const afterUpdates = {};
    const zoneSizeDeltas = new Map();

    // 3. Tidy cards inside each Section Zone first
    const zPad = 16;
    const zGap = 16;

    for (const z of zoneList) {
      if (z.unlocked.length) {
        const widestCard = Math.max(...z.unlocked.map((c) => c.offsetWidth || 350));
        const innerW = Math.max(z.w - zPad * 2, widestCard);

        const placements = this._packCardGroup(z.unlocked, {
          startX: z.x + zPad,
          startY: z.y + z.headerH,
          availWidth: innerW,
          gap: zGap,
          obstacleRects: z.lockedRects
        });

        let maxRight = z.x + z.w;
        let maxBottom = z.y + z.h;

        for (const p of placements) {
          beforeUpdates[p.key] = { x: p.origX, y: p.origY };
          afterUpdates[p.key] = { x: p.x, y: p.y };
          if (p.x + p.w + zPad > maxRight) maxRight = p.x + p.w + zPad;
          if (p.y + p.h + zPad > maxBottom) maxBottom = p.y + p.h + zPad;
        }

        const nextW = Math.max(z.w, Math.round(maxRight - z.x));
        const nextH = Math.max(z.h, Math.round(maxBottom - z.y));
        if (nextW !== z.origW || nextH !== z.origH) {
          z.w = nextW;
          z.h = nextH;
          zoneSizeDeltas.set(z.id, { width: nextW, height: nextH });
        }
      }

      // Register every zone's final footprint as a solid obstacle for loose cards
      looseObstacles.push({ x: z.x, y: z.y, w: z.w, h: z.h });
    }

    // 4. Tidy loose cards outside all Zones while flowing around Zones and locked cards
    if (looseUnlocked.length) {
      const padX = 20;
      const padY = 20;
      const gap = 20;
      const availWidth = Math.max(400, Math.floor(canvas.clientWidth / this.zoomScale) - padX * 2);

      const loosePlacements = this._packCardGroup(looseUnlocked, {
        startX: padX,
        startY: padY,
        availWidth,
        gap,
        obstacleRects: looseObstacles
      });

      for (const p of loosePlacements) {
        beforeUpdates[p.key] = { x: p.origX, y: p.origY };
        afterUpdates[p.key] = { x: p.x, y: p.y };
      }
    }

    // 5. Commit cards + any auto-expanded zones as one atomic Undo entry
    if (zoneSizeDeltas.size > 0 && this.activeBoard !== "all") {
      const boards = await CodexDB.getBoards();
      const board = boards.find((b) => b.id === this.activeBoard);
      const zonesBefore = foundry.utils.deepClone(board?.zones || []);
      const zonesAfter = foundry.utils.deepClone(zonesBefore);

      for (const zObj of zonesAfter) {
        const delta = zoneSizeDeltas.get(zObj.id);
        if (delta) {
          zObj.width = delta.width;
          zObj.height = delta.height;
        }
      }

      this._pushUndo({
        type: "zone",
        board: this.activeBoard,
        label: "Tidy Board",
        zonesBefore,
        zonesAfter,
        cardsBefore: beforeUpdates,
        cardsAfter: afterUpdates
      });

      await CodexDB.saveBoardZones(this.activeBoard, zonesAfter);
    } else {
      this._pushUndo({
        type: "layout",
        board: this.activeBoard,
        label: "Tidy Board",
        before: beforeUpdates,
        after: afterUpdates
      });
    }

    if (Object.keys(afterUpdates).length) {
      await CodexDB.batchUpdateQuickProps(afterUpdates);
    }
    this.render();
  }

  async _onCycleTheme(event, target) {
    const order = ["scifi", "astral", "fantasy"];
    const current = game.settings.get("terminal-lexicon", "activeTheme") || "scifi";
    const next = order[(order.indexOf(current) + 1) % order.length];
    await game.settings.set("terminal-lexicon", "activeTheme", next);
    this.render();
  }

  _onShareImage(event, target) {
    event.stopPropagation();
    const imgUrl = target.dataset.image;
    const title = target.dataset.title || "Handout";
    if (!imgUrl) return;

    const ImagePopoutImpl = foundry.applications?.apps?.ImagePopout || ImagePopout;
    const popout = new ImagePopoutImpl(imgUrl, {
      title,
      shareable: true
    });
    popout.render(true);
    if (typeof popout.shareImage === "function") {
      popout.shareImage();
      ui.notifications.info(`Shared "${title}" with all players.`);
    }
  }

  async _onExportCodex(event, target) {
    const data = await CodexDB.getAllEntities();
    const filename = `campaign-codex-${new Date().toISOString().slice(0, 10)}.json`;
    foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", filename);
    ui.notifications.info(`Exported ${Object.keys(data).length} cards.`);
  }

  _onImportCodex(event, target) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        await CodexDB.importEntities(parsed);
        ui.notifications.info(`Imported ${Object.keys(parsed).length} cards.`);
        this.render();
      } catch (err) {
        console.error(err);
        ui.notifications.error("Failed to parse JSON backup file.");
      }
    });
    input.click();
  }
}

// Live refresh for Party Tracker when PC HP changes
Hooks.on("updateActor", (actor) => {
  if (actor.type !== "character") return;
  const app = foundry.applications.instances.get("campaign-codex");
  if (app && app.rendered && !app._isInteracting) {
    app.render();
  }
});

// Live refresh when embedded Conditions or Effects change on a PC
for (const itemHook of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(itemHook, (item) => {
    if (item.parent?.type !== "character") return;
    const app = foundry.applications.instances.get("campaign-codex");
    if (app && app.rendered && !app._isInteracting) {
      app.render();
    }
  });
}

// Live multi-user sync for Shared Party Boards AND Player-Assigned Private Boards (including Clue Reveals!)
for (const hookName of ["createJournalEntryPage", "updateJournalEntryPage", "deleteJournalEntryPage"]) {
  Hooks.on(hookName, (page, changes, options, userId) => {
    if (userId === game.user?.id) return;
    const parent = page.parent;
    const isShared = Boolean(parent?.getFlag("terminal-lexicon", "isSharedCodexDatabase"));
    const isPlayerBoard = Boolean(parent?.getFlag("terminal-lexicon", "isPlayerCodexDatabase"));
    if (!isShared && !isPlayerBoard) return;

    const app = foundry.applications.instances.get("campaign-codex");
    if (app && app.rendered && !app._isInteracting) {
      app.render();
    }
  });
}

// Live refresh when a board is shared, unshared, renamed, or created on another client
Hooks.on("updateJournalEntry", (journal, changes, options, userId) => {
  if (userId === game.user?.id) return;
  const isShared = Boolean(journal.getFlag("terminal-lexicon", "isSharedCodexDatabase"));
  const isPlayerBoard = Boolean(journal.getFlag("terminal-lexicon", "isPlayerCodexDatabase"));
  if (!isShared && !isPlayerBoard) return;

  const app = foundry.applications.instances.get("campaign-codex");
  if (app && app.rendered && !app._isInteracting) {
    app.render();
  }
});