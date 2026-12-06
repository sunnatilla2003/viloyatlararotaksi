/* =====================================================================
   3D dvijok (Three.js): viloyatlararo trassa
   - Haqiqiy o'lchamli 3D o'zbek mashinalari (Matiz, Nexia, Cobalt, Gentra,
     Malibu, Damas, Tracker, Captiva ...), yuk mashinalari va avtobuslar
   - Trassa: burilishlar, dovonlarda balandlik, terak qatorlari, paxta dalalari,
     cho'l barxanlari, tog'lar, qor
   - Radarlar, YPX postlari, zapravkalar, choyxonalar, bilbordlar
   - Ob-havo: yomg'ir, qor, muzlama, tuman, chang bo'roni, jazirama
   Barcha o'lchovlar metrda. Mijoz faqat "nima bo'ldi"ni serverga yuboradi.
   ===================================================================== */
import * as THREE from "./vendor/three.module.min.js";

const LANE = 3.6;
const ROAD_HALF = LANE * 2;          // 7.2 m
const LANES = [-1.5, -0.5, 0.5, 1.5].map(i => i * LANE);
const CHUNK = 50;

// ---------------------------------------------------------------------------
// Mashina modellari
// ---------------------------------------------------------------------------
// [uzunlik, kenglik, balandlik, kuzov turi]
const CAR_DIMS = {
  matiz: [3.5, 1.5, 1.5, "hatch"], spark: [3.64, 1.6, 1.52, "hatch"],
  nexia1: [4.48, 1.66, 1.39, "sedan"], nexia2: [4.48, 1.66, 1.39, "sedan"], nexia3: [4.4, 1.7, 1.5, "sedan"],
  cobalt: [4.48, 1.73, 1.51, "sedan"], gentra: [4.52, 1.73, 1.45, "sedan"], malibu2: [4.92, 1.85, 1.46, "sedan"],
  malibu_gold: [4.92, 1.85, 1.46, "sedan"], byd_han: [4.99, 1.91, 1.5, "sedan"],
  damas: [3.49, 1.4, 1.9, "van"], tracker: [4.27, 1.79, 1.65, "suv"], captiva: [4.67, 1.85, 1.75, "suv"],
  onix: [4.47, 1.73, 1.47, "sedan"], monza: [4.61, 1.8, 1.47, "sedan"], kia_k5: [4.91, 1.86, 1.45, "sedan"],
  sonata: [4.9, 1.86, 1.45, "sedan"], byd_song: [4.71, 1.89, 1.68, "suv"],
  truck: [8.5, 2.45, 3.1, "truck"], bus: [9.5, 2.5, 3.1, "bus"],
};
// Modelga xos kuzov profillari (yon ko'rinish: [orqadan oldga 0..1, balandlik 0..1])
const SLUG_PROFILES = {
  // Cobalt: baland bagaj qopqog'i, tik orqa oyna, katta bagaj
  cobalt: { body: [[0, .24], [0, .66], [.02, .72], [.2, .73], [.3, .97], [.62, .99], [.77, .69], [.95, .62], [1, .52], [1, .24]],
    glass: [[.205, .74], [.305, .955], [.615, .97], [.755, .7]] },
  // Gentra: yumaloq tom, qisqa bagaj, qiyshiq oldi oyna
  gentra: { body: [[0, .24], [0, .6], [.03, .67], [.2, .69], [.31, .95], [.42, .995], [.6, .99], [.76, .67], [.95, .59], [1, .5], [1, .24]],
    glass: [[.205, .7], [.315, .935], [.42, .975], [.595, .97], [.745, .68]] },
  // Kia K5: past, uzun kapot, fastbek (orqa oyna bagajgacha qiya tushadi)
  kia_k5: { body: [[0, .26], [0, .58], [.02, .65], [.1, .67], [.3, .97], [.55, 1], [.7, .7], [.96, .58], [1, .48], [1, .26]],
    glass: [[.11, .675], [.3, .955], [.545, .98], [.68, .7]] },
  sonata: { body: [[0, .26], [0, .58], [.03, .65], [.12, .68], [.3, .97], [.56, 1], [.71, .69], [.96, .58], [1, .47], [1, .26]],
    glass: [[.13, .685], [.305, .955], [.555, .98], [.695, .7]] },
  monza: { body: [[0, .25], [0, .6], [.03, .67], [.18, .69], [.3, .97], [.6, .99], [.75, .68], [.96, .6], [1, .49], [1, .25]],
    glass: [[.185, .7], [.305, .955], [.595, .97], [.735, .69]] },
  onix: { body: [[0, .25], [0, .61], [.03, .67], [.19, .69], [.3, .97], [.6, .99], [.75, .68], [.96, .6], [1, .49], [1, .25]],
    glass: [[.195, .7], [.305, .955], [.595, .97], [.735, .69]] },
  // Nexia 1: eski, burchakli sedan
  nexia1: { body: [[0, .24], [0, .62], [.02, .66], [.24, .68], [.33, .96], [.63, .98], [.76, .68], [.98, .62], [1, .56], [1, .24]],
    glass: [[.245, .69], [.335, .945], [.625, .96], [.745, .69]] },
};
// Old chiroqlar uslubi
const LIGHT_STYLE = { kia_k5: "drl", sonata: "drl", monza: "drl", onix: "drl", byd_song: "drl", gentra: "swept", cobalt: "big", malibu2: "swept", malibu_gold: "swept", byd_han: "drl", tracker: "swept", captiva: "big" };
const PROFILES = {
  sedan: { body: [[0, .24], [0, .6], [.03, .66], [.22, .68], [.33, .97], [.62, .99], [.77, .68], [.96, .6], [1, .5], [1, .24]],
    glass: [[.225, .69], [.335, .955], [.615, .97], [.755, .69]] },
  hatch: { body: [[0, .24], [0, .7], [.03, .93], [.1, .99], [.56, .99], [.76, .63], [.96, .56], [1, .46], [1, .24]],
    glass: [[.04, .7], [.08, .935], [.55, .955], [.735, .645]] },
  suv: { body: [[0, .22], [0, .72], [.03, .96], [.66, .99], [.8, .7], [.97, .63], [1, .5], [1, .22]],
    glass: [[.035, .73], [.055, .925], [.645, .955], [.775, .71]] },
  van: { body: [[0, .2], [0, .97], [.03, 1], [.83, 1], [.97, .62], [1, .46], [1, .2]],
    glass: [[.04, .64], [.04, .93], [.81, .955], [.935, .64]] },
};

const geoCache = new Map();
const matCache = new Map();
function mat(key, make) { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); }
function paint(color) {
  return mat("paint" + color, () => new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 }));
}
const M = {
  glass: () => mat("glass", () => new THREE.MeshStandardMaterial({ color: 0x0c131c, metalness: 0.1, roughness: 0.12, envMapIntensity: 0.35 })),
  tire: () => mat("tire", () => new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 })),
  rim: () => mat("rim", () => new THREE.MeshStandardMaterial({ color: 0xcfd6dd, metalness: 0.9, roughness: 0.25 })),
  black: () => mat("black", () => new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.7 })),
  head: () => mat("head", () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 0.9 })),
  tail: () => mat("tail", () => new THREE.MeshStandardMaterial({ color: 0x7a0b0b, emissive: 0xff1a1a, emissiveIntensity: 0.35 })),
  tailOn: () => mat("tailOn", () => new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 2.2 })),
  chrome: () => mat("chrome", () => new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 1, roughness: 0.15 })),
};

function inflate(points, by) {
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  return points.map(([x, y]) => {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
    return [x + dx / d * by, y + dy / d * by];
  });
}
/** Chaikin: profil burchaklarini yumaloqlaydi (haqiqiy kuzovdagidek silliq chiziqlar). */
function chaikin(points, iter = 2) {
  let pts = points;
  for (let n = 0; n < iter; n++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return pts;
}
function densify(points, step = 0.04) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}
/**
 * Kuzovni haqiqiyroq qilish: oynalar qismi tepaga qarab torayadi (tumblehome),
 * old va orqa burchaklar yuqoridan qaraganda yumaloqlanadi.
 */
function shapeBody(g, L, H, belt) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = THREE.MathUtils.smoothstep(y / H, belt - 0.05, 1.0);
    const ends = Math.pow(Math.abs(x) / (L / 2), 6);
    const low = 1 - THREE.MathUtils.smoothstep(y / H, 0.2, 0.45);
    p.setZ(i, z * (1 - 0.2 * t) * (1 - 0.13 * ends) * (1 - 0.04 * low));
  }
  g.computeVertexNormals();
}
function extrudeProfile(points, L, H, W, bevel, belt = 0.68, smooth = 3) {
  const shape = new THREE.Shape(densify(chaikin(points, smooth), 0.03).map(([x, y]) => new THREE.Vector2(x * L, y * H)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: W, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel * 1.5, bevelSegments: 5, curveSegments: 1,
  });
  g.translate(-L / 2, 0, -W / 2);
  shapeBody(g, L, H, belt);
  g.rotateY(Math.PI / 2);   // old qismi -Z tomonga qaraydi
  return g;
}
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }

function textTexture(lines, { w = 512, h = 256, bg = "#1d4ed8", fg = "#fff", font = "bold 64px system-ui", border = "#fff", sub = "42px system-ui" } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (border) { x.strokeStyle = border; x.lineWidth = Math.max(6, w / 60); x.strokeRect(8, 8, w - 16, h - 16); }
  x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle";
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((t, i) => {
    x.font = i === 0 ? font : sub;
    x.fillText(t, w / 2, h / (arr.length + 1) * (i + 1), w - 30);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 3D mashina modeli. opts: {taxi, plate, police} */
function buildCar(slug, color, opts = {}) {
  const [L, W, H, kind] = CAR_DIMS[slug] || CAR_DIMS.nexia1;
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  const r = kind === "truck" || kind === "bus" ? 0.5 : kind === "hatch" ? 0.28 : 0.32;

  if (kind === "truck") {
    const cab = cached("truckcab", () => new THREE.BoxGeometry(W, 2.6, 2.2));
    add(cab, paint(color), 0, 1.75, -L / 2 + 1.1);
    add(cached("truckwin", () => new THREE.BoxGeometry(W * 0.9, 0.9, 0.05)), M.glass(), 0, 2.4, -L / 2 - 0.01);
    const box = cached("truckbox", () => new THREE.BoxGeometry(W, 2.9, L - 2.5));
    add(box, mat("cargo", () => new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.6 })), 0, 1.95, 1.2);
    add(cached("truckchassis", () => new THREE.BoxGeometry(W * 0.9, 0.35, L)), M.black(), 0, 0.55, 0);
  } else if (kind === "bus") {
    add(cached("busbody", () => new THREE.BoxGeometry(W, 2.75, L)), paint(color), 0, 1.75, 0);
    add(cached("buswin", () => new THREE.BoxGeometry(W + 0.04, 0.9, L - 1.4)), M.glass(), 0, 2.3, 0.3);
    add(cached("busfront", () => new THREE.BoxGeometry(W * 0.92, 1.2, 0.05)), M.glass(), 0, 2.15, -L / 2 - 0.01);
    add(cached("busstripe", () => new THREE.BoxGeometry(W + 0.05, 0.25, L - 0.4)),
      mat("busstripe", () => new THREE.MeshStandardMaterial({ color: 0x1d4ed8 })), 0, 1.3, 0);
  } else {
    const prof = SLUG_PROFILES[slug] || PROFILES[kind];
    const gl = prof.glass;
    const belt = gl[0][1];
    add(cached(`body-${slug}`, () => extrudeProfile(prof.body, L, H, W - 0.08, 0.04, belt)), paint(color));
    add(cached(`glass-${slug}`, () => extrudeProfile(inflate(gl, 0.05), L, H, W + 0.075, 0, belt, 1)), M.glass());
    // tom (kuzov rangida) — oyna ustida
    const top = gl.slice(1, -1);
    const roofA = top[0][0], roofB = top[top.length - 1][0];
    const roofLen = (roofB - roofA) * L * 0.9;
    const roofZ = -((roofA + roofB) / 2 - 0.5) * L;
    const roofY = Math.max(...top.map(q => q[1])) * H + 0.03;
    add(cached(`roof-${slug}`, () => new THREE.BoxGeometry(W * 0.74, 0.05, roofLen)), paint(color), 0, roofY, roofZ);
    // B-stoyka
    const bz = -((roofA + roofB) / 2 + 0.03 - 0.5) * L;
    add(cached(`bpillar-${slug}`, () => new THREE.BoxGeometry(W + 0.09, (roofY / H - belt) * H * 0.9, 0.08)), M.black(),
      0, (belt * H + roofY) / 2, bz);
    // yon qoliplar (moldinglar) va eshik chiziqlari
    add(cached(`sill-${slug}`, () => new THREE.BoxGeometry(W * 0.99, 0.08, L * 0.5)), M.black(), 0, 0.27 * H, -0.02 * L);
    add(cached(`door-${slug}`, () => new THREE.BoxGeometry(W * 0.985, (belt - 0.3) * H * 0.85, 0.012)), M.black(), 0, (belt + 0.3) / 2 * H, bz);
    // oyna ostidagi xrom qolip va eshik tutqichlari
    const glassLen = (gl[gl.length - 1][0] - gl[0][0]) * L;
    const glassMid = -((gl[0][0] + gl[gl.length - 1][0]) / 2 - 0.5) * L;
    add(cached(`trim-${slug}`, () => new THREE.BoxGeometry(W * 0.95, 0.025, glassLen * 0.92)), M.chrome(), 0, belt * H - 0.01, glassMid);
    const handle = cached("handle", () => new THREE.BoxGeometry(W * 0.995, 0.03, 0.14));
    add(handle, M.chrome(), 0, (belt - 0.07) * H, bz - 0.35);
    add(handle, M.chrome(), 0, (belt - 0.07) * H, bz + 0.75);
    // bamperlar
    add(cached(`bumper-${slug}`, () => new THREE.BoxGeometry(W * 0.96, 0.2, 0.12)), M.black(), 0, 0.3 * H, -L / 2 - 0.02);
    add(cached(`bumper-${slug}`, () => new THREE.BoxGeometry(W * 0.96, 0.2, 0.12)), M.black(), 0, 0.3 * H, L / 2 + 0.02);
    // old chiroqlar — modelga qarab
    const style = LIGHT_STYLE[slug] || "box";
    const fy = (prof.body[prof.body.length - 2][1] + 0.01) * H;
    const fz = -L / 2 - 0.03;
    if (style === "drl") {
      // ingichka LED kunduzgi chiroqlar (K5 / Sonata uslubi)
      const drl = cached("drl", () => new THREE.BoxGeometry(0.42, 0.035, 0.05));
      const drlM = mat("drlm", () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff7e0, emissiveIntensity: 2.5 }));
      for (const s of [-1, 1]) {
        const a = add(drl, drlM, s * W * 0.3, fy + 0.04, fz); a.rotation.z = s * 0.18;
        const b = add(cached("drl2", () => new THREE.BoxGeometry(0.2, 0.03, 0.05)), drlM, s * W * 0.41, fy - 0.02, fz); b.rotation.z = -s * 0.6;
        add(cached("lens", () => new THREE.BoxGeometry(0.3, 0.07, 0.04)), M.glass(), s * W * 0.31, fy - 0.03, fz + 0.01);
      }
      add(cached("gril-wide", () => new THREE.BoxGeometry(W * 0.62, 0.14, 0.04)), M.black(), 0, 0.38 * H, fz - 0.01);
      // orqada butun kenglik bo'ylab chiroq chizig'i
      const bar = add(cached(`tailbar-${slug}`, () => new THREE.BoxGeometry(W * 0.9, 0.05, 0.05)), M.tail(), 0, (prof.body[1][1] - 0.04) * H, L / 2 + 0.03);
      g.userData.tails = [bar];
    } else {
      const big = style === "big", swept = style === "swept";
      const hl = cached(`hl-${style}`, () => new THREE.BoxGeometry(big ? 0.46 : swept ? 0.42 : 0.34, big ? 0.17 : swept ? 0.13 : 0.1, 0.05));
      for (const s of [-1, 1]) {
        const h = add(hl, M.head(), s * W * 0.32, fy, fz);
        if (swept) h.rotation.z = s * 0.12;
      }
      // xrom panjara (Cobalt — ikki qavatli)
      add(cached("grille", () => new THREE.BoxGeometry(0.62, 0.09, 0.04)), M.chrome(), 0, fy - 0.01, fz - 0.005);
      if (big) add(cached("grille2", () => new THREE.BoxGeometry(0.72, 0.16, 0.04)), M.black(), 0, fy - 0.17, fz - 0.005);
      add(cached("emblem", () => new THREE.BoxGeometry(0.12, 0.05, 0.03)),
        mat("emblemm", () => new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 1, roughness: 0.2 })), 0, fy - 0.01, fz - 0.03);
      const tl = cached(`tl-${style}`, () => new THREE.BoxGeometry(big ? 0.4 : 0.32, big ? 0.16 : 0.12, 0.05));
      const ty = (prof.body[1][1] - 0.06) * H;
      g.userData.tails = [add(tl, M.tail(), -W * 0.34, ty, L / 2 + 0.03), add(tl, M.tail(), W * 0.34, ty, L / 2 + 0.03)];
    }
    // tuman chiroqlari
    const fog = cached("fogl", () => new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10).rotateX(Math.PI / 2));
    add(fog, M.head(), -W * 0.36, 0.28 * H, -L / 2 - 0.09);
    add(fog, M.head(), W * 0.36, 0.28 * H, -L / 2 - 0.09);
    // ko'zgular
    const mirror = cached("mirror", () => new THREE.BoxGeometry(0.14, 0.1, 0.16));
    const my = belt * H + 0.05, mz = -(gl[gl.length - 1][0] - 0.06 - 0.5) * L;
    add(mirror, paint(color), -W / 2 - 0.08, my, mz);
    add(mirror, paint(color), W / 2 + 0.08, my, mz);
    // davlat raqami
    if (opts.plate) {
      const tex = textTexture([opts.plate], { w: 256, h: 56, bg: "#f8fafc", fg: "#0f172a", font: "bold 36px Consolas, monospace", border: "#0f172a" });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.12), new THREE.MeshBasicMaterial({ map: tex }));
      plate.position.set(0, 0.42 * H, L / 2 + 0.09);
      g.add(plate);
      g.userData.dispose = [tex, plate.geometry, plate.material];
    }
    // taksi shashkasi
    if (opts.taxi) {
      const tex = cached("taxitex", () => {
        const c = document.createElement("canvas"); c.width = 256; c.height = 64;
        const x = c.getContext("2d");
        for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#facc15"; x.fillRect(i * 16, j * 16, 16, 16); }
        x.fillStyle = "#facc15"; x.fillRect(64, 8, 128, 48);
        x.fillStyle = "#111"; x.font = "bold 40px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("TAXI", 128, 34);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      });
      const sign = add(cached("taxisign", () => new THREE.BoxGeometry(0.6, 0.18, 0.28)),
        mat("taxisign", () => new THREE.MeshStandardMaterial({ map: tex, emissive: 0x332600, roughness: 0.5 })),
        0, roofY + 0.12, roofZ);
      sign.rotation.y = Math.PI / 2;
    }
    if (opts.police) {
      add(cached(`pstripe-${slug}`, () => new THREE.BoxGeometry(W + 0.01, 0.12, L * 0.7)),
        mat("pstripe", () => new THREE.MeshStandardMaterial({ color: 0x1d4ed8 })), 0, 0.5 * H, 0);
      const lb = add(cached("lightbar", () => new THREE.BoxGeometry(0.9, 0.12, 0.22)),
        mat("lightbar", () => new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 1.5 })),
        0, roofY + 0.09, roofZ);
      lb.rotation.y = 0;
    }
  }
  // g'ildiraklar
  // shina: yumaloq profil (Lathe), disk: 5 ta parrak + markaz + tormoz diski
  const tw = kind === "truck" || kind === "bus" ? 0.3 : 0.21;
  const wheel = cached(`wheel-${r}`, () => {
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const a = -Math.PI / 2 + Math.PI * k / 12;
      pts.push(new THREE.Vector2(r * 0.64 + (r * 0.36) * Math.cos(a) * 0.95 + r * 0.02, (tw / 2) * Math.sin(a)));
    }
    return new THREE.LatheGeometry(pts, 26).rotateZ(Math.PI / 2);
  });
  const rimGroup = (s) => {
    const rg = new THREE.Group();
    const face = s * (tw / 2 - 0.02);
    const disc = new THREE.Mesh(cached(`rimdisc-${r}`, () => new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.04, 24).rotateZ(Math.PI / 2)),
      mat("rimdark", () => new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.6, roughness: 0.5 })));
    disc.position.x = face - s * 0.03; rg.add(disc);
    const lip = new THREE.Mesh(cached(`rimlip-${r}`, () => new THREE.TorusGeometry(r * 0.62, 0.018, 6, 28).rotateY(Math.PI / 2)), M.rim());
    lip.position.x = face; rg.add(lip);
    for (let k = 0; k < 5; k++) {
      const sp = new THREE.Mesh(cached(`spoke-${r}`, () => new THREE.BoxGeometry(0.03, r * 0.56, 0.07).translate(0, r * 0.3, 0)), M.rim());
      sp.position.x = face; sp.rotation.x = k * Math.PI * 2 / 5; rg.add(sp);
    }
    const hub = new THREE.Mesh(cached(`hub-${r}`, () => new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.05, 12).rotateZ(Math.PI / 2)), M.chrome());
    hub.position.x = face + s * 0.01; rg.add(hub);
    return rg;
  };
  const axles = kind === "truck" || kind === "bus" ? [-L / 2 + 1.5, L / 2 - 1.8] : [-L * 0.32, L * 0.31];
  const arch = kind === "truck" || kind === "bus" ? null
    : cached(`arch-${r}`, () => new THREE.TorusGeometry(r + 0.05, 0.05, 6, 16, Math.PI).rotateY(Math.PI / 2));
  g.userData.wheels = [];
  for (const z of axles) for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.13);
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(wheel, M.tire()); tire.castShadow = true; wg.add(tire);
    wg.add(rimGroup(s));
    wg.position.set(x, r, z);
    g.add(wg);
    g.userData.wheels.push(wg);
    if (arch) add(arch, M.black(), s * (W / 2 - 0.05), r, z);   // g'ildirak usti qora qoplama
  }
  g.userData.dims = { L, W, H };
  return g;
}

/** Bekatda kutayotgan odam (oddiy figura). Qo'li ko'tarilgan — taksini to'xtatyapti. */
const PICKUP_NAMES = ["Dilshod aka", "Malika opa", "Bobur", "Zuhra xola", "Sanjar", "Gulnora", "Otabek", "Nodira opa", "Jasur"];
const CITY_LEN = 420;   // shahar ichidagi yo'l uzunligi (m)
const CLOTHES = [0x1e3a8a, 0x7f1d1d, 0x14532d, 0x374151, 0x9a3412, 0x6b21a8, 0x0f766e, 0xbe185d];
function makePerson(seed) {
  const g = new THREE.Group();
  const r = (k) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const female = r(1) < 0.45;
  const cloth = mat("cl" + (seed % CLOTHES.length), () => new THREE.MeshStandardMaterial({ color: CLOTHES[seed % CLOTHES.length], roughness: 0.85 }));
  const skinTones = [0xe0ac86, 0xd39b74, 0xc68a62, 0xeec3a1];
  const skin = mat("skin" + (seed % 4), () => new THREE.MeshStandardMaterial({ color: skinTones[seed % 4], roughness: 0.7 }));
  const pants = mat("pants" + (seed % 3), () => new THREE.MeshStandardMaterial({ color: [0x1f2937, 0x334155, 0x3f3a32][seed % 3], roughness: 0.85 }));
  const hair = mat("hair", () => new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.9 }));
  const shoe = mat("shoe", () => new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }));
  const part = (geo, m, x, y, z) => { const mm = new THREE.Mesh(geo, m); mm.position.set(x, y, z); mm.castShadow = true; g.add(mm); return mm; };
  const sc = 0.92 + r(2) * 0.16;
  // oyoqlar va oyoq kiyim
  for (const s of [-0.1, 0.1]) {
    part(cached("leg2", () => new THREE.CapsuleGeometry(0.075, 0.68, 3, 8)), female ? skin : pants, s, 0.47, 0);
    part(cached("shoe2", () => new THREE.BoxGeometry(0.12, 0.08, 0.26)), shoe, s, 0.04, -0.04);
  }
  if (female) {
    // uzun ko'ylak (atlas uslubida)
    const dressM = mat("dress" + (seed % 4), () => new THREE.MeshStandardMaterial({ color: [0x7e22ce, 0xbe123c, 0x0369a1, 0xca8a04][seed % 4], roughness: 0.6 }));
    part(cached("dress", () => new THREE.CylinderGeometry(0.17, 0.32, 0.95, 12)), dressM, 0, 0.95, 0);
    part(cached("chest", () => new THREE.CapsuleGeometry(0.16, 0.25, 3, 10)), dressM, 0, 1.35, 0);
  } else {
    part(cached("hips", () => new THREE.CapsuleGeometry(0.15, 0.1, 3, 10)), pants, 0, 0.9, 0);
    part(cached("torso2", () => new THREE.CapsuleGeometry(0.19, 0.38, 4, 12)), cloth, 0, 1.25, 0);
  }
  part(cached("neck", () => new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8)), skin, 0, 1.58, 0);
  part(cached("head2", () => new THREE.SphereGeometry(0.115, 16, 12).scale(1, 1.15, 1.05)), skin, 0, 1.73, 0);
  if (female) {
    // ro'mol
    const scarf = mat("scarf" + (seed % 3), () => new THREE.MeshStandardMaterial({ color: [0xf8fafc, 0xfca5a5, 0x93c5fd][seed % 3], roughness: 0.8 }));
    part(cached("scarf", () => new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)), scarf, 0, 1.75, 0.015);
  } else if (seed % 3 === 0) {
    part(cached("doppi2", () => new THREE.CylinderGeometry(0.105, 0.115, 0.07, 4)), mat("doppim", () => new THREE.MeshStandardMaterial({ color: 0x111111 })), 0, 1.86, 0);
    part(cached("hair2", () => new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)), hair, 0, 1.76, 0.01);
  } else {
    part(cached("hair2", () => new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)), hair, 0, 1.76, 0.01);
  }
  // qo'llar: chap pastda, o'ng — taksini to'xtatish uchun ko'tarilgan (yelkadan aylanadi)
  part(cached("arm2", () => new THREE.CapsuleGeometry(0.055, 0.5, 3, 8)), female ? skin : cloth, -0.25, 1.17, 0).rotation.z = -0.08;
  const shoulder = new THREE.Group(); shoulder.position.set(0.24, 1.45, 0); g.add(shoulder);
  const arm = new THREE.Mesh(cached("arm2", () => new THREE.CapsuleGeometry(0.055, 0.5, 3, 8)), female ? skin : cloth);
  arm.position.set(0, -0.3, 0); arm.castShadow = true; shoulder.add(arm);
  const hand = new THREE.Mesh(cached("hand", () => new THREE.SphereGeometry(0.05, 8, 6)), skin);
  hand.position.set(0, -0.6, 0); shoulder.add(hand);
  shoulder.rotation.z = 2.6;
  g.userData.wave = shoulder;
  if (seed % 2) part(cached("bag2", () => new THREE.BoxGeometry(0.42, 0.32, 0.2)), mat("bagm", () => new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.7 })), -0.42, 0.17, 0.12);
  g.scale.setScalar(sc);
  return g;
}
function setBraking(car, on) {
  const t = car.userData.tails;
  if (!t || car.userData.braking === on) return;
  car.userData.braking = on;
  t.forEach(m => { m.material = on ? M.tailOn() : M.tail(); });
}

// ---------------------------------------------------------------------------
// Kichik ko'rinish (garaj, pitak): 3D modelni rasmga aylantirish
// ---------------------------------------------------------------------------
let previewKit = null;
function previewRenderer() {
  if (previewKit) return previewKit;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(320, 200);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = makeEnv(renderer, 0x9cc9ee, 0x3b4a5c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(4, 6, 3); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }));
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(30, 320 / 200, 0.1, 100);
  previewKit = { renderer, scene, camera };
  return previewKit;
}
function drawCarPreview(canvas, car, color) {
  if (!canvas) return;
  try {
    const { renderer, scene, camera } = previewRenderer();
    const model = buildCar(car.slug, color || car.default_color, { taxi: true });
    const { L, H } = model.userData.dims;
    model.rotation.y = -1.55;
    scene.add(model);
    const d = L * 1.55 + 1;
    camera.position.set(d * 0.75, H * 1.6 + 0.8, d * 0.62);
    camera.lookAt(0, H * 0.45, 0);
    renderer.render(scene, camera);
    scene.remove(model);
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 96, h = canvas.clientHeight || 60;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    const src = renderer.domElement;
    const scale = Math.min(canvas.width / src.width, canvas.height / src.height);
    const dw = src.width * scale, dh = src.height * scale;
    ctx.drawImage(src, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  } catch (e) { console.warn("Preview xatosi", e); }
}

function makeEnv(renderer, sky, ground) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const cTop = new THREE.Color(sky), cBot = new THREE.Color(ground);
  const colors = [];
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / 50 * 0.5 + 0.5, 0, 1);
    const c = cBot.clone().lerp(cTop, Math.pow(t, 0.8));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sunBox = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  sunBox.position.set(20, 30, 10);
  s.add(sunBox);
  const env = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return env;
}

// ---------------------------------------------------------------------------
// Ob-havo sozlamalari
// ---------------------------------------------------------------------------
const WEATHER_FX = {
  ochiq:    { sky: 0x8cc8f0, fog: [160, 950], sun: 2.6, hemi: 1.1, grip: 1.0 },
  jazirama: { sky: 0xf0d9a6, fog: [90, 650], sun: 3.2, hemi: 1.2, grip: 1.0, tint: 0xfff0d0 },
  yomgir:   { sky: 0x6f7b88, fog: [35, 380], sun: 0.7, hemi: 0.9, grip: 0.8, wet: true, particles: "rain" },
  qor:      { sky: 0xc5cfd9, fog: [25, 260], sun: 0.9, hemi: 1.2, grip: 0.6, snow: true, particles: "snow" },
  muzlama:  { sky: 0xb7c7d4, fog: [60, 480], sun: 1.1, hemi: 1.1, grip: 0.45, snow: true, wet: true },
  tuman:    { sky: 0xbcc3ca, fog: [6, 105], sun: 0.6, hemi: 1.1, grip: 0.95 },
  chang:    { sky: 0xc39a5f, fog: [8, 140], sun: 1.0, hemi: 1.0, grip: 0.85, particles: "dust" },
};

let sharedRenderer = null;

// ---------------------------------------------------------------------------
// O'yin
// ---------------------------------------------------------------------------
class Game {
  constructor(canvas, cfg, hooks) {
    this.canvas = canvas;
    this.cfg = cfg;
    this.hooks = hooks;
    const car = cfg.car;
    this.len = cfg.game_length_m;
    this.sf = cfg.game_speed_factor;
    this.limit = cfg.speed_limit;
    this.pos = 0;
    this.speed = 0;
    this.offset = LANES[3];
    this.latV = 0;
    this.fuel = car.fuel_level;
    this.refuel = 0;
    this.time = 0;
    this.maxSpeed = 0;
    this.radarHits = 0;
    this.collisions = 0;
    this.violations = 0;
    this.ac = false;
    this.acUsedTime = 0;
    this.paused = false;
    this.ended = false;
    this.invul = 0;
    this.shake = 0;
    this.keys = { up: false, down: false, left: false, right: false };
    this.traffic = [];
    this.passed = { radars: new Set(), ypx: new Set(), stops: new Set() };
    // bekatlar: kutayotgan yo'lovchilar
    this.stops = (cfg.objects.bus_stops || []).map(s => ({ ...s, left: s.waiting, people: [], timer: 0 }));
    this.pickups = [];
    this.onboard = (cfg.passengers || []).length;
    this.inOncoming = false;
    this.refuelling = false;
    this.lastBubble = 8;
    this.emptyTimer = 0;
    this.camMode = 0;
    this.seed = Math.floor(Math.random() * 1e6);
    this.chunks = new Map();

    this.fx = WEATHER_FX[cfg.weather] || WEATHER_FX.ochiq;
    this.grip = this.fx.grip;
    if (car.winter_tires && (cfg.weather === "qor" || cfg.weather === "muzlama")) this.grip += 0.25;
    this.accel = 100 / car.acceleration;
    this.vmax = car.max_speed;
    this.trafficTarget = 5 + Math.round(cfg.traffic_density * 12);
    const dims = CAR_DIMS[car.slug] || CAR_DIMS.nexia1;
    this.carL = dims[0]; this.carW = dims[1];

    this._loop = this._loop.bind(this);
    this._onKey = this._onKey.bind(this);
    this._onResize = this._onResize.bind(this);
    this._onVis = () => { if (document.hidden && !this.ended) this.hooks.onPauseRequest(); };
  }

  // ---------- hayot sikli ----------
  start() {
    this._initScene();
    window.addEventListener("keydown", this._onKey);
    window.addEventListener("keyup", this._onKey);
    window.addEventListener("resize", this._onResize);
    document.addEventListener("visibilitychange", this._onVis);
    this._onResize();
    for (let i = 0; i < this.trafficTarget; i++) this._spawn(true);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._loop);
    this.hooks.onToast(`${this.cfg.from_region.pitak_name} → ${this.cfg.to_region.short_name}. Oq yo'l!`, 2500);
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this._onKey);
    window.removeEventListener("keyup", this._onKey);
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVis);
    for (const key of [...this.chunks.keys()]) this._dropChunk(key);
    for (const t of this.traffic) this.scene.remove(t.mesh);
    this.flashEl?.remove();
    if (this.player?.userData.dispose) this.player.userData.dispose.forEach(d => d.dispose());
    this.roadTex?.dispose(); this.passTex?.dispose();
    this.particles?.geometry.dispose();
    this.scene?.environment?.dispose();
  }
  pause() { this.paused = true; }
  resume() { this.paused = false; this.last = performance.now(); }
  setKey(k, v) { this.keys[k] = v; }
  toggleAC() {
    if (!this.cfg.car.has_ac) { this.hooks.onToast("Konditsioner buzilgan! Garajda ta'mirlang.", 1800); return this.ac; }
    this.ac = !this.ac;
    return this.ac;
  }
  toggleCamera() { this.camMode = (this.camMode + 1) % 3; }

  _onResize() {
    const r = this.canvas.getBoundingClientRect();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / Math.max(1, r.height);
    this.camera.fov = this.camera.aspect < 0.8 ? 72 : 60;
    this.camera.updateProjectionMatrix();
  }
  _onKey(e) {
    const down = e.type === "keydown";
    const map = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", Space: "down",
      ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
    if (map[e.code]) { this.keys[map[e.code]] = down; e.preventDefault(); }
    if (down && e.code === "KeyC") this.hooks.onACToggle();
    if (down && e.code === "KeyV") this.toggleCamera();
    if (down && (e.code === "Escape" || e.code === "KeyP")) this.hooks.onPauseRequest();
  }

  // ---------- trassa geometriyasi ----------
  inPass(p) { const z = this.cfg.objects.pass_zone; return !!z && p >= z[0] && p <= z[1]; }
  passFade(p, margin = 400) {
    const z = this.cfg.objects.pass_zone;
    if (!z) return 0;
    return THREE.MathUtils.clamp(Math.min((p - z[0] + margin) / margin, (z[1] + margin - p) / margin), 0, 1);
  }
  curveAt(p) {
    const rt = this.cfg.road_type;
    const amp = (rt === "tog" ? 26 : rt === "dovon" ? 20 : rt === "chol" ? 5 : 9) + this.passFade(p) * 30;
    return Math.sin(p / 260 + 0.7) * amp + Math.sin(p / 97 + 1.3) * amp * 0.22;
  }
  heightAt(p) {
    const rt = this.cfg.road_type;
    let h = rt === "dovon" || rt === "tog" ? Math.sin(p / 420) * 7 + Math.sin(p / 150) * 2
      : rt === "chol" ? Math.sin(p / 330) * 1.6 : Math.sin(p / 520) * 2.2;
    const z = this.cfg.objects.pass_zone;
    if (z) {
      const a = z[0] - 500, b = z[1] + 500;
      if (p > a && p < b) h += Math.sin(Math.PI * (p - a) / (b - a)) ** 2 * 45;
    }
    return h;
  }
  slopeX(p) { return (this.curveAt(p + 1) - this.curveAt(p - 1)) / 2; }
  slopeY(p) { return (this.heightAt(p + 1) - this.heightAt(p - 1)) / 2; }
  rnd(n) { const x = Math.sin(n * 12.9898 + this.seed * 0.001) * 43758.5453; return x - Math.floor(x); }
  isSnowy() { return this.fx.snow || ((this.cfg.road_type === "dovon") && this.cfg.temperature_c <= 5); }

  // ---------- sahna ----------
  _initScene() {
    if (!sharedRenderer) {
      sharedRenderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
      sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
      sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedRenderer.toneMappingExposure = 1.0;
      sharedRenderer.shadowMap.enabled = true;
      sharedRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer = sharedRenderer;
    const fx = this.fx;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(fx.sky);
    scene.fog = new THREE.Fog(fx.sky, fx.fog[0], fx.fog[1]);
    scene.environment = makeEnv(this.renderer, fx.sky, 0x4b5563);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1500);

    const hemi = new THREE.HemisphereLight(fx.tint || 0xdbeafe, 0x5b5140, fx.hemi);
    scene.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight(fx.tint || 0xfff4e0, fx.sun);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -35; sc.right = 35; sc.top = 35; sc.bottom = -35; sc.near = 1; sc.far = 220;
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);

    // materiallar
    this.roadTex = this._roadTexture(false);
    this.passTex = this._roadTexture(true);
    const wet = fx.wet ? { roughness: 0.35, metalness: 0.25 } : { roughness: 0.92, metalness: 0 };
    this.mRoad = new THREE.MeshStandardMaterial({ map: this.roadTex, ...wet });
    this.mPass = new THREE.MeshStandardMaterial({ map: this.passTex, ...wet });
    this.mShoulder = new THREE.MeshStandardMaterial({ color: this.cfg.road_type === "chol" ? 0xb59a63 : 0x8a8476, roughness: 1 });
    this.mGround = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mRail = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide });
    this.mPole = mat("pole", () => new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.6, roughness: 0.4 }));

    // o'yinchi mashinasi
    const car = this.cfg.car;
    this.player = buildCar(car.slug, car.color, { taxi: true, plate: car.plate });
    this.player.rotation.order = "YXZ";
    scene.add(this.player);

    // ob-havo zarrachalari
    if (fx.particles) {
      const n = fx.particles === "rain" ? 2500 : 1800;
      const geo = new THREE.BufferGeometry();
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = (Math.random() - 0.5) * 80; arr[i * 3 + 1] = Math.random() * 30; arr[i * 3 + 2] = (Math.random() - 0.5) * 100; }
      geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      const pm = new THREE.PointsMaterial({
        color: fx.particles === "rain" ? 0xaed6f1 : fx.particles === "snow" ? 0xffffff : 0xd6b47a,
        size: fx.particles === "rain" ? 0.07 : fx.particles === "snow" ? 0.16 : 0.12,
        transparent: true, opacity: fx.particles === "rain" ? 0.6 : 0.9, depthWrite: false,
      });
      this.particles = new THREE.Points(geo, pm);
      this.particles.frustumCulled = false;
      scene.add(this.particles);
    }

    // ekran chaqnashi (radar / to'qnashuv)
    this.flashEl = document.createElement("div");
    Object.assign(this.flashEl.style, { position: "absolute", inset: "0", background: "#fff", opacity: "0", pointerEvents: "none", transition: "opacity .25s" });
    this.canvas.parentElement.appendChild(this.flashEl);
    this._updateChunks();
  }

  _roadTexture(pass) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 1024;
    const x = c.getContext("2d");
    x.fillStyle = "#3d4047"; x.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 9000; i++) {       // asfalt donadorligi
      const v = 50 + Math.random() * 30;
      x.fillStyle = `rgba(${v},${v},${v + 4},${Math.random() * 0.5})`;
      x.fillRect(Math.random() * 512, Math.random() * 1024, 2, 2);
    }
    // g'ildirak izlari
    x.fillStyle = "rgba(20,20,24,.18)";
    for (const u of [0.125, 0.375, 0.625, 0.875]) { x.fillRect(u * 512 - 22, 0, 12, 1024); x.fillRect(u * 512 + 10, 0, 12, 1024); }
    const px = (l) => (l + ROAD_HALF) / (ROAD_HALF * 2) * 512;
    x.fillStyle = "#e8e8e8";
    x.fillRect(px(-ROAD_HALF + 0.25) - 3, 0, 6, 1024);
    x.fillRect(px(ROAD_HALF - 0.25) - 3, 0, 6, 1024);
    for (const l of [-LANE, LANE]) x.fillRect(px(l) - 3, 0, 6, 340);      // 4 m chiziq / 8 m bo'shliq
    if (pass) {
      x.fillStyle = "#facc15";
      x.fillRect(px(0) - 9, 0, 5, 1024); x.fillRect(px(0) + 4, 0, 5, 1024);
    } else {
      x.fillRect(px(0) - 3, 0, 6, 340);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // ---------- bo'laklar (chunk): yo'l, yer, dekor, obyektlar ----------
  _updateChunks() {
    const from = Math.floor((this.pos - 80) / CHUNK), to = Math.floor((this.pos + 800) / CHUNK);
    for (let i = from; i <= to; i++) if (!this.chunks.has(i) && i * CHUNK < this.len + 300) this._buildChunk(i);
    for (const key of [...this.chunks.keys()]) if (key < from || key > to + 2) this._dropChunk(key);
  }
  _dropChunk(key) {
    const ch = this.chunks.get(key);
    if (!ch) return;
    this.scene.remove(ch.group);
    ch.dispose.forEach(d => d.dispose());
    this.chunks.delete(key);
  }

  _ribbon(p0, p1, step, xs, yfn, colorFn, uvFn) {
    const rows = Math.round((p1 - p0) / step) + 1;
    const cols = xs.length;
    const pos = new Float32Array(rows * cols * 3);
    const col = colorFn ? new Float32Array(rows * cols * 3) : null;
    const uv = uvFn ? new Float32Array(rows * cols * 2) : null;
    const tmp = new THREE.Color();
    for (let r = 0; r < rows; r++) {
      const p = p0 + r * step, cx = this.curveAt(p), h = this.heightAt(p);
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        pos[i * 3] = cx + xs[c];
        pos[i * 3 + 1] = h + yfn(xs[c], p);
        pos[i * 3 + 2] = -p;
        if (col) { colorFn(xs[c], p, pos[i * 3 + 1] - h, tmp); col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b; }
        if (uv) { const [u, v] = uvFn(c, p); uv[i * 2] = u; uv[i * 2 + 1] = v; }
      }
    }
    const idx = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, b, d, b, e, d);   // soat miliga teskari — normal tepaga qaraydi
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (uv) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /** Shahar ichi (reys boshi va oxiri): 1 — shahar, 0 — trassa. */
  cityK(p) {
    const d = Math.min(p, this.len - p);
    return 1 - THREE.MathUtils.smoothstep(d, CITY_LEN, CITY_LEN + 160);
  }
  inCity(p) { return this.cityK(p) > 0.5; }
  _terrain(x, p) {
    const ax = Math.abs(x);
    if (ax < 9.5) return -0.06;
    const k = this.cityK(p);
    if (k >= 1) return ax < 17 ? 0.16 : 0.05;
    const h = this._terrainRaw(x, p);
    return k > 0 ? h * (1 - k) + (ax < 17 ? 0.16 : 0.05) * k : h;
  }
  _terrainRaw(x, p) {
    const rt = this.cfg.road_type, ax = Math.abs(x);
    if (rt === "dovon" || rt === "tog") {
      if (ax < 24) return -0.4 + (ax - 9.5) * 0.12;
      const side = x < 0 ? 1 : -1;
      const k = Math.pow((ax - 24) / 110, 1.35);
      return 1.4 + k * (70 + 45 * this.passFade(p)) * (0.65 + 0.35 * Math.sin(p / 85 + side * 2.1) * Math.sin(p / 33 + ax / 40));
    }
    if (rt === "chol") return ax < 14 ? -0.2 : Math.max(0, Math.sin(x / 15 + p / 27) * Math.sin(p / 47 + x / 33)) * 3.5 * Math.min(1, (ax - 14) / 30);
    return ax < 12 ? -0.45 : 0;  // ariq
  }
  _groundColor(x, p, y, out) {
    const rt = this.cfg.road_type, ax = Math.abs(x), snowy = this.isSnowy();
    if (this.inCity(p)) {
      if (ax < 17) return out.set(snowy ? 0xd9dee3 : 0xa9a49c);          // trotuar
      if (ax < 24) return out.set(snowy ? 0xeef2f6 : 0x5f8a3a);          // gazon
      return out.set(snowy ? 0xe2e8f0 : 0x7d8086);                       // hovli asfalti
    }
    if (rt === "dovon" || rt === "tog") {
      const snowLine = snowy ? 8 : 38;
      if (y > snowLine + Math.sin(p / 30 + x) * 4) return out.set(0xf1f5f9);
      if (ax < 20) return out.set(snowy ? 0xdfe5ea : 0x6b6a52);
      return out.set(0x7a6a55).lerp(new THREE.Color(0x4f5b3a), Math.max(0, Math.min(1, 1 - y / 30)) * 0.6);
    }
    if (snowy) return out.set(ax < 12 ? 0xd5dde4 : 0xeef2f6);
    if (rt === "chol") return out.set(y > 1.8 ? 0xe3c58c : 0xd4b47a);
    if (ax < 12) return out.set(0x5d7d3a);
    // dalalar: paxta, bug'doy, shudgor, beda
    const field = Math.floor(p / 70 + (x < 0 ? 0.5 : 0)) + Math.floor(ax / 60) * 7;
    const r = this.rnd(field);
    return out.set(r < 0.3 ? 0xd9dccf : r < 0.55 ? 0x6f9a3b : r < 0.75 ? 0xb9a35a : r < 0.9 ? 0x7b5b3a : 0x4f8a33);
  }

  _buildChunk(i) {
    const p0 = i * CHUNK, p1 = p0 + CHUNK;
    const group = new THREE.Group();
    const dispose = [];
    const add = (mesh, shadow = false) => {
      mesh.receiveShadow = true;
      mesh.castShadow = shadow;
      group.add(mesh);
      return mesh;
    };
    // yer
    const gxs = [-360, -220, -140, -90, -55, -34, -24, -16, -12, -9.5, 9.5, 12, 16, 24, 34, 55, 90, 140, 220, 360];
    const ground = this._ribbon(p0, p1, 5, gxs, (x, p) => this._terrain(x, p), (x, p, y, c) => this._groundColor(x, p, y, c));
    add(new THREE.Mesh(ground, this.mGround)); dispose.push(ground);
    // yelka va asfalt
    const sh = this._ribbon(p0, p1, 2.5, [-9.4, -ROAD_HALF, ROAD_HALF, 9.4], () => 0.02);
    add(new THREE.Mesh(sh, this.mShoulder)); dispose.push(sh);
    const road = this._ribbon(p0, p1, 2.5, [-ROAD_HALF, 0, ROAD_HALF], () => 0.05, null, (c, p) => [c / 2, p / 12]);
    const passChunk = this.inPass(p0 + CHUNK / 2);
    add(new THREE.Mesh(road, passChunk ? this.mPass : this.mRoad)); dispose.push(road);
    // to'siqlar (dovon / tog')
    const rt = this.cfg.road_type;
    if (rt === "dovon" || rt === "tog") {
      for (const s of [-1, 1]) {
        const rail = this._ribbon(p0, p1, 2.5, [s * 9.2, s * 9.2], (x) => 0, null);
        // vertikal lenta: ikkinchi ustunni ko'taramiz
        const pa = rail.attributes.position;
        for (let k = 0; k < pa.count; k++) if (k % 2 === 1) pa.setY(k, pa.getY(k) + 0.75); else pa.setY(k, pa.getY(k) + 0.45);
        rail.computeVertexNormals();
        add(new THREE.Mesh(rail, this.mRail), true); dispose.push(rail);
      }
    }
    this._decor(i, p0, p1, group, dispose);
    this._objects(p0, p1, group, dispose);
    this.scene.add(group);
    this.chunks.set(i, { group, dispose });
  }

  _instanced(geo, material, mats, group, dispose, shadow = true) {
    if (!mats.length) return;
    const im = new THREE.InstancedMesh(geo, material, mats.length);
    mats.forEach((m, k) => im.setMatrixAt(k, m));
    im.castShadow = shadow; im.receiveShadow = true;
    group.add(im);
    dispose.push({ dispose: () => im.dispose() });
  }

  _decor(i, p0, p1, group, dispose) {
    const rt = this.cfg.road_type, snowy = this.isSnowy();
    const mtx = (x, y, z, s = 1, sy = s, ry = 0) => new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));
    const at = (p, x) => [this.curveAt(p) + x, this.heightAt(p) + this._terrain(x, p), -p];
    const G = {
      trunk: cached("trunk", () => new THREE.CylinderGeometry(0.12, 0.18, 2.2, 6).translate(0, 1.1, 0)),
      poplar: cached("poplar", () => new THREE.SphereGeometry(1, 8, 8).scale(0.9, 4.6, 0.9).translate(0, 6, 0)),
      crown: cached("crown", () => new THREE.IcosahedronGeometry(2.1, 1).translate(0, 3.6, 0)),
      cone: cached("cone", () => new THREE.ConeGeometry(1.4, 4.5, 7).translate(0, 3.2, 0)),
      bush: cached("bush", () => new THREE.IcosahedronGeometry(0.7, 0).translate(0, 0.4, 0)),
      rock: cached("rock", () => new THREE.DodecahedronGeometry(1.4, 0).translate(0, 0.6, 0)),
      house: cached("house", () => new THREE.BoxGeometry(9, 3.2, 7).translate(0, 1.6, 0)),
      roof: cached("roof", () => new THREE.BoxGeometry(9.6, 0.35, 7.6).translate(0, 3.35, 0)),
      wall: cached("wall", () => new THREE.BoxGeometry(0.25, 2, 14).translate(0, 1, 0)),
      pole: cached("epole", () => new THREE.CylinderGeometry(0.1, 0.13, 9, 6).translate(0, 4.5, 0)),
    };
    const C = {
      trunk: mat("trunk", () => new THREE.MeshLambertMaterial({ color: 0x6b4f35 })),
      poplar: mat(snowy ? "poplarS" : "poplar", () => new THREE.MeshLambertMaterial({ color: snowy ? 0x9aa58f : 0x3f6e2a })),
      crown: mat(snowy ? "crownS" : "crown", () => new THREE.MeshLambertMaterial({ color: snowy ? 0xe5e9ec : 0x4c7f2f })),
      juniper: mat(snowy ? "junS" : "jun", () => new THREE.MeshLambertMaterial({ color: snowy ? 0xcfd8d0 : 0x2f4f2c })),
      saksaul: mat("saksaul", () => new THREE.MeshLambertMaterial({ color: 0x7d7a45 })),
      rock: mat("rock", () => new THREE.MeshLambertMaterial({ color: 0x6f665c })),
      house: mat("house", () => new THREE.MeshLambertMaterial({ color: 0xe7dcc2 })),
      roof: mat("roofm", () => new THREE.MeshLambertMaterial({ color: 0x9aa3ad })),
      wall: mat("wallm", () => new THREE.MeshLambertMaterial({ color: 0xcdbb98 })),
      pole: mat("epolem", () => new THREE.MeshLambertMaterial({ color: 0x9e9e9e })),
    };
    const list = { trunk: [], poplar: [], crown: [], cone: [], bush: [], rock: [], house: [], roof: [], wall: [], pole: [] };
    if (this.inCity(p0 + CHUNK / 2)) {
      this._cityDecor(i, p0, p1, group, dispose, at, mtx, list);
    } else if (rt === "oddiy") {
      // yo'l bo'yi teraklari (har 7 m da), ba'zan qishloqlar
      for (const s of [-1, 1]) {
        const village = this.rnd(i * 3 + s) > 0.82;
        for (let p = p0; p < p1; p += 7) {
          if (this.rnd(p * 1.7 + s) < 0.12) continue;
          const x = s * (13 + this.rnd(p + s) * 0.8);
          const [X, Y, Z] = at(p, x);
          const sc = 0.85 + this.rnd(p * 3.1) * 0.35;
          list.trunk.push(mtx(X, Y, Z, sc)); list.poplar.push(mtx(X, Y, Z, sc));
        }
        if (village) {
          for (let k = 0; k < 2; k++) {
            const p = p0 + 10 + k * 22, x = s * (28 + this.rnd(i + k) * 15);
            const [X, Y, Z] = at(p, x);
            list.house.push(mtx(X, Y, Z, 1, 1, this.rnd(p) * 0.3)); list.roof.push(mtx(X, Y, Z, 1, 1, this.rnd(p) * 0.3));
            const [wx, wy, wz] = at(p, s * 20);
            list.wall.push(mtx(wx, wy, wz));
            const [cx, cy, cz] = at(p + 8, s * 34);
            list.trunk.push(mtx(cx, cy, cz)); list.crown.push(mtx(cx, cy, cz, 1.1));  // tut daraxti
          }
        }
        // elektr ustunlari
        if (i % 2 === 0) { const [X, Y, Z] = at(p0, s * 17); list.pole.push(mtx(X, Y, Z)); }
      }
    } else if (rt === "chol") {
      for (let k = 0; k < 7; k++) {
        const s = this.rnd(i * 11 + k) > 0.5 ? 1 : -1;
        const p = p0 + this.rnd(i * 5 + k) * CHUNK, x = s * (15 + this.rnd(i * 7 + k) * 120);
        const [X, Y, Z] = at(p, x);
        if (this.rnd(i * 13 + k) > 0.75) list.rock.push(mtx(X, Y, Z, 0.4 + this.rnd(k + i) * 0.5));
        else list.bush.push(mtx(X, Y, Z, 0.8 + this.rnd(i + k * 2) * 1.2, 0.7));
      }
      if (this.rnd(i * 17) > 0.86) this._camel(group, ...at(p0 + 20, (this.rnd(i) > 0.5 ? 1 : -1) * (28 + this.rnd(i * 2) * 30)));
    } else {
      for (let k = 0; k < 9; k++) {
        const s = this.rnd(i * 11 + k) > 0.5 ? 1 : -1;
        const p = p0 + this.rnd(i * 5 + k) * CHUNK, x = s * (13 + this.rnd(i * 7 + k) * 70);
        const [X, Y, Z] = at(p, x);
        if (this.rnd(i * 13 + k) > 0.55) list.rock.push(mtx(X, Y, Z, 0.6 + this.rnd(k + i) * 1.4, 0.5 + this.rnd(k) * 0.8, this.rnd(k * 9)));
        else { list.cone.push(mtx(X, Y, Z, 0.7 + this.rnd(i + k) * 0.6)); list.trunk.push(mtx(X, Y, Z, 0.6)); }
      }
    }
    this._instanced(G.trunk, C.trunk, list.trunk, group, dispose);
    this._instanced(G.poplar, C.poplar, list.poplar, group, dispose);
    this._instanced(G.crown, C.crown, list.crown, group, dispose);
    this._instanced(G.cone, C.juniper, list.cone, group, dispose);
    this._instanced(G.bush, C.saksaul, list.bush, group, dispose);
    this._instanced(G.rock, C.rock, list.rock, group, dispose);
    this._instanced(G.house, C.house, list.house, group, dispose);
    this._instanced(G.roof, C.roof, list.roof, group, dispose);
    this._instanced(G.wall, C.wall, list.wall, group, dispose);
    this._instanced(G.pole, C.pole, list.pole, group, dispose);
  }

  /** Shahar: ko'p qavatli uylar, do'konlar, trotuar bordyuri, ko'cha chiroqlari, daraxtlar, piyodalar. */
  _cityDecor(i, p0, p1, group, dispose, at, mtx, list) {
    const snowy = this.isSnowy();
    const G = {
      panel5: cached("panel5", () => new THREE.BoxGeometry(12, 15, 36).translate(0, 7.5, 0)),
      panel9: cached("panel9", () => new THREE.BoxGeometry(14, 27, 14).translate(0, 13.5, 0)),
      shop: cached("shopbox", () => new THREE.BoxGeometry(6, 3.6, 9).translate(0, 1.8, 0)),
      curb: cached("curbg", () => new THREE.BoxGeometry(0.3, 0.22, 5.2).translate(0, 0.11, 0)),
      lamp: cached("lampg", () => new THREE.CylinderGeometry(0.08, 0.12, 8.5, 6).translate(0, 4.25, 0)),
      arm: cached("lamparm", () => new THREE.BoxGeometry(2.2, 0.1, 0.12).translate(-1.1, 8.4, 0)),
      head: cached("lamphead", () => new THREE.BoxGeometry(0.7, 0.14, 0.32).translate(-2.1, 8.3, 0)),
      trunk: cached("trunk", () => new THREE.CylinderGeometry(0.12, 0.18, 2.2, 6).translate(0, 1.1, 0)),
      crown: cached("crown", () => new THREE.IcosahedronGeometry(2.1, 1).translate(0, 3.6, 0)),
      fence: cached("fenceg", () => new THREE.BoxGeometry(0.06, 0.9, 5).translate(0, 0.45, 0)),
    };
    const winTex = (key, cols, rows, wall) => cached(key, () => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 256;
      const x = c.getContext("2d");
      x.fillStyle = wall; x.fillRect(0, 0, 256, 256);
      const cw = 256 / cols, rh = 256 / rows;
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        x.fillStyle = Math.random() < 0.15 ? "#fde68a" : (Math.random() < 0.5 ? "#2b3a4a" : "#3d5266");
        x.fillRect(k * cw + cw * 0.2, r * rh + rh * 0.22, cw * 0.6, rh * 0.55);
        x.fillStyle = "rgba(0,0,0,.18)"; x.fillRect(k * cw, r * rh + rh * 0.9, cw, rh * 0.1);  // balkon chizig'i
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    });
    const M5 = mat("panel5m", () => new THREE.MeshLambertMaterial({ map: winTex("w5", 12, 5, "#e8e1d3") }));
    const M9 = mat("panel9m", () => new THREE.MeshLambertMaterial({ map: winTex("w9", 5, 9, "#d9dde2") }));
    const shopM = ["#f8fafc", "#fef3c7", "#e0f2fe"].map((c, k) => mat("shopm" + k, () => new THREE.MeshLambertMaterial({ color: c })));
    const curbM = mat("curbm", () => new THREE.MeshLambertMaterial({ color: 0xd6d3cd }));
    const lampM = mat("lampm", () => new THREE.MeshLambertMaterial({ color: 0x6b7280 }));
    const lampHead = mat("lamph", () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1c1, emissiveIntensity: 0.8 }));
    const trunkM = mat("trunk", () => new THREE.MeshLambertMaterial({ color: 0x6b4f35 }));
    const crownM = mat(snowy ? "crownS" : "crown", () => new THREE.MeshLambertMaterial({ color: snowy ? 0xe5e9ec : 0x4c7f2f }));
    const fenceM = mat("fencem", () => new THREE.MeshLambertMaterial({ color: 0x1f2937 }));
    const L = { p5: [], p9: [], curb: [], lamp: [], arm: [], head: [], trunk: [], crown: [], fence: [], shops: [[], [], []] };
    const rot = (s) => (s > 0 ? 0 : Math.PI);
    for (const s of [-1, 1]) {
      // bordyur (yo'l chekkasi)
      for (let p = p0 + 2.5; p < p1; p += 5) { const [X, Y, Z] = at(p, s * 9.45); L.curb.push(mtx(X, Y - 0.1, Z, 1, 1, -Math.atan(this.slopeX(p)))); }
      // ko'cha chiroqlari (har 25 m)
      for (let p = p0 + (s > 0 ? 0 : 12); p < p1; p += 25) {
        const [X, Y, Z] = at(p, s * 10.2);
        const m = mtx(X, Y, Z, 1, 1, rot(s));
        L.lamp.push(m); L.arm.push(m); L.head.push(m);
      }
      // daraxtlar (trotuar bo'yida)
      for (let p = p0 + 6; p < p1; p += 12) {
        if (this.rnd(p * 2.3 + s) < 0.2) continue;
        const [X, Y, Z] = at(p, s * 14.5);
        L.trunk.push(mtx(X, Y, Z)); L.crown.push(mtx(X, Y, Z, 0.8 + this.rnd(p) * 0.3));
      }
      // gazon panjarasi
      for (let p = p0 + 2.5; p < p1; p += 5) { const [X, Y, Z] = at(p, s * 17.2); L.fence.push(mtx(X, Y, Z)); }
      // uylar
      const r = this.rnd(i * 7 + s * 3);
      const [X, Y, Z] = at(p0 + 25, s * (r < 0.5 ? 33 : 34));
      (r < 0.5 ? L.p5 : L.p9).push(mtx(X, Y, Z, 1, 1, -Math.atan(this.slopeX(p0 + 25))));
      // birinchi qavatdagi do'kon
      if (this.rnd(i * 5 + s) > 0.35) {
        const kind = Math.floor(this.rnd(i * 9 + s) * 3);
        const sp = p0 + 10 + this.rnd(i + s) * 25;
        const [sx, sy, sz] = at(sp, s * 23.5);
        L.shops[kind].push(mtx(sx, sy, sz));
        const names = [["DO'KON", "#dc2626"], ["APTEKA", "#16a34a"], ["NON", "#b45309"], ["KAFE", "#7c3aed"], ["OSHXONA", "#0e7490"], ["MOBILE", "#2563eb"]];
        const [nm, bg] = names[Math.floor(this.rnd(i * 13 + s) * names.length)];
        const tex = textTexture(nm, { w: 256, h: 64, bg, font: "bold 44px system-ui", border: null });
        const tm = new THREE.MeshBasicMaterial({ map: tex });
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.1), tm);
        pl.position.set(sx - s * 3.05, sy + 3.1, sz); pl.rotation.y = -s * Math.PI / 2;
        group.add(pl); dispose.push(tex, tm, pl.geometry);
      }
      // piyodalar trotuarda
      const walkers = Math.floor(this.rnd(i * 21 + s) * 3);
      for (let k = 0; k < walkers; k++) {
        const pp = p0 + this.rnd(i * 31 + k + s) * CHUNK;
        const person = makePerson(i * 7 + k + (s > 0 ? 3 : 0));
        const [px, py, pz] = at(pp, s * (11.5 + this.rnd(k + i) * 4));
        person.position.set(px, py, pz);
        person.rotation.y = this.rnd(k * 3 + i) > 0.5 ? 0 : Math.PI;
        person.userData.wave.rotation.z = 0.15;   // qo'l pastda
        group.add(person);
      }
    }
    this._instanced(G.panel5, M5, L.p5, group, dispose);
    this._instanced(G.panel9, M9, L.p9, group, dispose);
    L.shops.forEach((arr, k) => this._instanced(G.shop, shopM[k], arr, group, dispose));
    this._instanced(G.curb, curbM, L.curb, group, dispose, false);
    this._instanced(G.lamp, lampM, L.lamp, group, dispose);
    this._instanced(G.arm, lampM, L.arm, group, dispose);
    this._instanced(G.head, lampHead, L.head, group, dispose, false);
    this._instanced(G.trunk, trunkM, L.trunk, group, dispose);
    this._instanced(G.crown, crownM, L.crown, group, dispose);
    this._instanced(G.fence, fenceM, L.fence, group, dispose, false);
  }

  _camel(group, x, y, z) {
    const m = mat("camel", () => new THREE.MeshLambertMaterial({ color: 0xb88a4a }));
    const c = new THREE.Group();
    const part = (geo, px, py, pz) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(px, py, pz); mesh.castShadow = true; c.add(mesh); };
    part(cached("cbody", () => new THREE.BoxGeometry(0.9, 0.8, 2.1)), 0, 1.8, 0);
    part(cached("chump", () => new THREE.SphereGeometry(0.45, 8, 6)), 0, 2.35, 0.2);
    part(cached("cneck", () => new THREE.BoxGeometry(0.3, 1.1, 0.3)), 0, 2.4, -1.1);
    part(cached("chead", () => new THREE.BoxGeometry(0.35, 0.3, 0.6)), 0, 2.95, -1.35);
    for (const [lx, lz] of [[-0.3, -0.8], [0.3, -0.8], [-0.3, 0.8], [0.3, 0.8]]) part(cached("cleg", () => new THREE.BoxGeometry(0.18, 1.4, 0.18)), lx, 0.7, lz);
    c.position.set(x, y, z);
    c.rotation.y = Math.random() * Math.PI;
    group.add(c);
  }

  _sign(group, dispose, p, x, tex, w, h, poleH = 2.2) {
    const cx = this.curveAt(p) + x, y = this.heightAt(p) + this._terrain(x, p), z = -p;
    const pole = new THREE.Mesh(cached("signpole", () => new THREE.CylinderGeometry(0.06, 0.06, 1, 6)), this.mPole);
    pole.scale.y = poleH; pole.position.set(cx, y + poleH / 2, z); pole.castShadow = true;
    group.add(pole);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    board.position.set(cx, y + poleH + h / 2, z + 0.05);
    board.rotation.y = -Math.atan(this.slopeX(p)) + (x > 0 ? -0.15 : 0.15);
    board.castShadow = true;
    group.add(board);
    dispose.push(tex, m, board.geometry);
    return board;
  }
  _limitTex(v) {
    return cached("limit" + v, () => {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.beginPath(); x.arc(128, 128, 124, 0, Math.PI * 2); x.fill();
      x.strokeStyle = "#dc2626"; x.lineWidth = 34; x.beginPath(); x.arc(128, 128, 104, 0, Math.PI * 2); x.stroke();
      x.fillStyle = "#111"; x.font = "bold 100px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(v, 128, 136);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    });
  }
  _limitSign(group, p, x, v) {
    const cx = this.curveAt(p) + x, y = this.heightAt(p), z = -p;
    const pole = new THREE.Mesh(cached("signpole", () => new THREE.CylinderGeometry(0.06, 0.06, 1, 6)), this.mPole);
    pole.scale.y = 2.4; pole.position.set(cx, y + 1.2, z); group.add(pole);
    const disc = new THREE.Mesh(cached("disc", () => new THREE.CircleGeometry(0.45, 24)),
      mat("lim" + v, () => new THREE.MeshStandardMaterial({ map: this._limitTex(v), side: THREE.DoubleSide })));
    disc.position.set(cx, y + 2.75, z + 0.05);
    disc.rotation.y = x > 0 ? -0.2 : 0.2;
    group.add(disc);
  }

  _objects(p0, p1, group, dispose) {
    const o = this.cfg.objects;
    const inC = (p) => p >= p0 && p < p1;
    const base = (p, x) => [this.curveAt(p) + x, this.heightAt(p), -p];
    const box = (geo, m, x, y, z, shadow = true) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = shadow; mesh.receiveShadow = true; group.add(mesh); return mesh; };

    // radarlar va tezlik belgilari
    o.radars.forEach(r => {
      if (inC(r - 140)) this._limitSign(group, r - 140, 9.8, this.limit);
      if (inC(r)) {
        const [x, y, z] = base(r, 10.2);
        box(cached("rpole", () => new THREE.CylinderGeometry(0.1, 0.12, 5, 8)), this.mPole, x, y + 2.5, z);
        box(cached("rarm", () => new THREE.BoxGeometry(2.4, 0.15, 0.15)), this.mPole, x - 1.1, y + 4.9, z);
        box(cached("rcam", () => new THREE.BoxGeometry(0.5, 0.45, 0.8)),
          mat("rcamm", () => new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4 })), x - 2.2, y + 4.6, z);
        box(cached("rlens", () => new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12).rotateX(Math.PI / 2)), M.glass(), x - 2.2, y + 4.6, z + 0.45);
        box(cached("rled", () => new THREE.BoxGeometry(0.1, 0.1, 0.05)),
          mat("rledm", () => new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2 })), x - 2, y + 4.78, z + 0.42);
      }
    });
    // YPX postlari
    o.ypx.forEach(p => {
      if (inC(p - 170)) this._limitSign(group, p - 170, 9.8, 40);
      if (inC(p - 260)) this._sign(group, dispose, p - 260, 10.5,
        textTexture(["YPX", "300 m"], { bg: "#1d4ed8", w: 256, h: 192, font: "bold 70px system-ui", sub: "bold 46px system-ui" }), 1.6, 1.2);
      if (!inC(p)) return;
      const [x, y, z] = base(p, 15);
      const white = mat("ypxw", () => new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }));
      const blue = mat("ypxb", () => new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 }));
      box(cached("ypxbooth", () => new THREE.BoxGeometry(4.2, 3, 3.4)), white, x + 1, y + 1.5, z);
      box(cached("ypxstripe", () => new THREE.BoxGeometry(4.25, 0.5, 3.45)), blue, x + 1, y + 2.6, z);
      box(cached("ypxwin", () => new THREE.BoxGeometry(0.06, 1, 2.4)), M.glass(), x - 1.1, y + 1.7, z);
      const label = textTexture("YPX", { w: 256, h: 96, bg: "#1d4ed8", font: "bold 72px system-ui", border: null });
      const lm = new THREE.MeshBasicMaterial({ map: label });
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.8), lm);
      lp.position.set(x + 1, y + 3.5, z + 1.75); group.add(lp); dispose.push(label, lm, lp.geometry);
      // patrul mashinasi va inspektor
      const police = buildCar("cobalt", "#f8fafc", { police: true });
      const [px, py, pz] = base(p + 10, 11);
      police.position.set(px, py, pz); police.rotation.y = -0.15;
      group.add(police);
      const [ix, iy, iz] = base(p, 8.6);
      const uni = mat("uni", () => new THREE.MeshStandardMaterial({ color: 0x1e3a8a }));
      box(cached("insp", () => new THREE.CylinderGeometry(0.28, 0.3, 1.2, 10)), uni, ix, iy + 0.95, iz);
      box(cached("insph", () => new THREE.SphereGeometry(0.2, 10, 8)), mat("skin", () => new THREE.MeshStandardMaterial({ color: 0xd8a47f })), ix, iy + 1.75, iz);
      box(cached("inspc", () => new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12)), uni, ix, iy + 1.95, iz);
      box(cached("inspv", () => new THREE.BoxGeometry(0.62, 0.5, 0.05)),
        mat("vest", () => new THREE.MeshStandardMaterial({ color: 0xc6f432, emissive: 0x4d6b00, emissiveIntensity: 0.4 })), ix, iy + 1.15, iz - 0.27);
      const baton = box(cached("baton", () => new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6)),
        mat("batonm", () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x888888 })), ix - 0.4, iy + 1.4, iz - 0.1);
      baton.rotation.z = 0.9;
    });
    // zapravkalar
    o.gas_stations.forEach(g => {
      if (inC(g - 180)) this._sign(group, dispose, g - 180, 10.5,
        textTexture(["⛽ ZAPRAVKA", "500 m"], { bg: "#15803d", w: 384, h: 192, font: "bold 56px system-ui", sub: "bold 44px system-ui" }), 2.4, 1.2);
      if (!inC(g)) return;
      // asfalt maydoncha
      const apron = this._ribbon(g - 45, g + 45, 5, [ROAD_HALF, 30], () => 0.04);
      const am = new THREE.Mesh(apron, mat("apron", () => new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.9 })));
      am.receiveShadow = true; group.add(am); dispose.push(apron);
      const [x, y, z] = base(g, 19);
      const green = mat("gsg", () => new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 }));
      const whiteM = mat("gsw", () => new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
      box(cached("canopy", () => new THREE.BoxGeometry(12, 0.6, 18)), whiteM, x, y + 5.2, z);
      box(cached("canopyedge", () => new THREE.BoxGeometry(12.1, 0.3, 18.1)), green, x, y + 4.85, z);
      for (const [dx, dz] of [[-5, -8], [5, -8], [-5, 8], [5, 8]]) box(cached("cpil", () => new THREE.BoxGeometry(0.4, 4.8, 0.4)), whiteM, x + dx, y + 2.4, z + dz);
      for (const dz of [-4, 4]) {
        box(cached("pump", () => new THREE.BoxGeometry(0.8, 1.6, 0.5)), green, x - 1, y + 0.8, z + dz);
        box(cached("pumpscr", () => new THREE.BoxGeometry(0.6, 0.4, 0.05)), M.glass(), x - 1, y + 1.2, z + dz + 0.26);
      }
      box(cached("shop", () => new THREE.BoxGeometry(8, 3.4, 10)), whiteM, x + 11, y + 1.7, z);
      const fuelName = { metan: "METAN", propan: "PROPAN", benzin: "AI-92", elektr: "ZARYAD" }[this.cfg.car.fuel_type] || "ZAPRAVKA";
      const tex = textTexture([fuelName, `${this.cfg.car.fuel_unit_price} so'm`], { bg: "#16a34a", w: 256, h: 384, font: "bold 64px system-ui", sub: "bold 40px system-ui" });
      const tm = new THREE.MeshStandardMaterial({ map: tex });
      const totem = new THREE.Mesh(new THREE.BoxGeometry(1.6, 4, 0.4), tm);
      const [tx, ty, tz] = base(g - 35, 11.5);
      totem.position.set(tx, ty + 2.5, tz); totem.castShadow = true; group.add(totem);
      dispose.push(tex, tm, totem.geometry);
    });
    // choyxonalar
    o.teahouses.forEach(t => {
      if (!inC(t)) return;
      const [x, y, z] = base(t, -22);
      const wood = mat("wood", () => new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 }));
      const carpet = mat("carpet", () => new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.9 }));
      box(cached("chbuild", () => new THREE.BoxGeometry(8, 3.6, 12)), mat("chw", () => new THREE.MeshStandardMaterial({ color: 0xf5e6c8 })), x - 4, y + 1.8, z);
      box(cached("chroof", () => new THREE.BoxGeometry(9, 0.4, 13)), mat("chr", () => new THREE.MeshStandardMaterial({ color: 0x0e7490 })), x - 4, y + 3.8, z);
      for (const dz of [-4, 4]) {
        box(cached("tapchan", () => new THREE.BoxGeometry(3, 0.5, 3)), wood, x + 3, y + 0.25, z + dz);
        box(cached("tapcarpet", () => new THREE.BoxGeometry(2.8, 0.05, 2.8)), carpet, x + 3, y + 0.52, z + dz);
        box(cached("table", () => new THREE.BoxGeometry(1, 0.3, 1)), wood, x + 3, y + 0.7, z + dz);
      }
      const tex = textTexture("CHOYXONA", { w: 512, h: 128, bg: "#0e7490", font: "bold 80px system-ui" });
      const tm = new THREE.MeshBasicMaterial({ map: tex });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.2), tm);
      pl.position.set(x - 4, y + 4.7, z + 6.6);
      group.add(pl); dispose.push(tex, tm, pl.geometry);
    });
    // bekatlar (avtobus bekati + kutayotgan yo'lovchilar)
    this.stops.forEach((s, i) => {
      if (inC(s.at - 220)) this._sign(group, dispose, s.at - 220, 10.5,
        textTexture(["🚏 BEKAT", s.name, "300 m"], { bg: "#0369a1", w: 384, h: 256, font: "bold 58px system-ui", sub: "bold 40px system-ui" }), 2.2, 1.5);
      if (!inC(s.at)) return;
      // to'xtash cho'ntagi (asfalt)
      const bay = this._ribbon(s.at - 40, s.at + 40, 5, [ROAD_HALF, ROAD_HALF + 4.2], () => 0.035);
      const bm = new THREE.Mesh(bay, mat("bay", () => new THREE.MeshStandardMaterial({ color: 0x4b4f55, roughness: 0.9 })));
      bm.receiveShadow = true; group.add(bm); dispose.push(bay);
      const curb = this._ribbon(s.at - 30, s.at + 30, 5, [ROAD_HALF + 4.2, ROAD_HALF + 7.5], () => 0.18);
      const cm = new THREE.Mesh(curb, mat("curb", () => new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.8 })));
      cm.receiveShadow = true; group.add(cm); dispose.push(curb);
      const [x, y, z] = base(s.at, ROAD_HALF + 6.6);
      const frame = mat("stopf", () => new THREE.MeshStandardMaterial({ color: 0x0369a1, metalness: 0.4, roughness: 0.4 }));
      const glassM = mat("stopg", () => new THREE.MeshStandardMaterial({ color: 0x9ec9e6, transparent: true, opacity: 0.35, roughness: 0.1 }));
      box(cached("stoproof", () => new THREE.BoxGeometry(2.4, 0.15, 6)), frame, x, y + 2.75, z);
      for (const dz of [-2.8, 2.8]) for (const dx of [-1, 1]) box(cached("stoppost", () => new THREE.BoxGeometry(0.1, 2.6, 0.1)), frame, x + dx, y + 1.45, z + dz);
      box(cached("stopback", () => new THREE.BoxGeometry(0.05, 2.1, 5.6)), glassM, x + 1.05, y + 1.4, z, false);
      box(cached("stopbench", () => new THREE.BoxGeometry(0.5, 0.08, 4)), mat("bench", () => new THREE.MeshStandardMaterial({ color: 0x8b5a2b })), x + 0.6, y + 0.65, z);
      const tex = textTexture(["🚏 " + s.name], { w: 512, h: 96, bg: "#0369a1", font: "bold 54px system-ui", border: null });
      const tm = new THREE.MeshBasicMaterial({ map: tex });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.6), tm);
      pl.position.set(x - 1.22, y + 3.1, z); pl.rotation.y = -Math.PI / 2;
      group.add(pl); dispose.push(tex, tm, pl.geometry);
      // kutayotgan odamlar
      s.people = [];
      for (let k = 0; k < s.left; k++) {
        const person = makePerson(k + i);
        person.position.set(x - 1.6, y + 0.18, z - 1.5 + k * 1.1);
        person.rotation.y = -Math.PI / 2;
        group.add(person); s.people.push(person);
      }
    });
    // bilbordlar
    o.billboards.forEach((b, k) => {
      if (!inC(b.at)) return;
      const side = k % 2 ? -1 : 1;
      const tex = textTexture([b.title, b.text], { w: 1024, h: 512, bg: b.bg, fg: b.fg, font: "bold 64px system-ui", sub: "44px system-ui", border: "#f8fafc" });
      const board = this._sign(group, dispose, b.at, side * 18, tex, 8, 4, 4.5);
      board.rotation.y += side * -0.25;
    });
    // shahar chegarasi belgilari (oq — kirish, qizil chiziqli — chiqish)
    const cityOut = CITY_LEN + 80, cityIn = this.len - CITY_LEN - 80;
    if (inC(cityOut)) this._sign(group, dispose, cityOut, 10.5,
      textTexture([this.cfg.from_region.short_name.toUpperCase(), "━━━━━━━━"], { bg: "#f8fafc", fg: "#0f172a", w: 512, h: 256, font: "bold 80px system-ui", sub: "bold 70px system-ui", border: "#0f172a" }), 2.6, 1.3);
    if (inC(cityIn)) this._sign(group, dispose, cityIn, 10.5,
      textTexture([this.cfg.to_region.center_city || this.cfg.to_region.short_name], { bg: "#f8fafc", fg: "#0f172a", w: 512, h: 256, font: "bold 80px system-ui", border: "#0f172a" }), 2.6, 1.3);
    // masofa ko'rsatkichlari
    [0.25, 0.5, 0.75].forEach(f => {
      const p = Math.round(this.len * f);
      if (!inC(p)) return;
      const km = Math.round(this.cfg.distance_km * (1 - f));
      this._sign(group, dispose, p, 10.5, textTexture([this.cfg.to_region.short_name, `${km} km`], { bg: "#1e40af", w: 512, h: 256, font: "bold 70px system-ui", sub: "bold 60px system-ui" }), 3, 1.5);
    });
    // dovon belgisi
    const z = o.pass_zone;
    if (z && inC(z[0] - 100)) this._sign(group, dispose, z[0] - 100, 10.5,
      textTexture([this.cfg.pass_name || "Dovon", "Quvib o'tish taqiqlangan"], { bg: "#92400e", w: 512, h: 256, font: "bold 58px system-ui", sub: "38px system-ui" }), 3.2, 1.6);
    // manzil darvozasi
    const arch = this.len - 25;
    if (inC(arch)) {
      const [x, y, zz] = base(arch, 0);
      const col = mat("archc", () => new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.6 }));
      const tile = mat("archt", () => new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.4, metalness: 0.2 }));
      for (const s of [-1, 1]) {
        box(cached("archcol", () => new THREE.BoxGeometry(1.4, 9, 1.4)), col, x + s * 10.5, y + 4.5, zz);
        box(cached("archdome", () => new THREE.SphereGeometry(1.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), tile, x + s * 10.5, y + 9, zz);
      }
      box(cached("archbeam", () => new THREE.BoxGeometry(22, 2.2, 1)), tile, x, y + 8, zz);
      const tex = textTexture([`${this.cfg.to_region.short_name.toUpperCase()}`, "XUSH KELIBSIZ!"], { w: 1024, h: 256, bg: "#0e7490", fg: "#fde68a", font: "bold 110px system-ui", sub: "bold 70px system-ui", border: "#fde68a" });
      const tm = new THREE.MeshBasicMaterial({ map: tex });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(19, 2), tm);
      pl.position.set(x, y + 8, zz + 0.52);
      group.add(pl); dispose.push(tex, tm, pl.geometry);
    }
  }

  // ---------- transport oqimi ----------
  _spawn(initial = false) {
    const oncoming = Math.random() < 0.45;
    const lane = oncoming ? (Math.random() < 0.5 ? 0 : 1) : (Math.random() < 0.5 ? 2 : 3);
    const ahead = initial ? 40 + Math.random() * 600 : 450 + Math.random() * 350;
    const p = this.pos + ahead;
    if (this.traffic.some(t => t.lane === lane && Math.abs(t.p - p) < 25)) return;
    if (p > this.len - 40 && !oncoming) return;
    const kind = Math.random();
    const palette = ["#f8fafc", "#f1f5f9", "#e5e7eb", "#ffffff", "#cbd5e1", "#9ca3af", "#111827", "#1e3a8a", "#7f1d1d", "#14532d", "#f8fafc", "#ffffff"];
    const slugs = ["matiz", "spark", "nexia1", "nexia2", "nexia3", "cobalt", "cobalt", "gentra", "gentra", "damas", "malibu2", "tracker", "captiva"];
    let slug, speed, color;
    if (kind < 0.07) { slug = "truck"; speed = 55 + Math.random() * 12; color = ["#b91c1c", "#1d4ed8", "#f8fafc"][Math.floor(Math.random() * 3)]; }
    else if (kind < 0.12) { slug = "bus"; speed = 65 + Math.random() * 12; color = "#f8fafc"; }
    else { slug = slugs[Math.floor(Math.random() * slugs.length)]; speed = 62 + Math.random() * 35; color = palette[Math.floor(Math.random() * palette.length)]; }
    if (this.inPass(p)) speed *= 0.75;
    const mesh = buildCar(slug, color);
    mesh.rotation.order = "YXZ";
    this.scene.add(mesh);
    const [L, W] = CAR_DIMS[slug];
    this.traffic.push({ lane, p, oncoming, speed, base: speed, mesh, L, W });
  }

  _updateTraffic(dt) {
    const k = this.sf / 3.6;
    for (const t of this.traffic) {
      if (!t.oncoming) {
        const front = this.traffic.find(o => !o.oncoming && o.lane === t.lane && o.p > t.p && o.p - t.p < (o.L + t.L) / 2 + 14);
        t.speed = front ? Math.min(t.base, front.speed) : t.base;
        t.p += t.speed * k * dt;
      } else {
        t.p -= t.speed * k * dt;
      }
    }
    this.traffic = this.traffic.filter(t => {
      const keep = t.p > this.pos - 60 && t.p < this.pos + 1000;
      if (!keep) this.scene.remove(t.mesh);
      return keep;
    });
    if (this.traffic.length < this.trafficTarget && Math.random() < dt * 2.5) this._spawn();
  }

  // ---------- asosiy sikl ----------
  _loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused && !this.ended) this._update(dt);
    this._render(dt);
    this.raf = requestAnimationFrame(this._loop);
  }

  _update(dt) {
    const cfg = this.cfg;
    this.time += dt;
    const k = this.keys;
    const hasFuel = this.fuel > 0;
    const uphill = Math.max(0, this.slopeY(this.pos)) * 4;
    const vmax = this.vmax * (this.inPass(this.pos) ? 0.85 : 1) * (this.offRoad ? 0.35 : 1);

    if (k.up && hasFuel && !this.refuelling) {
      const t = Math.min(1, this.speed / Math.max(1, vmax));
      this.speed += this.accel * 1.8 * (1 - 0.7 * t * t) * (1 - Math.min(0.5, uphill)) * dt;
    } else {
      this.speed -= (5 + this.speed * 0.025 + uphill * 20) * dt;
    }
    if (k.down) this.speed -= 85 * (0.5 + cfg.car.braking * 0.6) * Math.max(0.45, this.grip) * dt;
    if (this.speed > vmax) this.speed = Math.max(vmax, this.speed - 60 * dt);
    this.speed = Math.max(0, Math.min(this.speed, this.vmax));
    this.braking = k.down;

    // rul (metr/soniya), muzlamada sirpanish
    const steer = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const lat = steer * (3.2 + cfg.car.handling * 3.6) * Math.min(1, this.grip + 0.1) * Math.min(1, this.speed / 35);
    const slip = this.grip < 0.7 ? 0.08 : 0.35;
    this.latV += (lat - this.latV) * Math.min(1, slip * 60 * dt);
    this.offset += this.latV * dt;

    const prev = this.pos;
    const dm = this.speed / 3.6 * this.sf * dt;
    this.pos = Math.min(this.len, this.pos + dm);
    // burilishda markazdan qochma kuch
    this.offset -= (this.curveAt(this.pos) - this.curveAt(prev)) * 0.45;

    const edge = ROAD_HALF - this.carW / 2 + 0.3;
    const atStop = this.offset > 0 && this.stops.some(s => Math.abs(s.at - this.pos) < 40) && this.offset < ROAD_HALF + 3.6;
    this.offRoad = Math.abs(this.offset) > edge && !atStop;
    const hard = this.cfg.road_type === "dovon" || this.cfg.road_type === "tog" ? 9.2 - this.carW / 2 : ROAD_HALF + 2.5;
    if (Math.abs(this.offset) > hard) {
      if ((this.cfg.road_type === "dovon" || this.cfg.road_type === "tog") && this.speed > 40 && this.invul <= 0) {
        this.collisions++; this.invul = 1.2; this.shake = 0.5; this.speed *= 0.5;
        this.hooks.onToast("💥 To'siqqa urildingiz!", 1500); this.hooks.onSound("crash");
      }
      this.offset = Math.sign(this.offset) * hard; this.latV = 0;
    }
    if (this.offRoad && this.speed > 20) this.shake = Math.max(this.shake, 0.12);

    const onc = this.offset < -0.3;
    if (onc && !this.inOncoming && this.inPass(this.pos)) {
      this.violations++;
      this.hooks.onToast("🚫 Uzluksiz chiziqni kesib o'tdingiz! (qoidabuzarlik)", 1800);
      this._flash(0.35);
    }
    this.inOncoming = onc;

    const use = dm * cfg.car.fuel_per_m * (this.ac ? 1 + cfg.car.ac_extra : 1);
    this.fuel = Math.max(0, this.fuel - use);
    if (this.ac) this.acUsedTime += dt;
    if (!hasFuel && this.speed < 1 && !this.refuelling) {
      this.emptyTimer += dt;
      if (this.emptyTimer > 2.5) return this._end(false, "Yoqilg'i tugadi! Yo'lovchilar boshqa mashinaga o'tirib ketishdi.");
    }

    this.maxSpeed = Math.max(this.maxSpeed, this.speed);
    this._checkObjects(prev, dt);
    this._updateTraffic(dt);
    this._checkCollisions();
    this._passengers(dt);
    this._updateChunks();

    this.invul = Math.max(0, this.invul - dt);
    this.shake = Math.max(0, this.shake - dt * 1.5);
    if (this.pos >= this.len) this._end(true);
  }

  _flash(v) {
    if (!this.flashEl) return;
    this.flashEl.style.transition = "none";
    this.flashEl.style.opacity = String(v);
    requestAnimationFrame(() => { this.flashEl.style.transition = "opacity .5s"; this.flashEl.style.opacity = "0"; });
  }

  _checkObjects(prev, dt) {
    const o = this.cfg.objects;
    o.radars.forEach((r, i) => {
      if (prev < r && this.pos >= r && !this.passed.radars.has(i)) {
        this.passed.radars.add(i);
        if (this.speed > this.limit + 10) {
          this.radarHits++;
          this._flash(0.7);
          this.hooks.onToast(`📸 Radar! ${Math.round(this.speed)} km/soat (cheklov ${this.limit}). Jarima!`, 2200);
          this.hooks.onSound("radar");
        } else {
          this.hooks.onToast("📸 Radar — tezlik me'yorda 👍", 1200);
        }
      }
    });
    o.ypx.forEach((p, i) => {
      if (prev < p && this.pos >= p && !this.passed.ypx.has(i)) {
        this.passed.ypx.add(i);
        this.speed = Math.min(this.speed, 20);
        this.hooks.onQuiz(this.radarHits + this.violations);
      }
    });
    const cap = this.cfg.car.fuel_capacity;
    const station = o.gas_stations.find(g => Math.abs(this.pos - g) < 45);
    if (station !== undefined && this.speed < 8 && this.offset > LANES[2] && this.fuel < cap - 0.01) {
      if (!this.refuelling) this.hooks.onToast("⛽ Yoqilg'i quyilmoqda...", 1200);
      this.refuelling = true;
      const add = Math.min(cap - this.fuel, cap * 0.4 * dt);
      this.fuel += add; this.refuel += add;
      this.emptyTimer = 0;
      if (this.fuel >= cap - 0.01) this.hooks.onToast(`⛽ Bak to'la! Quyildi: ${this.refuel.toFixed(1)} ${this.cfg.car.fuel_unit}`, 1800);
    } else {
      this.refuelling = false;
    }
    this._checkStops(prev, dt);
  }

  /** Bekat: o'ng chetga o'tib to'xtasangiz — yo'lovchilar o'tiradi. */
  _checkStops(prev, dt) {
    const seats = this.cfg.car.seats || 4;
    this.stops.forEach((s, i) => {
      // odamlar qo'l silkitadi
      const near = s.at - this.pos;
      if (near > -20 && near < 250) s.people.forEach((pp, k) => { pp.userData.wave.rotation.z = 2.6 + Math.sin(this.time * 6 + k) * 0.35; });
      if (s.left <= 0 || this.passed.stops.has(i)) return;
      const free = seats - this.onboard;
      if (Math.abs(near) < 32 && this.offset > LANES[3] - 0.6 && this.speed < 6 && free > 0) {
        if (s.timer === 0) this.hooks.onToast("🚏 Yo'lovchilar o'tirmoqda...", 1200);
        s.timer += dt;
        if (s.timer > 1.6) {
          const n = Math.min(s.left, free);
          s.left -= n;
          this.onboard += n;
          const prevPick = this.pickups.find(p => p.stop === i);
          if (prevPick) prevPick.count += n; else this.pickups.push({ stop: i, count: n });
          s.people.splice(0, n).forEach(pp => pp.removeFromParent());
          for (let k = 0; k < n; k++) this.cfg.passengers.push({ name: PICKUP_NAMES[(i * 3 + k) % PICKUP_NAMES.length], seat: "orqa", phrase: "Rahmat, aka, to'xtaganingiz uchun!" });
          this.passed.stops.add(i);
          this.hooks.onToast(`🧍 ${s.name} bekatidan ${n} yo'lovchi o'tirdi! (${this.onboard}/${seats})`, 2200);
          this.hooks.onSound("coin");
          this.hooks.onBubble(this.cfg.passengers[this.cfg.passengers.length - 1].name, `${this.cfg.to_region.short_name}gacha boramiz, aka!`);
        }
      } else {
        s.timer = 0;
        if (prev < s.at + 32 && this.pos >= s.at + 32 && free > 0) {
          this.passed.stops.add(i);
          this.hooks.onToast(`🚏 ${s.name} bekatida ${s.left} yo'lovchi qoldi. O'ng chetga o'tib to'xtash kerak edi!`, 2200);
        }
      }
    });
  }

  _checkCollisions() {
    if (this.invul > 0) return;
    for (const t of this.traffic) {
      const dz = Math.abs(t.p - this.pos);
      const dx = Math.abs(LANES[t.lane] - this.offset);
      if (dz < (t.L + this.carL) / 2 - 0.15 && dx < (t.W + this.carW) / 2 - 0.1) {
        this.collisions++;
        this.invul = 1.6;
        this.shake = 0.6;
        this._flash(0.3);
        this.speed *= t.oncoming ? 0.1 : 0.4;
        if (!t.oncoming) { t.base += 15; t.p += 3; } else { t.p += 6; }
        this.hooks.onToast(t.oncoming ? "💥 Qarama-qarshi to'qnashuv! Yo'lovchilar qo'rqib ketdi!" : "💥 To'qnashuv! Masofani saqlang!", 2000);
        this.hooks.onSound("crash");
        break;
      }
    }
  }

  _passengers(dt) {
    const list = this.cfg.passengers;
    if (!list.length) return;
    this.lastBubble -= dt;
    if (this.lastBubble > 0) return;
    this.lastBubble = 18 + Math.random() * 20;
    const p = list[Math.floor(Math.random() * list.length)];
    let text = p.phrase;
    if (this.cfg.requires_ac && !this.ac && this.cfg.temperature_c >= 35) text = `Aka, juda issiq-ku! +${this.cfg.temperature_c}°C. Konditsionerni yoqing!`;
    else if (this.speed > this.limit + 15) text = "Aka, sekinroq! Radarga tushamiz-ku!";
    else if (this.collisions > 0 && Math.random() < 0.4) text = "Ehtiyot bo'ling, aka, bolalarim kutib o'tiribdi!";
    this.hooks.onBubble(p.name, text);
  }

  _end(completed, reason) {
    if (this.ended) return;
    this.ended = true;
    this.keys = { up: false, down: false, left: false, right: false };
    this.hooks.onFinish({
      completed, reason,
      duration_sec: Math.round(this.time),
      distance_m: Math.round(this.pos),
      max_speed: Math.round(this.maxSpeed),
      radar_hits: this.radarHits,
      collisions: this.collisions,
      violations: this.violations,
      refuel_units: Math.round(this.refuel * 100) / 100,
      ac_used: this.acUsedTime > this.time * 0.5,
      pickups: this.pickups,
    });
  }
  abort() { this._end(false, "Reys bekor qilindi"); }

  hud() {
    return {
      speed: Math.round(this.speed), limit: this.limit, over: this.speed > this.limit + 10,
      progress: this.pos / this.len, kmLeft: Math.max(0, this.cfg.distance_km * (1 - this.pos / this.len)),
      fuel: this.fuel / this.cfg.car.fuel_capacity, time: this.time, radarHits: this.radarHits, collisions: this.collisions,
      next: this._nextObjects(),
    };
  }
  _nextObjects() {
    const o = this.cfg.objects, out = [];
    const scale = this.cfg.distance_km / this.len;
    const nearest = (arr, icon, name) => {
      const n = arr.find(p => p > this.pos);
      if (n !== undefined) out.push(`${icon} ${name}: ${((n - this.pos) * scale).toFixed(1)} km`);
    };
    const st = this.stops.find(s => s.at > this.pos - 30 && s.left > 0 && !this.passed.stops.has(this.stops.indexOf(s)));
    if (st) out.push(`🚏 Bekat: ${(Math.max(0, st.at - this.pos) * scale).toFixed(1)} km (${st.left} kishi)`);
    nearest(o.gas_stations, "⛽", "Zapravka");
    nearest(o.radars, "📸", "Radar");
    nearest(o.ypx, "👮", "YPX");
    if (o.pass_zone && this.pos < o.pass_zone[1]) {
      out.push(this.pos < o.pass_zone[0] ? `⛰️ ${this.cfg.pass_name || "Dovon"}: ${((o.pass_zone[0] - this.pos) * scale).toFixed(1)} km`
        : `⛰️ ${this.cfg.pass_name || "Dovon"} — quvib o'tish taqiqlangan!`);
    }
    return out;
  }

  // ---------- chizish ----------
  _placeCar(mesh, p, x, extraYaw = 0) {
    const yaw = -Math.atan(this.slopeX(p));
    mesh.position.set(this.curveAt(p) + x, this.heightAt(p) + 0.05, -p);
    mesh.rotation.set(Math.atan(this.slopeY(p)), yaw + extraYaw, 0);
  }

  _render(dt) {
    if (!this.scene) return;
    // o'yinchi
    const steerYaw = -this.latV * 0.035;
    this._placeCar(this.player, this.pos, this.offset, steerYaw);
    this.player.rotation.z = this.latV * 0.012;
    if (this.invul > 0) this.player.visible = Math.floor(this.invul * 10) % 2 === 0; else this.player.visible = true;
    setBraking(this.player, !!this.braking);
    const spin = this.speed / 3.6 * this.sf * dt / 0.32;
    this.player.userData.wheels?.forEach(w => { w.rotation.x -= spin; });
    // transport
    for (const t of this.traffic) {
      this._placeCar(t.mesh, t.p, LANES[t.lane], t.oncoming ? Math.PI : 0);
      if (t.oncoming) t.mesh.rotation.x = -t.mesh.rotation.x;
    }
    // kamera
    const cam = this.camera;
    const px = this.curveAt(this.pos) + this.offset, py = this.heightAt(this.pos);
    let target, eye;
    if (this.camMode === 1) {           // salondan (kapot)
      const fwd = this.pos + 0.6;
      eye = new THREE.Vector3(this.curveAt(fwd) + this.offset, this.heightAt(fwd) + 1.15, -fwd);
      const la = this.pos + 40;
      target = new THREE.Vector3(this.curveAt(la) + this.offset * 0.7, this.heightAt(la) + 1, -la);
      cam.position.copy(eye);
    } else {
      const back = this.camMode === 2 ? 14 : 8.5, up = this.camMode === 2 ? 7 : 3.4;
      const bp = this.pos - back;
      eye = new THREE.Vector3(this.curveAt(bp) + this.offset * 0.85, Math.max(this.heightAt(bp), py) + up, -bp);
      const la = this.pos + 14;
      target = new THREE.Vector3(this.curveAt(la) + this.offset * 0.6, this.heightAt(la) + 1.1, -la);
      if (!this.camInit) { cam.position.copy(eye); this.camInit = true; }
      cam.position.lerp(eye, Math.min(1, dt * 6));
    }
    if (this.shake > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, 0));
    cam.lookAt(target);
    // quyosh soyasi o'yinchi atrofida
    this.sun.position.set(px + 30, py + 60, -this.pos + 25);
    this.sun.target.position.set(px, py, -this.pos - 10);
    // zarrachalar
    if (this.particles && !this.paused) {
      const arr = this.particles.geometry.attributes.position.array;
      const type = this.fx.particles;
      const fall = type === "rain" ? 28 : type === "snow" ? 2.5 : 1;
      const wind = type === "dust" ? 14 : type === "snow" ? 1 : 0.5;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= fall * dt * (0.7 + (i % 7) / 10);
        arr[i] += wind * dt;
        arr[i + 2] += this.speed / 3.6 * this.sf * dt * 0.15;
        if (arr[i + 1] < 0) arr[i + 1] += 30;
        if (arr[i] > 40) arr[i] -= 80;
        if (arr[i + 2] > 50) arr[i + 2] -= 100;
      }
      this.particles.geometry.attributes.position.needsUpdate = true;
      this.particles.position.set(cam.position.x, py, cam.position.z - 25);
    }
    this.renderer.render(this.scene, cam);
  }
}

// ---------------------------------------------------------------------------
// Ovoz effektlari (WebAudio, fayllarsiz)
// ---------------------------------------------------------------------------
const Sound = (() => {
  let ac = null, engine = null, gain = null, enabled = true;
  function ctx() { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); return ac; }
  function beep(freq, dur, type = "square", vol = 0.08) {
    if (!enabled) return;
    try {
      const c = ctx(), o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      o.connect(g); g.connect(c.destination); o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur); o.stop(c.currentTime + dur);
    } catch (_) { /* ovoz ixtiyoriy */ }
  }
  return {
    set enabled(v) { enabled = v; if (!v) this.engineStop(); },
    get enabled() { return enabled; },
    radar() { beep(1200, 0.15); setTimeout(() => beep(1200, 0.15), 180); },
    crash() { beep(90, 0.4, "sawtooth", 0.15); },
    ok() { beep(660, 0.12, "sine", 0.1); setTimeout(() => beep(990, 0.18, "sine", 0.1), 120); },
    bad() { beep(220, 0.3, "triangle", 0.12); },
    coin() { beep(880, 0.08, "sine", 0.1); setTimeout(() => beep(1320, 0.12, "sine", 0.1), 80); },
    engineStart() {
      if (!enabled || engine) return;
      try {
        const c = ctx(); engine = c.createOscillator(); gain = c.createGain();
        engine.type = "sawtooth"; engine.frequency.value = 40; gain.gain.value = 0.018;
        const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 400;
        engine.connect(f); f.connect(gain); gain.connect(c.destination); engine.start();
      } catch (_) { engine = null; }
    },
    engineSet(speed) { if (engine) engine.frequency.value = 38 + speed * 0.9 + (speed % 40) * 0.6; },
    engineStop() { if (engine) { try { engine.stop(); } catch (_) {} engine = null; } },
  };
})();

window.Game = Game;
window.Sound = Sound;
window.drawCarPreview = drawCarPreview;
