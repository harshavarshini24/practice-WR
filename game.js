(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const hudLevel = document.getElementById("hud-level");
  const hudObjective = document.getElementById("hud-objective");
  const hudTimer = document.getElementById("hud-timer");
  const hudScore = document.getElementById("hud-score");
  const hudStatus = document.getElementById("hud-status");
  const startOverlay = document.getElementById("start-overlay");
  const overlayKicker = document.getElementById("overlay-kicker");
  const overlayTitle = document.getElementById("title-heading");
  const overlaySubtitle = document.getElementById("overlay-subtitle");
  const startBtn = document.getElementById("start-btn");
  const muteBtn = document.getElementById("mute-btn");
  const restartBtn = document.getElementById("restart-btn");
  const tutorialBanner = document.getElementById("tutorial-banner");
  const tutorialStepLabel = document.getElementById("tutorial-step-label");
  const tutorialText = document.getElementById("tutorial-text");
  const skipTutorialBtn = document.getElementById("skip-tutorial-btn");

  if (
    !canvas ||
    !hudLevel ||
    !hudObjective ||
    !hudTimer ||
    !hudScore ||
    !hudStatus ||
    !startOverlay ||
    !overlayKicker ||
    !overlayTitle ||
    !overlaySubtitle ||
    !startBtn ||
    !restartBtn
  ) {
    console.error("One or more required Laser Hall UI elements are missing.");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("2D canvas context could not be initialized.");
    return;
  }

  // Fixed virtual resolution so gameplay coordinates never stretch
  const WORLD_W = 1280;
  const WORLD_H = 720;
  const GRID_SIZE = 40;

  const GAME_STATES = Object.freeze({
    TITLE: "title",
    PLAYING: "playing",
    PAUSED: "paused",
    LEVEL_COMPLETE: "level_complete",
    GAME_OVER: "game_over",
  });

  const COLORS = {
    bgDark: "#060d1f",
    bgCenter: "#0b1933",
    gridMinor: "rgba(56, 189, 248, 0.06)",
    gridMajor: "rgba(56, 189, 248, 0.12)",
    wallFill: "#10203b",
    wallTop: "#1a3154",
    wallEdge: "rgba(0, 240, 255, 0.42)",
    wallShadow: "rgba(2, 6, 18, 0.65)",
    cyan: "#00f0ff",
    magenta: "#ff2a85",
    exitCore: "#a5f3fc",
    textMuted: "rgba(186, 230, 253, 0.65)",
    playerSuit: "#0c2240",
    playerRim: "#38bdf8",
    playerVisor: "#00f0ff",
  };

  const PLAYER_START = { x: 120, y: WORLD_H / 2 };

  const player = {
    x: PLAYER_START.x,
    y: PLAYER_START.y,
    radius: 15,
    speed: 260, // pixels per second
    facingX: 1,
    facingY: 0,
    moving: false,
  };

  const state = {
    mode: GAME_STATES.TITLE,
    level: 1,
    objective: "Reach the Exit",
    elapsedSeconds: 0,
    score: 0,
    levelStartScore: 0,
    status: "Press Start to enter the hall",
  };

  const TUTORIAL_STEPS = [
    { id: "move", text: "Move with WASD or Arrow keys." },
    { id: "approach", text: "Approach the glowing cyan switch." },
    { id: "press_e", text: "Press E to disable the laser gate." },
    { id: "watch", text: "Watch the beam turn off and check the timer ring." },
    { id: "cross", text: "Cross through the safe doorway now!" },
    { id: "exit", text: "Reach the Exit to complete Level 1." },
  ];

  const tutorial = {
    active: true,
    skipped: false,
    stepIndex: 0,
    watchTimer: 0,
  };

  let level2Failures = 0;
  let level2HintShown = false;

  function showHintBanner(label, text) {
    if (!tutorialBanner || !tutorialStepLabel || !tutorialText) return;
    tutorialStepLabel.textContent = label;
    tutorialText.textContent = text;
    tutorialBanner.classList.remove("hidden");
  }

  function updateTutorialUI() {
    if (!tutorialBanner || !tutorialStepLabel || !tutorialText) return;
    if (!tutorial.active || tutorial.skipped || state.mode !== GAME_STATES.PLAYING) {
      tutorialBanner.classList.add("hidden");
      return;
    }

    const step = TUTORIAL_STEPS[tutorial.stepIndex];
    if (!step) {
      tutorialBanner.classList.add("hidden");
      return;
    }

    tutorialStepLabel.textContent = `STEP ${tutorial.stepIndex + 1}/${TUTORIAL_STEPS.length}`;
    tutorialText.textContent = step.text;
    tutorialBanner.classList.remove("hidden");
  }

  function skipTutorial() {
    tutorial.skipped = true;
    tutorial.active = false;
    updateTutorialUI();
  }

  function resetTutorial() {
    if (state.level === 1 && !tutorial.skipped) {
      tutorial.active = true;
      tutorial.stepIndex = 0;
      tutorial.watchTimer = 0;
    } else {
      tutorial.active = false;
    }
    updateTutorialUI();
  }

  function updateTutorial(dt) {
    if (state.mode !== GAME_STATES.PLAYING) return;

    // Level 2 adaptive hint if player waits too long or repeatedly fails
    if (state.level === 2) {
      if (!level2HintShown && !areAllTargetsCollected() && (state.elapsedSeconds >= 18 || level2Failures >= 2)) {
        level2HintShown = true;
        showHintBanner("TIP", "Press E at the cyan switches to temporarily disable the linked lasers.");
      } else if (areAllTargetsCollected() && level2HintShown) {
        showHintBanner("EXIT OPEN", "Both nodes secured — head to the cyan Exit!");
      }
      return;
    }

    if (!tutorial.active || tutorial.skipped) {
      return;
    }

    const sw = SWITCHES[0];
    const current = TUTORIAL_STEPS[tutorial.stepIndex];
    if (!current) return;

    if (current.id === "move") {
      const moved = Math.hypot(player.x - PLAYER_START.x, player.y - PLAYER_START.y);
      if (moved > 42) {
        tutorial.stepIndex = 1;
        updateTutorialUI();
      }
    } else if (current.id === "approach") {
      if (sw && circleIntersectsCircle(player.x, player.y, player.radius, sw.x, sw.y, sw.interactRadius)) {
        tutorial.stepIndex = 2;
        updateTutorialUI();
      }
    } else if (current.id === "press_e") {
      if (sw && sw.activated) {
        tutorial.stepIndex = 3;
        tutorial.watchTimer = 0;
        updateTutorialUI();
      }
    } else if (current.id === "watch") {
      tutorial.watchTimer += dt;
      if (tutorial.watchTimer >= 0.85 || player.x > 660) {
        tutorial.stepIndex = 4;
        updateTutorialUI();
      }
    } else if (current.id === "cross") {
      if (player.x > 820) {
        tutorial.stepIndex = 5;
        updateTutorialUI();
      } else if (sw && !sw.activated) {
        // Guide player back to the switch if the gate turned back on
        tutorial.stepIndex = 1;
        updateTutorialUI();
      }
    }
  }

  // Optional browser-safe Web Audio sound effects
  let audioCtx = null;
  let isMuted = false;

  function ensureAudio() {
    if (isMuted) return null;
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return null;
      if (!audioCtx) {
        audioCtx = new AudioContextCtor();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, duration, type = "sine", volume = 0.08, delay = 0) {
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;
    try {
      const now = ctxAudio.currentTime + delay;
      const osc = ctxAudio.createOscillator();
      const gain = ctxAudio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctxAudio.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch {
      // Audio failure must never interrupt gameplay
    }
  }

  function playSound(kind) {
    if (isMuted) return;
    switch (kind) {
      case "switch":
        playTone(520, 0.09, "triangle", 0.08);
        playTone(740, 0.12, "triangle", 0.07, 0.06);
        break;
      case "node":
        playTone(620, 0.1, "sine", 0.08);
        playTone(930, 0.16, "sine", 0.07, 0.07);
        break;
      case "unlock":
        playTone(440, 0.12, "sine", 0.07);
        playTone(660, 0.14, "sine", 0.07, 0.08);
        playTone(880, 0.2, "sine", 0.08, 0.16);
        break;
      case "complete":
        playTone(523, 0.12, "triangle", 0.08);
        playTone(659, 0.12, "triangle", 0.08, 0.1);
        playTone(784, 0.14, "triangle", 0.08, 0.2);
        playTone(1046, 0.28, "triangle", 0.09, 0.3);
        break;
      case "hit":
        playTone(170, 0.24, "sawtooth", 0.08);
        playTone(120, 0.28, "sawtooth", 0.07, 0.08);
        break;
    }
  }

  function toggleMute() {
    isMuted = !isMuted;
    if (muteBtn) {
      muteBtn.setAttribute("aria-pressed", String(isMuted));
      muteBtn.textContent = isMuted ? "🔇 Muted" : "🔊 SFX";
    }
    if (!isMuted) {
      ensureAudio();
      playTone(660, 0.08, "sine", 0.05);
    }
  }

  const keys = new Set();
  let lastTimestamp = 0;
  let animTime = 0;
  let lastDisplayedSecond = -1;

  // Lightweight visual effects pool
  let particles = [];
  let rings = [];

  function spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const speed = 70 + Math.random() * 140;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.3,
        size: 2.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  function spawnRing(x, y, color, startRadius = 12, maxRadius = 72, duration = 0.45) {
    rings.push({ x, y, color, startRadius, maxRadius, life: 0, duration });
  }

  function updateEffects(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life += dt;
      if (r.life >= r.duration) {
        rings.splice(i, 1);
      }
    }
  }

  function drawEffects() {
    if (particles.length === 0 && rings.length === 0) return;
    ctx.save();

    for (const r of rings) {
      const t = r.life / r.duration;
      const radius = r.startRadius + (r.maxRadius - r.startRadius) * (1 - (1 - t) * (1 - t));
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, 1 - t) * 0.8;
      ctx.lineWidth = 3 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of particles) {
      const t = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  const PERIMETER_WALLS = [
    { x: 0, y: 0, w: WORLD_W, h: 36 },
    { x: 0, y: WORLD_H - 36, w: WORLD_W, h: 36 },
    { x: 0, y: 0, w: 36, h: WORLD_H },
    { x: WORLD_W - 36, y: 0, w: 36, h: WORLD_H },
  ];

  const LEVEL_DEFS = [
    {
      level: 1,
      start: { x: 120, y: WORLD_H / 2 },
      objectiveText: "Reach the Exit",
      walls: [
        ...PERIMETER_WALLS,
        { x: 330, y: 240, w: 60, h: 240 },
        { x: 782, y: 36, w: 36, h: 204 },
        { x: 782, y: 480, w: 36, h: 204 },
      ],
      emitters: [
        {
          id: "gate-1",
          x: 800,
          y: 240,
          targetX: 800,
          targetY: 480,
          color: COLORS.magenta,
          onDuration: 1,
          offDuration: 0,
          warningDuration: 0.75,
          phaseOffset: 0,
          state: "on",
          warningProgress: 0,
          active: true,
        },
      ],
      switches: [
        {
          id: "sw-gate-1",
          x: 560,
          y: 520,
          radius: 15,
          interactRadius: 56,
          linkedLaserId: "gate-1",
          duration: 8.0,
          remaining: 0,
          cooldown: 0,
          activated: false,
          color: COLORS.cyan,
        },
      ],
      targets: [],
      exit: { x: WORLD_W - 140, y: WORLD_H / 2 - 70, w: 80, h: 140 },
    },
    {
      level: 2,
      start: { x: 120, y: WORLD_H / 2 },
      objectiveText: "Secure Node A & Node B",
      walls: [
        ...PERIMETER_WALLS,
        // Upper and lower lab partitions guiding the player across both routes
        { x: 300, y: 260, w: 260, h: 36 },
        { x: 700, y: 424, w: 260, h: 36 },
      ],
      emitters: [
        {
          id: "l2-beam-1",
          x: 430,
          y: 296,
          targetX: 430,
          targetY: 684,
          color: COLORS.magenta,
          onDuration: 2.0,
          offDuration: 2.2,
          warningDuration: 0.85,
          phaseOffset: 0,
          state: "on",
          warningProgress: 0,
          active: true,
        },
        {
          id: "l2-beam-2",
          x: 830,
          y: 36,
          targetX: 830,
          targetY: 424,
          color: COLORS.cyan,
          onDuration: 2.0,
          offDuration: 2.2,
          warningDuration: 0.85,
          phaseOffset: 2.1,
          state: "off",
          warningProgress: 0,
          active: false,
        },
        {
          id: "l2-mover-1",
          x: 630,
          y: 260,
          targetX: 630,
          targetY: 460,
          baseX: 630,
          baseY: 260,
          moveRangeX: 65,
          moveRangeY: 0,
          moveSpeed: 0.55,
          pauseDuration: 0.9,
          color: COLORS.magenta,
          onDuration: 1,
          offDuration: 0,
          warningDuration: 0.75,
          phaseOffset: 0,
          state: "on",
          warningProgress: 0,
          active: true,
        },
      ],
      switches: [
        {
          id: "l2-sw-1",
          x: 240,
          y: 520,
          radius: 14,
          interactRadius: 56,
          linkedLaserId: "l2-beam-1",
          duration: 6.0,
          remaining: 0,
          cooldown: 0,
          activated: false,
          color: COLORS.cyan,
        },
        {
          id: "l2-sw-2",
          x: 630,
          y: 140,
          radius: 14,
          interactRadius: 56,
          linkedLaserId: "l2-mover-1",
          duration: 6.0,
          remaining: 0,
          cooldown: 0,
          activated: false,
          color: COLORS.cyan,
        },
      ],
      targets: [
        { id: "node-a", label: "Node A", x: 430, y: 150, radius: 16, collected: false },
        { id: "node-b", label: "Node B", x: 830, y: 560, radius: 16, collected: false },
      ],
      exit: { x: WORLD_W - 140, y: WORLD_H / 2 - 70, w: 80, h: 140 },
    },
    {
      level: 3,
      start: { x: 120, y: WORLD_H / 2 },
      objectiveText: "Secure Node A & Node B",
      walls: [
        ...PERIMETER_WALLS,
        // Safe waiting pillar near start
        { x: 260, y: 260, w: 48, h: 200 },
        // Center corridor dividers
        { x: 580, y: 36, w: 36, h: 190 },
        { x: 580, y: 494, w: 36, h: 190 },
        // Final exit guard pillar
        { x: 930, y: 280, w: 40, h: 160 },
      ],
      emitters: [
        {
          id: "l3-mover",
          x: 450,
          y: 226,
          targetX: 450,
          targetY: 494,
          baseX: 450,
          baseY: 226,
          moveRangeX: 55,
          moveRangeY: 0,
          moveSpeed: 0.72,
          pauseDuration: 0.75,
          color: COLORS.magenta,
          onDuration: 1,
          offDuration: 0,
          warningDuration: 0.75,
          phaseOffset: 0,
          state: "on",
          warningProgress: 0,
          active: true,
        },
        {
          id: "l3-gate-top",
          x: 950,
          y: 36,
          targetX: 950,
          targetY: 280,
          color: COLORS.cyan,
          onDuration: 1.8,
          offDuration: 1.8,
          warningDuration: 0.75,
          phaseOffset: 0.6,
          state: "on",
          warningProgress: 0,
          active: true,
        },
        {
          id: "l3-gate-bot",
          x: 950,
          y: 440,
          targetX: 950,
          targetY: 684,
          color: COLORS.magenta,
          onDuration: 1,
          offDuration: 0,
          warningDuration: 0.75,
          phaseOffset: 0,
          state: "on",
          warningProgress: 0,
          active: true,
        },
      ],
      switches: [
        {
          id: "l3-sw-mover",
          x: 450,
          y: 580,
          radius: 14,
          interactRadius: 56,
          linkedLaserId: "l3-mover",
          duration: 5.0,
          remaining: 0,
          cooldown: 0,
          activated: false,
          color: COLORS.cyan,
        },
        {
          id: "l3-sw-exit",
          x: 760,
          y: 140,
          radius: 14,
          interactRadius: 56,
          linkedLaserId: "l3-gate-bot",
          duration: 5.5,
          remaining: 0,
          cooldown: 0,
          activated: false,
          color: COLORS.cyan,
        },
      ],
      targets: [
        { id: "node-a", label: "Node A", x: 450, y: 140, radius: 16, collected: false },
        { id: "node-b", label: "Node B", x: 760, y: 580, radius: 16, collected: false },
      ],
      exit: { x: WORLD_W - 140, y: WORLD_H / 2 - 70, w: 80, h: 140 },
    },
  ];

  let WALLS = [];
  let EMITTERS = [];
  let SWITCHES = [];
  let TARGETS = [];
  let EXIT = { x: WORLD_W - 140, y: WORLD_H / 2 - 70, w: 80, h: 140 };

  function loadLevel(levelNumber) {
    const def = LEVEL_DEFS.find((l) => l.level === levelNumber) || LEVEL_DEFS[0];
    state.level = def.level;
    state.objective = def.objectiveText;
    PLAYER_START.x = def.start.x;
    PLAYER_START.y = def.start.y;
    WALLS = def.walls.map((w) => ({ ...w }));
    EMITTERS = def.emitters.map((e) => ({ ...e }));
    SWITCHES = def.switches.map((s) => ({ ...s }));
    TARGETS = def.targets.map((t) => ({ ...t, collected: false }));
    EXIT = { ...def.exit };
  }

  function areAllTargetsCollected() {
    return TARGETS.every((t) => t.collected);
  }

  // ---------------------------------------------------------------------------
  // Collision helpers (decoupled from rendering)
  // ---------------------------------------------------------------------------

  function circleIntersectsRect(cx, cy, r, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  function circleIntersectsCircle(x1, y1, r1, x2, y2, r2) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    const radiusSum = r1 + r2;
    return dx * dx + dy * dy <= radiusSum * radiusSum;
  }

  function circleIntersectsSegment(cx, cy, r, x1, y1, x2, y2) {
    const segX = x2 - x1;
    const segY = y2 - y1;
    const segLenSq = segX * segX + segY * segY;

    let t = 0;
    if (segLenSq > 0) {
      t = ((cx - x1) * segX + (cy - y1) * segY) / segLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const closestX = x1 + t * segX;
    const closestY = y1 + t * segY;
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= r * r;
  }

  function collidesWithAnyWall(cx, cy, r) {
    for (const wall of WALLS) {
      if (circleIntersectsRect(cx, cy, r, wall)) {
        return true;
      }
    }
    return false;
  }

  function findNearbySwitch(cx, cy, r) {
    for (const sw of SWITCHES) {
      if (circleIntersectsCircle(cx, cy, r, sw.x, sw.y, sw.interactRadius)) {
        return sw;
      }
    }
    return null;
  }

  function activateNearbySwitch() {
    if (state.mode !== GAME_STATES.PLAYING) return;
    const sw = findNearbySwitch(player.x, player.y, player.radius);
    if (!sw) return;

    // Prevent accidental repeated activation while active or cooling down
    if (sw.activated || sw.cooldown > 0) return;

    sw.activated = true;
    sw.remaining = sw.duration;
    sw.pressPop = 1;
    spawnRing(sw.x, sw.y, COLORS.cyan, sw.radius, sw.interactRadius, 0.4);
    spawnBurst(sw.x, sw.y, COLORS.cyan, 10);
    playSound("switch");
    state.score += 100;
    state.status = "Laser disabled — move fast!";
    updateHUD();
    updateTutorialUI();
  }

  function collidesWithActiveLaser(cx, cy, r) {
    for (const emitter of EMITTERS) {
      if (emitter.state !== "on" || !emitter.active) continue;
      if (circleIntersectsSegment(cx, cy, r, emitter.x, emitter.y, emitter.targetX, emitter.targetY)) {
        return emitter;
      }
    }
    return null;
  }

  function isPlayerAtExit(cx, cy, r) {
    return circleIntersectsRect(cx, cy, r, EXIT);
  }

  // ---------------------------------------------------------------------------
  // State management & HUD
  // ---------------------------------------------------------------------------

  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = Math.floor(totalSeconds % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function updateHUD() {
    hudLevel.textContent = String(state.level).padStart(2, "0");
    if (TARGETS.length > 0) {
      hudObjective.innerHTML = `<span class="hud-obj-list">${TARGETS.map(
        (t) => `<span class="obj-pill${t.collected ? " done" : ""}">${t.collected ? "✓" : "○"} ${t.label}</span>`
      ).join("")}</span>`;
    } else {
      hudObjective.textContent = state.objective;
    }
    hudTimer.textContent = formatTime(state.elapsedSeconds);
    hudScore.textContent = String(state.score).padStart(4, "0");
    hudStatus.textContent = state.status;
  }

  function showOverlay(kicker, title, subtitle, buttonLabel) {
    overlayKicker.textContent = kicker;
    overlayTitle.textContent = title;
    overlaySubtitle.textContent = subtitle;
    startBtn.textContent = buttonLabel;
    startOverlay.classList.remove("hidden");
  }

  function hideOverlay() {
    startOverlay.classList.add("hidden");
  }

  function setGameState(nextMode) {
    state.mode = nextMode;
    if (nextMode !== GAME_STATES.PLAYING) {
      keys.clear();
    }

    switch (nextMode) {
      case GAME_STATES.TITLE:
        state.status = "Press Start Game to enter the hall";
        showOverlay(
          "STEALTH LAB PROTOCOL",
          "LASER HALL",
          "Evade the beams. Slip through the shadows. Reach the exit.",
          "Start Game"
        );
        break;

      case GAME_STATES.PLAYING:
        state.status = "Infiltration active — move to the exit";
        hideOverlay();
        break;

      case GAME_STATES.PAUSED:
        state.status = "Paused";
        showOverlay(
          "SYSTEM STANDBY",
          "PAUSED",
          "Press P, Esc, or Resume to continue the infiltration.",
          "Resume"
        );
        break;

      case GAME_STATES.LEVEL_COMPLETE: {
        const hasNextLevel = state.level < LEVEL_DEFS.length;
        if (hasNextLevel) {
          state.status = `Level ${state.level} complete — ready for Level ${state.level + 1}!`;
          showOverlay(
            "SECTOR CLEARED",
            `LEVEL ${state.level} COMPLETE`,
            `Cleared in ${formatTime(state.elapsedSeconds)}. Current score: ${state.score}.`,
            "Continue"
          );
        } else {
          state.status = "Victory — all sectors cleared!";
          showOverlay(
            "FINAL VICTORY",
            "MISSION COMPLETE",
            `All 3 sectors cleared! Final score: ${state.score}.`,
            "Play Again"
          );
        }
        break;
      }

      case GAME_STATES.GAME_OVER:
        if (state.level === 2) {
          level2Failures += 1;
        }
        state.status = "Laser hit — press Retry";
        showOverlay(
          "BEAM TRIGGERED",
          "TRY AGAIN",
          state.level === 1
            ? "You stepped into the active laser gate. Press E at the cyan switch first to disable it."
            : "You crossed an active laser beam. Watch the warning pulse before moving through.",
          "Retry"
        );
        break;
    }

    updateHUD();
    updateTutorialUI();
  }

  function resetPlayer() {
    player.x = PLAYER_START.x;
    player.y = PLAYER_START.y;
    player.facingX = 1;
    player.facingY = 0;
    player.moving = false;
  }

  let laserTime = 0;

  function updateSwitches(dt) {
    if (state.mode !== GAME_STATES.PLAYING) return;

    for (const sw of SWITCHES) {
      if (sw.pressPop > 0) {
        sw.pressPop = Math.max(0, sw.pressPop - dt * 4);
      }
      if (sw.activated) {
        sw.remaining -= dt;
        if (sw.remaining <= 0) {
          sw.remaining = 0;
          sw.activated = false;
          sw.cooldown = 0.6; // brief debounce to prevent accidental re-trigger
          state.status = "Linked laser re-engaging";
          updateHUD();
        }
      } else if (sw.cooldown > 0) {
        sw.cooldown = Math.max(0, sw.cooldown - dt);
      }
    }
  }

  function isLaserDisabledBySwitch(laserId) {
    for (const sw of SWITCHES) {
      if (sw.linkedLaserId === laserId && sw.activated && sw.remaining > 0) {
        return true;
      }
    }
    return false;
  }

  function updateLasers(dt) {
    if (state.mode === GAME_STATES.PLAYING) {
      laserTime += dt;
    }

    for (const emitter of EMITTERS) {
      // Optional moving laser barrier with predictable end pauses
      if (emitter.moveRangeX || emitter.moveRangeY) {
        const travelDur = Math.max(0.5, 2 / (emitter.moveSpeed || 0.6));
        const pauseDur = emitter.pauseDuration || 0.8;
        const halfCycle = travelDur + pauseDur;
        const fullCycle = halfCycle * 2;
        const t = (laserTime + (emitter.phaseOffset || 0)) % fullCycle;

        let frac;
        if (t < pauseDur) {
          frac = -1;
        } else if (t < halfCycle) {
          const u = (t - pauseDur) / travelDur;
          frac = -1 + 2 * (0.5 - 0.5 * Math.cos(Math.PI * u));
        } else if (t < halfCycle + pauseDur) {
          frac = 1;
        } else {
          const u = (t - halfCycle - pauseDur) / travelDur;
          frac = 1 - 2 * (0.5 - 0.5 * Math.cos(Math.PI * u));
        }

        const dx = (emitter.moveRangeX || 0) * frac;
        const dy = (emitter.moveRangeY || 0) * frac;
        const lenX = emitter.targetX - emitter.x;
        const lenY = emitter.targetY - emitter.y;
        emitter.x = emitter.baseX + dx;
        emitter.y = emitter.baseY + dy;
        emitter.targetX = emitter.x + lenX;
        emitter.targetY = emitter.y + lenY;
      }

      if (isLaserDisabledBySwitch(emitter.id)) {
        const sw = SWITCHES.find((s) => s.linkedLaserId === emitter.id && s.activated);
        if (sw && sw.remaining <= 2.0) {
          emitter.state = "warning";
          emitter.warningProgress = 1 - sw.remaining / 2.0;
        } else {
          emitter.state = "off";
          emitter.warningProgress = 0;
        }
        emitter.active = false;
        continue;
      }

      const cycleTotal = emitter.onDuration + emitter.offDuration;
      if (cycleTotal <= 0 || emitter.offDuration <= 0) {
        emitter.state = "on";
        emitter.active = true;
        emitter.warningProgress = 0;
        continue;
      }

      const t = (laserTime + emitter.phaseOffset) % cycleTotal;
      if (t < emitter.onDuration) {
        emitter.state = "on";
        emitter.active = true;
        emitter.warningProgress = 0;
      } else {
        const timeUntilOn = cycleTotal - t;
        if (timeUntilOn <= emitter.warningDuration) {
          emitter.state = "warning";
          emitter.warningProgress = 1 - timeUntilOn / emitter.warningDuration;
        } else {
          emitter.state = "off";
          emitter.warningProgress = 0;
        }
        emitter.active = false;
      }
    }
  }

  function resetRun(resetTotalScore = false) {
    loadLevel(state.level);
    state.elapsedSeconds = 0;
    lastDisplayedSecond = 0;
    if (resetTotalScore) {
      state.levelStartScore = 0;
      state.score = 0;
    } else {
      state.score = state.levelStartScore;
    }
    laserTime = 0;
    level2HintShown = false;
    particles = [];
    rings = [];
    resetPlayer();
    resetTutorial();
    updateLasers(0);
  }

  function advanceOrStartGame() {
    if (state.mode === GAME_STATES.LEVEL_COMPLETE) {
      if (state.level < LEVEL_DEFS.length) {
        state.level += 1;
        state.levelStartScore = state.score;
        resetRun(false);
      } else {
        state.level = 1;
        resetRun(true);
      }
    } else if (state.mode === GAME_STATES.TITLE) {
      resetRun(true);
    } else {
      resetRun(false);
    }
    setGameState(GAME_STATES.PLAYING);
  }

  function startGame() {
    resetRun();
    setGameState(GAME_STATES.PLAYING);
  }

  function restartGame() {
    if (state.mode === GAME_STATES.TITLE) {
      resetRun(true);
      updateHUD();
      return;
    }
    resetRun(false);
    setGameState(GAME_STATES.PLAYING);
  }

  function togglePause() {
    if (state.mode === GAME_STATES.PLAYING) {
      setGameState(GAME_STATES.PAUSED);
    } else if (state.mode === GAME_STATES.PAUSED) {
      setGameState(GAME_STATES.PLAYING);
    }
  }

  // ---------------------------------------------------------------------------
  // Gameplay update
  // ---------------------------------------------------------------------------

  function updatePlayer(dt) {
    if (state.mode !== GAME_STATES.PLAYING) {
      player.moving = false;
      return;
    }

    let inputX = 0;
    let inputY = 0;

    if (keys.has("ArrowLeft") || keys.has("KeyA")) inputX -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) inputX += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) inputY -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) inputY += 1;

    if (inputX !== 0 || inputY !== 0) {
      const length = Math.hypot(inputX, inputY);
      const dirX = inputX / length;
      const dirY = inputY / length;

      player.facingX = dirX;
      player.facingY = dirY;
      player.moving = true;

      const nextX = player.x + dirX * player.speed * dt;
      if (!collidesWithAnyWall(nextX, player.y, player.radius)) {
        player.x = nextX;
      }

      const nextY = player.y + dirY * player.speed * dt;
      if (!collidesWithAnyWall(player.x, nextY, player.radius)) {
        player.y = nextY;
      }
    } else {
      player.moving = false;
    }
  }

  function checkGameplayCollisions() {
    if (state.mode !== GAME_STATES.PLAYING) return;

    // Collect objective targets (Level 2+)
    for (const target of TARGETS) {
      if (!target.collected && circleIntersectsCircle(player.x, player.y, player.radius, target.x, target.y, target.radius)) {
        target.collected = true;
        state.score += 150;
        spawnBurst(target.x, target.y, COLORS.cyan, 16);
        spawnRing(target.x, target.y, COLORS.cyan, target.radius, 68, 0.45);
        if (areAllTargetsCollected()) {
          state.status = "All nodes secured — Exit unlocked!";
          spawnRing(EXIT.x + EXIT.w / 2, EXIT.y + EXIT.h / 2, COLORS.cyan, 20, 120, 0.6);
          playSound("unlock");
        } else {
          state.status = `${target.label} secured!`;
          playSound("node");
        }
        updateHUD();
      }
    }

    if (collidesWithActiveLaser(player.x, player.y, player.radius - 4)) {
      playSound("hit");
      setGameState(GAME_STATES.GAME_OVER);
      return;
    }

    if (isPlayerAtExit(player.x, player.y, player.radius)) {
      if (!areAllTargetsCollected()) {
        state.status = "Exit locked — secure all nodes first!";
        updateHUD();
        return;
      }
      const completionBonus = 300;
      const timeBonus = Math.max(50, Math.round(250 - state.elapsedSeconds * 5));
      state.score += completionBonus + timeBonus;
      spawnBurst(EXIT.x + EXIT.w / 2, EXIT.y + EXIT.h / 2, COLORS.cyan, 24);
      spawnBurst(EXIT.x + EXIT.w / 2, EXIT.y + EXIT.h / 2, "#ffffff", 10);
      spawnRing(EXIT.x + EXIT.w / 2, EXIT.y + EXIT.h / 2, COLORS.cyan, 24, 140, 0.65);
      playSound("complete");
      setGameState(GAME_STATES.LEVEL_COMPLETE);
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const scaleX = width / WORLD_W;
    const scaleY = height / WORLD_H;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }

  function drawBackground() {
    const grad = ctx.createRadialGradient(
      WORLD_W * 0.5,
      WORLD_H * 0.5,
      80,
      WORLD_W * 0.5,
      WORLD_H * 0.5,
      WORLD_W * 0.65
    );
    grad.addColorStop(0, COLORS.bgCenter);
    grad.addColorStop(1, COLORS.bgDark);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  function drawGrid() {
    ctx.save();
    ctx.lineWidth = 1;

    for (let x = 0; x <= WORLD_W; x += GRID_SIZE) {
      ctx.strokeStyle = x % (GRID_SIZE * 4) === 0 ? COLORS.gridMajor : COLORS.gridMinor;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, WORLD_H);
      ctx.stroke();
    }

    for (let y = 0; y <= WORLD_H; y += GRID_SIZE) {
      ctx.strokeStyle = y % (GRID_SIZE * 4) === 0 ? COLORS.gridMajor : COLORS.gridMinor;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(WORLD_W, y + 0.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawExit() {
    const { x, y, w, h } = EXIT;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const unlocked = areAllTargetsCollected();
    const accent = unlocked ? COLORS.cyan : COLORS.magenta;

    ctx.save();

    const floorGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 110);
    floorGlow.addColorStop(0, unlocked ? "rgba(0, 240, 255, 0.28)" : "rgba(255, 42, 133, 0.18)");
    floorGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = floorGlow;
    ctx.fillRect(cx - 110, cy - 110, 220, 220);

    ctx.fillStyle = unlocked ? "rgba(0, 240, 255, 0.12)" : "rgba(255, 42, 133, 0.08)";
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.shadowColor = accent;
    ctx.shadowBlur = unlocked ? 18 : 10;
    ctx.strokeRect(x, y, w, h);

    ctx.shadowBlur = 10;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = unlocked ? COLORS.exitCore : "rgba(255, 160, 200, 0.75)";
    if (unlocked) {
      for (let i = -1; i <= 1; i++) {
        const offset = i * 16;
        ctx.beginPath();
        ctx.moveTo(cx - 12 + offset, cy - 18);
        ctx.lineTo(cx + 6 + offset, cy);
        ctx.lineTo(cx - 12 + offset, cy + 18);
        ctx.stroke();
      }
    } else {
      // Simple lock X indicator
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 14);
      ctx.lineTo(cx + 14, cy + 14);
      ctx.moveTo(cx + 14, cy - 14);
      ctx.lineTo(cx - 14, cy + 14);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = accent;
    ctx.font = "600 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(unlocked ? "EXIT" : "LOCKED", cx, y - 12);

    ctx.restore();
  }

  function drawTargets() {
    if (TARGETS.length === 0) return;

    const exitCx = EXIT.x + EXIT.w / 2;
    const exitCy = EXIT.y + EXIT.h / 2;
    const pulse = 0.5 + 0.5 * Math.sin(animTime * 5);

    ctx.save();

    for (const target of TARGETS) {
      const { x, y, radius, label, collected } = target;

      // Subtle dashed conduit line to the exit
      ctx.strokeStyle = collected ? "rgba(0, 240, 255, 0.35)" : "rgba(148, 163, 184, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(exitCx, exitCy);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!collected) {
        ctx.strokeStyle = `rgba(0, 240, 255, ${0.3 + pulse * 0.4})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, radius + 6 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Diamond node
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = collected ? "rgba(0, 240, 255, 0.25)" : "#0b1933";
      ctx.strokeStyle = collected ? COLORS.cyan : "#7dd3fc";
      ctx.lineWidth = 2.5;
      ctx.shadowColor = COLORS.cyan;
      ctx.shadowBlur = collected ? 6 : 14;
      const size = radius * 1.3;
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.strokeRect(-size / 2, -size / 2, size, size);
      ctx.restore();

      ctx.fillStyle = collected ? COLORS.cyan : COLORS.textMuted;
      ctx.font = "700 11px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(collected ? `${label} ✓` : label, x, y - radius - 12);
    }

    ctx.restore();
  }

  function drawWalls() {
    ctx.save();

    for (const wall of WALLS) {
      ctx.fillStyle = COLORS.wallShadow;
      ctx.fillRect(wall.x + 6, wall.y + 8, wall.w, wall.h);

      ctx.fillStyle = COLORS.wallFill;
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

      ctx.fillStyle = COLORS.wallTop;
      ctx.fillRect(wall.x + 2, wall.y + 2, Math.max(0, wall.w - 4), 6);

      ctx.strokeStyle = COLORS.wallEdge;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wall.x + 0.75, wall.y + 0.75, wall.w - 1.5, wall.h - 1.5);
    }

    ctx.restore();
  }

  function drawEmitters() {
    ctx.save();

    for (const emitter of EMITTERS) {
      const { x, y, targetX, targetY, color, state: beamState, warningProgress } = emitter;

      if (beamState === "on") {
        // Outer soft glow
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.28 + Math.sin(animTime * 20) * 0.04;
        ctx.lineWidth = 12;
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();

        // Mid colored beam
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 5;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();

        // Bright white core
        ctx.globalAlpha = 0.98;
        ctx.lineWidth = 2.2;
        ctx.shadowBlur = 8;
        ctx.strokeStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();
      } else if (beamState === "warning") {
        // Pulsing pre-activation telegraph along exact beam path
        const pulse = 0.5 + 0.5 * Math.sin(animTime * 28);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.28 + warningProgress * 0.42 * pulse;
        ctx.lineWidth = 2 + warningProgress * 2;
        ctx.setLineDash([10, 8]);
        ctx.shadowColor = color;
        ctx.shadowBlur = 10 * warningProgress;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Inactive faint guide track (clearly safe)
        ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 10]);
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Emitter housing
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#0b1933";
      ctx.strokeStyle = beamState === "off" ? "rgba(148, 163, 184, 0.35)" : color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(x - 10, y - 10, 20, 20);
      ctx.fill();
      ctx.stroke();

      // Emitter lens core
      if (beamState === "on") {
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
      } else if (beamState === "warning") {
        const pulse = 0.5 + 0.5 * Math.sin(animTime * 28);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.45 + 0.55 * pulse;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
      } else {
        ctx.fillStyle = "#334155";
        ctx.shadowBlur = 0;
      }
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Terminal impact / receiver dot
      if (beamState === "on") {
        ctx.beginPath();
        ctx.arc(targetX, targetY, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(148, 163, 184, 0.25)";
        ctx.beginPath();
        ctx.arc(targetX, targetY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawStartMarker() {
    const sx = PLAYER_START.x;
    const sy = PLAYER_START.y;

    ctx.save();
    ctx.strokeStyle = "rgba(0, 240, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("START", sx, sy + 44);
    ctx.restore();
  }

  function drawPlayer() {
    const { x, y, radius, facingX, facingY, moving } = player;
    const idlePulse = Math.sin(animTime * 4) * 0.5 + 0.5;
    const breatheScale = 1 + (moving ? Math.sin(animTime * 14) * 0.04 : idlePulse * 0.05);
    const angle = Math.atan2(facingY, facingX);

    ctx.save();
    ctx.translate(x, y);

    const haloRadius = radius + 10 + idlePulse * 5;
    ctx.strokeStyle = `rgba(0, 240, 255, ${0.22 + idlePulse * 0.25})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(2, 6, 18, 0.55)";
    ctx.beginPath();
    ctx.ellipse(2, 6, radius, radius * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angle);
    ctx.scale(breatheScale, breatheScale);

    ctx.fillStyle = COLORS.playerSuit;
    ctx.strokeStyle = COLORS.playerRim;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.playerVisor;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(4, -7, 8, 14, 4);
    ctx.fill();

    ctx.shadowBlur = 6;
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(-3, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSwitches() {
    ctx.save();

    for (const sw of SWITCHES) {
      const { x, y, radius, duration, remaining, activated, linkedLaserId, color } = sw;
      const inRange =
        state.mode === GAME_STATES.PLAYING &&
        circleIntersectsCircle(player.x, player.y, player.radius, x, y, sw.interactRadius);

      // Subtle dashed link line to the controlled laser emitter
      const targetEmitter = EMITTERS.find((e) => e.id === linkedLaserId);
      if (targetEmitter) {
        ctx.strokeStyle = activated ? "rgba(0, 240, 255, 0.38)" : "rgba(148, 163, 184, 0.16)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(targetEmitter.x, targetEmitter.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Outer base plate
      ctx.fillStyle = "#0b1933";
      ctx.strokeStyle = activated ? color : inRange ? "#7dd3fc" : "rgba(148, 163, 184, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner switch button
      ctx.fillStyle = activated ? color : "#1e3a5f";
      ctx.shadowColor = activated ? color : "transparent";
      ctx.shadowBlur = activated ? 14 : 0;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Countdown progress ring while active
      if (activated && remaining > 0) {
        const ratio = Math.max(0, Math.min(1, remaining / duration));
        const startAngle = -Math.PI / 2;
        const endAngle = startAngle + Math.PI * 2 * ratio;

        ctx.strokeStyle = "rgba(0, 240, 255, 0.18)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, radius + 8, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(x, y, radius + 8, startAngle, endAngle);
        ctx.stroke();
        ctx.lineCap = "butt";
        ctx.shadowBlur = 0;

        // Remaining seconds label
        ctx.fillStyle = color;
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${remaining.toFixed(1)}s`, x, y + radius + 24);
      } else if (inRange && sw.cooldown <= 0) {
        // Clear prompt when player is close enough to press E
        ctx.fillStyle = color;
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("[E] OFF", x, y - radius - 10);
      }
    }

    ctx.restore();
  }

  function drawTutorialGuides() {
    if (!tutorial.active || tutorial.skipped || state.mode !== GAME_STATES.PLAYING) {
      return;
    }

    const step = TUTORIAL_STEPS[tutorial.stepIndex];
    const sw = SWITCHES[0];
    if (!step) return;

    const pulse = 0.5 + 0.5 * Math.sin(animTime * 6);
    ctx.save();

    if (sw && (step.id === "approach" || step.id === "press_e")) {
      // Soft pulsing highlight ring around the switch
      ctx.strokeStyle = `rgba(0, 240, 255, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.interactRadius + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (step.id === "watch" || step.id === "cross" || step.id === "exit") {
      // Safe route dashed path through the gate to the exit
      ctx.strokeStyle = `rgba(0, 240, 255, ${0.28 + pulse * 0.3})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 10]);
      ctx.lineDashOffset = -animTime * 40;
      ctx.beginPath();
      if (step.id === "exit") {
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(EXIT.x + EXIT.w / 2, EXIT.y + EXIT.h / 2);
      } else if (sw) {
        ctx.moveTo(sw.x, sw.y);
        ctx.lineTo(680, 360);
        ctx.lineTo(800, 360);
        ctx.lineTo(EXIT.x + 20, EXIT.y + EXIT.h / 2);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  function renderScene() {
    drawBackground();
    drawGrid();
    drawTutorialGuides();
    drawExit();
    drawStartMarker();
    drawWalls();
    drawTargets();
    drawSwitches();
    drawEmitters();
    drawEffects();
    drawPlayer();
  }

  function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    const dt = Math.min(rawDt, 0.05);
    lastTimestamp = timestamp;
    animTime += dt;

    if (state.mode === GAME_STATES.PLAYING) {
      state.elapsedSeconds += dt;
      const wholeSeconds = Math.floor(state.elapsedSeconds);
      if (wholeSeconds !== lastDisplayedSecond) {
        lastDisplayedSecond = wholeSeconds;
        hudTimer.textContent = formatTime(state.elapsedSeconds);
      }
    }

    updateSwitches(dt);
    updateLasers(dt);
    updatePlayer(dt);
    updateTutorial(dt);
    updateEffects(dt);
    checkGameplayCollisions();
    renderScene();
    window.requestAnimationFrame(gameLoop);
  }

  window.addEventListener("keydown", (event) => {
    if (
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight"
    ) {
      event.preventDefault();
    }

    if (event.code === "KeyR") {
      restartGame();
      return;
    }

    if (event.code === "KeyP" || event.code === "Escape") {
      togglePause();
      return;
    }

    if (event.code === "KeyE" && !event.repeat) {
      activateNearbySwitch();
      return;
    }

    keys.add(event.code);
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
  });

  startBtn.addEventListener("click", () => {
    if (state.mode === GAME_STATES.PAUSED) {
      setGameState(GAME_STATES.PLAYING);
    } else {
      advanceOrStartGame();
    }
  });

  if (skipTutorialBtn) {
    skipTutorialBtn.addEventListener("click", skipTutorial);
  }

  if (muteBtn) {
    muteBtn.addEventListener("click", toggleMute);
  }

  restartBtn.addEventListener("click", restartGame);
  window.addEventListener("resize", resizeCanvas);

  loadLevel(1);
  setGameState(GAME_STATES.TITLE);
  resizeCanvas();
  window.requestAnimationFrame(gameLoop);
})();
