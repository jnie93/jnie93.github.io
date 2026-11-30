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

  // =========================================================================
  // Goals & Horizons (Monthly, Quarterly, Yearly)
  // =========================================================================
  const GOALS_STORAGE_KEY = "compass-hwpl-goals-v1";
  const VIEW_STORAGE_KEY = "compass-hwpl-view";

  const HORIZON_PROMPTS = {
    monthly: [
      {
        id: "theme",
        title: "Theme & Focus",
        hint: "What one word or intention anchors this month?",
        placeholder: "e.g. Consistency over intensity, slowing down, shipping…",
      },
      {
        id: "win",
        title: "What makes this month a win?",
        hint: "Looking back on the last day of the month, what will matter most?",
        placeholder: "Write 2–3 outcomes or feelings that would make this month meaningful…",
      },
      {
        id: "reflection",
        title: "Monthly Reflection",
        hint: "What went well, what surprised you, and what are you carrying forward?",
        placeholder: "Capture lessons learned and moments worth remembering…",
      },
    ],
    quarterly: [
      {
        id: "bets",
        title: "Big Bets This Quarter",
        hint: "What are the 2–3 high-leverage shifts you want to make in these 90 days?",
        placeholder: "Name the major milestones or projects you are committing to…",
      },
      {
        id: "systems",
        title: "Habits & Systems",
        hint: "What weekly rhythms or boundaries will make these goals inevitable?",
        placeholder: "e.g. Morning runs 3x/week, Sunday planning, no screens after 10pm…",
      },
      {
        id: "review",
        title: "Quarterly Review",
        hint: "What worked, what drained you, and what should you drop next quarter?",
        placeholder: "Reflect honestly on momentum and course corrections…",
      },
    ],
    yearly: [
      {
        id: "northstar",
        title: "North Star for the Year",
        hint: "If this year were a chapter in your life, what would its title be?",
        placeholder: "Describe the overarching direction and energy you want for this year…",
      },
      {
        id: "pillars",
        title: "Health · Work · Play · Love Vision",
        hint: "How do you want each of your four life gauges to feel by year's end?",
        placeholder: "Sketch a vivid picture of balance across Health, Work, Play, and Love…",
      },
      {
        id: "milestones",
        title: "Year-in-Review & Milestones",
        hint: "Collect proud moments, breakthroughs, and turning points throughout the year.",
        placeholder: "Add highlights and reflections as the year unfolds…",
      },
    ],
  };

  const GOAL_STATUS_LABELS = {
    not_started: "Not Started",
    in_progress: "In Progress",
    completed: "Completed",
  };

  const PILLAR_NAMES = {
    health: "Health",
    work: "Work",
    play: "Play",
    love: "Love",
    general: "General",
  };

  // Goals DOM references
  const viewTabBtns = document.querySelectorAll("[data-view-tab]");
  const viewJournal = document.getElementById("view-journal");
  const viewGoals = document.getElementById("view-goals");

  const horizonTabBtns = document.querySelectorAll("[data-horizon]");
  const periodPrevBtn = document.getElementById("period-prev");
  const periodNextBtn = document.getElementById("period-next");
  const periodTodayBtn = document.getElementById("period-today");
  const periodLabelEl = document.getElementById("period-label");
  const horizonPeriodBadge = document.getElementById("horizon-period-badge");
  const horizonAvgPct = document.getElementById("horizon-avg-pct");
  const horizonGoalCount = document.getElementById("horizon-goal-count");
  const horizonAvgBar = document.getElementById("horizon-avg-bar");

  const promptsGrid = document.getElementById("prompts-grid");
  const promptsSavedState = document.getElementById("prompts-saved-state");

  const goalForm = document.getElementById("goal-form");
  const goalTitleInput = document.getElementById("goal-title-input");
  const goalPillarInput = document.getElementById("goal-pillar-input");
  const goalWhyInput = document.getElementById("goal-why-input");
  const goalPeriodHint = document.getElementById("goal-period-hint");

  const goalFilterBtns = document.querySelectorAll("[data-goal-filter]");
  const goalsListEl = document.getElementById("goals-list");

  function loadGoalsStore() {
    try {
      const raw = localStorage.getItem(GOALS_STORAGE_KEY);
      if (!raw) return { goals: [], prompts: {} };
      const parsed = JSON.parse(raw);
      return {
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        prompts: parsed.prompts && typeof parsed.prompts === "object" ? parsed.prompts : {},
      };
    } catch {
      return { goals: [], prompts: {} };
    }
  }

  let goalsStore = loadGoalsStore();

  function persistGoalsStore() {
    localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goalsStore));
  }

  // Horizon & period state
  const nowDate = new Date();
  let activeHorizon = "monthly";
  let periodYear = nowDate.getFullYear();
  let periodMonth = nowDate.getMonth(); // 0..11
  let periodQuarter = Math.floor(nowDate.getMonth() / 3) + 1; // 1..4
  let activeGoalFilter = "all";
  const openProgressComposers = new Set();

  function currentPeriodKey() {
    if (activeHorizon === "monthly") {
      return `monthly:${periodYear}-${String(periodMonth + 1).padStart(2, "0")}`;
    }
    if (activeHorizon === "quarterly") {
      return `quarterly:${periodYear}-Q${periodQuarter}`;
    }
    return `yearly:${periodYear}`;
  }

  function formatPeriodLabel(horizon = activeHorizon, y = periodYear, m = periodMonth, q = periodQuarter) {
    if (horizon === "monthly") {
      return new Date(y, m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    }
    if (horizon === "quarterly") {
      return `Q${q} ${y}`;
    }
    return String(y);
  }

  function formatPeriodKeyLabel(key) {
    const [horizon, val] = String(key).split(":");
    if (horizon === "monthly" && val) {
      const [y, m] = val.split("-").map(Number);
      return formatPeriodLabel("monthly", y, m - 1, 1);
    }
    if (horizon === "quarterly" && val) {
      const [y, qPart] = val.split("-Q");
      return `Q${qPart} ${y}`;
    }
    return val || key;
  }

  function stepPeriod(delta) {
    if (activeHorizon === "monthly") {
      const d = new Date(periodYear, periodMonth + delta, 1);
      periodYear = d.getFullYear();
      periodMonth = d.getMonth();
      periodQuarter = Math.floor(periodMonth / 3) + 1;
    } else if (activeHorizon === "quarterly") {
      const totalQ = periodYear * 4 + (periodQuarter - 1) + delta;
      periodYear = Math.floor(totalQ / 4);
      periodQuarter = ((totalQ % 4) + 4) % 4 + 1;
      periodMonth = (periodQuarter - 1) * 3;
    } else {
      periodYear += delta;
    }
    renderGoalsView();
  }

  function resetToCurrentPeriod() {
    const n = new Date();
    periodYear = n.getFullYear();
    periodMonth = n.getMonth();
    periodQuarter = Math.floor(n.getMonth() / 3) + 1;
    renderGoalsView();
  }

  // View Switcher
  function setActiveView(view) {
    const isGoals = view === "goals";
    viewJournal.hidden = isGoals;
    viewGoals.hidden = !isGoals;
    viewTabBtns.forEach((btn) => {
      const active = btn.dataset.viewTab === view;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    localStorage.setItem(VIEW_STORAGE_KEY, view);
    if (isGoals) {
      renderGoalsView();
    }
  }

  viewTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => setActiveView(btn.dataset.viewTab));
  });

  horizonTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeHorizon = btn.dataset.horizon;
      horizonTabBtns.forEach((b) => {
        const active = b.dataset.horizon === activeHorizon;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      renderGoalsView();
    });
  });

  periodPrevBtn.addEventListener("click", () => stepPeriod(-1));
  periodNextBtn.addEventListener("click", () => stepPeriod(1));
  periodTodayBtn.addEventListener("click", resetToCurrentPeriod);

  goalFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeGoalFilter = btn.dataset.goalFilter;
      goalFilterBtns.forEach((b) => {
        b.classList.toggle("active", b.dataset.goalFilter === activeGoalFilter);
      });
      renderGoalsList();
    });
  });

  // Guided Prompts Renderer (auto-saves per horizon + period)
  let promptSaveTimer = null;

  function renderPrompts() {
    const key = currentPeriodKey();
    const saved = goalsStore.prompts[key] || {};
    const prompts = HORIZON_PROMPTS[activeHorizon] || [];

    promptsGrid.innerHTML = "";
    prompts.forEach((p) => {
      const card = document.createElement("div");
      card.className = "prompt-card";
      card.innerHTML = `
        <div>
          <h3 class="prompt-title">${p.title}</h3>
          <p class="prompt-hint">${p.hint}</p>
        </div>
        <textarea class="pillar-note prompt-textarea" placeholder="${p.placeholder}" aria-label="${p.title}"></textarea>
      `;

      const textarea = card.querySelector("textarea");
      textarea.value = saved[p.id] || "";

      textarea.addEventListener("input", () => {
        if (!goalsStore.prompts[key]) goalsStore.prompts[key] = {};
        goalsStore.prompts[key][p.id] = textarea.value;
        persistGoalsStore();
        promptsSavedState.textContent = "Saving…";
        clearTimeout(promptSaveTimer);
        promptSaveTimer = setTimeout(() => {
          promptsSavedState.textContent = "Saved locally";
        }, 350);
      });

      promptsGrid.appendChild(card);
    });
  }

  // Add Goal
  goalForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = goalTitleInput.value.trim();
    if (!title) {
      goalTitleInput.focus();
      showToast("Enter a goal title first");
      return;
    }

    const newGoal = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      horizon: activeHorizon,
      periodKey: currentPeriodKey(),
      title,
      pillar: goalPillarInput.value || "general",
      why: goalWhyInput.value.trim(),
      status: "in_progress",
      progress: 0,
      updates: [],
      createdAt: new Date().toISOString(),
    };

    goalsStore.goals.unshift(newGoal);
    persistGoalsStore();
    goalTitleInput.value = "";
    goalWhyInput.value = "";
    renderGoalsSummary();
    renderGoalsList();
    showToast(`Added goal to ${formatPeriodLabel()}`);
  });

  function renderGoalsSummary() {
    const key = currentPeriodKey();
    const periodGoals = goalsStore.goals.filter((g) => g.periodKey === key);
    const label = formatPeriodLabel();

    periodLabelEl.textContent = label;
    goalPeriodHint.textContent = `Adding to ${label}`;
    horizonPeriodBadge.textContent = `${activeHorizon.charAt(0).toUpperCase() + activeHorizon.slice(1)} Horizon`;

    const count = periodGoals.length;
    const completedCount = periodGoals.filter((g) => g.status === "completed" || g.progress >= 100).length;
    const avg =
      count === 0
        ? 0
        : Math.round(periodGoals.reduce((sum, g) => sum + Number(g.progress || 0), 0) / count);

    horizonAvgPct.textContent = `${avg}%`;
    horizonGoalCount.textContent =
      count === 0
        ? "0 goals"
        : `${completedCount}/${count} complete`;
    horizonAvgBar.style.width = `${avg}%`;
  }

  function renderGoalsList() {
    const key = currentPeriodKey();
    const periodGoals = goalsStore.goals.filter((g) => g.periodKey === key);
    const filtered =
      activeGoalFilter === "all"
        ? periodGoals
        : periodGoals.filter((g) => g.pillar === activeGoalFilter);

    if (periodGoals.length === 0) {
      goalsListEl.innerHTML = `
        <div class="journal-empty">
          <h3>No ${activeHorizon} goals for ${escapeHtml(formatPeriodLabel())} yet</h3>
          <p>Add a goal above to start tracking your progress and writing updates for this period.</p>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      goalsListEl.innerHTML = `
        <div class="journal-empty">
          <h3>No ${escapeHtml(PILLAR_NAMES[activeGoalFilter] || activeGoalFilter)} goals</h3>
          <p>Switch the filter to "All" or add a new goal under this pillar.</p>
        </div>
      `;
      return;
    }

    goalsListEl.innerHTML = "";

    filtered.forEach((goal) => {
      const card = document.createElement("article");
      card.className = `goal-card${goal.status === "completed" ? " completed" : ""}`;
      card.dataset.pillar = goal.pillar || "general";

      const statusOptions = Object.entries(GOAL_STATUS_LABELS)
        .map(
          ([val, text]) =>
            `<option value="${val}"${goal.status === val ? " selected" : ""}>${text}</option>`
        )
        .join("");

      const updates = Array.isArray(goal.updates) ? goal.updates : [];
      const isComposerOpen = openProgressComposers.has(goal.id);

      const updatesHtml = updates.length
        ? `
          <div class="progress-log">
            <span class="progress-log-title">Progress Log (${updates.length})</span>
            ${updates
              .map(
                (u) => `
              <div class="progress-item">
                <div class="progress-item-head">
                  <span class="progress-item-date">${escapeHtml(formatDisplayDate(u.date, u.createdAt))}</span>
                  <button type="button" class="entry-action-btn danger" data-del-update="${u.id}">Remove</button>
                </div>
                <p class="progress-item-text">${escapeHtml(u.text)}</p>
              </div>
            `
              )
              .join("")}
          </div>
        `
        : "";

      card.innerHTML = `
        <div class="goal-card-head">
          <div>
            <div class="goal-badges">
              <span class="goal-pillar-pill">${escapeHtml(PILLAR_NAMES[goal.pillar] || "General")}</span>
              <select class="goal-status-select" aria-label="Goal status">${statusOptions}</select>
            </div>
            <h3 class="goal-title">${escapeHtml(goal.title)}</h3>
            ${goal.why ? `<p class="goal-why">${escapeHtml(goal.why)}</p>` : ""}
          </div>
          <div class="entry-meta-right">
            <button type="button" class="entry-action-btn" data-action="toggle-log">${isComposerOpen ? "Close Note" : "+ Log Progress"}</button>
            <button type="button" class="entry-action-btn danger" data-action="delete-goal">Delete</button>
          </div>
        </div>

        <div class="goal-progress-row">
          <input class="goal-slider" type="range" min="0" max="100" step="5" value="${Number(goal.progress || 0)}" aria-label="Goal progress percentage" />
          <span class="goal-pct">${Number(goal.progress || 0)}%</span>
        </div>

        <div class="progress-composer"${isComposerOpen ? "" : " hidden"}>
          <textarea class="pillar-note" placeholder="Write a progress update—what moved forward, what got in the way, or what's next?" aria-label="Progress update note"></textarea>
          <div class="progress-composer-actions">
            <button type="button" class="ghost-btn" data-action="cancel-log">Cancel</button>
            <button type="button" class="primary-btn" data-action="save-log">Save Update</button>
          </div>
        </div>

        ${updatesHtml}
      `;

      // Status select
      const statusSelect = card.querySelector(".goal-status-select");
      const slider = card.querySelector(".goal-slider");
      const pctEl = card.querySelector(".goal-pct");

      statusSelect.addEventListener("change", () => {
        goal.status = statusSelect.value;
        if (goal.status === "completed") {
          goal.progress = 100;
        } else if (goal.status === "not_started") {
          goal.progress = 0;
        } else if (goal.progress === 0 || goal.progress === 100) {
          goal.progress = 25;
        }
        persistGoalsStore();
        renderGoalsSummary();
        renderGoalsList();
      });

      slider.addEventListener("input", () => {
        const val = Number(slider.value);
        goal.progress = val;
        pctEl.textContent = `${val}%`;
        if (val === 100) {
          goal.status = "completed";
        } else if (val === 0) {
          goal.status = "not_started";
        } else {
          goal.status = "in_progress";
        }
        statusSelect.value = goal.status;
        card.classList.toggle("completed", goal.status === "completed");
        persistGoalsStore();
        renderGoalsSummary();
      });

      // Toggle progress composer
      const toggleBtn = card.querySelector('[data-action="toggle-log"]');
      const composer = card.querySelector(".progress-composer");
      const logTextarea = composer.querySelector("textarea");

      toggleBtn.addEventListener("click", () => {
        if (openProgressComposers.has(goal.id)) {
          openProgressComposers.delete(goal.id);
        } else {
          openProgressComposers.add(goal.id);
        }
        renderGoalsList();
      });

      card.querySelector('[data-action="cancel-log"]').addEventListener("click", () => {
        openProgressComposers.delete(goal.id);
        renderGoalsList();
      });

      card.querySelector('[data-action="save-log"]').addEventListener("click", () => {
        const text = logTextarea.value.trim();
        if (!text) {
          logTextarea.focus();
          showToast("Write a short progress note first");
          return;
        }
        if (!Array.isArray(goal.updates)) goal.updates = [];
        goal.updates.unshift({
          id: `upd-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          date: todayIso(),
          createdAt: new Date().toISOString(),
          text,
        });
        openProgressComposers.delete(goal.id);
        persistGoalsStore();
        renderGoalsList();
        showToast("Progress note logged");
      });

      // Delete individual progress update
      card.querySelectorAll("[data-del-update]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const uid = btn.dataset.delUpdate;
          goal.updates = (goal.updates || []).filter((u) => u.id !== uid);
          persistGoalsStore();
          renderGoalsList();
          showToast("Progress note removed");
        });
      });

      // Delete goal
      card.querySelector('[data-action="delete-goal"]').addEventListener("click", () => {
        if (!window.confirm(`Delete goal "${goal.title}"?`)) return;
        goalsStore.goals = goalsStore.goals.filter((g) => g.id !== goal.id);
        openProgressComposers.delete(goal.id);
        persistGoalsStore();
        renderGoalsSummary();
        renderGoalsList();
        showToast("Goal deleted");
      });

      goalsListEl.appendChild(card);
    });
  }

  function renderGoalsView() {
    renderGoalsSummary();
    renderPrompts();
    renderGoalsList();
  }

  function goalsToMarkdown() {
    const sections = [];
    const periodKeys = new Set([
      ...Object.keys(goalsStore.prompts),
      ...goalsStore.goals.map((g) => g.periodKey),
    ]);

    const sortedKeys = [...periodKeys].sort().reverse();
    sortedKeys.forEach((key) => {
      const [horizon] = key.split(":");
      const label = formatPeriodKeyLabel(key);
      const savedPrompts = goalsStore.prompts[key] || {};
      const periodGoals = goalsStore.goals.filter((g) => g.periodKey === key);
      const hasPromptText = Object.values(savedPrompts).some((v) => v && v.trim());

      if (!hasPromptText && periodGoals.length === 0) return;

      const lines = [`## ${horizon.toUpperCase()} — ${label}`, ""];
      const promptDefs = HORIZON_PROMPTS[horizon] || [];
      promptDefs.forEach((p) => {
        const val = (savedPrompts[p.id] || "").trim();
        if (val) {
          lines.push(`### ${p.title}`, val, "");
        }
      });

      if (periodGoals.length > 0) {
        lines.push("### Goals", "");
        periodGoals.forEach((g) => {
          const check = g.status === "completed" ? "x" : " ";
          lines.push(`- [${check}] **${g.title}** (${PILLAR_NAMES[g.pillar] || "General"} · ${g.progress}%)`);
          if (g.why) lines.push(`  - *Why:* ${g.why}`);
          (g.updates || []).forEach((u) => {
            lines.push(`  - *${u.date}:* ${u.text}`);
          });
        });
        lines.push("");
      }

      sections.push(lines.join("\n"));
    });

    return sections;
  }

  // Export Markdown (Journal + Goals)
  exportMdBtn.addEventListener("click", () => {
    const goalSections = goalsToMarkdown();
    if (entries.length === 0 && goalSections.length === 0) {
      showToast("Nothing to export yet");
      return;
    }

    const parts = ["# Compass — Health · Work · Play · Love", ""];
    if (entries.length > 0) {
      parts.push("# Journal Archive", "", ...entries.map((entry) => entryToMarkdown(entry)));
    }
    if (goalSections.length > 0) {
      parts.push("# Goals & Horizons", "", ...goalSections);
    }

    const blob = new Blob([parts.join("\n---\n\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `compass-export-${todayIso()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported Markdown");
  });

  // Backup JSON (Journal + Goals)
  exportJsonBtn.addEventListener("click", () => {
    if (entries.length === 0 && goalsStore.goals.length === 0 && Object.keys(goalsStore.prompts).length === 0) {
      showToast("Nothing to back up yet");
      return;
    }
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      entries,
      goalsStore,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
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

  // Restore JSON (supports v1 array backups and v2 full backups)
  importJsonInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incomingEntries = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.entries)
            ? parsed.entries
            : [];
        const incomingGoals =
          parsed && parsed.goalsStore && Array.isArray(parsed.goalsStore.goals)
            ? parsed.goalsStore.goals
            : [];
        const incomingPrompts =
          parsed && parsed.goalsStore && parsed.goalsStore.prompts && typeof parsed.goalsStore.prompts === "object"
            ? parsed.goalsStore.prompts
            : {};

        const validEntries = incomingEntries.filter(
          (item) => item && item.ratings && item.notes && typeof item.date === "string"
        );
        const existingEntryIds = new Set(entries.map((item) => item.id));
        validEntries.forEach((item) => {
          if (!existingEntryIds.has(item.id)) entries.push(item);
        });
        entries.sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return (b.createdAt || "").localeCompare(a.createdAt || "");
        });
        persistEntries();

        const existingGoalIds = new Set(goalsStore.goals.map((g) => g.id));
        incomingGoals.forEach((g) => {
          if (g && g.id && !existingGoalIds.has(g.id)) goalsStore.goals.push(g);
        });
        Object.entries(incomingPrompts).forEach(([k, val]) => {
          goalsStore.prompts[k] = { ...(goalsStore.prompts[k] || {}), ...(val || {}) };
        });
        persistGoalsStore();

        renderAll();
        renderGoalsView();
        showToast("Backup restored");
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
  renderGoalsView();
  const savedView = localStorage.getItem(VIEW_STORAGE_KEY);
  if (savedView === "goals") {
    setActiveView("goals");
  }
})();

