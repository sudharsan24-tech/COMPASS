import * as THREE from "three";

/**
 * Procedural PBR-style textures for COMPASS Studio.
 * Every texture is generated at runtime on a canvas: original work, no external
 * image assets, no licensing constraints. Colour maps use SRGBColorSpace.
 */

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, rand: () => number) => void,
  options: { srgb?: boolean; repeat?: [number, number]; seed?: number } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const rand = seeded(options.seed ?? 7);
  draw(ctx, rand);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  if (options.repeat) texture.repeat.set(options.repeat[0], options.repeat[1]);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export interface StudioTextures {
  oak: THREE.CanvasTexture;
  oakLight: THREE.CanvasTexture;
  floor: THREE.CanvasTexture;
  rug: THREE.CanvasTexture;
  fabric: THREE.CanvasTexture;
  plaster: THREE.CanvasTexture;
  cork: THREE.CanvasTexture;
  dispose: () => void;
}

export function createStudioTextures(): StudioTextures {
  const woodDraw = (base: string, dark: string, light: string) => (ctx: CanvasRenderingContext2D, rand: () => number) => {
    const gradient = ctx.createLinearGradient(0, 0, 1024, 0);
    gradient.addColorStop(0, base);
    gradient.addColorStop(0.5, light);
    gradient.addColorStop(1, base);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 1024);
    // Grain: long soft strokes running along the board.
    for (let i = 0; i < 420; i += 1) {
      const x = rand() * 1024;
      const wobble = 6 + rand() * 22;
      ctx.strokeStyle = i % 3 === 0 ? light : dark;
      ctx.globalAlpha = 0.05 + rand() * 0.12;
      ctx.lineWidth = 0.6 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, -10);
      for (let y = 0; y <= 1024; y += 64) {
        ctx.lineTo(x + Math.sin((y / 1024) * Math.PI * (2 + rand() * 2)) * wobble, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // A few knots.
    for (let i = 0; i < 7; i += 1) {
      const cx = rand() * 1024;
      const cy = rand() * 1024;
      const rw = 10 + rand() * 16;
      const rh = 26 + rand() * 40;
      const knot = ctx.createRadialGradient(cx, cy, 1, cx, cy, rh);
      knot.addColorStop(0, dark);
      knot.addColorStop(0.5, "rgba(120, 80, 44, 0.35)");
      knot.addColorStop(1, "rgba(120, 80, 44, 0)");
      ctx.fillStyle = knot;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine pores.
    for (let i = 0; i < 2600; i += 1) {
      ctx.fillStyle = dark;
      ctx.globalAlpha = 0.06 + rand() * 0.08;
      ctx.fillRect(rand() * 1024, rand() * 1024, 1 + rand() * 2, 6 + rand() * 18);
    }
    ctx.globalAlpha = 1;
  };

  const oak = makeTexture(1024, 1024, woodDraw("#c89764", "#8a5f36", "#d9ad7c"), { seed: 11 });
  const oakLight = makeTexture(1024, 1024, woodDraw("#d9b183", "#a2784c", "#e7c59b"), { seed: 23, repeat: [0.5, 0.5] });

  const floor = makeTexture(
    1024,
    1024,
    (ctx, rand) => {
      ctx.fillStyle = "#3f4248";
      ctx.fillRect(0, 0, 1024, 1024);
      // Planks run left to right.
      const planks = 5;
      const plankHeight = 1024 / planks;
      for (let p = 0; p < planks; p += 1) {
        const y = p * plankHeight;
        const shade = 0.94 + rand() * 0.12;
        ctx.fillStyle = `rgba(${Math.round(63 * shade)}, ${Math.round(66 * shade)}, ${Math.round(72 * shade)}, 0.75)`;
        ctx.fillRect(0, y, 1024, plankHeight);
        ctx.fillStyle = "rgba(20, 22, 26, 0.55)";
        ctx.fillRect(0, y, 1024, 2);
        // Subtle grain noise per plank.
        for (let i = 0; i < 120; i += 1) {
          ctx.strokeStyle = rand() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.07)";
          ctx.lineWidth = 1;
          const gy = y + rand() * plankHeight;
          ctx.beginPath();
          ctx.moveTo(rand() * 1024, gy);
          ctx.lineTo(rand() * 1024, gy + (rand() - 0.5) * 4);
          ctx.stroke();
        }
      }
    },
    { seed: 5, repeat: [2, 2] },
  );

  const rug = makeTexture(
    1024,
    768,
    (ctx, rand) => {
      ctx.fillStyle = "#d8cfc0";
      ctx.fillRect(0, 0, 1024, 768);
      // Weave noise.
      for (let i = 0; i < 16000; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.16)" : "rgba(140,124,102,0.14)";
        ctx.fillRect(rand() * 1024, rand() * 768, 2, 2);
      }
      // Diamond lattice, like the reference rug.
      ctx.strokeStyle = "rgba(150, 134, 110, 0.6)";
      ctx.lineWidth = 5;
      const step = 112;
      for (let x = -768; x < 1024 + 768; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 768, 768);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 768, 0);
        ctx.lineTo(x, 768);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(120, 104, 82, 0.6)";
      ctx.lineWidth = 14;
      ctx.strokeRect(16, 16, 992, 736);
    },
    { seed: 31 },
  );

  const fabric = makeTexture(
    512,
    512,
    (ctx, rand) => {
      ctx.fillStyle = "#9aa0a8";
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)";
        ctx.fillRect(0, y, 512, 2);
      }
      for (let x = 0; x < 512; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)";
        ctx.fillRect(x, 0, 2, 512);
      }
      for (let i = 0; i < 5000; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)";
        ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
      }
    },
    { seed: 17, repeat: [2, 2] },
  );

  const plaster = makeTexture(
    512,
    512,
    (ctx, rand) => {
      ctx.fillStyle = "#f4f2ee";
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 4200; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.22)" : "rgba(190,184,174,0.12)";
        const r = 1 + rand() * 3;
        ctx.beginPath();
        ctx.arc(rand() * 512, rand() * 512, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { seed: 3, repeat: [3, 2] },
  );

  const cork = makeTexture(
    512,
    512,
    (ctx, rand) => {
      ctx.fillStyle = "#d2ab78";
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(120,82,40,0.22)" : "rgba(250,226,190,0.25)";
        const r = 0.6 + rand() * 2.4;
        ctx.beginPath();
        ctx.arc(rand() * 512, rand() * 512, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { seed: 29 },
  );

  const all = [oak, oakLight, floor, rug, fabric, plaster, cork];
  return {
    oak,
    oakLight,
    floor,
    rug,
    fabric,
    plaster,
    cork,
    dispose: () => all.forEach((texture) => texture.dispose()),
  };
}
