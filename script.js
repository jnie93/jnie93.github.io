(() => {
  const STORAGE_KEY = "compass-hwpl-entries-v1";
  const THEME_KEY = "compass-hwpl-theme";

  const PILLARS = [
    {
      id: "health",
      name: "Health",
      prompt: "Body, sleep, movement, nourishment, and energy",
      placeholder: "How did your body and energy feel? Sleep, movement, food, rest…",
    },
    {
      id: "work",
      name: "Work",
      prompt: "Craft, momentum, focus, and meaningful contribution",
      placeholder: "What felt energizing or draining in your work and projects?",
    },
    {
      id: "play",
      name: "Play",
      prompt: "Curiosity, joy, hobbies, and time without an agenda",
      placeholder: "Where did you find lightness, fun, creativity, or true play?",
    },
    {
      id: "love",
      name: "Love",
      prompt: "Connection, warmth, presence with people you care about",
      placeholder: "How connected did you feel to loved ones, friends, and community?",
    },
  ];

  const SCALE_LABELS = ["Empty", "Low", "Steady", "Full", "Overflowing"];

  // DOM references
  const pillarsGrid = document.getElementById("pillars-grid");
  const form = document.getElementById("checkin-form");
  const entryDateInput = document.getElementById("entry-date");
  const entryTitleInput = document.getElementById("entry-title");
  const saveEntryBtn = document.getElementById("save-entry-btn");
  const resetFormBtn = document.getElementById("reset-form-btn");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");
  const formStatus = document.getElementById("form-status");

  const liveTotalEl = document.getElementById("live-total");
  const radarShape = document.getElementById("radar-shape");
  const radarDots = {
    health: document.getElementById("dot-health"),
    work: document.getElementById("dot-work"),
    play: document.getElementById("dot-play"),
    love: document.getElementById("dot-love"),
  };
  const legendEls = {
    health: document.getElementById("legend-health"),
    work: document.getElementById("legend-work"),
    play: document.getElementById("legend-play"),
    love: document.getElementById("legend-love"),
  };

  const trendsSection = document.getElementById("trends-section");
  const trendsCount = document.getElementById("trends-count");
  const averagesList = document.getElementById("averages-list");
  const sparklineWrap = document.getElementById("sparkline-wrap");

  const journalList = document.getElementById("journal-list");
  const journalSearch = document.getElementById("journal-search");

  const exportMdBtn = document.getElementById("export-md-btn");
  const exportJsonBtn = document.getElementById("export-json-btn");
  const importJsonInput = document.getElementById("import-json-input");
  const themeToggle = document.getElementById("theme-toggle");
  const themeIcon = document.getElementById("theme-icon");
  const toastEl = document.getElementById("toast");

  // State
  let entries = loadEntries();
  let draftRatings = { health: 2, work: 2, play: 2, love: 2 };
  let draftNotes = { health: "", work: "", play: "", love: "" };
  let editingId = null;
  let searchQuery = "";
  let toastTimer = null;

  function todayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistEntries() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDisplayDate(dateStr, createdAt) {
    const parts = (dateStr || "").split("-").map(Number);
    let dateObj;
    if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
      dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
    } else {
      dateObj = new Date(createdAt || Date.now());
    }

    const formatted = dateObj.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "short",
      day: "numeric",
    });

    if (createdAt) {
      const timeStr = new Date(createdAt).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });
      return `${formatted} · ${timeStr}`;
    }
    return formatted;
  }

  function formatShortDate(dateStr) {
    const parts = (dateStr || "").split("-").map(Number);
    if (parts.length !== 3) return dateStr || "";
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function totalScore(ratings) {
    return (
      Number(ratings.health || 0) +
      Number(ratings.work || 0) +
      Number(ratings.play || 0) +
      Number(ratings.love || 0)
    );
  }

  // Theme handling
  function applyTheme(theme) {
    document.body.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    themeIcon.textContent = theme === "evening" ? "☀" : "☾";
    themeToggle.setAttribute(
      "aria-label",
      theme === "evening" ? "Switch to Paper light theme" : "Switch to Evening dark theme"
    );
  }

  const savedTheme = localStorage.getItem(THEME_KEY) || "paper";
  applyTheme(savedTheme);

  themeToggle.addEventListener("click", () => {
    const next = document.body.getAttribute("data-theme") === "evening" ? "paper" : "evening";
    applyTheme(next);
  });

  // Live SVG Balance Compass
  function updateCompass() {
    const cx = 120;
    const cy = 120;
    const maxR = 76;
    const minR = 7; // keep 0 visibly anchored near center

    const radiusFor = (val) => (val <= 0 ? minR : (val / 4) * maxR);

    const pts = {
      health: { x: cx, y: cy - radiusFor(draftRatings.health) },
      work: { x: cx + radiusFor(draftRatings.work), y: cy },
      play: { x: cx, y: cy + radiusFor(draftRatings.play) },
      love: { x: cx - radiusFor(draftRatings.love), y: cy },
    };

    const poly = [
      `${pts.health.x},${pts.health.y}`,
      `${pts.work.x},${pts.work.y}`,
      `${pts.play.x},${pts.play.y}`,
      `${pts.love.x},${pts.love.y}`,
    ].join(" ");

    radarShape.setAttribute("points", poly);

    PILLARS.forEach(({ id }) => {
      radarDots[id].setAttribute("cx", pts[id].x);
      radarDots[id].setAttribute("cy", pts[id].y);
      legendEls[id].textContent = String(draftRatings[id]);
    });

    liveTotalEl.textContent = `${totalScore(draftRatings)} / 16`;
  }

  // Render the 4 Pillar Composer Cards
  function renderComposer() {
    pillarsGrid.innerHTML = "";

    PILLARS.forEach((pillar) => {
      const val = draftRatings[pillar.id];
      const card = document.createElement("div");
      card.className = "pillar-card";
      card.dataset.pillar = pillar.id;

      const segmentsHtml = [1, 2, 3, 4]
        .map((step) => `<span class="gauge-seg${val >= step ? " filled" : ""}"></span>`)
        .join("");

      const buttonsHtml = [0, 1, 2, 3, 4]
        .map(
          (step) =>
            `<button type="button" class="rate-btn${val === step ? " active" : ""}" data-rate="${step}" aria-pressed="${val === step}" aria-label="Rate ${pillar.name} ${step} out of 4 (${SCALE_LABELS[step]})">${step}</button>`
        )
        .join("");

      card.innerHTML = `
        <div class="pillar-head">
          <div>
            <div class="pillar-title-row">
              <span class="pillar-dot" aria-hidden="true"></span>
              <h3 class="pillar-name">${pillar.name}</h3>
            </div>
            <p class="pillar-prompt">${pillar.prompt}</p>
          </div>
          <div class="pillar-readout">
            <span class="pillar-num" data-readout-num>${val} / 4</span>
            <span class="pillar-descriptor" data-readout-label>${SCALE_LABELS[val]}</span>
          </div>
        </div>

        <div class="rating-block" role="group" aria-label="${pillar.name} rating from 0 to 4">
          <div class="gauge-track" aria-hidden="true">${segmentsHtml}</div>
          <div class="rating-buttons">${buttonsHtml}</div>
        </div>

        <textarea
          class="pillar-note"
          id="note-${pillar.id}"
          rows="4"
          placeholder="${pillar.placeholder}"
          aria-label="${pillar.name} reflection paragraph"
        ></textarea>
      `;

      const textarea = card.querySelector("textarea");
      textarea.value = draftNotes[pillar.id] || "";

      textarea.addEventListener("input", () => {
        draftNotes[pillar.id] = textarea.value;
      });

      const rateButtons = card.querySelectorAll(".rate-btn");
      const segs = card.querySelectorAll(".gauge-seg");
      const numEl = card.querySelector("[data-readout-num]");
      const labelEl = card.querySelector("[data-readout-label]");

      rateButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
          const nextVal = Number(btn.dataset.rate);
          draftRatings[pillar.id] = nextVal;

          rateButtons.forEach((b) => {
            const active = Number(b.dataset.rate) === nextVal;
            b.classList.toggle("active", active);
            b.setAttribute("aria-pressed", String(active));
          });
          segs.forEach((seg, idx) => {
            seg.classList.toggle("filled", nextVal >= idx + 1);
          });
          numEl.textContent = `${nextVal} / 4`;
          labelEl.textContent = SCALE_LABELS[nextVal];
          updateCompass();
        });
      });

      pillarsGrid.appendChild(card);
    });

    updateCompass();
  }

  function resetDraft() {
    editingId = null;
    entryDateInput.value = todayIso();
    entryTitleInput.value = "";
    draftRatings = { health: 2, work: 2, play: 2, love: 2 };
    draftNotes = { health: "", work: "", play: "", love: "" };
    saveEntryBtn.textContent = "Save Journal Entry";
    cancelEditBtn.hidden = true;
    formStatus.textContent = "Saved locally in your browser · Nothing is sent to a server";
    renderComposer();
  }

  function startEdit(entry) {
    editingId = entry.id;
    entryDateInput.value = entry.date || todayIso();
    entryTitleInput.value = entry.title || "";
    draftRatings = {
      health: Number(entry.ratings.health ?? 0),
      work: Number(entry.ratings.work ?? 0),
      play: Number(entry.ratings.play ?? 0),
      love: Number(entry.ratings.love ?? 0),
    };
    draftNotes = {
      health: entry.notes.health || "",
      work: entry.notes.work || "",
      play: entry.notes.play || "",
      love: entry.notes.love || "",
    };
    saveEntryBtn.textContent = "Update Entry";
    cancelEditBtn.hidden = false;
    formStatus.textContent = `Editing entry from ${formatShortDate(entry.date)}`;
    renderComposer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const dateVal = entryDateInput.value || todayIso();
    const titleVal = entryTitleInput.value.trim();

    if (editingId) {
      const idx = entries.findIndex((item) => item.id === editingId);
      if (idx !== -1) {
        entries[idx] = {
          ...entries[idx],
          date: dateVal,
          title: titleVal,
          ratings: { ...draftRatings },
          notes: {
            health: draftNotes.health.trim(),
            work: draftNotes.work.trim(),
            play: draftNotes.play.trim(),
            love: draftNotes.love.trim(),
          },
          updatedAt: new Date().toISOString(),
        };
      }
      persistEntries();
      resetDraft();
      renderAll();
      showToast("Journal entry updated");
      return;
    }

    const newEntry = {
      id: `hwpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: dateVal,
      createdAt: new Date().toISOString(),
      title: titleVal,
      ratings: { ...draftRatings },
      notes: {
        health: draftNotes.health.trim(),
        work: draftNotes.work.trim(),
        play: draftNotes.play.trim(),
        love: draftNotes.love.trim(),
      },
    };

    entries.unshift(newEntry);
    // Keep sorted newest date first, then newest timestamp
    entries.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });

    persistEntries();
    resetDraft();
    renderAll();
    showToast("Check-in saved to journal");
  });

  resetFormBtn.addEventListener("click", () => {
    resetDraft();
    showToast("Form reset");
  });

  cancelEditBtn.addEventListener("click", () => {
    resetDraft();
    showToast("Edit cancelled");
  });

  // Trends & Sparkline
  function renderTrends() {
    if (entries.length === 0) {
      trendsSection.hidden = true;
      return;
    }

    trendsSection.hidden = false;
    trendsCount.textContent =
      entries.length === 1 ? "1 check-in" : `${entries.length} check-ins`;

    // Averages per pillar
    averagesList.innerHTML = PILLARS.map((pillar) => {
      const sum = entries.reduce((acc, item) => acc + Number(item.ratings[pillar.id] ?? 0), 0);
      const avg = sum / entries.length;
      const pct = (avg / 4) * 100;
      return `
        <div class="avg-row" data-pillar="${pillar.id}">
          <div class="avg-top">
            <span class="avg-name">${pillar.name}</span>
            <span class="avg-val">${avg.toFixed(1)} / 4</span>
          </div>
          <div class="avg-bar-track">
            <div class="avg-bar-fill" style="width:${pct.toFixed(1)}%"></div>
          </div>
        </div>
      `;
    }).join("");

    // Sparkline (chronological, up to last 14 entries)
    if (entries.length < 2) {
      sparklineWrap.innerHTML = `<p class="sparkline-empty">Add one more check-in to see your Health, Work, Play, and Love trends over time.</p>`;
      return;
    }

    const recent = [...entries].slice(0, 14).reverse();
    const w = 520;
    const h = 168;
    const padL = 24;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const xAt = (i) =>
      recent.length === 1 ? padL + plotW / 2 : padL + (i / (recent.length - 1)) * plotW;
    const yAt = (val) => padT + plotH - (val / 4) * plotH;

    const gridLines = [0, 1, 2, 3, 4]
      .map((level) => {
        const y = yAt(level);
        return `
          <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--border)" stroke-width="1" stroke-dasharray="${level === 0 ? "" : "3 3"}" />
          <text x="${padL - 8}" y="${y + 3}" text-anchor="end" fill="var(--muted)" font-family="var(--font-mono)" font-size="9">${level}</text>
        `;
      })
      .join("");

    const xLabels = recent
      .map((item, i) => {
        // Show first, last, and evenly spaced dates to avoid crowding
        const step = recent.length > 7 ? Math.ceil(recent.length / 6) : 1;
        if (i !== 0 && i !== recent.length - 1 && i % step !== 0) return "";
        return `<text x="${xAt(i)}" y="${h - 6}" text-anchor="middle" fill="var(--muted)" font-family="var(--font-mono)" font-size="9">${escapeHtml(formatShortDate(item.date))}</text>`;
      })
      .join("");

    const seriesColors = {
      health: "var(--health)",
      work: "var(--work)",
      play: "var(--play)",
      love: "var(--love)",
    };

    const lines = PILLARS.map((pillar) => {
      const points = recent.map((item, i) => `${xAt(i)},${yAt(Number(item.ratings[pillar.id] ?? 0))}`);
      const dots = recent
        .map((item, i) => {
          const val = Number(item.ratings[pillar.id] ?? 0);
          return `<circle cx="${xAt(i)}" cy="${yAt(val)}" r="3.2" fill="${seriesColors[pillar.id]}"><title>${pillar.name}: ${val}/4 (${formatShortDate(item.date)})</title></circle>`;
        })
        .join("");

      return `
        <polyline fill="none" stroke="${seriesColors[pillar.id]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${points.join(" ")}" opacity="0.88" />
        ${dots}
      `;
    }).join("");

    sparklineWrap.innerHTML = `
      <svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Trend chart of Health, Work, Play, and Love ratings over time">
        ${gridLines}
        ${xLabels}
        ${lines}
      </svg>
    `;
  }

  // Format a single entry as Markdown
  function entryToMarkdown(entry) {
    const heading = entry.title ? `${entry.date} — ${entry.title}` : entry.date;
    const total = totalScore(entry.ratings);
    const lines = [
      `## ${heading}`,
      `*Balance Score: ${total}/16 — Health ${entry.ratings.health}/4 · Work ${entry.ratings.work}/4 · Play ${entry.ratings.play}/4 · Love ${entry.ratings.love}/4*`,
      "",
    ];

    PILLARS.forEach((pillar) => {
      const val = entry.ratings[pillar.id];
      const note = entry.notes[pillar.id];
      lines.push(`### ${pillar.name} (${val}/4 — ${SCALE_LABELS[val]})`);
      lines.push(note ? note : "*No reflection recorded.*");
      lines.push("");
    });

    return lines.join("\n");
  }

  // Render Collated Journal Entries
  function renderJournal() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? entries.filter((entry) => {
          const haystack = [
            entry.date,
            entry.title,
            entry.notes.health,
            entry.notes.work,
            entry.notes.play,
            entry.notes.love,
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        })
      : entries;

    if (entries.length === 0) {
      journalList.innerHTML = `
        <div class="journal-empty">
          <h3>Your journal is ready</h3>
          <p>Rate Health, Work, Play, and Love above and save your first check-in to start building your archive.</p>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      journalList.innerHTML = `
        <div class="journal-empty">
          <h3>No matching entries</h3>
          <p>No journal entries matched "${escapeHtml(searchQuery)}".</p>
        </div>
      `;
      return;
    }

    journalList.innerHTML = "";

    filtered.forEach((entry) => {
      const article = document.createElement("article");
      article.className = "journal-entry";

      const total = totalScore(entry.ratings);
      const displayDate = formatDisplayDate(entry.date, entry.createdAt);
      const titleHtml = entry.title
        ? `<h3 class="entry-title">${escapeHtml(entry.title)}</h3>`
        : "";

      const scoresHtml = PILLARS.map((pillar) => {
        const val = Number(entry.ratings[pillar.id] ?? 0);
        const dots = [1, 2, 3, 4]
          .map((s) => `<span class="${val >= s ? "on" : ""}"></span>`)
          .join("");
        return `
          <div class="score-chip" data-pillar="${pillar.id}">
            <div class="score-chip-top">
              <span class="score-chip-name">${pillar.name}</span>
              <span class="score-chip-val">${val}/4</span>
            </div>
            <div class="score-dots" aria-hidden="true">${dots}</div>
          </div>
        `;
      }).join("");

      const reflectionsHtml = PILLARS.map((pillar) => {
        const val = Number(entry.ratings[pillar.id] ?? 0);
        const note = entry.notes[pillar.id] || "";
        return `
          <div class="reflection-block" data-pillar="${pillar.id}">
            <div class="reflection-head">
              <span class="reflection-label">${pillar.name}</span>
              <span class="reflection-rating">${val}/4 · ${SCALE_LABELS[val]}</span>
            </div>
            <p class="reflection-text${note ? "" : " muted"}">${note ? escapeHtml(note) : "No reflection written."}</p>
          </div>
        `;
      }).join("");

      article.innerHTML = `
        <div class="entry-header">
          <div>
            <time class="entry-date" datetime="${escapeHtml(entry.date)}">${escapeHtml(displayDate)}</time>
            ${titleHtml}
          </div>
          <div class="entry-meta-right">
            <span class="entry-total">${total} / 16</span>
            <button type="button" class="entry-action-btn" data-action="copy">Copy .md</button>
            <button type="button" class="entry-action-btn" data-action="edit">Edit</button>
            <button type="button" class="entry-action-btn danger" data-action="delete">Delete</button>
          </div>
        </div>
        <div class="entry-scores">${scoresHtml}</div>
        <div class="entry-reflections">${reflectionsHtml}</div>
      `;

      article.querySelector('[data-action="edit"]').addEventListener("click", () => {
        startEdit(entry);
      });

      article.querySelector('[data-action="copy"]').addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(entryToMarkdown(entry));
          showToast("Copied entry as Markdown");
        } catch {
          showToast("Could not copy to clipboard");
        }
      });

      article.querySelector('[data-action="delete"]').addEventListener("click", () => {
        if (!window.confirm(`Delete the journal entry from ${formatShortDate(entry.date)}?`)) {
          return;
        }
        entries = entries.filter((item) => item.id !== entry.id);
        if (editingId === entry.id) {
          resetDraft();
        }
        persistEntries();
        renderAll();
        showToast("Entry deleted");
      });

      journalList.appendChild(article);
    });
  }

  function renderAll() {
    renderTrends();
    renderJournal();
  }

  // Search
  journalSearch.addEventListener("input", () => {
    searchQuery = journalSearch.value;
    renderJournal();
  });

  // Export Markdown
  exportMdBtn.addEventListener("click", () => {
    if (entries.length === 0) {
      showToast("No entries to export yet");
      return;
    }
    const md = [
      "# Compass — Health · Work · Play · Love Journal",
      "",
      ...entries.map((entry) => entryToMarkdown(entry)),
    ].join("\n---\n\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `compass-journal-${todayIso()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported Markdown journal");
  });

  // Backup JSON
  exportJsonBtn.addEventListener("click", () => {
    if (entries.length === 0) {
      showToast("No entries to back up yet");
      return;
    }
    const blob = new Blob([JSON.stringify(entries, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `compass-backup-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded JSON backup");
  });

  // Restore JSON
  importJsonInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error("Invalid backup format");
        const valid = parsed.filter(
          (item) => item && item.ratings && item.notes && typeof item.date === "string"
        );
        const existingIds = new Set(entries.map((item) => item.id));
        const merged = [...entries];
        valid.forEach((item) => {
          if (!existingIds.has(item.id)) {
            merged.push(item);
          }
        });
        merged.sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return (b.createdAt || "").localeCompare(a.createdAt || "");
        });
        entries = merged;
        persistEntries();
        renderAll();
        showToast(`Restored ${valid.length} ${valid.length === 1 ? "entry" : "entries"}`);
      } catch {
        showToast("Could not read backup file");
      }
      importJsonInput.value = "";
    };
    reader.readAsText(file);
  });

  // Initialize
  entryDateInput.value = todayIso();
  renderComposer();
  renderAll();
})();
