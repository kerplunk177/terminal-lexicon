/**
 * Interactive Corner Minimap for Campaign Codex multi-sector boards.
 * Renders Section Zones, color-coded cards, and the live viewport rectangle.
 * Click or drag inside the minimap to pan the board immediately.
 */
export class CodexMinimap {
    static mount(app, html) {
      const shell = html.querySelector(".codex-minimap-shell");
      const miniCanvas = html.querySelector(".codex-minimap-canvas");
      const boardCanvas = html.querySelector(".codex-pinboard-canvas");
      if (!shell || !miniCanvas || !boardCanvas) return;
  
      this.refresh(app, html);
  
      let rafId = null;
      const scheduleDraw = () => {
        if (!app.minimapOpen) return;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => this.refresh(app, html));
      };
  
      boardCanvas.addEventListener("scroll", scheduleDraw, { passive: true });
      boardCanvas.addEventListener("wheel", scheduleDraw, { passive: true });
  
      const panToPointer = (e) => {
        const rect = miniCanvas.getBoundingClientRect();
        const mapState = miniCanvas._mapState;
        if (!mapState || !mapState.scale) return;
  
        const clickX = (e.clientX - rect.left) * (miniCanvas.width / rect.width);
        const clickY = (e.clientY - rect.top) * (miniCanvas.height / rect.height);
  
        const boardX = (clickX - mapState.offsetX) / mapState.scale;
        const boardY = (clickY - mapState.offsetY) / mapState.scale;
  
        const targetLeft = boardX * app.zoomScale - boardCanvas.clientWidth / 2;
        const targetTop = boardY * app.zoomScale - boardCanvas.clientHeight / 2;
  
        boardCanvas.scrollLeft = Math.max(0, Math.round(targetLeft));
        boardCanvas.scrollTop = Math.max(0, Math.round(targetTop));
        this.refresh(app, html);
      };
  
      miniCanvas.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        miniCanvas.setPointerCapture(e.pointerId);
        panToPointer(e);
  
        const onMove = (moveEv) => panToPointer(moveEv);
        const onUp = (upEv) => {
          miniCanvas.releasePointerCapture(upEv.pointerId);
          miniCanvas.removeEventListener("pointermove", onMove);
          miniCanvas.removeEventListener("pointerup", onUp);
          app._scheduleSaveCameraState();
        };
  
        miniCanvas.addEventListener("pointermove", onMove);
        miniCanvas.addEventListener("pointerup", onUp);
      });
    }
  
    static refresh(app, html = app?.element) {
      if (!app || !html || !app.minimapOpen) return;
  
      const miniCanvas = html.querySelector(".codex-minimap-canvas");
      const boardCanvas = html.querySelector(".codex-pinboard-canvas");
      const stage = html.querySelector(".codex-pinboard-stage");
      if (!miniCanvas || !boardCanvas || !stage) return;
  
      const ctx = miniCanvas.getContext("2d");
      if (!ctx) return;
  
      const cw = miniCanvas.width;
      const ch = miniCanvas.height;
      const pad = 6;
  
      const stageW = Math.max(800, parseInt(stage.style.width, 10) || stage.offsetWidth || 2400);
      const stageH = Math.max(600, parseInt(stage.style.height, 10) || stage.offsetHeight || 1600);
  
      const scale = Math.min((cw - pad * 2) / stageW, (ch - pad * 2) / stageH);
      const drawW = stageW * scale;
      const drawH = stageH * scale;
      const offsetX = (cw - drawW) / 2;
      const offsetY = (ch - drawH) / 2;
  
      miniCanvas._mapState = { scale, offsetX, offsetY, stageW, stageH };
  
      // 1. Background & Stage Bounds
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = "rgba(8, 11, 16, 0.92)";
      ctx.fillRect(0, 0, cw, ch);
  
      ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
      ctx.fillRect(offsetX, offsetY, drawW, drawH);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(offsetX + 0.5, offsetY + 0.5, drawW - 1, drawH - 1);
  
      // 2. Sector Grid Lines (1400x1000)
      ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
      ctx.beginPath();
      for (let gx = 1400; gx < stageW; gx += 1400) {
        const px = offsetX + gx * scale;
        ctx.moveTo(px, offsetY);
        ctx.lineTo(px, offsetY + drawH);
      }
      for (let gy = 1000; gy < stageH; gy += 1000) {
        const py = offsetY + gy * scale;
        ctx.moveTo(offsetX, py);
        ctx.lineTo(offsetX + drawW, py);
      }
      ctx.stroke();
  
      // 3. Section Zones
      html.querySelectorAll(".codex-zone").forEach((zone) => {
        const zx = (parseInt(zone.style.left, 10) || 0) * scale + offsetX;
        const zy = (parseInt(zone.style.top, 10) || 0) * scale + offsetY;
        const zw = Math.max(8, (parseInt(zone.style.width, 10) || zone.offsetWidth || 400) * scale);
        const zh = Math.max(6, (parseInt(zone.style.height, 10) || zone.offsetHeight || 300) * scale);
        const zColor = zone.dataset.zoneColor || "#00d2ff";
  
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = zColor;
        ctx.fillRect(zx, zy, zw, zh);
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = zColor;
        ctx.setLineDash([3, 2]);
        ctx.lineWidth = 1;
        ctx.strokeRect(zx, zy, zw, zh);
        ctx.restore();
      });
  
      // 4. Cards
      html.querySelectorAll(".codex-pin-card").forEach((card) => {
        if (card.style.display === "none") return;
  
        const x = (parseInt(card.style.left, 10) || 0) * scale + offsetX;
        const y = (parseInt(card.style.top, 10) || 0) * scale + offsetY;
        const w = Math.max(4, (card.offsetWidth || 350) * scale);
        const h = Math.max(3, (card.offsetHeight || 160) * scale);
  
        const accent = card.style.getPropertyValue("--card-accent").trim() || "#00d2ff";
        const isDimmed = card.classList.contains("is-tag-dimmed");
        const isHidden = card.classList.contains("is-hidden-clue");
        const isSelected = card.classList.contains("is-lasso-selected");
        const isLocked = card.dataset.locked === "true";
  
        ctx.save();
        ctx.globalAlpha = isDimmed ? 0.2 : isHidden ? 0.55 : 0.85;
        ctx.fillStyle = isHidden ? "#ff7b00" : accent;
        ctx.fillRect(x, y, w, h);
  
        if (isSelected) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.4;
          ctx.strokeRect(x, y, w, h);
        } else if (isLocked) {
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = "#e3b341";
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, w, h);
        }
        ctx.restore();
      });
  
      // 5. Active Viewport Rectangle
      const zoom = app.zoomScale || 1;
      const vx = (boardCanvas.scrollLeft / zoom) * scale + offsetX;
      const vy = (boardCanvas.scrollTop / zoom) * scale + offsetY;
      const vw = (boardCanvas.clientWidth / zoom) * scale;
      const vh = (boardCanvas.clientHeight / zoom) * scale;
  
      const clampedX = Math.max(offsetX, Math.min(offsetX + drawW - 6, vx));
      const clampedY = Math.max(offsetY, Math.min(offsetY + drawH - 6, vy));
      const clampedW = Math.min(offsetX + drawW - clampedX, vw);
      const clampedH = Math.min(offsetY + drawH - clampedY, vh);
  
      const accentHex =
        getComputedStyle(document.body).getPropertyValue("--lex-accent").trim() || "#00d2ff";
  
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(clampedX, clampedY, clampedW, clampedH);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(clampedX + 0.5, clampedY + 0.5, Math.max(4, clampedW - 1), Math.max(4, clampedH - 1));
      ctx.restore();
    }
  }