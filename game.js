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
  const restartBtn = document.getElementById("restart-btn");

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
    status: "Press Start to enter the hall",
  };

  const keys = new Set();
  let lastTimestamp = 0;
  let animTime = 0;
  let lastDisplayedSecond = -1;

  const WALLS = [
    // Perimeter walls
    { x: 0, y: 0, w: WORLD_W, h: 36 },
    { x: 0, y: WORLD_H - 36, w: WORLD_W, h: 36 },
    { x: 0, y: 0, w: 36, h: WORLD_H },
    { x: WORLD_W - 36, y: 0, w: 36, h: WORLD_H },

    // Interior lab pillars / partitions
    { x: 240, y: 36, w: 36, h: 200 },
    { x: 240, y: 440, w: 36, h: 244 },
    { x: 520, y: 200, w: 40, h: 320 },
    { x: 800, y: 36, w: 36, h: 220 },
    { x: 800, y: 460, w: 36, h: 224 },
  ];

  const EMITTERS = [
    {
      id: "beam-top-1",
      x: 276,
      y: 120,
      targetX: 520,
      targetY: 120,
      color: COLORS.magenta,
      onDuration: 2.2,
      offDuration: 1.8,
      warningDuration: 0.75,
      phaseOffset: 0,
      state: "on",
      warningProgress: 0,
      active: true,
    },
    {
      id: "beam-bot-1",
      x: 276,
      y: 560,
      targetX: 520,
      targetY: 560,
      color: COLORS.magenta,
      onDuration: 2.2,
      offDuration: 1.8,
      warningDuration: 0.75,
      phaseOffset: 2.0,
      state: "off",
      warningProgress: 0,
      active: false,
    },
    {
      id: "beam-mid",
      x: 560,
      y: 360,
      targetX: 800,
      targetY: 360,
      color: COLORS.cyan,
      onDuration: 1.9,
      offDuration: 1.9,
      warningDuration: 0.75,
      phaseOffset: 0.9,
      state: "on",
      warningProgress: 0,
      active: true,
    },
    {
      id: "beam-top-2",
      x: 836,
      y: 180,
      targetX: 1080,
      targetY: 180,
      color: COLORS.magenta,
      onDuration: 2.4,
      offDuration: 1.6,
      warningDuration: 0.75,
      phaseOffset: 1.4,
      state: "off",
      warningProgress: 0,
      active: false,
    },
    {
      id: "beam-bot-2",
      x: 836,
      y: 540,
      targetX: 1080,
      targetY: 540,
      color: COLORS.cyan,
      onDuration: 2.4,
      offDuration: 1.6,
      warningDuration: 0.75,
      phaseOffset: 3.1,
      state: "on",
      warningProgress: 0,
      active: true,
    },
  ];

  const SWITCHES = [
    {
      id: "sw-top-1",
      x: 390,
      y: 290,
      radius: 14,
      interactRadius: 52,
      linkedLaserId: "beam-top-1",
      duration: 5.0,
      remaining: 0,
      cooldown: 0,
      activated: false,
      color: COLORS.cyan,
    },
    {
      id: "sw-mid",
      x: 680,
      y: 480,
      radius: 14,
      interactRadius: 52,
      linkedLaserId: "beam-mid",
      duration: 4.5,
      remaining: 0,
      cooldown: 0,
      activated: false,
      color: COLORS.cyan,
    },
    {
      id: "sw-top-2",
      x: 950,
      y: 360,
      radius: 14,
      interactRadius: 52,
      linkedLaserId: "beam-top-2",
      duration: 5.0,
      remaining: 0,
      cooldown: 0,
      activated: false,
      color: COLORS.cyan,
    },
  ];

  const EXIT = {
    x: WORLD_W - 116,
    y: WORLD_H / 2 - 70,
    w: 80,
    h: 140,
  };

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
    state.score += 100;
    state.status = "Laser disabled — move fast!";
    updateHUD();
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
    hudObjective.textContent = state.objective;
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

    switch (nextMode) {
      case GAME_STATES.TITLE:
        state.status = "Press Start to enter the hall";
        showOverlay(
          "STEALTH LAB PROTOCOL",
          "LASER HALL",
          "Evade the beams. Slip through the shadows. Reach the exit.",
          "Start Mission"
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

      case GAME_STATES.LEVEL_COMPLETE:
        state.status = "Exit reached — sector clear!";
        showOverlay(
          "SECTOR CLEARED",
          "LEVEL COMPLETE",
          `Cleared in ${formatTime(state.elapsedSeconds)}. Score: ${state.score}.`,
          "Play Again"
        );
        break;

      case GAME_STATES.GAME_OVER:
        state.status = "Laser tripped — mission failed";
        showOverlay(
          "SECURITY BREACH",
          "GAME OVER",
          "You crossed an active laser beam. Try again from the start.",
          "Try Again"
        );
        break;
    }

    updateHUD();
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
      if (isLaserDisabledBySwitch(emitter.id)) {
        emitter.state = "off";
        emitter.active = false;
        emitter.warningProgress = 0;
        continue;
      }

      const cycleTotal = emitter.onDuration + emitter.offDuration;
      if (cycleTotal <= 0) {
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

  function resetRun() {
    state.elapsedSeconds = 0;
    lastDisplayedSecond = 0;
    state.score = 0;
    laserTime = 0;
    resetPlayer();
    for (const sw of SWITCHES) {
      sw.activated = false;
      sw.remaining = 0;
      sw.cooldown = 0;
    }
    updateLasers(0);
  }

  function startGame() {
    resetRun();
    setGameState(GAME_STATES.PLAYING);
  }

  function restartGame() {
    if (state.mode === GAME_STATES.TITLE) {
      resetRun();
      updateHUD();
      return;
    }
    resetRun();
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

    if (collidesWithActiveLaser(player.x, player.y, player.radius - 2)) {
      setGameState(GAME_STATES.GAME_OVER);
      return;
    }

    if (isPlayerAtExit(player.x, player.y, player.radius)) {
      const timeBonus = Math.max(100, Math.round(500 - state.elapsedSeconds * 10));
      state.score += timeBonus;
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

    ctx.save();

    const floorGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 110);
    floorGlow.addColorStop(0, "rgba(0, 240, 255, 0.28)");
    floorGlow.addColorStop(1, "rgba(0, 240, 255, 0)");
    ctx.fillStyle = floorGlow;
    ctx.fillRect(cx - 110, cy - 110, 220, 220);

    ctx.fillStyle = "rgba(0, 240, 255, 0.12)";
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 18;
    ctx.strokeRect(x, y, w, h);

    ctx.shadowBlur = 10;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = COLORS.exitCore;
    for (let i = -1; i <= 1; i++) {
      const offset = i * 16;
      ctx.beginPath();
      ctx.moveTo(cx - 12 + offset, cy - 18);
      ctx.lineTo(cx + 6 + offset, cy);
      ctx.lineTo(cx - 12 + offset, cy + 18);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "600 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EXIT", cx, y - 12);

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

  function renderScene() {
    drawBackground();
    drawGrid();
    drawExit();
    drawStartMarker();
    drawWalls();
    drawSwitches();
    drawEmitters();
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
      startGame();
    }
  });

  restartBtn.addEventListener("click", restartGame);
  window.addEventListener("resize", resizeCanvas);

  setGameState(GAME_STATES.TITLE);
  resizeCanvas();
  window.requestAnimationFrame(gameLoop);
})();
