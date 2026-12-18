/* ==========================================================================
   360 gradi – modello 3D delle Isole Eolie (sorgente)
   Si compila in js/eolie-3d-scena.js con esbuild: vedi LEGGIMI.md.
   Viene caricato da js/scopri-eolie.js solo quando si arriva alla sezione.

   1 unità della scena = 1 km. Nord = -z, est = +x. Altezze esagerate (ESAGERA).
   Terreno: Copernicus DEM GLO-30, convertito da sorgenti/eolie-3d/terreno.mjs
   ========================================================================== */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, DirectionalLight, HemisphereLight,
  BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial, MeshBasicMaterial,
  CircleGeometry, SphereGeometry, ShaderMaterial, BackSide, Vector2, Vector3, Spherical,
  Raycaster, PMREMGenerator, CanvasTexture, Sprite, SpriteMaterial, PCFShadowMap,
  ACESFilmicToneMapping, SRGBColorSpace, MathUtils, Timer, TOUCH,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const ESAGERA = 1.9;
const M = ESAGERA / 1000;                  // metri -> unità
const SOLE_AZ = MathUtils.degToRad(298);   // da nord, in senso orario: ovest-nordovest (tramonto d'estate)
const SOLE_EL = MathUtils.degToRad(7);     // sole basso, tramonto
const DIR_SOLE = new Vector3(
  Math.cos(SOLE_EL) * Math.sin(SOLE_AZ), Math.sin(SOLE_EL), -Math.cos(SOLE_EL) * Math.cos(SOLE_AZ),
).normalize();
const VENTO = new Vector3(0.93, 0, 0.36).normalize(); // il fumo di Stromboli va verso est-sudest

const NOMI = {
  alicudi: 'Alicudi', filicudi: 'Filicudi', salina: 'Salina', lipari: 'Lipari',
  vulcano: 'Vulcano', panarea: 'Panarea', stromboli: 'Stromboli',
};
const LUOGHI = {
  milazzo: { lon: 15.2440, lat: 38.2205 },
  cratere: { lon: 15.2117, lat: 38.7937 },     // terrazza craterica di Stromboli
  granCratere: { lon: 14.9620, lat: 38.4040 }, // Vulcano
  pomice: { lon: 14.9645, lat: 38.5135 },      // cave di pomice, Lipari
  ossidiana: { lon: 14.9530, lat: 38.5215 },   // colata di ossidiana delle Rocche Rosse, Lipari
};

/* ---------- piccoli strumenti ---------- */
const liscio = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function rumore(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
const macchie = (x, y) => 0.55 * rumore(x, y) + 0.3 * rumore(x * 2.1 + 7.3, y * 2.1 + 1.7) + 0.15 * rumore(x * 4.3 + 3.1, y * 4.3 + 9.2);

async function scaricaImmagine(url, progresso) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Terreno non trovato');
  const totale = +r.headers.get('content-length') || 0;
  let blob;
  if (r.body && totale) {
    const lettore = r.body.getReader(), pezzi = [];
    let letti = 0;
    for (;;) {
      const { done, value } = await lettore.read();
      if (done) break;
      pezzi.push(value); letti += value.length; progresso(Math.min(1, letti / totale));
    }
    blob = new Blob(pezzi, { type: 'image/png' });
  } else {
    blob = await r.blob(); progresso(1);
  }
  let sorgente;
  try {
    sorgente = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch (e) {
    sorgente = new Image();
    sorgente.src = URL.createObjectURL(blob);
    await sorgente.decode();
  }
  const cv = document.createElement('canvas');
  cv.width = sorgente.width; cv.height = sorgente.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sorgente, 0, 0);
  return ctx.getImageData(0, 0, cv.width, cv.height).data;
}

function texturaFumo() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/* ==========================================================================
   avvia(contenitore, opzioni) -> promessa con i comandi della scena
   opzioni: base, versione, leggera, riduci, tocco, progresso(p), scegli(id),
            lento(), aiuto(testo)
   ========================================================================== */
export async function avvia(box, opz) {
  const leggera = !!opz.leggera, riduci = !!opz.riduci, tocco = !!opz.tocco;
  const progresso = opz.progresso || (() => {});
  const q = opz.versione ? '?v=' + opz.versione : '';

  /* ---------- 1. Dati del terreno ---------- */
  progresso(0.05);
  const meta = await (await fetch(opz.base + 'eolie-terreno.json' + q)).json();
  const ver = meta.versioni[leggera ? 'mobile' : 'computer'];
  const px = await scaricaImmagine(opz.base + ver.file + q, p => progresso(0.1 + p * 0.7));
  progresso(0.82);
  const { offset, scala } = meta.codifica;
  const MAXP = meta.maxProfondita;
  const geo = (lon, lat) => [(lon - meta.centro.lon) * meta.kmLon, (meta.centro.lat - lat) * meta.kmLat];

  const ritagli = ver.ritagli.map(r => {
    const alt = new Float32Array(r.w * r.h), em = new Uint8Array(r.w * r.h);
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) {
      const o = ((r.ay + j) * ver.larghezza + r.ax + i) * 4;
      alt[j * r.w + i] = (px[o] * 256 + px[o + 1]) / scala - offset;
      em[j * r.w + i] = px[o + 2] > 127 ? 1 : 0;
    }
    return Object.assign({}, r, { alt, em });
  });
  // prima le isole, la Sicilia (più grossolana) per ultima
  ritagli.sort((a, b) => (a.id === 'sicilia') - (b.id === 'sicilia'));

  function altezzaM(x, z) {
    for (const t of ritagli) {
      const fi = (x - t.x0) / t.dx, fj = (z - t.z0) / t.dz;
      if (fi < 0 || fj < 0 || fi > t.w - 1 || fj > t.h - 1) continue;
      const i = Math.min(t.w - 2, fi | 0), j = Math.min(t.h - 2, fj | 0), u = fi - i, v = fj - j;
      const a = t.alt, w = t.w, p = j * w + i;
      return (a[p] * (1 - u) + a[p + 1] * u) * (1 - v) + (a[p + w] * (1 - u) + a[p + w + 1] * u) * v;
    }
    return -MAXP;
  }
  function isolaA(x, z) {
    for (const t of ritagli) {
      if (t.id === 'sicilia') continue;
      const i = Math.floor((x - t.x0) / t.dx + 0.5), j = Math.floor((z - t.z0) / t.dz + 0.5);
      if (i < 0 || j < 0 || i >= t.w || j >= t.h) continue;
      if (t.em[j * t.w + i] || (i > 0 && t.em[j * t.w + i - 1]) || (j > 0 && t.em[(j - 1) * t.w + i])) return t.id;
    }
    return null;
  }

  // centro, ampiezza e cima di ogni isola
  const isole = {};
  for (const t of ritagli) {
    if (t.id === 'sicilia') continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) {
      if (t.alt[j * t.w + i] <= 0.5 || !t.em[j * t.w + i]) continue;
      const x = t.x0 + i * t.dx, z = t.z0 + j * t.dz;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const [cx, cz] = geo(t.cima.lon, t.cima.lat);
    isole[t.id] = {
      id: t.id, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, raggio: Math.max(x1 - x0, z1 - z0) / 2,
      x0, x1, z0, z1, cima: new Vector3(cx, t.cima.m * M, cz),
    };
  }

  /* ---------- 2. Colori del terreno ---------- */
  const C = h => new Color(h);
  const P = {
    fondoBasso: C('#5cc2b4'), fondoMedio: C('#1d7088'), fondoAlto: C('#0c3350'),
    riva: C('#4c4741'), macchia: C('#506d33'), secco: C('#918455'), verde: C('#36612c'),
    roccia: C('#7a6250'), rocciaScura: C('#4f4540'), cenere: C('#3b3735'), sciara: C('#262322'),
    zolfo: C('#ad9a68'), pomice: C('#ddd8cb'), ossidiana: C('#1f1e1e'), foschia: C('#7f7567'),
  };
  const [crX, crZ] = geo(LUOGHI.cratere.lon, LUOGHI.cratere.lat);
  const [gcX, gcZ] = geo(LUOGHI.granCratere.lon, LUOGHI.granCratere.lat);
  const [poX, poZ] = geo(LUOGHI.pomice.lon, LUOGHI.pomice.lat);
  const [osX, osZ] = geo(LUOGHI.ossidiana.lon, LUOGHI.ossidiana.lat);
  const tmp = new Color();

  function colore(id, hm, pend, x, z, nx, nz, out, o) {
    if (hm < 0) {
      const d = -hm;
      if (d < 12) tmp.copy(P.fondoBasso).lerp(P.fondoMedio, d / 12);
      else tmp.copy(P.fondoMedio).lerp(P.fondoAlto, Math.min(1, (d - 12) / 40));
    } else {
      const n = macchie(x * 1.6, z * 1.6);
      // versanti a sud più secchi; Salina è la più verde (boschi della Fossa delle Felci)
      const secchezza = liscio(0.4, 0.85, n) * 0.6 + Math.max(0, nz) * 0.28;
      tmp.copy(P.macchia).lerp(P.secco, Math.min(1, secchezza * (id === 'salina' ? 0.5 : 1)));
      if (id === 'salina') tmp.lerp(P.verde, 0.5 + liscio(200, 600, hm) * 0.3);
      else tmp.lerp(P.verde, liscio(250, 650, hm) * 0.4);
      tmp.lerp(P.roccia, liscio(0.5, 1.1, pend) * 0.85);
      tmp.lerp(P.rocciaScura, liscio(1.15, 1.8, pend) * 0.6);
      if (id === 'stromboli') {
        tmp.lerp(P.cenere, liscio(450, 750, hm));
        const ex = x - crX, nord = -(z - crZ), d = Math.hypot(ex, nord);
        const rotta = (Math.atan2(ex, nord) * 180 / Math.PI + 360) % 360; // 0 = nord
        if (d < 1.9 && rotta > 280 && rotta < 345) tmp.lerp(P.sciara, 0.9 * (1 - liscio(1.4, 1.9, d)) * liscio(280, 292, rotta) * (1 - liscio(333, 345, rotta)));
      } else if (id === 'vulcano') {
        const d = Math.hypot(x - gcX, z - gcZ);
        if (d < 0.95 && hm > 100) tmp.lerp(P.zolfo, (1 - liscio(0.45, 0.95, d)) * 0.85);
      } else if (id === 'lipari') {
        const dp = Math.hypot(x - poX, z - poZ);
        if (dp < 0.8 && nx > 0) {
          const strisce = 0.45 + 0.55 * rumore(x * 22 + z * 6, z * 22);
          tmp.lerp(P.pomice, (1 - liscio(0.3, 0.8, dp)) * liscio(0, 0.25, nx) * liscio(0.12, 0.4, pend) * strisce * 0.8);
        }
        const doss = Math.hypot(x - osX, z - osZ);
        if (doss < 0.38) tmp.lerp(P.ossidiana, (1 - liscio(0.18, 0.38, doss)) * 0.85);
      } else if (id === 'sicilia') {
        tmp.lerp(P.foschia, 0.22);
      }
      tmp.lerp(P.riva, 1 - liscio(2, 14, hm));
      tmp.multiplyScalar(0.88 + 0.24 * rumore(x * 9, z * 9));
    }
    out[o] = tmp.r; out[o + 1] = tmp.g; out[o + 2] = tmp.b;
  }

  // Ombreggiatura "dipinta": conche più scure; sul cellulare anche le ombre del sole
  function ombreggiatura(t) {
    const { w, h, alt, dx, dz } = t;
    const f = new Float32Array(w * h).fill(1);
    const R = 3, somma = new Float32Array(w * h), media = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      let s = 0;
      for (let i = -R; i <= R; i++) s += alt[j * w + Math.min(w - 1, Math.max(0, i))];
      for (let i = 0; i < w; i++) {
        somma[j * w + i] = s;
        s += alt[j * w + Math.min(w - 1, i + R + 1)] - alt[j * w + Math.max(0, i - R)];
      }
    }
    for (let i = 0; i < w; i++) {
      let s = 0;
      for (let j = -R; j <= R; j++) s += somma[Math.min(h - 1, Math.max(0, j)) * w + i];
      for (let j = 0; j < h; j++) {
        media[j * w + i] = s / ((2 * R + 1) * (2 * R + 1));
        s += somma[Math.min(h - 1, j + R + 1) * w + i] - somma[Math.max(0, j - R) * w + i];
      }
    }
    const tanEl = Math.tan(SOLE_EL), hx = DIR_SOLE.x, hz = DIR_SOLE.z, hl = Math.hypot(hx, hz);
    const passo = Math.min(t.dx, t.dz) * 1.5;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const p = j * w + i, hm = alt[p];
      if (hm <= 0) continue;
      let v = 1 - 0.38 * liscio(0, 45, media[p] - hm);
      if (leggera) {
        const x = t.x0 + i * t.dx, z = t.z0 + j * t.dz, y0 = hm * M + 0.004;
        let minimo = 1;
        for (let k = 1; k <= 70; k++) {
          const s = k * passo, yr = y0 + s * tanEl;
          if (yr > 2.05) break;
          const yt = altezzaM(x + hx / hl * s, z + hz / hl * s) * M;
          minimo = Math.min(minimo, (yr - yt) / s);
        }
        v *= 0.5 + 0.5 * liscio(-0.03, 0.04, minimo);
      }
      f[p] = v;
    }
    return f;
  }

  function creaGeometria(t) {
    const { w, h, alt, em, x0, z0, dx, dz } = t;
    const idx = new Int32Array(w * h).fill(-1);
    let nv = 0, nq = 0;
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      const p = j * w + i;
      if (!em[p]) continue;
      nq++;
      if (idx[p] < 0) idx[p] = nv++;
      if (idx[p + 1] < 0) idx[p + 1] = nv++;
      if (idx[p + w] < 0) idx[p + w] = nv++;
      if (idx[p + w + 1] < 0) idx[p + w + 1] = nv++;
    }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const ind = nv > 65535 ? new Uint32Array(nq * 6) : new Uint16Array(nq * 6);
    const A = (i, j) => alt[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))];
    const luce = ombreggiatura(t);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const p = j * w + i, v = idx[p];
      if (v < 0) continue;
      const hm = alt[p], x = x0 + i * dx, z = z0 + j * dz, o = v * 3;
      pos[o] = x; pos[o + 1] = hm * M; pos[o + 2] = z;
      const gx = (A(i + 1, j) - A(i - 1, j)) / (2 * dx * 1000), gz = (A(i, j + 1) - A(i, j - 1)) / (2 * dz * 1000);
      const nx = -gx * ESAGERA, nz = -gz * ESAGERA, inv = 1 / Math.hypot(nx, 1, nz);
      nor[o] = nx * inv; nor[o + 1] = inv; nor[o + 2] = nz * inv;
      colore(t.id, hm, Math.hypot(gx, gz), x, z, nx * inv, nz * inv, col, o);
      col[o] *= luce[p]; col[o + 1] *= luce[p]; col[o + 2] *= luce[p];
    }
    let k = 0;
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      const p = j * w + i;
      if (!em[p]) continue;
      const a = idx[p], b = idx[p + 1], c = idx[p + w], d = idx[p + w + 1];
      ind[k++] = a; ind[k++] = c; ind[k++] = b;
      ind[k++] = b; ind[k++] = c; ind[k++] = d;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.setIndex(new BufferAttribute(ind, 1));
    g.computeBoundingSphere();
    return g;
  }

  /* ---------- 3. Scena, luci, cielo ---------- */
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, leggera ? 1.5 : 1.75));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = SRGBColorSpace;
  let ombre = !leggera;
  renderer.shadowMap.enabled = ombre;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'eolie3d__tela';

  const scena = new Scene();
  const coloreOrizzonte = C('#e7a98a');
  scena.fog = new Fog(coloreOrizzonte, 60, 320);

  const cieloMat = new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSole: { value: DIR_SOLE },
      uZenit: { value: C('#22325c') }, uAlto: { value: C('#6f6a98') },
      uOrizzonte: { value: coloreOrizzonte }, uVicino: { value: C('#ff8f45') }, uDisco: { value: C('#fff1d6') },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSole, uZenit, uAlto, uOrizzonte, uVicino, uDisco;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float e = d.y;
        float s = max(dot(d, uSole), 0.0);
        vec3 c = mix(uOrizzonte, uAlto, smoothstep(0.0, 0.28, e));
        c = mix(c, uZenit, smoothstep(0.28, 0.95, e));
        c += uVicino * pow(s, 5.0) * (1.0 - smoothstep(-0.02, 0.45, e)) * 0.9;
        c += uDisco * (pow(s, 1400.0) * 14.0 + pow(s, 90.0) * 0.7);
        c = mix(c, uOrizzonte, smoothstep(0.0, -0.06, e));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const cielo = new Mesh(new SphereGeometry(900, 48, 24), cieloMat);
  cielo.renderOrder = -1;
  cielo.frustumCulled = false;
  scena.add(cielo);

  // riflessi del cielo sull'acqua
  const pmrem = new PMREMGenerator(renderer);
  const scenaCielo = new Scene();
  scenaCielo.add(new Mesh(new SphereGeometry(900, 48, 24), cieloMat));
  const ambiente = pmrem.fromScene(scenaCielo, 0, 0.1, 1000);
  scena.environment = ambiente.texture;
  pmrem.dispose();

  const sole = new DirectionalLight(C('#ffbf8e'), 3.1);
  sole.castShadow = ombre;
  sole.shadow.mapSize.set(2048, 2048);
  sole.shadow.bias = -0.0004;
  sole.shadow.normalBias = 0.02;
  sole.shadow.radius = 4;
  scena.add(sole, sole.target);
  scena.add(new HemisphereLight(C('#9aa6d8'), C('#4a3934'), 0.95));

  /* ---------- 4. Terreno, mare, fondale ---------- */
  progresso(0.86);
  const materialeTerra = new MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, envMapIntensity: 0.3 });
  const maglie = {};
  for (const t of ritagli) {
    const mat = t.id === 'sicilia' ? materialeTerra : materialeTerra.clone();
    const m = new Mesh(creaGeometria(t), mat);
    m.castShadow = ombre; m.receiveShadow = ombre;
    scena.add(m);
    maglie[t.id] = m;
  }
  progresso(0.95);

  const fondale = new Mesh(new CircleGeometry(800, 64), new MeshBasicMaterial({ color: C('#0f3a57') }));
  fondale.rotation.x = -Math.PI / 2;
  fondale.position.y = -(MAXP + 1.5) * M;
  scena.add(fondale);

  const tempoU = { value: 0 };
  const acquaMat = new MeshStandardMaterial({
    color: C('#2a6a8a'), roughness: 0.12, metalness: 0, transparent: true, opacity: 0.7, envMapIntensity: 1.5,
  });
  acquaMat.onBeforeCompile = sh => {
    sh.uniforms.uTempo = tempoU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMondo;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMondo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        uniform float uTempo;
        varying vec3 vMondo;
        float pixelMondo;
        vec2 caso2(vec2 p) {
          p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
          return -1.0 + 2.0 * fract(sin(p) * 43758.5453);
        }
        // rumore a gradiente con le sue derivate (increspature irregolari, non righe)
        vec2 pendenzaRumore(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
          vec2 ga = caso2(i), gb = caso2(i + vec2(1.0, 0.0)), gc = caso2(i + vec2(0.0, 1.0)), gd = caso2(i + vec2(1.0, 1.0));
          float va = dot(ga, f), vb = dot(gb, f - vec2(1.0, 0.0)), vc = dot(gc, f - vec2(0.0, 1.0)), vd = dot(gd, f - vec2(1.0, 1.0));
          return ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd)
               + du * (u.yx * (va - vb - vc + vd) + vec2(vb, vc) - va);
        }
        // un "ottava" di onde; sparisce quando è più fitta dei pixel (niente righe in lontananza)
        vec2 onde(vec2 p, float freq, float pend, vec2 vel) {
          float fitta = freq * pixelMondo;
          return pendenzaRumore(p * freq + vel * uTempo) * pend * (1.0 - smoothstep(0.04, 0.2, fitta));
        }`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        {
          vec2 p = vMondo.xz;
          pixelMondo = max(length(fwidth(p)), 1e-5);
          vec2 g = onde(p, 0.9, 0.05, vec2(0.05, 0.03));
          g += onde(p * mat2(0.8, -0.6, 0.6, 0.8), 2.3, 0.045, vec2(-0.09, 0.06));
          g += onde(p * mat2(0.6, 0.8, -0.8, 0.6), 5.7, 0.04, vec2(0.16, -0.1));
          g += onde(p, 13.0, 0.035, vec2(-0.25, -0.2));
          g += onde(p * mat2(0.8, 0.6, -0.6, 0.8), 31.0, 0.03, vec2(0.4, 0.3));
          vec3 nMondo = normalize(vec3(-g.x, 1.0, -g.y));
          normal = normalize((viewMatrix * vec4(nMondo, 0.0)).xyz);
          float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
          diffuseColor.a = mix(diffuseColor.a, 1.0, fres);
        }`);
  };
  const acqua = new Mesh(new CircleGeometry(800, 96), acquaMat);
  acqua.rotation.x = -Math.PI / 2;
  acqua.receiveShadow = ombre;
  scena.add(acqua);

  /* ---------- 5. Fumo di Stromboli ---------- */
  const texFumo = texturaFumo();
  const baseFumo = new Vector3(crX, altezzaM(crX, crZ) * M + 0.03, crZ);
  const laterale = new Vector3(-VENTO.z, 0, VENTO.x);
  const fumo = [];
  const nFumo = leggera ? 14 : 30;
  for (let i = 0; i < nFumo; i++) {
    const s = new Sprite(new SpriteMaterial({ map: texFumo, color: C('#d9c4b4'), transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { fase: i / nFumo, seme: hash(i, 7) * 6.28, durata: 15 + hash(i, 3) * 7 };
    scena.add(s);
    fumo.push(s);
  }
  function aggiornaFumo(t) {
    for (const s of fumo) {
      const u = s.userData;
      const k = (t / u.durata + u.fase) % 1;
      s.position.copy(baseFumo)
        .addScaledVector(VENTO, k * k * 2.4 + k * 0.25)
        .addScaledVector(laterale, Math.sin(k * 5 + u.seme) * 0.1 * k);
      s.position.y += k * 0.75 + Math.sqrt(k) * 0.12;
      const sc = 0.14 + k * 1.05;
      s.scale.set(sc, sc, 1);
      s.material.opacity = liscio(0, 0.12, k) * (1 - liscio(0.5, 1, k)) * 0.42;
      s.material.rotation = u.seme + k * 0.8;
    }
  }

  /* ---------- 6. Telecamera e controlli ---------- */
  const camera = new PerspectiveCamera(38, 1, 0.1, 2000);
  const poster = box.querySelector('.eolie3d__poster');
  // la tela va subito dopo l'immagine (che può stare dentro una cornice)
  if (poster) poster.parentNode.insertBefore(canvas, poster.nextSibling);
  else box.insertBefore(canvas, box.firstChild);
  const controlli = new OrbitControls(camera, canvas);
  controlli.enableDamping = true;
  controlli.dampingFactor = 0.08;
  controlli.screenSpacePanning = false;
  controlli.minDistance = 3;
  controlli.maxDistance = 260;
  controlli.minPolarAngle = 0.18;
  controlli.maxPolarAngle = MathUtils.degToRad(80);
  controlli.autoRotateSpeed = 0.4;
  controlli.rotateSpeed = 0.6;
  controlli.zoomSpeed = 0.9;
  controlli.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
  canvas.style.touchAction = 'pan-y'; // un dito in verticale fa scorrere la pagina

  // area delle isole (per inquadrarle e per limitare lo spostamento)
  const ids = Object.keys(isole);
  const limiti = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const id of ids) {
    const s = isole[id];
    limiti.x0 = Math.min(limiti.x0, s.x0); limiti.x1 = Math.max(limiti.x1, s.x1);
    limiti.z0 = Math.min(limiti.z0, s.z0); limiti.z1 = Math.max(limiti.z1, s.z1);
  }
  const centro = new Vector3((limiti.x0 + limiti.x1) / 2, 0, (limiti.z0 + limiti.z1) / 2 + 1.5);
  const puntiInquadratura = [];
  for (const id of ids) {
    const s = isole[id];
    puntiInquadratura.push(new Vector3(s.x0, 0, s.cz), new Vector3(s.x1, 0, s.cz), new Vector3(s.cx, 0, s.z0), new Vector3(s.cx, 0, s.z1), s.cima);
  }

  const sph = new Spherical(), v3 = new Vector3(), v2 = new Vector2();
  let larghezza = 1, altezza = 1;
  const camProva = new PerspectiveCamera();
  // nella vista completa le isole stanno un po' più in basso: sopra resta il cielo del tramonto
  const corniceCasa = () => ({ x: 0, y: -Math.round(altezza * (camera.aspect < 0.95 ? 0.1 : 0.14)) });
  function distanzaPerInquadrare(theta, phi, oy, punto) {
    const c = punto || centro;
    camProva.copy(camera);
    if (oy) camProva.setViewOffset(larghezza, altezza, 0, oy, larghezza, altezza);
    else camProva.clearViewOffset();
    let a = 10, b = 400;
    for (let n = 0; n < 24; n++) {
      const d = (a + b) / 2;
      camProva.position.setFromSpherical(sph.set(d, phi, theta)).add(c);
      camProva.lookAt(c);
      camProva.updateMatrixWorld();
      let dentro = true;
      for (const p of puntiInquadratura) {
        v3.copy(p).project(camProva);
        if (Math.abs(v3.x) > 0.9 || v3.y < -0.78 || v3.y > 0.8 || v3.z > 1) { dentro = false; break; }
      }
      if (dentro) b = d; else a = d;
    }
    return b;
  }
  function vistaCasa() {
    const verticale = camera.aspect < 0.95;
    // si guarda verso nord-ovest, verso il sole che tramonta dietro Filicudi e Alicudi;
    // sullo schermo verticale l'arcipelago si guarda più per il lungo, da est
    const theta = verticale ? 1.75 : 0.7, phi = verticale ? 1.15 : 1.3;
    // centro le isole come si vedono sullo schermo (stessa distanza dai due bordi)
    const destra = new Vector3(Math.cos(theta), 0, -Math.sin(theta));
    const oy = corniceCasa().y, target = centro.clone();
    let r = 100;
    for (let k = 0; k < 4; k++) {
      r = distanzaPerInquadrare(theta, phi, oy, target);
      camProva.position.setFromSpherical(sph.set(r, phi, theta)).add(target);
      camProva.lookAt(target);
      camProva.updateMatrixWorld();
      let min = Infinity, max = -Infinity;
      for (const p of puntiInquadratura) { v3.copy(p).project(camProva); min = Math.min(min, v3.x); max = Math.max(max, v3.x); }
      const metaLarghezza = r * Math.tan(MathUtils.degToRad(camProva.fov / 2)) * camProva.aspect;
      target.addScaledVector(destra, (min + max) / 2 * metaLarghezza);
    }
    return { target, r: distanzaPerInquadrare(theta, phi, oy, target), theta, phi };
  }
  function vistaIsola(id) {
    const s = isole[id];
    sph.setFromVector3(v3.copy(camera.position).sub(controlli.target));
    return {
      target: new Vector3(s.cx, s.cima.y * 0.3, s.cz),
      // sullo schermo verticale la scheda copre metà riquadro: la telecamera sta più lontana
      r: (s.raggio * 2.9 + 2.6) * (camera.aspect < 0.95 ? 1.5 : 1), theta: sph.theta, phi: 0.95,
    };
  }

  /* ---------- 7. Etichette con i nomi ---------- */
  const strato = document.createElement('div');
  strato.className = 'eolie3d__etichette';
  strato.setAttribute('aria-hidden', 'true');
  box.appendChild(strato);
  const etichette = [];
  function nuovaEtichetta(id, testo, punto, classe) {
    const el = document.createElement('span');
    el.className = 'eolie3d__etichetta' + (classe ? ' ' + classe : '');
    el.innerHTML = '<span>' + testo + '</span>';
    strato.appendChild(el);
    etichette.push({ id, el, punto, sx: -999, sy: -999, visibile: false });
  }
  for (const id of ids) nuovaEtichetta(id, NOMI[id], isole[id].cima.clone().setY(isole[id].cima.y + 0.12));
  {
    const [mx, mz] = geo(LUOGHI.milazzo.lon, LUOGHI.milazzo.lat);
    nuovaEtichetta('milazzo', 'Milazzo', new Vector3(mx, Math.max(0, altezzaM(mx, mz) * M) + 0.05, mz), 'eolie3d__etichetta--luogo');
  }

  /* ---------- 8. Stato e animazioni ---------- */
  let volo = null, scelta = null, sopra = null, mouse = null, daControllare = false;
  let interagendo = false, ultimaInterazione = performance.now();
  const cornice = { x: 0, y: 0, daX: 0, daY: 0, aX: 0, aY: 0 };

  function applicaCornice() {
    if (Math.abs(cornice.x) < 0.5 && Math.abs(cornice.y) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(larghezza, altezza, cornice.x, cornice.y, larghezza, altezza);
  }
  function posiziona(v) {
    controlli.target.copy(v.target);
    camera.position.setFromSpherical(sph.set(v.r, v.phi, v.theta)).add(controlli.target);
    camera.lookAt(controlli.target);
  }
  function vai(v, durata, nuovaCornice) {
    const c = nuovaCornice || { x: 0, y: 0 };
    if (riduci || !durata) {
      volo = null;
      posiziona(v);
      cornice.x = c.x; cornice.y = c.y; applicaCornice();
      controlli.update();
      box.classList.remove('eolie3d--dissolvi'); void box.offsetWidth; box.classList.add('eolie3d--dissolvi');
      return;
    }
    sph.setFromVector3(v3.copy(camera.position).sub(controlli.target));
    let th = v.theta;
    while (th - sph.theta > Math.PI) th -= Math.PI * 2;
    while (th - sph.theta < -Math.PI) th += Math.PI * 2;
    volo = {
      t0: performance.now(), durata,
      daT: controlli.target.clone(), aT: v.target.clone(),
      daR: sph.radius, aR: v.r, daTh: sph.theta, aTh: th, daPh: sph.phi, aPh: v.phi,
    };
    cornice.daX = cornice.x; cornice.daY = cornice.y; cornice.aX = c.x; cornice.aY = c.y;
    controlli.enabled = false;
  }
  function passoVolo(ora) {
    const k = Math.min(1, (ora - volo.t0) / volo.durata);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    controlli.target.lerpVectors(volo.daT, volo.aT, e);
    const r = Math.exp(MathUtils.lerp(Math.log(volo.daR), Math.log(volo.aR), e));
    const arco = Math.sin(Math.PI * e) * 0.12 * (volo.daR > volo.aR * 1.6 || volo.aR > volo.daR * 1.6 ? 1 : 0);
    camera.position.setFromSpherical(sph.set(r, MathUtils.lerp(volo.daPh, volo.aPh, e) - arco, MathUtils.lerp(volo.daTh, volo.aTh, e))).add(controlli.target);
    camera.lookAt(controlli.target);
    cornice.x = MathUtils.lerp(cornice.daX, cornice.aX, e);
    cornice.y = MathUtils.lerp(cornice.daY, cornice.aY, e);
    applicaCornice();
    if (k >= 1) {
      volo = null;
      controlli.enabled = true;
      controlli.update();
      ultimaInterazione = performance.now();
    }
  }

  controlli.addEventListener('start', () => { interagendo = true; opz.interazione && opz.interazione(); });
  controlli.addEventListener('end', () => { interagendo = false; ultimaInterazione = performance.now(); });

  // rotellina: zoom solo con Ctrl (o ⌘), altrimenti la pagina scorre normalmente
  function suRotella(e) {
    if (e.ctrlKey || e.metaKey) return;
    e.stopPropagation();
    opz.aiuto && opz.aiuto('rotella');
  }
  box.addEventListener('wheel', suRotella, { capture: true, passive: true });

  // passaggio del mouse e clic sulle isole
  const raggio = new Raycaster();
  function puntoSchermo(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function cercaIsola(sx, sy) {
    v2.set(sx / larghezza * 2 - 1, -(sy / altezza) * 2 + 1);
    raggio.setFromCamera(v2, camera);
    const o = raggio.ray.origin, d = raggio.ray.direction;
    const yMax = 2.1;
    let t = 0;
    if (o.y > yMax) t = d.y < 0 ? (o.y - yMax) / -d.y : Infinity;
    const tFine = d.y < 0 ? (o.y + 0.1) / -d.y : 500;
    let tPrima = t, colpo = null;
    const quota = tt => Math.max(altezzaM(o.x + d.x * tt, o.z + d.z * tt) * M, 0);
    while (t < tFine) {
      if (o.y + d.y * t <= quota(t)) {
        let a = tPrima, b = t;
        for (let n = 0; n < 10; n++) { const m = (a + b) / 2; if (o.y + d.y * m <= quota(m)) b = m; else a = m; }
        colpo = { x: o.x + d.x * b, z: o.z + d.z * b };
        break;
      }
      tPrima = t;
      t += Math.max(0.012, t * 0.002);
    }
    let id = colpo ? isolaA(colpo.x, colpo.z) : null;
    if (!id) {
      let migliore = tocco ? 44 : 26;
      for (const et of etichette) {
        if (!et.visibile || et.id === 'milazzo') continue;
        const dd = Math.hypot(et.sx - sx, et.sy - sy + 10);
        if (dd < migliore) { migliore = dd; id = et.id; }
      }
    }
    return id;
  }
  function evidenzia(id) {
    if (id === sopra) return;
    if (sopra && maglie[sopra]) maglie[sopra].material.emissive.setRGB(0, 0, 0);
    sopra = id;
    if (sopra && maglie[sopra]) maglie[sopra].material.emissive.copy(C('#ff9a55')).multiplyScalar(0.07);
    canvas.style.cursor = sopra ? 'pointer' : '';
  }
  let premuto = null;
  function suMovimento(e) {
    if (e.pointerType !== 'mouse') return;
    mouse = puntoSchermo(e); daControllare = true;
  }
  function suUscita() { mouse = null; evidenzia(null); }
  function suPressione(e) { premuto = { ...puntoSchermo(e), t: performance.now() }; }
  function suRilascio(e) {
    if (!premuto) return;
    const p = puntoSchermo(e);
    const fermo = Math.hypot(p.x - premuto.x, p.y - premuto.y) < 7 && performance.now() - premuto.t < 650;
    premuto = null;
    if (!fermo || volo) return;
    const id = cercaIsola(p.x, p.y);
    if (id) opz.scegli && opz.scegli(id);
  }
  canvas.addEventListener('pointermove', suMovimento);
  canvas.addEventListener('pointerleave', suUscita);
  canvas.addEventListener('pointerdown', suPressione);
  canvas.addEventListener('pointerup', suRilascio);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); opz.lento && opz.lento(); });

  /* ---------- 9. Dimensioni ---------- */
  function ridimensiona() {
    larghezza = Math.max(1, box.clientWidth); altezza = Math.max(1, box.clientHeight);
    renderer.setSize(larghezza, altezza, false);
    camera.aspect = larghezza / altezza;
    camera.fov = camera.aspect < 0.95 ? 50 : 38;
    camera.updateProjectionMatrix();
    applicaCornice();
    controlli.maxDistance = distanzaPerInquadrare(0.7, 1.0, 0) * 1.6;
  }
  const osservaDimensioni = new ResizeObserver(ridimensiona);
  osservaDimensioni.observe(box);
  ridimensiona();
  posiziona(vistaCasa());
  cornice.y = corniceCasa().y;
  applicaCornice();
  controlli.update();

  /* ---------- 10. Ciclo di disegno ---------- */
  const orologio = new Timer();
  let tempo = 0, rafId = 0, inVista = true, fotogrammi = 0, campioni = [], misura = true;
  const tMax = new Vector3();

  function aggiornaOmbra() {
    if (!ombre) return;
    const d = camera.position.distanceTo(controlli.target);
    const r = MathUtils.clamp(d * 0.62, 5, 60);
    const c = sole.shadow.camera;
    if (c.right !== r) { c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 300; c.updateProjectionMatrix(); }
    sole.target.position.copy(controlli.target).setY(0);
    sole.position.copy(sole.target.position).addScaledVector(DIR_SOLE, 140);
    sole.target.updateMatrixWorld();
  }
  // i nomi di tutte le isole sono sempre visibili; quello sotto il mouse o scelto diventa arancio
  const perVicinanza = etichette.slice();
  const occupati = [];
  function aggiornaEtichette() {
    for (const et of etichette) {
      v3.copy(et.punto).project(camera);
      et.fuori = v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1;
      et.z = v3.z;
      et.sx = (v3.x + 1) / 2 * larghezza; et.sy = (1 - v3.y) / 2 * altezza;
    }
    // prima le isole più vicine: i loro nomi restano al loro posto, gli altri si spostano un poco più in alto
    perVicinanza.sort((a, b) => a.z - b.z);
    occupati.length = 0;
    for (const et of perVicinanza) {
      et.visibile = !et.fuori;
      if (et.fuori) { et.el.classList.remove('is-visibile'); continue; }
      if (!et.mezza) { et.mezza = et.el.firstChild.offsetWidth / 2; et.alto = et.el.firstChild.offsetHeight; }
      // il nome resta dentro il riquadro anche quando l'isola è sul bordo
      const x = MathUtils.clamp(et.sx, et.mezza + 6, larghezza - et.mezza - 6);
      let y = et.sy;
      for (let giro = 0; giro < 5; giro++) {
        let urto = null;
        for (const o of occupati) {
          if (Math.abs(o.x - x) < o.mezza + et.mezza + 4 && Math.abs(o.y - y) < (o.alto + et.alto) / 2 + 2) { urto = o; break; }
        }
        if (!urto) break;
        y = urto.y - (urto.alto + et.alto) / 2 - 3;
      }
      occupati.push({ x, y, mezza: et.mezza, alto: et.alto });
      et.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      et.el.classList.add('is-visibile');
      et.el.classList.toggle('is-attiva', et.id === sopra || et.id === scelta);
    }
  }
  function riduciQualita() {
    ombre = false;
    renderer.shadowMap.enabled = false;
    sole.castShadow = false;
    acqua.receiveShadow = false;
    for (const id in maglie) { maglie[id].castShadow = false; maglie[id].receiveShadow = false; maglie[id].material.needsUpdate = true; }
    acquaMat.needsUpdate = true;
    renderer.setPixelRatio(1);
    ridimensiona();
  }

  function disegna(ora) {
    orologio.update(ora);
    const grezzo = orologio.getDelta();
    const dt = Math.min(grezzo, 0.1);
    tempo += dt * (riduci ? 0.5 : 1);

    if (volo) passoVolo(ora);
    else {
      controlli.autoRotate = !riduci && !scelta && !interagendo && ora - ultimaInterazione > 6000;
      controlli.update(dt);
      // limiti: niente fuga dall'arcipelago, telecamera sempre sopra il terreno
      const tg = controlli.target;
      tMax.set(MathUtils.clamp(tg.x, limiti.x0 - 6, limiti.x1 + 6), MathUtils.clamp(tg.y, 0, 0.6), MathUtils.clamp(tg.z, limiti.z0 - 6, limiti.z1 + 14));
      if (!tMax.equals(tg)) { camera.position.add(v3.copy(tMax).sub(tg)); tg.copy(tMax); }
    }
    const suolo = Math.max(0, altezzaM(camera.position.x, camera.position.z) * M) + 0.25;
    if (camera.position.y < suolo) camera.position.y = suolo;

    aggiornaOmbra();
    tempoU.value = tempo;
    aggiornaFumo(tempo);
    cielo.position.copy(camera.position);
    const dist = camera.position.distanceTo(controlli.target);
    scena.fog.near = dist * 0.9;
    scena.fog.far = dist * 3.6 + 40;

    if (daControllare && mouse && !volo) { daControllare = false; evidenzia(cercaIsola(mouse.x, mouse.y)); }
    aggiornaEtichette();
    renderer.render(scena, camera);

    // prestazioni: se il dispositivo è troppo lento, prima riduco, poi passo all'immagine
    fotogrammi++;
    if (misura && fotogrammi > 40 && !document.hidden) {
      // scarto solo le pause lunghe (scheda in secondo piano, finestra ferma), non i fotogrammi lenti
      if (grezzo < 0.5) campioni.push(grezzo);
      if (campioni.length >= 90) {
        const media = campioni.reduce((a, b) => a + b, 0) / campioni.length;
        campioni = [];
        if (media > 0.045) {
          if (ombre || renderer.getPixelRatio() > 1) { riduciQualita(); fotogrammi = 0; }
          else { misura = false; opz.lento && opz.lento(); }
        } else misura = false;
      }
    }
  }
  function ciclo(ora) {
    rafId = requestAnimationFrame(ciclo);
    disegna(ora);
  }
  function avviaCiclo() { if (!rafId) { orologio.reset && orologio.reset(); rafId = requestAnimationFrame(ciclo); } }
  function fermaCiclo() { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
  const osservaVista = new IntersectionObserver(v => { inVista = v[0].isIntersecting; if (inVista) avviaCiclo(); else fermaCiclo(); });
  osservaVista.observe(box);

  // primo disegno subito (anche fuori vista) per avere l'immagine pronta
  disegna(performance.now());
  progresso(1);

  /* ---------- 11. Comandi per l'interfaccia ---------- */
  return {
    isole: ids,
    vola(id, nuovaCornice) {
      scelta = id;
      vai(vistaIsola(id), 1700, nuovaCornice);
    },
    vistaCompleta() {
      scelta = null;
      vai(vistaCasa(), 1500, corniceCasa());
      ultimaInterazione = performance.now();
    },
    zoom(verso) {
      sph.setFromVector3(v3.copy(camera.position).sub(controlli.target));
      const r = MathUtils.clamp(sph.radius * (verso > 0 ? 0.7 : 1.4), controlli.minDistance, controlli.maxDistance);
      vai({ target: controlli.target.clone(), r, theta: sph.theta, phi: sph.phi }, 450, { x: cornice.x, y: cornice.y });
      ultimaInterazione = performance.now();
    },
    stato() {
      sph.setFromVector3(v3.copy(camera.position).sub(controlli.target));
      return { distanza: +sph.radius.toFixed(2), theta: +sph.theta.toFixed(3), phi: +sph.phi.toFixed(3), ombre, pixel: renderer.getPixelRatio(), scelta };
    },
    // per creare le immagini statiche di riserva (solo con ?esporta3d nell'indirizzo):
    // senza isola la vista completa; con un'isola la vista ravvicinata, spostata di corniceX pixel
    esporta(w, h, tipo, qualita, isola, corniceX) {
      fermaCiclo();
      const pr = renderer.getPixelRatio();
      const vecchiaCamera = { target: controlli.target.clone(), pos: camera.position.clone(), x: cornice.x, y: cornice.y };
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      larghezza = w; altezza = h;
      camera.aspect = w / h;
      camera.fov = camera.aspect < 0.95 ? 50 : 38;
      camera.updateProjectionMatrix();
      const casa = vistaCasa();
      posiziona(casa);
      const cc = isola ? { x: corniceX || 0, y: 0 } : corniceCasa();
      if (isola) posiziona(vistaIsola(isola));
      cornice.x = cc.x; cornice.y = cc.y;
      applicaCornice();
      sole.shadow.camera.right = 0; // forza l'aggiornamento
      const vecchiaSopra = sopra; evidenzia(null);
      const vecchiaScelta = scelta; scelta = null;
      aggiornaOmbra();
      tempoU.value = 3.0; aggiornaFumo(8.0);
      cielo.position.copy(camera.position);
      const dist = camera.position.distanceTo(controlli.target);
      scena.fog.near = dist * 0.9; scena.fog.far = dist * 3.6 + 40;
      renderer.render(scena, camera);
      const url = canvas.toDataURL(tipo || 'image/webp', qualita || 0.86);
      const punti = {};
      for (const et of etichette) {
        v3.copy(et.punto).project(camera);
        punti[et.id] = [+((v3.x + 1) / 2 * 100).toFixed(2), +((1 - v3.y) / 2 * 100).toFixed(2)];
      }
      scelta = vecchiaScelta; evidenzia(vecchiaSopra);
      controlli.target.copy(vecchiaCamera.target); camera.position.copy(vecchiaCamera.pos); camera.lookAt(controlli.target);
      cornice.x = vecchiaCamera.x; cornice.y = vecchiaCamera.y;
      renderer.setPixelRatio(pr);
      ridimensiona();
      avviaCiclo();
      return { url, punti };
    },
    distruggi() {
      fermaCiclo();
      osservaVista.disconnect();
      osservaDimensioni.disconnect();
      box.removeEventListener('wheel', suRotella, { capture: true });
      controlli.dispose();
      scena.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      texFumo.dispose();
      ambiente.dispose();
      renderer.dispose();
      canvas.remove();
      strato.remove();
    },
  };
}
