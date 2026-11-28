(() => {
  const RAMP = " .,:;-~=+*oO#%@";
  const pieces = Array.isArray(window.MUSE_GALLERY) ? [...window.MUSE_GALLERY] : [];

  const galleryGrid = document.getElementById("gallery-grid");
  const modeButtons = document.querySelectorAll("[data-mode-btn]");
  const yearEl = document.getElementById("year");

  // Lightbox elements
  const lightbox = document.getElementById("lightbox");
  const lightboxMeta = document.getElementById("lightbox-meta");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxSubtitle = document.getElementById("lightbox-subtitle");
  const lightboxArt = document.getElementById("lightbox-art");
  const copyAsciiBtn = document.getElementById("copy-ascii");
  const downloadAsciiBtn = document.getElementById("download-ascii");
  const prevBtn = document.getElementById("lightbox-prev");
  const nextBtn = document.getElementById("lightbox-next");

  // Studio elements
  const studioModal = document.getElementById("studio-modal");
  const openStudioBtn = document.getElementById("open-studio");
  const studioFile = document.getElementById("studio-file");
  const studioWidth = document.getElementById("studio-width");
  const studioWidthVal = document.getElementById("studio-width-val");
  const studioContrast = document.getElementById("studio-contrast");
  const studioContrastVal = document.getElementById("studio-contrast-val");
  const studioPreview = document.getElementById("studio-preview");
  const studioAddBtn = document.getElementById("studio-add");
  const studioCopyBtn = document.getElementById("studio-copy");

  let currentMode = localStorage.getItem("muse-mode") || "color";
  let activeIndex = -1;
  let studioImage = null;
  let studioResult = null;

  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  function escapeHtml(ch) {
    if (ch === "&") return "&amp;";
    if (ch === "<") return "&lt;";
    if (ch === ">") return "&gt;";
    return ch;
  }

  function renderPieceContent(el, piece, mode) {
    if (mode === "color" && piece.colors) {
      const htmlRows = [];
      for (let r = 0; r < piece.dark.length; r++) {
        const line = piece.dark[r];
        const crow = piece.colors[r];
        let rowHtml = "";
        let runColor = "";
        let runText = "";

        for (let c = 0; c < line.length; c++) {
          const ch = line[c];
          const hex = crow.slice(c * 3, c * 3 + 3);
          if (hex === runColor) {
            runText += escapeHtml(ch);
          } else {
            if (runText) {
              rowHtml += `<span style="color:#${runColor}">${runText}</span>`;
            }
            runColor = hex;
            runText = escapeHtml(ch);
          }
        }
        if (runText) {
          rowHtml += `<span style="color:#${runColor}">${runText}</span>`;
        }
        htmlRows.push(rowHtml);
      }
      el.innerHTML = htmlRows.join("\n");
    } else {
      const lines = mode === "paper" ? piece.light : piece.dark;
      el.textContent = lines.join("\n");
    }
  }

  function getPlainText(piece, mode) {
    return (mode === "paper" ? piece.light : piece.dark).join("\n");
  }

  function renderGallery() {
    galleryGrid.innerHTML = "";
    pieces.forEach((piece, index) => {
      const article = document.createElement("article");
      article.className = `plate ${piece.orientation || "portrait"}`;
      article.tabIndex = 0;
      article.setAttribute("role", "button");
      article.setAttribute("aria-label", `Inspect ${piece.title}`);

      const frame = document.createElement("div");
      frame.className = "plate-frame";

      const pre = document.createElement("pre");
      pre.className = "ascii-art plate-art";
      renderPieceContent(pre, piece, currentMode);
      frame.appendChild(pre);

      const caption = document.createElement("div");
      caption.className = "plate-caption";
      caption.innerHTML = `
        <div>
          <span class="plate-numeral">PLATE ${piece.numeral} · ${piece.location || "STUDY"}</span>
          <h2 class="plate-title">${piece.title}</h2>
          <p class="plate-subtitle">${piece.subtitle}</p>
        </div>
        <span class="plate-specs">${piece.cols}×${piece.rows}</span>
      `;

      article.appendChild(frame);
      article.appendChild(caption);

      const open = () => openLightbox(index);
      article.addEventListener("click", open);
      article.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });

      galleryGrid.appendChild(article);
    });
  }

  function setMode(mode) {
    currentMode = mode;
    document.body.setAttribute("data-mode", mode);
    localStorage.setItem("muse-mode", mode);
    modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.modeBtn === mode);
    });
    renderGallery();
    if (activeIndex >= 0 && !lightbox.hidden) {
      renderPieceContent(lightboxArt, pieces[activeIndex], currentMode);
    }
    if (studioResult && !studioModal.hidden) {
      renderPieceContent(studioPreview, studioResult, currentMode);
    }
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.modeBtn));
  });

  // Lightbox
  function openLightbox(index) {
    activeIndex = (index + pieces.length) % pieces.length;
    const piece = pieces[activeIndex];
    lightboxMeta.textContent = `PLATE ${piece.numeral} · ${piece.cols}×${piece.rows} CHARS`;
    lightboxTitle.textContent = piece.title;
    lightboxSubtitle.textContent = piece.subtitle;
    renderPieceContent(lightboxArt, piece, currentMode);
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lightbox.hidden = true;
    document.body.style.overflow = "";
  }

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeLightbox);
  });

  prevBtn.addEventListener("click", () => openLightbox(activeIndex - 1));
  nextBtn.addEventListener("click", () => openLightbox(activeIndex + 1));

  copyAsciiBtn.addEventListener("click", async () => {
    if (activeIndex < 0) return;
    const text = getPlainText(pieces[activeIndex], currentMode);
    try {
      await navigator.clipboard.writeText(text);
      const prev = copyAsciiBtn.textContent;
      copyAsciiBtn.textContent = "Copied!";
      setTimeout(() => (copyAsciiBtn.textContent = prev), 1500);
    } catch {
      copyAsciiBtn.textContent = "Copy failed";
    }
  });

  downloadAsciiBtn.addEventListener("click", () => {
    if (activeIndex < 0) return;
    const piece = pieces[activeIndex];
    const blob = new Blob([getPlainText(piece, currentMode)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${piece.id || "ascii-art"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (!lightbox.hidden) {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") openLightbox(activeIndex - 1);
      if (e.key === "ArrowRight") openLightbox(activeIndex + 1);
    } else if (!studioModal.hidden && e.key === "Escape") {
      closeStudio();
    }
  });

  // Local Studio Converter
  function openStudio() {
    studioModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeStudio() {
    studioModal.hidden = true;
    document.body.style.overflow = "";
  }

  openStudioBtn.addEventListener("click", openStudio);
  document.querySelectorAll("[data-close-studio]").forEach((el) => {
    el.addEventListener("click", closeStudio);
  });

  function convertImageElement(img, cols, contrast) {
    const charAspect = 0.52;
    const rows = Math.max(12, Math.round(cols * (img.naturalHeight / img.naturalWidth) * charAspect));
    const canvas = document.createElement("canvas");
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, cols, rows);
    const { data } = ctx.getImageData(0, 0, cols, rows);

    const lumas = [];
    for (let i = 0; i < data.length; i += 4) {
      lumas.push((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255);
    }
    const sorted = [...lumas].sort((a, b) => a - b);
    const lo = sorted[Math.floor(0.02 * sorted.length)] || 0;
    const hi = sorted[Math.floor(0.98 * sorted.length)] || 1;
    const span = Math.max(0.05, hi - lo);
    const maxIdx = RAMP.length - 1;

    const dark = [];
    const light = [];
    const colors = [];

    for (let y = 0; y < rows; y++) {
      let dLine = "";
      let lLine = "";
      let cLine = "";
      for (let x = 0; x < cols; x++) {
        const idx = (y * cols + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        let norm = (luma - lo) / span;
        norm = Math.max(0, Math.min(1, (norm - 0.5) * contrast + 0.5));
        const di = Math.round(norm * maxIdx);
        dLine += RAMP[di];
        lLine += RAMP[maxIdx - di];
        const rh = Math.min(15, Math.floor((r * 1.06) / 17)).toString(16);
        const gh = Math.min(15, Math.floor((g * 1.06) / 17)).toString(16);
        const bh = Math.min(15, Math.floor((b * 1.06) / 17)).toString(16);
        cLine += rh + gh + bh;
      }
      dark.push(dLine);
      light.push(lLine);
      colors.push(cLine);
    }

    return {
      id: `studio-${Date.now()}`,
      numeral: String(pieces.length + 1),
      title: "Studio Study",
      subtitle: "Converted locally in browser",
      location: "Preview",
      orientation: img.naturalWidth > img.naturalHeight ? "landscape" : "portrait",
      cols,
      rows,
      dark,
      light,
      colors,
    };
  }

  function updateStudioPreview() {
    if (!studioImage) return;
    const cols = Number(studioWidth.value);
    const contrast = Number(studioContrast.value);
    studioResult = convertImageElement(studioImage, cols, contrast);
    renderPieceContent(studioPreview, studioResult, currentMode);
    studioAddBtn.disabled = false;
    studioCopyBtn.disabled = false;
  }

  studioFile.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      studioImage = img;
      URL.revokeObjectURL(url);
      updateStudioPreview();
    };
    img.src = url;
  });

  studioWidth.addEventListener("input", () => {
    studioWidthVal.textContent = studioWidth.value;
    updateStudioPreview();
  });

  studioContrast.addEventListener("input", () => {
    studioContrastVal.textContent = studioContrast.value;
    updateStudioPreview();
  });

  studioAddBtn.addEventListener("click", () => {
    if (!studioResult) return;
    pieces.push(studioResult);
    renderGallery();
    closeStudio();
  });

  studioCopyBtn.addEventListener("click", async () => {
    if (!studioResult) return;
    try {
      await navigator.clipboard.writeText(getPlainText(studioResult, currentMode));
      const prev = studioCopyBtn.textContent;
      studioCopyBtn.textContent = "Copied!";
      setTimeout(() => (studioCopyBtn.textContent = prev), 1500);
    } catch {
      studioCopyBtn.textContent = "Copy failed";
    }
  });

  // Initial render
  setMode(currentMode);
})();
