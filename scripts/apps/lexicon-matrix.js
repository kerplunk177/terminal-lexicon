import { LEXICON_CATEGORIES, LEXICON_ICON_LIBRARY, getAllCategories, getCategory, syncDynamicCategoryStyles } from "../config.js";
import { GlossaryDB } from "../db.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export class LexiconMatrixApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.selectedCategory = "all";
    this.selectedKey = null;
    this.searchQuery = "";
    this.isCreatingNew = false;
    this.prefillKey = null;
    this.showIconPicker = false;
  }

  static DEFAULT_OPTIONS = {
    id: "lexicon-matrix",
    classes: ["lex-matrix-window"],
    tag: "div",
    window: {
      title: "Terminal Lexicon // Glossary Manager",
      icon: "fa-solid fa-terminal",
      resizable: true
    },
    position: {
      width: 960,
      height: 680
    }
  };

  static PARTS = {
    main: {
      template: "modules/terminal-lexicon/templates/matrix.hbs",
      scrollable: [".lex-term-list", ".lex-editor-pane"]
    }
  };

  static open(targetKey = null) {
    const existing = foundry.applications.instances.get("lexicon-matrix");
    const app = existing || new this();

    if (targetKey) {
      const clean = targetKey.trim().toLowerCase();
      const entry = window.TerminalLexicon.lookup(clean);
      if (entry) {
        app.selectedKey = entry.key;
        app.isCreatingNew = false;
      } else {
        app.isCreatingNew = true;
        app.selectedKey = null;
        app.prefillKey = clean.replace(/\s+/g, "_");
      }
    }

    app.render({ force: true });
    return app;
  }

  async _prepareContext() {
    const allCategories = getAllCategories();
    const rawTerms = await GlossaryDB.getAllTerms();
    const termsArray = [];

    for (const [key, item] of Object.entries(rawTerms)) {
      if (this.selectedCategory !== "all" && item.category !== this.selectedCategory) {
        continue;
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

    let activeTerm = null;
    if (this.isCreatingNew) {
      const defaultKey = this.prefillKey || "";
      const defaultName = defaultKey
        ? defaultKey.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
        : "";
      const activeCatId = this.selectedCategory === "all" ? "faction" : this.selectedCategory;
      const activeCatObj = getCategory(activeCatId);

      activeTerm = {
        key: defaultKey,
        name: defaultName,
        category: activeCatId,
        customIcon: "",
        previewIcon: activeCatObj.icon,
        aliasesString: "",
        tagsString: "",
        blurb: "",
        description: "",
        linkedJournalUuid: "",
        linkedJournalName: "",
        encrypted: false,
        isNew: true
      };
    } else if (this.selectedKey && rawTerms[this.selectedKey]) {
      const t = rawTerms[this.selectedKey];
      const catObj = getCategory(t.category);
      let linkedJournalName = "";
      if (t.linkedJournalUuid) {
        try {
          const doc = await fromUuid(t.linkedJournalUuid);
          if (doc) {
            linkedJournalName = doc.parent ? `${doc.parent.name} -> ${doc.name}` : doc.name;
          }
        } catch {}
      }

      activeTerm = {
        key: this.selectedKey,
        ...t,
        previewIcon: t.customIcon || catObj.icon,
        aliasesString: (t.aliases || []).join(", "),
        tagsString: (t.tags || []).join(", "),
        linkedJournalUuid: t.linkedJournalUuid || "",
        linkedJournalName,
        isNew: false
      };
    }

    const journalPageChoices = [];
    if (game.journal) {
      for (const j of game.journal.contents) {
        if (
          j.getFlag("terminal-lexicon", "isLexiconArchive") ||
          j.getFlag("terminal-lexicon", "isCodexDatabase") ||
          j.getFlag("terminal-lexicon", "isSharedCodexDatabase") ||
          j.name === ".terminal-lexicon-db"
        ) {
          continue;
        }
        for (const p of j.pages.contents) {
          journalPageChoices.push({
            uuid: p.uuid,
            label: `${j.name} // ${p.name}`
          });
        }
      }
      journalPageChoices.sort((a, b) => a.label.localeCompare(b.label));
    }

    const categoryList = Object.values(allCategories).map((c) => ({
      ...c,
      isCustom: !Boolean(LEXICON_CATEGORIES[c.id])
    }));

    return {
      categories: categoryList,
      iconLibrary: LEXICON_ICON_LIBRARY,
      showIconPicker: this.showIconPicker,
      selectedCategory: this.selectedCategory,
      searchQuery: this.searchQuery,
      terms: termsArray,
      activeTerm,
      journalPageChoices
    };
  }

  _applySearchFilter(html) {
    const q = (this.searchQuery || "").trim().toLowerCase();
    html.querySelectorAll(".lex-term-row").forEach((row) => {
      const blob = row.dataset.search || "";
      row.style.display = !q || blob.includes(q) ? "" : "none";
    });
  }

  /**
   * Opens a modal to create or edit a Custom Category (with custom Label, Badge Code, Hex Color, and Icon).
   */
  async _openCategoryDialog(existingCat = null) {
    const isEdit = Boolean(existingCat);
    const iconOptionsHtml = LEXICON_ICON_LIBRARY.map(
      (i) =>
        `<option value="${i.icon}" ${existingCat?.icon === i.icon ? "selected" : ""}>${i.label}</option>`
    ).join("");

    const deleteCheckboxHtml = isEdit
      ? `
      <div class="lex-form-group-checkbox" style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed #30363d;">
        <label style="color: #ff3344; cursor: pointer;">
          <input type="checkbox" name="deleteCat" />
          <span>Delete this custom category (Entries will revert to Faction & Group)</span>
        </label>
      </div>`
      : "";

    const content = `
      <div class="lex-form-group">
        <label>Category Label</label>
        <input type="text" name="catLabel" value="${existingCat?.label || ""}" placeholder="e.g. Starships & Vessels / Anomalies" autofocus required />
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px;">
        <div class="lex-form-group" style="margin: 0;">
          <label>Short Badge Code</label>
          <input type="text" name="catCode" value="${existingCat?.terminalCode || ""}" placeholder="e.g. VESSEL / ANOMALY" maxlength="14" />
        </div>
        <div class="lex-form-group" style="margin: 0;">
          <label>Accent Color</label>
          <input type="color" name="catColor" value="${existingCat?.accentColor || "#00d2ff"}" style="width: 100%; height: 32px; cursor: pointer;" />
        </div>
      </div>
      <div class="lex-form-group" style="margin-top: 8px;">
        <label>Default Category Icon</label>
        <select name="catIcon">
          ${iconOptionsHtml}
        </select>
      </div>
      ${deleteCheckboxHtml}
    `;

    const result = await DialogV2.prompt({
      window: { title: isEdit ? `Edit Category: ${existingCat.label}` : "Create Custom Category" },
      content,
      ok: {
        label: isEdit ? "Save Changes" : "Create Category",
        callback: (event, button) => ({
          label: button.form.elements.catLabel.value.trim(),
          code: button.form.elements.catCode.value.trim().toUpperCase(),
          color: button.form.elements.catColor.value,
          icon: button.form.elements.catIcon.value,
          deleteCat: Boolean(button.form.elements.deleteCat?.checked)
        })
      },
      rejectClose: false
    });

    if (!result) return;

    const customCats = foundry.utils.deepClone(
      game.settings.get("terminal-lexicon", "customCategories") || {}
    );

    if (isEdit && result.deleteCat) {
      delete customCats[existingCat.id];
      await game.settings.set("terminal-lexicon", "customCategories", customCats);
      if (this.selectedCategory === existingCat.id) this.selectedCategory = "all";
      syncDynamicCategoryStyles();
      ui.notifications.info(`Deleted custom category "${existingCat.label}".`);
      this.render();
      return;
    }

    if (!result.label) return;

    const id = isEdit
      ? existingCat.id
      : result.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `cat_${Date.now()}`;

    if (!isEdit && LEXICON_CATEGORIES[id]) {
      return ui.notifications.warn("A built-in category with that ID already exists.");
    }

    customCats[id] = {
      id,
      label: result.label,
      icon: result.icon || "fa-solid fa-folder",
      cssClass: `lex-cat-${id}`,
      accentColor: result.color || "#00d2ff",
      terminalCode: result.code || result.label.slice(0, 10).toUpperCase()
    };

    await game.settings.set("terminal-lexicon", "customCategories", customCats);
    syncDynamicCategoryStyles();
    this.selectedCategory = id;
    ui.notifications.info(`Saved category "${result.label}".`);
    this.render();
  }

  _onRender(context, options) {
    const html = this.element;
    this._applySearchFilter(html);

    // Create New Custom Category buttons (Left Rail '+' and Inline Editor '+ New Category')
    html.querySelector("#lex-add-category-btn")?.addEventListener("click", () => {
      this._openCategoryDialog();
    });
    html.querySelector("#lex-inline-new-cat")?.addEventListener("click", (e) => {
      e.preventDefault();
      this._openCategoryDialog();
    });

    // Category Rail Filter (Left-Click) & Edit/Delete Custom Category (Right-Click)
    html.querySelectorAll(".lex-filter-item").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        this.selectedCategory = e.currentTarget.dataset.category;
        this.render();
      });

      btn.addEventListener("contextmenu", (e) => {
        const catId = btn.dataset.category;
        if (!catId || catId === "all" || LEXICON_CATEGORIES[catId]) return;
        e.preventDefault();
        e.stopPropagation();
        const allCats = getAllCategories();
        if (allCats[catId]) {
          this._openCategoryDialog(allCats[catId]);
        }
      });
    });

    const searchInput = html.querySelector(".lex-search-input");
    searchInput?.addEventListener("input", (e) => {
      this.searchQuery = e.target.value;
      this._applySearchFilter(html);
    });

    html.querySelector(".lex-create-btn")?.addEventListener("click", () => {
      this.isCreatingNew = true;
      this.selectedKey = null;
      this.prefillKey = null;
      this.render();
    });

    html.querySelectorAll(".lex-term-row").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest(".lex-quick-lock") || e.target.closest(".lex-quick-copy")) return;
        this.isCreatingNew = false;
        this.selectedKey = row.dataset.key;
        this.render();
      });
    });

    html.querySelectorAll(".lex-quick-copy").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const key = e.currentTarget.dataset.key;
        const tag = `@g[${key}]`;
        game.clipboard.copyPlainText(tag);
        ui.notifications.info(`Terminal Lexicon: Copied ${tag} to clipboard.`);
      });
    });

    html.querySelectorAll(".lex-quick-lock").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const key = e.currentTarget.dataset.key;
        const currentEncrypted = e.currentTarget.dataset.encrypted === "true";
        await GlossaryDB.toggleEncryption(key, !currentEncrypted);
        this.render();
      });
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
        const previewEl = html.querySelector("#lex-active-icon-preview");
        const catSelect = html.querySelector('select[name="category"]');
        const fallbackIcon = getCategory(catSelect?.value || "faction")?.icon || "fa-solid fa-folder";

        if (hiddenInput) hiddenInput.value = chosenIcon;
        if (previewEl) previewEl.className = chosenIcon || fallbackIcon;

        html.querySelectorAll(".lex-icon-choice").forEach((b) => b.classList.remove("active"));
        e.currentTarget.classList.add("active");
      });
    });

    html.querySelector(".lex-icon-search")?.addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      html.querySelectorAll(".lex-icon-choice").forEach((btn) => {
        const label = (btn.dataset.label || "").toLowerCase();
        btn.style.display = !q || label.includes(q) ? "" : "none";
      });
    });

    const pageSelect = html.querySelector("#lex-journal-page-select");
    const uuidInput = html.querySelector("#lex-linked-journal-uuid");
    const clearLinkBtn = html.querySelector("#lex-clear-journal-link");

    pageSelect?.addEventListener("change", (e) => {
      if (uuidInput) uuidInput.value = e.target.value;
    });

    clearLinkBtn?.addEventListener("click", () => {
      if (uuidInput) uuidInput.value = "";
      if (pageSelect) pageSelect.value = "";
    });

    const formEl = html.querySelector("#lex-editor-form");
    formEl?.addEventListener("dragover", (e) => e.preventDefault());
    formEl?.addEventListener("drop", async (e) => {
      const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
      const data = TextEditorImpl.getDragEventData(e);
      if (!data?.uuid) return;

      const doc = await fromUuid(data.uuid);
      if (!doc) return;

      if (doc.documentName === "JournalEntryPage" || doc.documentName === "JournalEntry") {
        e.preventDefault();
        e.stopPropagation();
        const targetPage =
          doc.documentName === "JournalEntry" ? doc.pages?.contents?.[0] || doc : doc;
        if (uuidInput) uuidInput.value = targetPage.uuid;
        if (pageSelect) pageSelect.value = targetPage.uuid;
        ui.notifications.info(`Linked "${targetPage.name}" as full description page.`);
      }
    });

    html.querySelector(".lex-open-journal-btn")?.addEventListener("click", async () => {
      const archive = await GlossaryDB.getArchiveJournal();
      if (archive) window.TerminalLexicon.openNativeJournal(archive);
    });

    html.querySelector(".lex-export-btn")?.addEventListener("click", async () => {
      const data = await GlossaryDB.getAllTerms();
      const filename = `terminal-lexicon-${new Date().toISOString().slice(0, 10)}.json`;
      foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", filename);
      ui.notifications.info(`Terminal Lexicon: Exported ${Object.keys(data).length} records.`);
    });

    html.querySelector(".lex-import-btn")?.addEventListener("click", () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          await GlossaryDB.importTerms(parsed);
          ui.notifications.info(`Terminal Lexicon: Imported ${Object.keys(parsed).length} records.`);
          this.render();
        } catch (err) {
          console.error(err);
          ui.notifications.error("Terminal Lexicon: Failed to parse JSON file.");
        }
      });
      input.click();
    });

    formEl?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const key = form.key.value.trim().toLowerCase().replace(/\s+/g, "_");
      const name = form.name.value.trim();
      const category = form.category.value;
      const customIcon = form.customIcon?.value?.trim() || "";
      const aliases = form.aliases.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const tags = form.tags.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const blurb = form.blurb.value.trim();
      const description = form.description.value.trim();
      const linkedJournalUuid = form.linkedJournalUuid?.value?.trim() || "";
      const encrypted = form.encrypted.checked;

      await GlossaryDB.setTerm(key, {
        name,
        category,
        customIcon,
        aliases,
        tags,
        blurb,
        description,
        linkedJournalUuid,
        encrypted
      });

      this.isCreatingNew = false;
      this.selectedKey = key;
      this.prefillKey = null;
      ui.notifications.info(`Saved "${name}".`);
      this.render();
    });

    html.querySelector("#lex-autolink-btn")?.addEventListener("click", () => {
      const form = html.querySelector("#lex-editor-form");
      if (!form) return;
      const currentKey = form.key?.value?.trim() || this.selectedKey;
      let count = 0;

      if (form.blurb?.value) {
        const r1 = window.TerminalLexicon.autoLinkText(form.blurb.value, currentKey);
        form.blurb.value = r1.text;
        count += r1.count;
      }
      if (form.description?.value) {
        const r2 = window.TerminalLexicon.autoLinkText(form.description.value, currentKey);
        form.description.value = r2.text;
        count += r2.count;
      }
      ui.notifications.info(`Auto-linked ${count} glossary reference(s).`);
    });

    html.querySelector("#lex-delete-term-btn")?.addEventListener("click", async (e) => {
      const key = e.currentTarget.dataset.key;
      await GlossaryDB.deleteTerm(key);
      this.selectedKey = null;
      this.isCreatingNew = false;
      this.render();
    });
  }
}