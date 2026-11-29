import { getCategory } from "./config.js";

export class GlossaryDB {
  static FLAG_SCOPE = "terminal-lexicon";
  static ARCHIVE_NAME = "Terminal Lexicon // Public Archive";

  static async getArchiveJournal() {
    let journal = game.journal.find((j) => j.getFlag(this.FLAG_SCOPE, "isLexiconArchive"));
    if (!journal && game.user.isGM) {
      journal = await JournalEntry.create({
        name: this.ARCHIVE_NAME,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
        flags: {
          [this.FLAG_SCOPE]: {
            isLexiconArchive: true,
            version: "2.3"
          }
        }
      });
    }
    return journal;
  }

  /**
   * Converts plain-text newlines into proper <p> and <br> tags if the text isn't already HTML,
   * preventing run-on walls of text in Foundry's Journal viewer.
   */
  static formatProseToHtml(rawText) {
    if (!rawText || typeof rawText !== "string") return "";
    const trimmed = rawText.trim();
    if (!trimmed) return "";

    // If the text already contains block-level HTML tags, preserve it as-is
    if (/<(p|div|h[1-6]|ul|ol|table|blockquote|section|article)\b/i.test(trimmed)) {
      return trimmed;
    }

    // Split on double-newlines into paragraphs, and convert single newlines into <br>
    const paragraphs = trimmed.split(/\n\s*\n/);
    return paragraphs
      .map((para) => {
        const lines = para
          .trim()
          .split(/\n/)
          .map((line) => {
            // Auto-bold "Label: Value" lead-ins if not already tagged
            return line.replace(/^([A-Z][A-Za-z0-9\s/&-]{2,28}:)(\s+)/, "<strong>$1</strong>$2");
          });
        return `<p style="margin: 0 0 10px 0; line-height: 1.6;">${lines.join("<br/>")}</p>`;
      })
      .join("\n");
  }

  /**
   * Builds a richly formatted JournalEntryPage HTML layout for the Public Archive journal.
   */
  static _buildPageHtml(termData) {
    const category = getCategory(termData.category);
    const aliases =
      Array.isArray(termData.aliases) && termData.aliases.length
        ? `<div style="font-size: 0.85em; color: #8b949e; margin-top: 2px;"><strong>AKA:</strong> ${termData.aliases.join(", ")}</div>`
        : "";
    const tags =
      Array.isArray(termData.tags) && termData.tags.length
        ? `<div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 6px;">${termData.tags
            .map(
              (t) =>
                `<span style="background: rgba(255,255,255,0.06); border: 1px solid #30363d; color: ${category.accentColor}; padding: 1px 7px; border-radius: 10px; font-size: 0.75em;">#${t}</span>`
            )
            .join("")}</div>`
        : "";

    const formattedBlurb = this.formatProseToHtml(termData.blurb || "");
    const blurbBlock = formattedBlurb
      ? `<blockquote style="border-left: 3px solid ${category.accentColor}; background: rgba(255,255,255,0.03); padding: 8px 12px; margin: 12px 0; font-style: italic;">${formattedBlurb}</blockquote>`
      : "";

    const linkedNotice = termData.linkedJournalUuid
      ? `<p style="padding: 8px 10px; background: rgba(0, 210, 255, 0.08); border: 1px solid rgba(0, 210, 255, 0.3); border-radius: 4px; margin-bottom: 12px;">
           <i class="fa-solid fa-book-open"></i> <strong>Full Dossier Linked:</strong> @UUID[${termData.linkedJournalUuid}]
         </p>`
      : "";

    const formattedBody = this.formatProseToHtml(termData.description || "");

    return `
      <section class="lex-archive-page" style="font-size: 0.96rem; line-height: 1.65;">
        <header style="border-bottom: 1px solid #30363d; padding-bottom: 8px; margin-bottom: 12px;">
          <div style="font-family: monospace; font-size: 0.78em; color: ${category.accentColor}; text-transform: uppercase; letter-spacing: 0.08em;">
            [${category.terminalCode} // ${category.label}]
          </div>
          ${aliases}
          ${tags}
        </header>
        ${blurbBlock}
        ${linkedNotice}
        <div class="lex-archive-prose">
          ${formattedBody}
        </div>
      </section>
    `.trim();
  }

  static async migrateLegacyTermsIfNeeded() {
    if (!game.user.isGM) return;
    const archive = await this.getArchiveJournal();
    if (!archive) return;

    const alreadyMigrated = archive.getFlag(this.FLAG_SCOPE, "migratedToPagesV2");
    if (alreadyMigrated) return;

    const legacyJournal = game.journal.getName(".terminal-lexicon-db");
    const legacyTerms = legacyJournal?.getFlag(this.FLAG_SCOPE, "terms") || {};
    const entries = Object.entries(legacyTerms);

    if (entries.length > 0 && archive.pages.size === 0) {
      await this.importTerms(legacyTerms);
      ui.notifications.info(`Terminal Lexicon: Migrated ${entries.length} records to Journal Pages.`);
    }

    await archive.setFlag(this.FLAG_SCOPE, "migratedToPagesV2", true);
  }

  static async getAllTerms() {
    const archive = await this.getArchiveJournal();
    if (!archive) return {};

    const terms = {};
    for (const page of archive.pages) {
      const data = page.getFlag(this.FLAG_SCOPE, "termData");
      if (!data || !data.key) continue;

      terms[data.key] = {
        ...data,
        pageId: page.id,
        name: page.name
      };
    }
    return terms;
  }

  static async setTerm(key, termData) {
    if (!game.user.isGM) return;
    const archive = await this.getArchiveJournal();
    if (!archive) return;

    const cleanKey = key.trim().toLowerCase().replace(/\s+/g, "_");
    const record = {
      key: cleanKey,
      name: termData.name?.trim() || cleanKey,
      category: termData.category || "faction",
      customIcon: termData.customIcon || "",
      aliases: Array.isArray(termData.aliases) ? termData.aliases : [],
      tags: Array.isArray(termData.tags) ? termData.tags : [],
      blurb: termData.blurb || "",
      description: termData.description || "",
      linkedJournalUuid: termData.linkedJournalUuid?.trim() || "",
      encrypted: Boolean(termData.encrypted)
    };

    const htmlContent = this._buildPageHtml(record);
    const ownershipLevel = record.encrypted
      ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
      : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;

    const existingPage = archive.pages.find(
      (p) => p.getFlag(this.FLAG_SCOPE, "termData")?.key === cleanKey
    );

    if (existingPage) {
      await existingPage.update({
        name: record.name,
        "text.content": htmlContent,
        "ownership.default": ownershipLevel,
        [`flags.${this.FLAG_SCOPE}.termData`]: record
      });
    } else {
      await archive.createEmbeddedDocuments("JournalEntryPage", [
        {
          name: record.name,
          type: "text",
          text: {
            content: htmlContent,
            format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML
          },
          ownership: { default: ownershipLevel },
          flags: {
            [this.FLAG_SCOPE]: {
              termData: record
            }
          }
        }
      ]);
    }

    await this.broadcastSync();
  }

  static async importTerms(termsObject) {
    if (!game.user.isGM || !termsObject || typeof termsObject !== "object") return;
    const archive = await this.getArchiveJournal();
    if (!archive) return;

    const toCreate = [];
    const toUpdate = [];

    for (const [rawKey, item] of Object.entries(termsObject)) {
      if (!item || typeof item !== "object") continue;
      const cleanKey = rawKey.trim().toLowerCase().replace(/\s+/g, "_");
      const record = {
        key: cleanKey,
        name: item.name || cleanKey,
        category: item.category || "faction",
        customIcon: item.customIcon || "",
        aliases: Array.isArray(item.aliases) ? item.aliases : [],
        tags: Array.isArray(item.tags) ? item.tags : [],
        blurb: item.blurb || "",
        description: item.description || "",
        linkedJournalUuid: item.linkedJournalUuid || "",
        encrypted: Boolean(item.encrypted)
      };

      const htmlContent = this._buildPageHtml(record);
      const ownershipLevel = record.encrypted
        ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
        : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;

      const existingPage = archive.pages.find(
        (p) => p.getFlag(this.FLAG_SCOPE, "termData")?.key === cleanKey
      );

      if (existingPage) {
        toUpdate.push({
          _id: existingPage.id,
          name: record.name,
          "text.content": htmlContent,
          "ownership.default": ownershipLevel,
          [`flags.${this.FLAG_SCOPE}.termData`]: record
        });
      } else {
        toCreate.push({
          name: record.name,
          type: "text",
          text: {
            content: htmlContent,
            format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML
          },
          ownership: { default: ownershipLevel },
          flags: {
            [this.FLAG_SCOPE]: {
              termData: record
            }
          }
        });
      }
    }

    if (toCreate.length) await archive.createEmbeddedDocuments("JournalEntryPage", toCreate);
    if (toUpdate.length) await archive.updateEmbeddedDocuments("JournalEntryPage", toUpdate);
    await this.broadcastSync();
  }

  static async deleteTerm(key) {
    if (!game.user.isGM) return;
    const archive = await this.getArchiveJournal();
    if (!archive) return;

    const cleanKey = key.trim().toLowerCase();
    const existingPage = archive.pages.find(
      (p) => p.getFlag(this.FLAG_SCOPE, "termData")?.key === cleanKey
    );

    if (existingPage) {
      await existingPage.delete();
      await this.broadcastSync();
    }
  }

  static async toggleEncryption(key, encryptedState) {
    if (!game.user.isGM) return;
    const archive = await this.getArchiveJournal();
    if (!archive) return;

    const cleanKey = key.trim().toLowerCase();
    const existingPage = archive.pages.find(
      (p) => p.getFlag(this.FLAG_SCOPE, "termData")?.key === cleanKey
    );
    if (!existingPage) return;

    const data = foundry.utils.deepClone(existingPage.getFlag(this.FLAG_SCOPE, "termData"));
    data.encrypted = Boolean(encryptedState);

    const ownershipLevel = data.encrypted
      ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
      : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;

    await existingPage.update({
      "ownership.default": ownershipLevel,
      [`flags.${this.FLAG_SCOPE}.termData`]: data
    });

    await this.broadcastSync();
    ui.notifications.info(
      `Terminal Lexicon: "${data.name}" is now ${data.encrypted ? "LOCKED" : "UNLOCKED"}.`
    );
  }

  static async getSanitizedPayload() {
    const rawTerms = await this.getAllTerms();
    const publicPayload = {};

    for (const [key, item] of Object.entries(rawTerms)) {
      if (item.encrypted && !game.user.isGM) {
        publicPayload[key] = {
          pageId: item.pageId,
          name: item.name,
          category: item.category,
          customIcon: item.customIcon || "",
          aliases: item.aliases || [],
          tags: [],
          blurb: "",
          linkedJournalUuid: "",
          encrypted: true
        };
      } else {
        publicPayload[key] = {
          pageId: item.pageId,
          name: item.name,
          category: item.category,
          customIcon: item.customIcon || "",
          aliases: item.aliases || [],
          tags: item.tags || [],
          blurb: item.blurb || "",
          linkedJournalUuid: item.linkedJournalUuid || "",
          encrypted: Boolean(item.encrypted)
        };
      }
    }

    return publicPayload;
  }

  static async broadcastSync() {
    if (!game.user.isGM) return;
    const allTerms = await this.getAllTerms();
    const playerSafePayload = {};

    for (const [key, item] of Object.entries(allTerms)) {
      playerSafePayload[key] = {
        pageId: item.pageId,
        name: item.name,
        category: item.category,
        customIcon: item.customIcon || "",
        aliases: item.aliases || [],
        tags: item.encrypted ? [] : item.tags || [],
        blurb: item.encrypted ? "" : item.blurb || "",
        linkedJournalUuid: item.encrypted ? "" : item.linkedJournalUuid || "",
        encrypted: Boolean(item.encrypted)
      };
    }

    await game.settings.set(this.FLAG_SCOPE, "publicDictionary", playerSafePayload);
    const gmPayload = await this.getSanitizedPayload();
    window.TerminalLexicon.hydrate(gmPayload);
  }
}