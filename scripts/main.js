import { LEXICON_CATEGORIES, getAllCategories, getCategory, syncDynamicCategoryStyles } from "./config.js";
import { GlossaryDB } from "./db.js";
import { TooltipManager } from "./ui/tooltip-manager.js";
import { LexAutocomplete } from "./ui/lex-autocomplete.js";
import { LexiconMatrixApp } from "./apps/lexicon-matrix.js";
import { CampaignCodexApp } from "./apps/campaign-codex.js";
import { CodexAPI } from "./api.js";

window.TerminalLexicon = {
  registry: new Map(),
  aliasMap: new Map(),
  _observerTimer: null,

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

  // Global Hotkey: L -> Toggle Terminal Lexicon Matrix (GM Only)
  game.keybindings.register("terminal-lexicon", "toggle-lexicon", {
    name: "Toggle Terminal Lexicon Matrix",
    hint: "Opens or closes the GM Master Lexicon Matrix.",
    editable: [{ key: "KeyL" }],
    onDown: () => {
      if (!game.user.isGM) return false;
      const existing = foundry.applications.instances.get("lexicon-matrix");
      if (existing && existing.rendered) {
        existing.close();
      } else {
        LexiconMatrixApp.open();
      }
      return true;
    },
    restricted: true,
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

  CONFIG.TextEditor.enrichers.push({
    pattern: /@g\[(?<key>[^\]]+)\](?:\{(?<label>[^}]+)\})?/gi,
    enricher: (match) => {
      return window.TerminalLexicon.createTermSpan(match.groups.key, match.groups.label);
    }
  });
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
      .then(() => GlossaryDB.getSanitizedPayload())
      .then((truePayload) => {
        window.TerminalLexicon.hydrate(truePayload);
        GlossaryDB.broadcastSync();
      });
  }

  TooltipManager.init();
  LexAutocomplete.init();
  window.TerminalLexicon.startDOMObserver();
});

Hooks.on("renderChatMessageHTML", async (message, html) => {
  const content = html.querySelector(".message-content");
  if (!content || !content.innerHTML.includes("@g[")) return;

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

  if (game.user.isGM) {
    const lexButton = document.createElement("button");
    lexButton.type = "button";
    lexButton.classList.add("lex-matrix-launch-btn");
    lexButton.innerHTML = '<i class="fa-solid fa-terminal"></i> Lexicon (L)';
    lexButton.addEventListener("click", () => LexiconMatrixApp.open());
    buttonGroup.appendChild(lexButton);
  }

  const codexButton = document.createElement("button");
  codexButton.type = "button";
  codexButton.classList.add("lex-matrix-launch-btn");
  codexButton.innerHTML = `<i class="fa-solid fa-book-journal-whills"></i> ${game.user.isGM ? "Codex (K)" : "Party Board (K)"}`;
  codexButton.addEventListener("click", () => CampaignCodexApp.open());
  buttonGroup.appendChild(codexButton);

  headerActions.appendChild(buttonGroup);
});