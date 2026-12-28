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

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderPlaceholder(rect.width, rect.height);
  }

  function renderPlaceholder(width, height) {
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
})();
