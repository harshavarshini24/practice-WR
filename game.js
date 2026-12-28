(() => {
  "use strict";

  const container = document.getElementById("game-container");
  const canvas = document.getElementById("game-canvas");

  if (!container || !canvas) {
    console.error("Required game container or canvas element is missing.");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("2D canvas context could not be initialized.");
    return;
  }

  // Virtual resolution for crisp, consistent layout at any screen size
  const WORLD_W = 1280;
  const WORLD_H = 720;
  const GRID_SIZE = 40;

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
    cyanSoft: "rgba(0, 240, 255, 0.25)",
    magenta: "#ff2a85",
    magentaSoft: "rgba(255, 42, 133, 0.28)",
    exitCore: "#a5f3fc",
    textMuted: "rgba(186, 230, 253, 0.65)",
  };

  // Static architectural layout to establish the visual direction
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

  // Static emitter nodes and beams for visual preview
  const EMITTERS = [
    { x: 276, y: 120, targetX: 520, targetY: 120, color: COLORS.magenta, dir: "right" },
    { x: 276, y: 560, targetX: 520, targetY: 560, color: COLORS.magenta, dir: "right" },
    { x: 560, y: 360, targetX: 800, targetY: 360, color: COLORS.cyan, dir: "right" },
    { x: 836, y: 180, targetX: 1080, targetY: 180, color: COLORS.magenta, dir: "right" },
    { x: 836, y: 540, targetX: 1080, targetY: 540, color: COLORS.cyan, dir: "right" },
  ];

  const EXIT = {
    x: WORLD_W - 116,
    y: WORLD_H / 2 - 70,
    w: 80,
    h: 140,
  };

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

    renderScene();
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

    // Soft ambient glow on the floor
    const floorGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 110);
    floorGlow.addColorStop(0, "rgba(0, 240, 255, 0.28)");
    floorGlow.addColorStop(1, "rgba(0, 240, 255, 0)");
    ctx.fillStyle = floorGlow;
    ctx.fillRect(cx - 110, cy - 110, 220, 220);

    // Exit frame
    ctx.fillStyle = "rgba(0, 240, 255, 0.12)";
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 18;
    ctx.strokeRect(x, y, w, h);

    // Inner chevrons pointing into the exit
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

    // Readable label
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "600 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.letterSpacing = "3px";
    ctx.fillText("EXIT", cx, y - 12);

    ctx.restore();
  }

  function drawWalls() {
    ctx.save();

    for (const wall of WALLS) {
      // Ground drop shadow
      ctx.fillStyle = COLORS.wallShadow;
      ctx.fillRect(wall.x + 6, wall.y + 8, wall.w, wall.h);

      // Main wall body
      ctx.fillStyle = COLORS.wallFill;
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

      // Subtle top bevel for depth
      ctx.fillStyle = COLORS.wallTop;
      ctx.fillRect(wall.x + 2, wall.y + 2, Math.max(0, wall.w - 4), 6);

      // Crisp cyan rim edge
      ctx.strokeStyle = COLORS.wallEdge;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wall.x + 0.75, wall.y + 0.75, wall.w - 1.5, wall.h - 1.5);
    }

    ctx.restore();
  }

  function drawEmitters() {
    ctx.save();

    for (const emitter of EMITTERS) {
      const { x, y, targetX, targetY, color } = emitter;

      // Outer laser glow
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 10;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();

      // Core laser beam
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 2.5;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();

      // Emitter housing
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#0b1933";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(x - 10, y - 10, 20, 20);
      ctx.fill();
      ctx.stroke();

      // Glowing lens core
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Terminal impact dot
      ctx.beginPath();
      ctx.arc(targetX, targetY, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawStartMarker() {
    const sx = 120;
    const sy = WORLD_H / 2;

    ctx.save();
    ctx.strokeStyle = "rgba(0, 240, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = "600 12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("START", sx, sy + 44);
    ctx.restore();
  }

  function drawTitleStamp() {
    ctx.save();
    ctx.fillStyle = "rgba(0, 240, 255, 0.75)";
    ctx.font = "700 14px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("LASER HALL", 56, 23);
    ctx.restore();
  }

  function renderScene() {
    drawBackground();
    drawGrid();
    drawExit();
    drawStartMarker();
    drawWalls();
    drawEmitters();
    drawTitleStamp();
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
})();
