import * as THREE from "three";

const cache = new Map();

function createCanvas(size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function brushedMetal(ctx, size, from, mid, to) {
  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, from);
  base.addColorStop(0.5, mid);
  base.addColorStop(1, to);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const y = Math.random() * size;
    const w = 20 + Math.random() * 120;
    ctx.fillStyle = `rgba(255,255,255,${0.01 + Math.random() * 0.04})`;
    ctx.fillRect(Math.random() * size, y, w, 1);
  }
  for (let i = 0; i < 400; i++) {
    const y = Math.random() * size;
    const w = 10 + Math.random() * 60;
    ctx.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.04})`;
    ctx.fillRect(Math.random() * size, y, w, 1);
  }
}

function bevel(ctx, size, inset, alpha = 0.9) {
  ctx.strokeStyle = `rgba(8,10,14,${alpha})`;
  ctx.lineWidth = 5;
  ctx.strokeRect(inset, inset, size - inset * 2, size - inset * 2);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  ctx.strokeRect(inset + 4, inset + 4, size - inset * 2 - 8, size - inset * 2 - 8);
}

function screw(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(10,12,16,0.85)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(150,160,175,0.55)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.2, y - r * 0.2, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(20,24,30,0.9)";
  ctx.fill();
}

/** Plain raised-floor tile: brushed plate, bevel and four corner screws. */
export function getFloorTileTexture() {
  if (cache.has("floor")) return cache.get("floor");

  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext("2d");

  brushedMetal(ctx, size, "#8a939f", "#727b88", "#5c6470");
  bevel(ctx, size, 6);

  const r = 15;
  const p = 34;
  screw(ctx, p, p, r);
  screw(ctx, size - p, p, r);
  screw(ctx, p, size - p, r);
  screw(ctx, size - p, size - p, r);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set("floor", texture);
  return texture;
}

/** Perforated grille tile: metal plate with a grid of punched holes (alpha). */
export function getPerforatedTexture() {
  if (cache.has("perforated")) return cache.get("perforated");

  const size = 1024;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext("2d");

  brushedMetal(ctx, size, "#9aa3af", "#828b97", "#6b737f");

  const cols = 20;
  const step = size / cols;
  const holeR = step * 0.23;

  for (let ix = 0; ix < cols; ix++) {
    for (let iy = 0; iy < cols; iy++) {
      const cx = step * (ix + 0.5);
      const cy = step * (iy + 0.5);

      const rim = ctx.createRadialGradient(cx, cy, holeR * 0.8, cx, cy, holeR * 2.2);
      rim.addColorStop(0, "rgba(8,10,14,0.95)");
      rim.addColorStop(1, "rgba(8,10,14,0)");
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, holeR * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(cx, cy, holeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }

  bevel(ctx, size, 6);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set("perforated", texture);
  return texture;
}
