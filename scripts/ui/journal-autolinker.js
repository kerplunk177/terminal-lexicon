import { getCategory } from "../config.js";

const { DialogV2 } = foundry.applications.api;

/**
 * Jedi-level Journal & Folder Auto-Linker for Terminal Lexicon.
 * Safely walks HTML text nodes (DOMParser + TreeWalker), handles multi-word phrases,
 * possessives ('s / ’s), plurals (-s / -es / -ies), and previews matches before writing.
 */
export class JournalAutoLinker {
  static _hooksRegistered = false;

  static init() {
    if (this._hooksRegistered) return;
    this._hooksRegistered = true;

    // 1. Journal Directory: Single Journal Right-Click (AppV2 v13/v14 + AppV1 fallback)
    const addEntryOption = (appOrHtml, options) => {
      if (!game.user?.isGM || !Array.isArray(options)) return;
      if (options.some((o) => o._lexAutoLinkEntry)) return;

      options.push({
        _lexAutoLinkEntry: true,
        name: "Auto-Link @g Terms",
        icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
        condition: (li) => {
          const el = li instanceof HTMLElement ? li : li?.[0];
          const id = el?.dataset?.entryId || el?.dataset?.documentId;
          const journal = game.journal.get(id);
          return Boolean(journal && !this._isInternalJournal(journal));
        },
        callback: (li) => {
          const el = li instanceof HTMLElement ? li : li?.[0];
          const id = el?.dataset?.entryId || el?.dataset?.documentId;
          const journal = game.journal.get(id);
          if (journal) this.openForJournals([journal], journal.name);
        }
      });
    };

    Hooks.on("getJournalEntryContextOptions", addEntryOption);
    Hooks.on("getJournalDirectoryEntryContext", addEntryOption);

    // 2. Journal Directory: Folder Right-Click (AppV2 v13/v14 + AppV1 fallback)
    const addFolderOption = (appOrHtml, options) => {
      if (!game.user?.isGM || !Array.isArray(options)) return;
      if (options.some((o) => o._lexAutoLinkFolder)) return;

      const resolveFolder = (li) => {
        const el = li instanceof HTMLElement ? li : li?.[0];
        const folderId =
          el?.dataset?.folderId ||
          el?.closest?.("[data-folder-id]")?.dataset?.folderId ||
          el?.parentElement?.dataset?.folderId;
        return game.folders.get(folderId) || null;
      };

      options.push({
        _lexAutoLinkFolder: true,
        name: "Auto-Link @g Terms (Folder)",
        icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
        condition: (li) => {
          const folder = resolveFolder(li);
          return Boolean(folder && folder.type === "JournalEntry");
        },
        callback: (li) => {
          const folder = resolveFolder(li);
          if (!folder) return;
          const journals = this._collectFolderJournals(folder);
          if (!journals.length) {
            return ui.notifications.warn(`No linkable journals found inside "${folder.name}".`);
          }
          this.openForJournals(journals, `Folder: ${folder.name}`);
        }
      });
    };

    Hooks.on("getFolderContextOptions", addFolderOption);
    Hooks.on("getJournalDirectoryFolderContext", addFolderOption);

    // 3. Journal Sheet Header Button (AppV2 v13/v14 + AppV1 fallback)
    Hooks.on("getHeaderControlsJournalEntrySheet", (app, controls) => {
      if (!game.user?.isGM) return;
      const journal = app?.document;
      if (!journal || this._isInternalJournal(journal)) return;
      if (controls.some((c) => c.action === "lexAutoLinkJournal")) return;

      controls.push({
        icon: "fa-solid fa-wand-magic-sparkles",
        label: "Auto-Link @g",
        action: "lexAutoLinkJournal",
        onClick: () => this.openForJournals([journal], journal.name)
      });
    });

    Hooks.on("getJournalSheetHeaderButtons", (app, buttons) => {
      if (!game.user?.isGM) return;
      const journal = app?.document || app?.object;
      if (!journal || this._isInternalJournal(journal)) return;
      if (buttons.some((b) => b.class === "lex-autolink-header-btn")) return;

      buttons.unshift({
        class: "lex-autolink-header-btn",
        icon: "fa-solid fa-wand-magic-sparkles",
        label: "Auto-Link @g",
        onclick: () => this.openForJournals([journal], journal.name)
      });
    });
  }

  static _isInternalJournal(journal) {
    if (!journal) return true;
    return Boolean(
      journal.getFlag("terminal-lexicon", "isLexiconArchive") ||
        journal.getFlag("terminal-lexicon", "isCodexDatabase") ||
        journal.getFlag("terminal-lexicon", "isSharedCodexDatabase") ||
        journal.getFlag("terminal-lexicon", "isPlayerCodexDatabase")
    );
  }

  static _collectFolderJournals(folder, out = []) {
    if (!folder) return out;
    const direct = folder.contents || [];
    for (const doc of direct) {
      if (doc?.documentName === "JournalEntry" && !this._isInternalJournal(doc)) {
        out.push(doc);
      }
    }
    const children = folder.children || [];
    for (const child of children) {
      const subFolder = child?.folder || child;
      if (subFolder) this._collectFolderJournals(subFolder, out);
    }
    return out;
  }

  static _escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  static _escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Turns a phrase like "Zenith Station", "Colony", or "Peacekeepers" into a regex source
   * that handles flexible whitespace and English plural inflections on the final word.
   */
  static _phraseToPattern(phrase, allowPlurals = true) {
    const clean = String(phrase || "").trim().replace(/\s+/g, " ");
    if (clean.length < 3) return null;

    const tailMatch = allowPlurals ? clean.match(/^(.*?)([A-Za-z]{3,})$/) : null;
    if (!tailMatch) {
      return this._escapeRegex(clean).replace(/ /g, "\\s+");
    }

    const prefix = this._escapeRegex(tailMatch[1]).replace(/ /g, "\\s+");
    const word = tailMatch[2];
    const lower = word.toLowerCase();

    let wordPattern;
    if (word.length >= 6 && /[^aeiou]ies$/.test(lower)) {
      // Stored as plural -ies (e.g. Colonies) -> matches Colonies or Colony
      wordPattern = `${this._escapeRegex(word.slice(0, -3))}(?:ies|y)`;
    } else if (word.length >= 6 && /(?:s|x|z|ch|sh)es$/.test(lower)) {
      // Stored as plural -es (e.g. Watches, Bosses) -> matches Watches or Watch
      wordPattern = `${this._escapeRegex(word.slice(0, -2))}(?:es)?`;
    } else if (word.length >= 6 && lower.endsWith("s") && !/(?:ss|us|is)$/.test(lower)) {
      // Stored as plural -s (e.g. Peacekeepers) -> matches Peacekeepers or Peacekeeper
      wordPattern = `${this._escapeRegex(word.slice(0, -1))}s?`;
    } else if (/[^aeiou]y$/.test(lower)) {
      // Singular consonant+y (e.g. Colony) -> matches Colonies or Colony
      wordPattern = `${this._escapeRegex(word.slice(0, -1))}(?:ies|y)`;
    } else if (/(?:s|x|z|ch|sh)$/.test(lower)) {
      // Singular ending in s/x/z/ch/sh (e.g. Box, Atlas) -> matches Box or Boxes
      wordPattern = `${this._escapeRegex(word)}(?:es)?`;
    } else {
      // Standard singular (e.g. Station, Thrall) -> matches Station or Stations
      wordPattern = `${this._escapeRegex(word)}s?`;
    }

    return `${prefix}${wordPattern}`;
  }

  /**
   * Builds a longest-match-first master regex and rule lookup table from the Lexicon registry.
   */
  static _buildMatcher({ allowPlurals = true, includeRawKeys = false, allowedKeys = null } = {}) {
    const registry = window.TerminalLexicon?.registry;
    if (!registry || !registry.size) return null;

    const candidates = [];
    const seenPhraseLower = new Set();

    for (const [key, entry] of registry.entries()) {
      if (allowedKeys && !allowedKeys.has(key)) continue;

      const rawPhrases = [];
      if (entry.name) rawPhrases.push(entry.name);
      if (Array.isArray(entry.aliases)) {
        for (const alias of entry.aliases) {
          if (alias) rawPhrases.push(alias);
        }
      }
      if (includeRawKeys && key) {
        rawPhrases.push(key.replace(/_/g, " "));
      }

      for (const raw of rawPhrases) {
        const normalized = String(raw || "").trim().replace(/\s+/g, " ");
        if (normalized.length < 3) continue;
        const lower = normalized.toLowerCase();
        if (seenPhraseLower.has(lower)) continue;
        seenPhraseLower.add(lower);

        const pattern = this._phraseToPattern(normalized, allowPlurals);
        if (!pattern) continue;

        candidates.push({
          key,
          entry,
          phrase: normalized,
          length: normalized.length,
          pattern,
          exactRegex: new RegExp(`^${pattern}$`, "i")
        });
      }
    }

    if (!candidates.length) return null;

    // Longest phrases first so "Zenith Station" always claims the match before "Zenith"
    candidates.sort((a, b) => b.length - a.length);

    // Boundaries allow possessives ('s / ’s / trailing ') while blocking contractions (don't, we're, etc.)
    const masterRegex = new RegExp(
      `(?<![A-Za-z0-9_@'\\u2019])(?:${candidates.map((c) => c.pattern).join("|")})(?![A-Za-z0-9_]|['\\u2019](?:t|re|ve|ll|d|m)(?![A-Za-z0-9_]))`,
      "gi"
    );

    return { candidates, masterRegex };
  }

  static _isSelfLink(entry, page) {
    if (!entry || !page) return false;
    if (entry.linkedJournalUuid) {
      if (entry.linkedJournalUuid === page.uuid) return true;
      if (page.parent && entry.linkedJournalUuid === page.parent.uuid) return true;
    }

    const pageNameLower = String(page.name || "").trim().toLowerCase();
    if (!pageNameLower) return false;
    if (String(entry.name || "").trim().toLowerCase() === pageNameLower) return true;
    if (Array.isArray(entry.aliases)) {
      for (const a of entry.aliases) {
        if (String(a || "").trim().toLowerCase() === pageNameLower) return true;
      }
    }
    return false;
  }

  /**
   * Transforms a single text JournalEntryPage's HTML safely using DOMParser + TreeWalker.
   */
  static _processPageHtml(page, matcher, options) {
    const rawHtml = page.text?.content || "";
    if (!rawHtml.trim()) return { changed: false, html: rawHtml, matches: [] };

    const doc = new DOMParser().parseFromString(rawHtml, "text/html");
    const skipSelector = options.skipHeadings
      ? "a, code, pre, script, style, textarea, input, button, svg, option, .lex-term, .lex-redacted, .content-link, h1, h2, h3, h4, h5, h6"
      : "a, code, pre, script, style, textarea, input, button, svg, option, .lex-term, .lex-redacted, .content-link";

    // Seed keys that are already manually tagged with @g[...] on this page
    const linkedKeysOnPage = new Set();
    if (options.firstMentionOnly) {
      const existingTagRegex = /@g\[([^\]]+)\]/gi;
      let em;
      while ((em = existingTagRegex.exec(rawHtml)) !== null) {
        const resolved = window.TerminalLexicon?.lookup(em[1]);
        linkedKeysOnPage.add(resolved ? resolved.key : em[1].trim().toLowerCase());
      }
    }

    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      if (node.parentElement?.closest(skipSelector)) continue;
      textNodes.push(node);
    }

    const protectedPattern =
      /@[A-Za-z]+\[[^\]]+\](?:\{[^}]+\})?|\[(?:redact|clock):[^\]]+\]|\[\[[^\]]+\]\]/gi;

    const matches = [];
    let pageChanged = false;

    for (const node of textNodes) {
      const original = node.nodeValue;
      const protectedTokens = [];

      const masked = original.replace(protectedPattern, (tok) => {
        const idx = protectedTokens.length;
        protectedTokens.push(tok);
        return `\uE000${idx}\uE001`;
      });

      matcher.masterRegex.lastIndex = 0;
      const replaced = masked.replace(matcher.masterRegex, (matchedText, offset, fullStr) => {
        const rule = matcher.candidates.find((c) => c.exactRegex.test(matchedText));
        if (!rule) return matchedText;

        if (options.skipSelfLinks && this._isSelfLink(rule.entry, page)) {
          return matchedText;
        }
        if (options.firstMentionOnly && linkedKeysOnPage.has(rule.key)) {
          return matchedText;
        }

        linkedKeysOnPage.add(rule.key);

        // Peek ahead just for preview display (e.g. show "Zenith Station's" in the summary)
        const trailing = fullStr.slice(offset + matchedText.length, offset + matchedText.length + 2);
        const possessivePreview = /^['\u2019]s/i.test(trailing)
          ? matchedText + trailing
          : /^['\u2019]/.test(trailing)
            ? matchedText + trailing[0]
            : matchedText;

        matches.push({
          key: rule.key,
          entry: rule.entry,
          matchedText,
          previewSample: possessivePreview
        });

        // Omit {label} when the matched text matches the entry's exact display name
        return matchedText === rule.entry.name
          ? `@g[${rule.key}]`
          : `@g[${rule.key}]{${matchedText}}`;
      });

      if (replaced !== masked) {
        pageChanged = true;
        node.nodeValue = replaced.replace(
          /\uE000(\d+)\uE001/g,
          (_, idx) => protectedTokens[Number(idx)]
        );
      }
    }

    return {
      changed: pageChanged,
      html: pageChanged ? doc.body.innerHTML : rawHtml,
      matches
    };
  }

  /**
   * Scans all text pages across the target journals and returns grouped preview stats + new HTML.
   */
  static scanJournals(journals, options, allowedKeys = null) {
    const matcher = this._buildMatcher({
      allowPlurals: options.allowPlurals,
      includeRawKeys: options.includeRawKeys,
      allowedKeys
    });

    const termStats = new Map();
    const pendingUpdates = new Map(); // journalId -> [{ _id, "text.content" }]
    let totalPagesScanned = 0;
    let totalPagesModified = 0;
    let totalMatches = 0;

    if (!matcher) {
      return { termStats, pendingUpdates, totalPagesScanned, totalPagesModified, totalMatches };
    }

    for (const journal of journals) {
      if (!journal || this._isInternalJournal(journal)) continue;
      for (const page of journal.pages) {
        if (page.type !== "text") continue;
        totalPagesScanned++;

        const result = this._processPageHtml(page, matcher, options);
        if (!result.changed) continue;

        totalPagesModified++;
        totalMatches += result.matches.length;

        if (!pendingUpdates.has(journal.id)) pendingUpdates.set(journal.id, []);
        pendingUpdates.get(journal.id).push({
          _id: page.id,
          "text.content": result.html
        });

        for (const m of result.matches) {
          if (!termStats.has(m.key)) {
            termStats.set(m.key, {
              key: m.key,
              entry: m.entry,
              count: 0,
              pages: new Set(),
              samples: new Set()
            });
          }
          const stat = termStats.get(m.key);
          stat.count++;
          stat.pages.add(page.uuid);
          if (stat.samples.size < 4) stat.samples.add(m.previewSample);
        }
      }
    }

    return { termStats, pendingUpdates, totalPagesScanned, totalPagesModified, totalMatches };
  }

  /**
   * Opens the interactive Dry-Run Preview & Options dialog and commits batched updates on confirm.
   */
  static async openForJournals(journals, scopeLabel = "Journal") {
    if (!game.user?.isGM) return;

    if (!window.TerminalLexicon?.registry?.size) {
      return ui.notifications.warn("Your Terminal Lexicon is empty. Add entries before auto-linking.");
    }

    const options = {
      firstMentionOnly: true,
      allowPlurals: true,
      skipSelfLinks: true,
      skipHeadings: true,
      includeRawKeys: false
    };

    const uncheckedKeys = new Set();
    let latestScan = this.scanJournals(journals, options);

    const renderListMarkup = (scan) => {
      const statsArr = [...scan.termStats.values()].sort(
        (a, b) => b.count - a.count || a.entry.name.localeCompare(b.entry.name)
      );

      if (!statsArr.length) {
        return `
          <div class="lex-autolink-empty">
            <i class="fa-solid fa-check-double"></i>
            <p>No unlinked Lexicon matches found across ${scan.totalPagesScanned} text page(s).</p>
          </div>`;
      }

      return statsArr
        .map((st) => {
          const cat = getCategory(st.entry.category);
          const iconClass = st.entry.customIcon || cat.icon || "fa-solid fa-terminal";
          const checked = !uncheckedKeys.has(st.key) ? "checked" : "";
          const samplesText = [...st.samples].map((s) => `"${this._escapeHtml(s)}"`).join(", ");

          return `
            <label class="lex-autolink-row">
              <input type="checkbox" class="lex-autolink-term-cb" value="${this._escapeHtml(st.key)}" ${checked} />
              <i class="${iconClass}" style="color: ${cat.accentColor}; width: 16px; text-align: center;"></i>
              <div class="lex-autolink-row-info">
                <div class="lex-autolink-row-top">
                  <strong>${this._escapeHtml(st.entry.name)}</strong>
                  <code>@g[${this._escapeHtml(st.key)}]</code>
                </div>
                <div class="lex-autolink-row-samples">${samplesText}</div>
              </div>
              <span class="lex-autolink-count">${st.count}x · ${st.pages.size}p</span>
            </label>`;
        })
        .join("");
    };

    const summaryText = (scan) => {
      let activeMatches = 0;
      let activeTerms = 0;
      for (const st of scan.termStats.values()) {
        if (!uncheckedKeys.has(st.key)) {
          activeTerms++;
          activeMatches += st.count;
        }
      }
      return `<strong>${activeMatches}</strong> match(es) across <strong>${activeTerms}</strong> term(s) in <strong>${scan.totalPagesScanned}</strong> scanned page(s)`;
    };

    const content = `
      <div class="lex-autolink-dialog">
        <div class="lex-autolink-options">
          <label title="Link only the first mention of each Lexicon term per page (Wikipedia style)">
            <input type="checkbox" name="firstMentionOnly" checked /> First mention / page
          </label>
          <label title="Match -s, -es, and -ies plural forms (e.g. Colonies -> @g[colony]{Colonies})">
            <input type="checkbox" name="allowPlurals" checked /> Match plurals
          </label>
          <label title="Do not link a term inside its own linked journal page or a page with the same title">
            <input type="checkbox" name="skipSelfLinks" checked /> Skip self-links
          </label>
          <label title="Leave H1-H6 heading text untouched">
            <input type="checkbox" name="skipHeadings" checked /> Skip headings
          </label>
          <label title="Also match raw glossary keys (with underscores turned into spaces) in addition to Display Names and Aliases">
            <input type="checkbox" name="includeRawKeys" /> Include raw keys
          </label>
        </div>

        <div class="lex-autolink-bar">
          <span class="lex-autolink-summary">${summaryText(latestScan)}</span>
          <div class="lex-autolink-bulk-btns">
            <button type="button" class="lex-io-btn" data-bulk="all">All</button>
            <button type="button" class="lex-io-btn" data-bulk="none">None</button>
          </div>
        </div>

        <div class="lex-autolink-list">
          ${renderListMarkup(latestScan)}
        </div>
      </div>
    `;

    const confirmed = await DialogV2.wait({
      window: {
        title: `Auto-Link @g // ${scopeLabel}`,
        icon: "fa-solid fa-wand-magic-sparkles"
      },
      position: { width: 560 },
      content,
      rejectClose: false,
      render: (event, app) => {
        const root = app?.element || event?.target?.element;
        if (!root) return;

        const listEl = root.querySelector(".lex-autolink-list");
        const summaryEl = root.querySelector(".lex-autolink-summary");

        const bindTermCheckboxes = () => {
          listEl?.querySelectorAll(".lex-autolink-term-cb").forEach((cb) => {
            cb.addEventListener("change", () => {
              if (cb.checked) uncheckedKeys.delete(cb.value);
              else uncheckedKeys.add(cb.value);
              if (summaryEl) summaryEl.innerHTML = summaryText(latestScan);
            });
          });
        };

        const refreshScan = () => {
          latestScan = this.scanJournals(journals, options);
          if (listEl) listEl.innerHTML = renderListMarkup(latestScan);
          if (summaryEl) summaryEl.innerHTML = summaryText(latestScan);
          bindTermCheckboxes();
        };

        root.querySelectorAll('.lex-autolink-options input[type="checkbox"]').forEach((cb) => {
          cb.addEventListener("change", () => {
            options[cb.name] = cb.checked;
            refreshScan();
          });
        });

        root.querySelectorAll("[data-bulk]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const selectAll = btn.dataset.bulk === "all";
            uncheckedKeys.clear();
            if (!selectAll) {
              for (const k of latestScan.termStats.keys()) uncheckedKeys.add(k);
            }
            listEl?.querySelectorAll(".lex-autolink-term-cb").forEach((cb) => {
              cb.checked = selectAll;
            });
            if (summaryEl) summaryEl.innerHTML = summaryText(latestScan);
          });
        });

        bindTermCheckboxes();
      },
      buttons: [
        {
          action: "apply",
          label: "Apply Auto-Links",
          icon: "fa-solid fa-wand-magic-sparkles",
          default: true,
          callback: () => true
        },
        {
          action: "cancel",
          label: "Cancel",
          icon: "fa-solid fa-xmark",
          callback: () => false
        }
      ]
    });

    if (!confirmed) return;

    const allowedKeys = new Set();
    for (const k of latestScan.termStats.keys()) {
      if (!uncheckedKeys.has(k)) allowedKeys.add(k);
    }

    if (!allowedKeys.size) {
      return ui.notifications.info("No terms selected. Nothing modified.");
    }

    // Re-run final pass restricted strictly to checked terms so every change is exact
    const finalPass = this.scanJournals(journals, options, allowedKeys);
    if (!finalPass.totalMatches) {
      return ui.notifications.info("No changes needed.");
    }

    let updatedJournals = 0;
    for (const [journalId, pageUpdates] of finalPass.pendingUpdates.entries()) {
      const journal = game.journal.get(journalId);
      if (!journal || !pageUpdates.length) continue;
      await journal.updateEmbeddedDocuments("JournalEntryPage", pageUpdates);
      updatedJournals++;
    }

    ui.notifications.info(
      `Auto-linked ${finalPass.totalMatches} @g reference(s) across ${finalPass.totalPagesModified} page(s) in ${updatedJournals} journal(s).`
    );
  }
}