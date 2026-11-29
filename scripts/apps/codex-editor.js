import { CodexDB } from "../codex-db.js";
import { GlossaryDB } from "../db.js";
import { LEXICON_ICON_LIBRARY } from "../config.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export class CodexEditorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static LEVEL_DC_MAP = {
    0: 14, 1: 15, 2: 16, 3: 18, 4: 19, 5: 20, 6: 22, 7: 23, 8: 24, 9: 26, 10: 27,
    11: 28, 12: 30, 13: 31, 14: 32, 15: 34, 16: 35, 17: 36, 18: 38, 19: 39, 20: 40,
    21: 42, 22: 44, 23: 46, 24: 48, 25: 50
  };

  constructor(entityData) {
    super();
    this.entity = entityData || {
      name: "New Record",
      type: "note",
      board: "session-prep",
      span: 1,
      collapsed: false,
      order: 50,
      customIcon: "",
      imageUrl: "",
      metadata: { tags: [], origin: "", allegiance: "", pillar: "" },
      frontmatter: { pitch: "", hooks: [] },
      deepLore: "",
      exportToLexicon: false
    };
    this.showIconPicker = false;
  }

  static DEFAULT_OPTIONS = {
    id: "codex-editor",
    classes: ["lex-matrix-window"],
    title: "Campaign Codex // Configure Pinboard Card",
    window: { resizable: true },
    position: { width: 650, height: 800 },
    actions: {
      saveRecord: CodexEditorApp.prototype._onSave,
      manifestTactical: CodexEditorApp.prototype._onManifest,
      deleteRecord: CodexEditorApp.prototype._onDelete,
      browseImage: CodexEditorApp.prototype._onBrowseImage,
      insertCheck: CodexEditorApp.prototype._onInsertCheck,
      insertTodo: CodexEditorApp.prototype._onInsertTodo,
      insertClock: CodexEditorApp.prototype._onInsertClock,
      autoLinkCard: CodexEditorApp.prototype._onAutoLinkCard
    }
  };

  static PARTS = {
    form: {
      template: "modules/terminal-lexicon/templates/codex-editor.hbs"
    }
  };

  async _prepareContext() {
    const allEntities = await CodexDB.getAllEntities();
    const boards = await CodexDB.getBoards();

    const boardChoices = {};
    for (const b of boards) {
      boardChoices[b.id] = b.name;
    }

    const parentChoices = {};
    for (const [key, ent] of Object.entries(allEntities)) {
      if (key !== this.entity.key) {
        parentChoices[key] = `${ent.name} (${ent.type})`;
      }
    }

    const contextEntity = foundry.utils.deepClone(this.entity);
    contextEntity.metadata = contextEntity.metadata || {};
    contextEntity.frontmatter = contextEntity.frontmatter || {};
    contextEntity.board = contextEntity.board || "session-prep";
    contextEntity.span = String(contextEntity.span || 1);

    if (Array.isArray(contextEntity.metadata.tags)) {
      contextEntity.metadata.tags = contextEntity.metadata.tags.join(", ");
    }
    if (Array.isArray(contextEntity.frontmatter.hooks)) {
      contextEntity.frontmatter.hooks = contextEntity.frontmatter.hooks.join("\n");
    }

    const showTacticalManifest = ["npc", "faction", "location"].includes(contextEntity.type);

    return {
      entity: contextEntity,
      iconLibrary: LEXICON_ICON_LIBRARY,
      showIconPicker: this.showIconPicker,
      previewIcon: contextEntity.customIcon || "fa-solid fa-thumbtack",
      isExisting: Boolean(this.entity.key),
      showTacticalManifest,
      isBound: Boolean(contextEntity.linkedArchitectId),
      boardChoices,
      parentChoices,
      spanChoices: {
        "1": "1 Column (Standard)",
        "2": "2 Columns (Wide)",
        "3": "3 Columns (Full Banner)"
      },
      typeChoices: {
        note: "Session Note / Scratchpad",
        party: "Party Telemetry Radar",
        handout: "Visual Handout / Image",
        rule: "GM Screen Rule / Table",
        npc: "Notable NPC",
        faction: "Faction / Syndicate",
        location: "Location / Sector",
        pillar: "Core Pillar / Truth"
      }
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const html = this.element;

    const typeSelect = html.querySelector('select[name="type"]');
    const manifestSlot = html.querySelector(".codex-manifest-slot");

    if (typeSelect && manifestSlot) {
      typeSelect.addEventListener("change", (e) => {
        const canManifest = ["npc", "faction", "location"].includes(e.target.value);
        manifestSlot.style.display = canManifest ? "flex" : "none";
      });
    }

    const lvlSelect = html.querySelector(".codex-check-lvl-select");
    const dcInput = html.querySelector(".codex-check-dc-input");
    lvlSelect?.addEventListener("change", (e) => {
      const lvl = Number(e.target.value);
      if (!Number.isNaN(lvl) && CodexEditorApp.LEVEL_DC_MAP[lvl] && dcInput) {
        dcInput.value = String(CodexEditorApp.LEVEL_DC_MAP[lvl]);
      }
    });

    html.querySelector(".lex-icon-picker-toggle")?.addEventListener("click", () => {
      const tray = html.querySelector(".lex-icon-picker-tray");
      if (!tray) return;
      this.showIconPicker = !this.showIconPicker;
      tray.style.display = this.showIconPicker ? "block" : "none";
    });

    html.querySelectorAll(".lex-icon-choice").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const chosenIcon = e.currentTarget.dataset.icon || "";
        const hiddenInput = html.querySelector('input[name="customIcon"]');
        const previewEl = html.querySelector("#codex-active-icon-preview");

        if (hiddenInput) hiddenInput.value = chosenIcon;
        if (previewEl) previewEl.className = chosenIcon || "fa-solid fa-thumbtack";

        html.querySelectorAll(".lex-icon-choice").forEach((b) => b.classList.remove("active"));
        e.currentTarget.classList.add("active");
      });
    });
// Sync color pickers and clear buttons inside the Editor Modal
html.querySelectorAll(".codex-editor-color-picker").forEach((picker) => {
  picker.addEventListener("input", (e) => {
    const targetName = picker.dataset.targetInput;
    const textInput = html.querySelector(`input[name="${targetName}"]`);
    if (textInput) textInput.value = e.target.value;
  });
});

html.querySelectorAll(".codex-clear-color-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetName = btn.dataset.targetInput;
    const textInput = html.querySelector(`input[name="${targetName}"]`);
    if (textInput) textInput.value = "";
  });
});
    html.querySelector(".lex-icon-search")?.addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      html.querySelectorAll(".lex-icon-choice").forEach((btn) => {
        const label = (btn.dataset.label || "").toLowerCase();
        btn.style.display = !q || label.includes(q) ? "" : "none";
      });
    });

    const loreArea = html.querySelector('textarea[name="deepLore"]');
    if (loreArea) {
      loreArea.addEventListener("dragover", (e) => e.preventDefault());
      loreArea.addEventListener("drop", async (e) => {
        e.preventDefault();
        const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
        const data = TextEditorImpl.getDragEventData(e);
        if (!data?.uuid) return;
        const doc = await fromUuid(data.uuid);
        const linkText = doc ? `@UUID[${doc.uuid}]{${doc.name}}` : `@UUID[${data.uuid}]`;
        this._insertAtCursor(loreArea, linkText);
      });
    }
  }

  _insertAtCursor(textarea, snippet) {
    if (!textarea) return;
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    textarea.value = textarea.value.slice(0, start) + snippet + textarea.value.slice(end);
    textarea.focus();
  }

  _onInsertCheck(event, target) {
    const html = this.element;
    const loreArea = html.querySelector('textarea[name="deepLore"]');
    const type = html.querySelector(".codex-check-type-select")?.value || "perception";
    const dc = html.querySelector(".codex-check-dc-input")?.value || "20";
    const isSecret = html.querySelector(".codex-check-secret")?.checked;
    const isBasic = html.querySelector(".codex-check-basic")?.checked;

    const parts = [`type:${type}`, `dc:${dc}`];
    if (isBasic) parts.push("basic:true");
    if (isSecret) parts.push("traits:secret");

    this._insertAtCursor(loreArea, `@Check[${parts.join("|")}]`);
  }

  _onInsertTodo(event, target) {
    const loreArea = this.element.querySelector('textarea[name="deepLore"]');
    const prefix = loreArea?.value && !loreArea.value.endsWith("\n") ? "\n" : "";
    this._insertAtCursor(loreArea, `${prefix}<p>[ ] New Task</p>`);
  }

  _onInsertClock(event, target) {
    const loreArea = this.element.querySelector('textarea[name="deepLore"]');
    const prefix = loreArea?.value && !loreArea.value.endsWith("\n") ? "\n" : "";
    this._insertAtCursor(loreArea, `${prefix}<p>[clock:0/4:Alert Level]</p>`);
  }

  _onAutoLinkCard(event, target) {
    const pitchArea = this.element.querySelector('textarea[name="frontmatter.pitch"]');
    const loreArea = this.element.querySelector('textarea[name="deepLore"]');
    let total = 0;

    if (pitchArea && pitchArea.value) {
      const res = window.TerminalLexicon.autoLinkText(pitchArea.value, this.entity.key);
      pitchArea.value = res.text;
      total += res.count;
    }
    if (loreArea && loreArea.value) {
      const res = window.TerminalLexicon.autoLinkText(loreArea.value, this.entity.key);
      loreArea.value = res.text;
      total += res.count;
    }

    ui.notifications.info(`Terminal Lexicon: Auto-linked ${total} glossary term(s).`);
  }

  _onBrowseImage(event, target) {
    const input = this.element.querySelector('input[name="imageUrl"]');
    const FilePickerImpl = foundry.applications?.apps?.FilePicker?.implementation || FilePicker;
    new FilePickerImpl({
      type: "image",
      current: input?.value || "",
      callback: (path) => {
        if (input) input.value = path;
      }
    }).browse();
  }

  async _onManifest(event, target) {
    await this._onSave(event, target);

    if (this.entity.linkedArchitectId) {
      return ui.notifications.warn("Codex: This lore file is already bound to an Architect entity.");
    }

    import("../api.js").then((module) => {
      module.CodexAPI.manifestToArchitect(this.entity.key);
    });
  }

  async _onDelete(event, target) {
    if (!this.entity.key) return;

    const confirmed = await DialogV2.confirm({
      window: { title: "Delete Pinboard Card" },
      content: `<p>Are you sure you want to permanently delete <strong>${this.entity.name}</strong>?</p>`,
      rejectClose: false,
      modal: true
    });
    if (!confirmed) return;

    await CodexDB.deleteEntity(this.entity.key);
    foundry.applications.instances.get("campaign-codex")?.render();
    this.close();
  }

  async _onSave(event, target) {
    const form = this.element.querySelector("form");
    const FormDataExtendedImpl = foundry.applications.ux.FormDataExtended;
    const formData = new FormDataExtendedImpl(form).object;

    if (typeof formData["metadata.tags"] === "string") {
      formData["metadata.tags"] = formData["metadata.tags"].split(",").map((t) => t.trim()).filter(Boolean);
    }
    if (typeof formData["frontmatter.hooks"] === "string") {
      formData["frontmatter.hooks"] = formData["frontmatter.hooks"].split("\n").map((t) => t.trim()).filter(Boolean);
    }
    if (formData.width) formData.width = Math.max(240, Number(formData.width) || 350);
    if (formData.fontScale) formData.fontScale = Math.max(0.7, Math.min(2.5, Number(formData.fontScale) || 1));
    formData.span = Number(formData.span) || 1;

    const previousKey = this.entity.key;
    const expandedData = foundry.utils.expandObject(formData);
    const updatedEntity = foundry.utils.mergeObject(this.entity, expandedData);

    const saveKey = updatedEntity.name.trim().toLowerCase().replace(/[\s\-]+/g, "_");
    updatedEntity.key = saveKey;

    if (previousKey && previousKey !== saveKey) {
      await CodexDB.deleteEntity(previousKey);
    }

    await CodexDB.saveEntity(saveKey, updatedEntity);

    if (updatedEntity.exportToLexicon) {
      const categoryMap = {
        pillar: "religion",
        faction: "faction",
        location: "location",
        npc: "person",
        rule: "technology",
        note: "faction",
        handout: "location"
      };
      const existingTerms = await GlossaryDB.getAllTerms();
      const existingTerm = existingTerms[saveKey];

      await GlossaryDB.setTerm(saveKey, {
        name: updatedEntity.name.trim(),
        category: existingTerm?.category || categoryMap[updatedEntity.type] || "faction",
        customIcon: updatedEntity.customIcon || existingTerm?.customIcon || "",
        aliases: existingTerm?.aliases || [],
        tags: updatedEntity.metadata?.tags || existingTerm?.tags || [],
        blurb: updatedEntity.frontmatter?.pitch?.trim() || "",
        description: existingTerm?.description || "",
        encrypted: existingTerm ? existingTerm.encrypted : false
      });

      foundry.applications.instances.get("lexicon-matrix")?.render();
    }

    foundry.applications.instances.get("campaign-codex")?.render();
    this.close();
  }
}