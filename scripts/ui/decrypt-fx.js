export class DecryptFX {
  static SCIFI_GLYPHS = "01!<>-_\\/[]{}~=+*^?#________§ØЖ░▒▓";
  static ASTRAL_GLYPHS = "✧✦✶✴✵❂☼☽☾☿♀♁♂♃♄♅♆♇♈♉♊♋♌♍♎♏♐♑♒♓∆∇◊";
  static RUNIC_GLYPHS = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛈᛇᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ✦✧※†‡§∆∇";
  static CACHE_KEY = "terminal_lexicon_seen";

  static getGlyphs() {
    if (document.body.classList.contains("lex-theme-fantasy")) return this.RUNIC_GLYPHS;
    if (document.body.classList.contains("lex-theme-astral")) return this.ASTRAL_GLYPHS;
    return this.SCIFI_GLYPHS;
  }
  
    static hasSeen(termKey) {
      if (!termKey) return false;
      try {
        const seen = JSON.parse(sessionStorage.getItem(this.CACHE_KEY) || "[]");
        return seen.includes(termKey.toLowerCase());
      } catch {
        return false;
      }
    }
  
    static markSeen(termKey) {
      if (!termKey) return;
      try {
        const seen = new Set(JSON.parse(sessionStorage.getItem(this.CACHE_KEY) || "[]"));
        seen.add(termKey.toLowerCase());
        sessionStorage.setItem(this.CACHE_KEY, JSON.stringify([...seen]));
      } catch {}
    }
  
    static run(element, finalString, termKey, duration = 800) {
      if (!element) return;
  
      const isPotato = game.settings.get("terminal-lexicon", "disableTerminalFx");
      const alwaysAnimate = game.settings.get("terminal-lexicon", "alwaysAnimate");
      const preservedHtml = element.innerHTML;
      const targetText = finalString || element.textContent;
  
      if (isPotato || (!alwaysAnimate && this.hasSeen(termKey))) {
        element.innerHTML = preservedHtml;
        return;
      }
  
      const glyphs = this.getGlyphs();
      const glyphsLen = glyphs.length;
      const len = targetText.length;
  
      const indices = [];
      for (let i = 0; i < len; i++) {
        if (targetText[i] !== " ") indices.push(i);
      }
  
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
  
      const activeGlyphs = new Array(len);
      for (let i = 0; i < len; i++) {
        activeGlyphs[i] = targetText[i] === " " ? " " : glyphs[(Math.random() * glyphsLen) | 0];
      }
  
      const resolved = new Uint8Array(len);
      const start = performance.now();
      let lastGlyphCycle = 0;
      const cycleInterval = 75;
  
      element.classList.add("decrypting");
  
      const tick = (now) => {
        const elapsed = now - start;
        const progress = Math.min(elapsed / duration, 1);
        const targetResolvedCount = Math.floor(progress * indices.length);
  
        for (let i = 0; i < targetResolvedCount; i++) {
          resolved[indices[i]] = 1;
        }
  
        const shouldCycleGlyphs = (now - lastGlyphCycle) > cycleInterval;
        if (shouldCycleGlyphs) {
          lastGlyphCycle = now;
        }
  
        let output = "";
        for (let i = 0; i < len; i++) {
          const char = targetText[i];
          if (char === " " || resolved[i]) {
            output += char;
          } else {
            if (shouldCycleGlyphs) {
              activeGlyphs[i] = glyphs[(Math.random() * glyphsLen) | 0];
            }
            output += activeGlyphs[i];
          }
        }
  
        element.textContent = output;
  
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          element.innerHTML = preservedHtml;
          element.classList.remove("decrypting");
          this.markSeen(termKey);
        }
      };
  
      requestAnimationFrame(tick);
    }
  
    static renderEncrypted(element, length = 32) {
      if (!element) return;
      const glyphs = this.getGlyphs();
      const glyphsLen = glyphs.length;
      let output = "";
      for (let i = 0; i < length; i++) {
        output += glyphs[(Math.random() * glyphsLen) | 0];
      }
      element.textContent = output;
      element.classList.add("encrypted-static");
    }
  }