import { getCategory } from "../config.js";

/**
 * Global GM-Only @g[...] Auto-Bracket & Live Autocomplete Controller.
 * Works across <textarea>, <input type="text">, Foundry Chat, and ProseMirror Journal Editors.
 */
export class LexAutocomplete {
  static menuEl = null;
  static activeTarget = null;
  static matches = [];
  static selectedIndex = 0;
  static currentQuery = "";

  static init() {
    // Strictly GM-only so players never trigger auto-brackets or popups
    if (!game.user?.isGM) return;

    document.addEventListener("input", this._onInput.bind(this), true);
    document.addEventListener("keydown", this._onKeyDown.bind(this), true);
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (this.menuEl && !this.menuEl.contains(e.target)) {
          this.closeMenu();
        }
      },
      true
    );
  }

  static _isEditable(el) {
    if (!el) return false;
    if (el.tagName === "TEXTAREA") return !el.readOnly && !el.disabled;
    if (el.tagName === "INPUT" && (el.type === "text" || el.type === "search")) {
      return !el.readOnly && !el.disabled;
    }
    if (el.isContentEditable || el.closest?.('[contenteditable="true"]')) return true;
    return false;
  }

  static _onInput(event) {
    if (!game.user?.isGM) return;
    const target = event.target;
    if (!this._isEditable(target)) return;

    const isInputOrTextarea = target.tagName === "TEXTAREA" || target.tagName === "INPUT";

    if (isInputOrTextarea) {
      this._handleStandardInput(target, event);
    } else {
      const editableRoot = target.isContentEditable ? target : target.closest('[contenteditable="true"]');
      if (editableRoot) this._handleContentEditableInput(editableRoot, event);
    }
  }

  /**
   * Handles <textarea> and <input> elements (Codex, Matrix, Chat Box).
   */
  static _handleStandardInput(el, event) {
    const pos = el.selectionStart;
    if (typeof pos !== "number") return;

    const val = el.value;
    const before = val.slice(0, pos);
    const after = val.slice(pos);

    // 1. Auto-Bracket Trigger: User just typed "@g"
    if (
      event.inputType === "insertText" &&
      /(?:^|[\s(>])@g$/i.test(before) &&
      !after.startsWith("[")
    ) {
      el.setRangeText("[]", pos, pos, "preserve");
      el.setSelectionRange(pos + 1, pos + 1);
      this.activeTarget = { type: "standard", el };
      this._updateSuggestions("", this._getStandardCaretCoords(el, pos + 1));
      return;
    }

    // 2. Check if cursor is currently inside @g[...]
    const match = before.match(/@g\[([^\][\n]*)$/i);
    if (match) {
      const query = match[1];
      this.activeTarget = { type: "standard", el };
      this._updateSuggestions(query, this._getStandardCaretCoords(el, pos));
    } else {
      this.closeMenu();
    }
  }

  /**
   * Handles ProseMirror / contenteditable elements (Foundry Journal Entry Pages).
   */
  static _handleContentEditableInput(editableEl, event) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return;

    const node = sel.anchorNode;
    if (!node || node.nodeType !== Node.TEXT_NODE) {
      this.closeMenu();
      return;
    }

    const offset = sel.anchorOffset;
    const text = node.textContent || "";
    const before = text.slice(0, offset);
    const after = text.slice(offset);

    // 1. Auto-Bracket Trigger in ProseMirror: User just typed "@g"
    if (
      event.inputType === "insertText" &&
      /(?:^|[\s(>])@g$/i.test(before) &&
      !after.startsWith("[")
    ) {
      document.execCommand("insertText", false, "[]");

      // Step caret back 1 character so it sits inside @g[|]
      const updatedSel = window.getSelection();
      if (updatedSel && updatedSel.anchorNode) {
        const range = document.createRange();
        const newPos = Math.max(0, updatedSel.anchorOffset - 1);
        range.setStart(updatedSel.anchorNode, newPos);
        range.collapse(true);
        updatedSel.removeAllRanges();
        updatedSel.addRange(range);

        this.activeTarget = { type: "contenteditable", el: editableEl };
        const rect = range.getBoundingClientRect();
        this._updateSuggestions("", { x: rect.left, y: rect.bottom + 6 });
      }
      return;
    }

    // 2. Check if cursor is currently inside @g[...]
    const match = before.match(/@g\[([^\][\n]*)$/i);
    if (match) {
      const query = match[1];
      this.activeTarget = { type: "contenteditable", el: editableEl };
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      this._updateSuggestions(query, { x: rect.left, y: rect.bottom + 6 });
    } else {
      this.closeMenu();
    }
  }

  /**
   * Intercepts Arrow Keys, Tab, Enter, Escape, Backspace (inside empty @g[|]), and closing ']'.
   */
  static _onKeyDown(event) {
    if (!game.user?.isGM) return;
    const target = event.target;
    if (!this._isEditable(target)) return;

    const isInputOrTextarea = target.tagName === "TEXTAREA" || target.tagName === "INPUT";

    // Smart Bracket Handling in <textarea> / <input>
    if (isInputOrTextarea) {
      const pos = target.selectionStart;
      if (typeof pos === "number" && pos === target.selectionEnd) {
        const before = target.value.slice(0, pos);
        const after = target.value.slice(pos);

        // If user presses ']' when cursor is right before ']', step over it instead of doubling ']]'
        if (event.key === "]" && after.startsWith("]") && /@g\[[^\][\n]*$/i.test(before)) {
          event.preventDefault();
          target.setSelectionRange(pos + 1, pos + 1);
          this.closeMenu();
          return;
        }

        // If user presses Backspace inside empty '@g[|]', remove both brackets cleanly
        if (event.key === "Backspace" && before.endsWith("@g[") && after.startsWith("]")) {
          event.preventDefault();
          target.setRangeText("", pos - 1, pos + 1, "end");
          this.closeMenu();
          return;
        }
      }
    }

    // If Autocomplete Menu is open, handle navigation & completion
    if (!this.menuEl) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      if (this.matches.length > 0) {
        this.selectedIndex = (this.selectedIndex + 1) % this.matches.length;
        this._highlightSelected();
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      if (this.matches.length > 0) {
        this.selectedIndex = (this.selectedIndex - 1 + this.matches.length) % this.matches.length;
        this._highlightSelected();
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.closeMenu();
      return;
    }

    if (event.key === "Tab" || event.key === "Enter") {
      if (this.matches.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        const chosen = this.matches[this.selectedIndex] || this.matches[0];
        this._commitSelection(chosen, event.shiftKey);
        return;
      } else if (event.key === "Tab") {
        // If no matches (typing a custom/new key), Tab hops the cursor outside the closing ']'!
        event.preventDefault();
        event.stopPropagation();
        this._hopOutsideClosingBracket();
        this.closeMenu();
        return;
      }
    }
  }

  /**
   * Filters window.TerminalLexicon.registry and renders the floating autocomplete menu.
   */
  static _updateSuggestions(query, coords) {
    this.currentQuery = (query || "").trim().toLowerCase();
    const allEntries = Array.from(window.TerminalLexicon?.registry?.values() || []);

    const scored = [];
    for (const item of allEntries) {
      const key = item.key.toLowerCase();
      const name = (item.name || "").toLowerCase();
      const aliases = Array.isArray(item.aliases) ? item.aliases.map((a) => a.toLowerCase()) : [];

      if (!this.currentQuery) {
        scored.push({ item, score: 50 });
        continue;
      }

      let score = 0;
      if (key === this.currentQuery || name === this.currentQuery) score = 100;
      else if (key.startsWith(this.currentQuery) || name.startsWith(this.currentQuery)) score = 85;
      else if (aliases.some((a) => a.startsWith(this.currentQuery))) score = 75;
      else if (key.includes(this.currentQuery) || name.includes(this.currentQuery)) score = 60;
      else if (aliases.some((a) => a.includes(this.currentQuery))) score = 50;

      if (score > 0) scored.push({ item, score });
    }

    scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
    this.matches = scored.slice(0, 8).map((s) => s.item);
    this.selectedIndex = 0;

    if (!this.menuEl) {
      this.menuEl = document.createElement("div");
      this.menuEl.className = "lex-autocomplete-menu";
      document.body.appendChild(this.menuEl);
    }

    if (this.matches.length === 0) {
      this.menuEl.innerHTML = `
        <div class="lex-ac-header">
          <span>@g[${query || "..."}]</span>
          <span class="lex-ac-hint">Press <strong>Tab</strong> to jump outside ]</span>
        </div>
        <div class="lex-ac-empty">New / Unregistered Key (Right-click link later to create)</div>
      `;
    } else {
      const rowsHtml = this.matches
        .map((m, idx) => {
          const cat = getCategory(m.category);
          const icon = m.customIcon || cat.icon;
          return `
            <button type="button" class="lex-ac-item ${idx === 0 ? "active" : ""}" data-idx="${idx}">
              <i class="${icon}" style="color: ${cat.accentColor};"></i>
              <span class="lex-ac-name">${m.name}</span>
              <span class="lex-ac-key">@g[${m.key}]</span>
            </button>
          `;
        })
        .join("");

      this.menuEl.innerHTML = `
        <div class="lex-ac-header">
          <span>LEXICON AUTOCOMPLETE</span>
          <span class="lex-ac-hint"><strong>Tab/Enter</strong>: Insert // <strong>Shift+Enter</strong>: With Label</span>
        </div>
        <div class="lex-ac-list">${rowsHtml}</div>
      `;

      this.menuEl.querySelectorAll(".lex-ac-item").forEach((btn) => {
        btn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const idx = Number(btn.dataset.idx);
          const chosen = this.matches[idx];
          if (chosen) this._commitSelection(chosen, e.shiftKey);
        });
      });
    }

    this._positionMenu(coords);
  }

  static _highlightSelected() {
    if (!this.menuEl) return;
    const items = this.menuEl.querySelectorAll(".lex-ac-item");
    items.forEach((el, idx) => {
      el.classList.toggle("active", idx === this.selectedIndex);
      if (idx === this.selectedIndex) {
        el.scrollIntoView({ block: "nearest" });
      }
    });
  }

  /**
   * Completes @g[key] (or @g[key]{Name} if includeLabel is true) and places the cursor outside ']'.
   */
  static _commitSelection(chosenItem, includeLabel = false) {
    if (!this.activeTarget || !chosenItem) return;
    const replacement = includeLabel
      ? `@g[${chosenItem.key}]{${chosenItem.name}} `
      : `@g[${chosenItem.key}] `;

    if (this.activeTarget.type === "standard") {
      const el = this.activeTarget.el;
      const pos = el.selectionStart;
      const val = el.value;
      const before = val.slice(0, pos);
      const after = val.slice(pos);

      const match = before.match(/@g\[([^\][\n]*)$/i);
      if (match) {
        const startIdx = pos - match[0].length;
        const endIdx = after.startsWith("]") ? pos + 1 : pos;
        el.setRangeText(replacement, startIdx, endIdx, "end");
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.focus();
      }
    } else if (this.activeTarget.type === "contenteditable") {
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const node = sel.anchorNode;
        const offset = sel.anchorOffset;
        if (node && node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent || "";
          const before = text.slice(0, offset);
          const after = text.slice(offset);
          const match = before.match(/@g\[([^\][\n]*)$/i);
          if (match) {
            const startIdx = offset - match[0].length;
            const endIdx = after.startsWith("]") ? offset + 1 : offset;
            const range = document.createRange();
            range.setStart(node, startIdx);
            range.setEnd(node, endIdx);
            sel.removeAllRanges();
            sel.addRange(range);
            document.execCommand("insertText", false, replacement);
          }
        }
      }
    }

    this.closeMenu();
  }

  /**
   * Moves the cursor past the closing ']' when pressing Tab on an unregistered key.
   */
  static _hopOutsideClosingBracket() {
    if (!this.activeTarget) return;

    if (this.activeTarget.type === "standard") {
      const el = this.activeTarget.el;
      const pos = el.selectionStart;
      const after = el.value.slice(pos);
      const closeIdx = after.indexOf("]");
      if (closeIdx !== -1) {
        el.setSelectionRange(pos + closeIdx + 1, pos + closeIdx + 1);
      }
    } else if (this.activeTarget.type === "contenteditable") {
      const sel = window.getSelection();
      if (sel && sel.anchorNode && sel.anchorNode.nodeType === Node.TEXT_NODE) {
        const text = sel.anchorNode.textContent || "";
        const closeIdx = text.indexOf("]", sel.anchorOffset);
        if (closeIdx !== -1) {
          const range = document.createRange();
          range.setStart(sel.anchorNode, closeIdx + 1);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    }
  }

  /**
   * Computes pixel coordinates for the caret inside a <textarea> or <input>.
   */
  static _getStandardCaretCoords(el, position) {
    const rect = el.getBoundingClientRect();
    if (el.tagName === "INPUT") {
      return { x: rect.left + 16, y: rect.bottom + 6 };
    }

    // Mirror div measurement for <textarea> caret position
    const div = document.createElement("div");
    const style = window.getComputedStyle(el);
    const props = [
      "boxSizing", "width", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
      "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
      "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "whiteSpace", "wordWrap"
    ];
    props.forEach((p) => (div.style[p] = style[p]));
    div.style.position = "fixed";
    div.style.visibility = "hidden";
    div.style.whiteSpace = "pre-wrap";
    div.style.wordWrap = "break-word";
    div.style.top = "0px";
    div.style.left = "-9999px";

    div.textContent = el.value.slice(0, position);
    const span = document.createElement("span");
    span.textContent = el.value.slice(position) || ".";
    div.appendChild(span);
    document.body.appendChild(div);

    const x = Math.min(rect.right - 220, rect.left + span.offsetLeft - el.scrollLeft);
    const y = Math.min(
      rect.bottom + 6,
      rect.top + span.offsetTop - el.scrollTop + parseInt(style.lineHeight || "20", 10) + 4
    );

    div.remove();
    return { x: Math.max(16, x), y: Math.max(16, y) };
  }

  static _positionMenu(coords) {
    if (!this.menuEl || !coords) return;
    const menuRect = this.menuEl.getBoundingClientRect();
    let left = coords.x;
    let top = coords.y;

    if (left + menuRect.width > window.innerWidth - 16) {
      left = window.innerWidth - menuRect.width - 16;
    }
    if (left < 12) left = 12;

    if (top + menuRect.height > window.innerHeight - 16) {
      top = Math.max(12, coords.y - menuRect.height - 28);
    }

    this.menuEl.style.left = `${left}px`;
    this.menuEl.style.top = `${top}px`;
  }

  static closeMenu() {
    if (this.menuEl) {
      this.menuEl.remove();
      this.menuEl = null;
    }
    this.activeTarget = null;
    this.matches = [];
    this.selectedIndex = 0;
  }
}