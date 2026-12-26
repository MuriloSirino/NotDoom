import * as THREE from '../../vendor/three.min.js';
import { SIZE, idx } from '../sim/map.js';
import { COLUMNS, atlasPixels, gooColor, slot, weaponPixels } from './sprites.js';
import { THEMES, ceilingTexture, doorTexture, floorTexture, wallTexture } from './textures.js';

const WALL = 1.35;
const EYE = 0.68;
const MAX_LIGHTS = 4;
const MAX_SPRITES = 900;
const FOG = [0.035, 0.03, 0.055];
const ENEMY_SPAWN = 1.2;
const SPRITE_SIZE = { crawler: 0.95, spitter: 1.12, watcher: 1.05, brute: 1.3, guardian: 1.34 };
const LIGHT_COLORS = {
  plasma: [0.35, 0.85, 1.3], acid: [0.6, 1.1, 0.25], bolt: [1.2, 0.35, 0.8], fire: [1.4, 0.6, 0.2], muzzle: [1.5, 1.05, 0.55],
};

THREE.ColorManagement.enabled = false;

const LIGHT_GLSL = `
  uniform vec4 uLightPos[${MAX_LIGHTS}];
  uniform vec3 uLightColor[${MAX_LIGHTS}];
  vec3 dynamicLight(vec3 pos, vec3 normal) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      vec3 d = uLightPos[i].xyz - pos;
      float dist = length(d);
      float fall = max(0.0, 1.0 - dist / uLightPos[i].w);
      float facing = dot(normal, normal) < 0.1 ? 0.8 : max(0.15, dot(normal, d / max(dist, 0.001)));
      sum += uLightColor[i] * fall * fall * facing;
    }
    return sum;
  }
  vec3 fogged(vec3 color, float dist) { return mix(color, vec3(${FOG.join(',')}), 1.0 - exp(-dist * dist * 0.0055)); }`;

function dataTexture({ data, size }, repeat) {
  const t = new THREE.DataTexture(data instanceof Uint8Array ? data : new Uint8Array(data.buffer), size, size, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = repeat ? THREE.NearestMipmapLinearFilter : THREE.NearestFilter;
  t.generateMipmaps = repeat;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// Lâmpadas de teto: uma malha regular nas arenas e uma a cada poucos blocos nos corredores.
function placeLamps(map) {
  const lamps = [];
  const free = (x, y) => map.cells[idx(x, y)] === 0;
  for (const a of map.arenas) {
    const nx = Math.max(1, Math.round(a.w / 5));
    const ny = Math.max(1, Math.round(a.h / 5));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = Math.floor(a.x + ((i + 0.5) * a.w) / nx);
      const y = Math.floor(a.y + ((j + 0.5) * a.h) / ny);
      if (free(x, y)) lamps.push({ x: x + 0.5, y: y + 0.5, color: THEMES[a.area].lamp, power: 1 });
    }
  }
  const inArena = (x, y) => map.arenas.some((a) => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h);
  for (let y = 1; y < SIZE - 1; y++) for (let x = 1; x < SIZE - 1; x++) {
    if (!free(x, y) || inArena(x, y)) continue;
    if (lamps.some((l) => Math.hypot(l.x - x - 0.5, l.y - y - 0.5) < 5)) continue;
    lamps.push({ x: x + 0.5, y: y + 0.5, color: THEMES[map.areas[idx(x, y)]].lamp, power: 0.75 });
  }
  return lamps;
}

// Luz pré-calculada nos cantos de cada bloco, com sombra das paredes.
function createBaker(map, lamps) {
  const blocked = (x0, y0, x1, y1) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4);
    for (let i = 1; i < steps; i++) if (map.cells[idx(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps)] === 1) return true;
    return false;
  };
  return (x, y) => {
    const sum = [0.17, 0.17, 0.21];
    for (const l of lamps) {
      const d = Math.hypot(l.x - x, l.y - y);
      if (d > 6 || blocked(x, y, l.x, l.y)) continue;
      const k = ((1 - d / 6) ** 1.5) * l.power;
      for (let c = 0; c < 3; c++) sum[c] += l.color[c] * k;
    }
    return sum;
  };
}

function createBatch() {
  const batch = { pos: [], uv: [], color: [], normal: [], index: [] };
  // corners: 4 posições; uvs: 4 pares; colors: 4 cores.
  batch.quad = (corners, uvs, colors, normal) => {
    const base = batch.pos.length / 3;
    corners.forEach((c, i) => { batch.pos.push(...c); batch.uv.push(...uvs[i]); batch.color.push(...colors[i]); batch.normal.push(...normal); });
    batch.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  batch.geometry = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(batch.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(batch.color, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(batch.normal, 3));
    g.setIndex(batch.index);
    return g;
  };
  return batch;
}

const UV = [[0, 1], [1, 1], [1, 0], [0, 0]];

export function createRenderer(canvas, map) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.setClearColor(new THREE.Color(...FOG));
  gl.autoClear = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 2, 0.04, 45);
  camera.rotation.order = 'YXZ';

  const uniforms = {
    uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -99, 0, 1)) },
    uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
    uPulse: { value: 1 },
  };

  const worldMaterial = (texture) => new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uMap: { value: texture } },
    vertexShader: `
      attribute vec3 aLight; varying vec2 vUv; varying vec3 vLight; varying vec3 vPos; varying vec3 vNormal; varying float vDist;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec4 v = viewMatrix * w;
        vUv = uv; vLight = aLight; vPos = w.xyz; vNormal = normal; vDist = length(v.xyz);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; uniform float uPulse;
      varying vec2 vUv; varying vec3 vLight; varying vec3 vPos; varying vec3 vNormal; varying float vDist;
      ${LIGHT_GLSL}
      void main() {
        vec4 t = texture2D(uMap, vUv);
        float glow = clamp((1.0 - t.a) * 1.275, 0.0, 1.0);
        vec3 lit = t.rgb * (vLight * 1.25 + dynamicLight(vPos, vNormal) * 1.5);
        vec3 c = mix(lit, t.rgb * uPulse, glow);
        gl_FragColor = vec4(fogged(c, vDist * (1.0 - glow * 0.35)), 1.0);
      }`,
  });

  const lamps = placeLamps(map);
  const bake = createBaker(map, lamps);

  function buildWorld() {
    const walls = THEMES.map(createBatch);
    const floors = THEMES.map(createBatch);
    const ceilings = THEMES.map(createBatch);
    const dim = (c, k) => c.map((v) => v * k);
    for (let y = 1; y < SIZE - 1; y++) for (let x = 1; x < SIZE - 1; x++) {
      if (map.cells[idx(x, y)] === 1) continue;
      const area = map.areas[idx(x, y)];
      const e = 0.12;
      const [nw, ne, se, sw] = [bake(x + e, y + e), bake(x + 1 - e, y + e), bake(x + 1 - e, y + 1 - e), bake(x + e, y + 1 - e)];
      const u = (i) => i / 2;
      floors[area].quad([[x, 0, y + 1], [x + 1, 0, y + 1], [x + 1, 0, y], [x, 0, y]],
        [[u(x), u(y + 1)], [u(x + 1), u(y + 1)], [u(x + 1), u(y)], [u(x), u(y)]], [sw, se, ne, nw], [0, 1, 0]);
      ceilings[area].quad([[x, WALL, y], [x + 1, WALL, y], [x + 1, WALL, y + 1], [x, WALL, y + 1]],
        [[u(x), u(y)], [u(x + 1), u(y)], [u(x + 1), u(y + 1)], [u(x), u(y + 1)]], [nw, ne, se, sw].map((c) => dim(c, 0.8)), [0, -1, 0]);
      const wall = (cx, cy, a, b, la, lb, normal) => {
        if (map.cells[idx(cx, cy)] !== 1) return;
        walls[area].quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], WALL, b[1]], [a[0], WALL, a[1]]], UV,
          [dim(la, 0.72), dim(lb, 0.72), dim(lb, 1.08), dim(la, 1.08)], normal);
      };
      wall(x, y - 1, [x, y], [x + 1, y], nw, ne, [0, 0, 1]);
      wall(x + 1, y, [x + 1, y], [x + 1, y + 1], ne, se, [-1, 0, 0]);
      wall(x, y + 1, [x + 1, y + 1], [x, y + 1], se, sw, [0, 0, -1]);
      wall(x - 1, y, [x, y + 1], [x, y], sw, nw, [1, 0, 0]);
    }
    const add = (batch, texture) => { if (batch.index.length) scene.add(new THREE.Mesh(batch.geometry(), worldMaterial(dataTexture(texture, true)))); };
    THEMES.forEach((_, a) => { add(walls[a], wallTexture(a)); add(floors[a], floorTexture(a)); add(ceilings[a], ceilingTexture(a)); });

    const panel = createBatch();
    const white = [1, 1, 1];
    for (const l of lamps) {
      const c = l.color.map((v) => Math.min(1, v * 1.1));
      panel.quad([[l.x - 0.3, WALL - 0.01, l.y - 0.18], [l.x + 0.3, WALL - 0.01, l.y - 0.18], [l.x + 0.3, WALL - 0.01, l.y + 0.18], [l.x - 0.3, WALL - 0.01, l.y + 0.18]],
        UV, [c, c, c, c], white);
    }
    const lampMaterial = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: 'attribute vec3 aLight; varying vec3 vC; varying float vD; void main(){ vC=aLight; vec4 v=modelViewMatrix*vec4(position,1.0); vD=length(v.xyz); gl_Position=projectionMatrix*v; }',
      fragmentShader: `precision highp float; varying vec3 vC; varying float vD; ${LIGHT_GLSL} void main(){ gl_FragColor=vec4(fogged(mix(vC, vec3(1.0), 0.45), vD*0.6),1.0); }`,
    });
    scene.add(new THREE.Mesh(panel.geometry(), lampMaterial));
  }

  const doors = [];
  function buildDoors() {
    const materials = {};
    for (const d of map.doors) {
      const area = map.areas[idx(d.x, d.y)];
      const secret = d.kind === 'secret';
      const name = secret ? `secret${area}` : d.kind;
      materials[name] ??= worldMaterial(dataTexture(secret ? wallTexture(area) : doorTexture(d.kind), true));
      const alongX = map.cells[idx(d.x, d.y - 1)] === 1; // passagem no eixo x: a folha fica atravessada em y
      const depth = secret ? 0.499 : 0.12;
      const batch = createBatch();
      const cx = d.x + 0.5;
      const cy = d.y + 0.5;
      const faces = alongX
        ? [[[cx - depth, d.y], [cx - depth, d.y + 1], [-1, 0, 0], -0.7], [[cx + depth, d.y + 1], [cx + depth, d.y], [1, 0, 0], 0.7]]
        : [[[d.x + 1, cy - depth], [d.x, cy - depth], [0, 0, -1], -0.7], [[d.x, cy + depth], [d.x + 1, cy + depth], [0, 0, 1], 0.7]];
      for (const [a, b, normal, side] of faces) {
        // Um pouco mais escuro que a parede vizinha: a pista para achar os segredos.
        const c = bake(cx + (alongX ? side : 0), cy + (alongX ? 0 : side)).map((v) => v * (secret ? 0.78 : 1.15));
        batch.quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], WALL, b[1]], [a[0], WALL, a[1]]], UV, [c, c, c, c], normal);
      }
      const c = [0.25, 0.25, 0.3];
      batch.quad([[cx - (alongX ? depth : 0.5), 0, cy - (alongX ? 0.5 : depth)], [cx + (alongX ? depth : 0.5), 0, cy - (alongX ? 0.5 : depth)],
        [cx + (alongX ? depth : 0.5), 0, cy + (alongX ? 0.5 : depth)], [cx - (alongX ? depth : 0.5), 0, cy + (alongX ? 0.5 : depth)]],
      [[0, 0.1], [0.1, 0.1], [0.1, 0], [0, 0]], [c, c, c, c], [0, -1, 0]);
      const mesh = new THREE.Mesh(batch.geometry(), materials[name]);
      scene.add(mesh);
      doors.push({ id: d.id, mesh });
    }
  }

  // Todos os sprites saem de uma única malha instanciada.
  const spriteData = {
    aPos: new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRITES * 4), 4), // xyz + deitado
    aSize: new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRITES * 3), 3), // largura, altura, quadro
    aTint: new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRITES * 4), 4), // luz + brilho próprio
  };
  const spriteGeometry = new THREE.InstancedBufferGeometry();
  spriteGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  spriteGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, attribute] of Object.entries(spriteData)) { attribute.setUsage(THREE.DynamicDrawUsage); spriteGeometry.setAttribute(name, attribute); }
  const sprites = new THREE.Mesh(spriteGeometry, new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uMap: { value: dataTexture(atlasPixels(), false) }, uRight: { value: new THREE.Vector3() } },
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 aPos; attribute vec3 aSize; attribute vec4 aTint; uniform vec3 uRight;
      varying vec2 vUv; varying vec4 vTint; varying vec3 vPos; varying float vDist;
      void main() {
        vec3 p = aPos.xyz;
        if (aPos.w > 0.5) p += vec3(position.x * aSize.x, 0.0, (position.y - 0.5) * aSize.y);
        else p += uRight * position.x * aSize.x + vec3(0.0, position.y * aSize.y, 0.0);
        float col = mod(aSize.z, ${COLUMNS}.0), row = floor(aSize.z / ${COLUMNS}.0);
        vec2 local = mix(vec2(0.004), vec2(0.996), vec2(position.x + 0.5, 1.0 - position.y));
        vUv = (vec2(col, row) + local) / ${COLUMNS}.0;
        vTint = aTint; vPos = p;
        vec4 v = viewMatrix * vec4(p, 1.0);
        vDist = length(v.xyz);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv; varying vec4 vTint; varying vec3 vPos; varying float vDist;
      ${LIGHT_GLSL}
      void main() {
        vec4 t = texture2D(uMap, vUv);
        if (t.a < 0.25) discard;
        float glow = max(t.a < 0.75 ? 1.0 : 0.0, vTint.a);
        vec3 lit = t.rgb * (vTint.rgb * 1.35 + 0.12 + dynamicLight(vPos, vec3(0.0)) * 1.2);
        vec3 self = vTint.a > 0.0 ? t.rgb * vTint.rgb : t.rgb;
        gl_FragColor = vec4(fogged(mix(lit, self, glow), vDist * (1.0 - glow * 0.4)), 1.0);
      }`,
  }));
  sprites.frustumCulled = false;
  let spriteCount = 0;

  function sprite(x, h, y, w, tall, name, light, glow = 0, flat = 0) {
    if (spriteCount >= MAX_SPRITES) return;
    const i = spriteCount++;
    spriteData.aPos.setXYZW(i, x, h, y, flat);
    spriteData.aSize.setXYZ(i, w, tall, slot(name));
    spriteData.aTint.setXYZW(i, light[0], light[1], light[2], glow);
  }

  // A arma tem cena própria, por cima de tudo.
  const overlay = new THREE.Scene();
  const overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, 0, -1, 1);
  const weapons = {};
  function buildWeapons() {
    for (const name of ['pistol', 'shotgun', 'plasma']) {
      const material = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: dataTexture(weaponPixels(name), false) }, uLight: { value: new THREE.Vector3(1, 1, 1) } },
        depthTest: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv=vec2(uv.x,1.0-uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'precision highp float; uniform sampler2D uMap; uniform vec3 uLight; varying vec2 vUv; void main(){ vec4 t=texture2D(uMap,vUv); if(t.a<0.25) discard; gl_FragColor=vec4(t.a<0.75?t.rgb:t.rgb*uLight,1.0); }',
      });
      weapons[name] = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      weapons[name].visible = false;
      overlay.add(weapons[name]);
    }
    weapons.flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Vector3(1, 0.8, 0.4) }, uPower: { value: 0 } },
      transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'precision highp float; uniform vec3 uColor; uniform float uPower; varying vec2 vUv; void main(){ vec2 p=floor(vUv*16.0)/16.0; float a=atan(p.y,p.x); float r=length(p)*(1.0+0.35*sin(a*7.0)); float k=max(0.0,1.0-r)*uPower; gl_FragColor=vec4(uColor*k*2.0,k); }',
    }));
    weapons.flash.renderOrder = -1;
    overlay.add(weapons.flash);
  }

  buildWorld();
  buildDoors();
  scene.add(sprites);
  buildWeapons();

  // Luz do bloco onde o sprite está, calculada uma vez por bloco.
  const lightCache = new Map();
  const lightAt = (x, y) => {
    const cell = idx(x, y);
    if (!lightCache.has(cell)) lightCache.set(cell, bake(Math.floor(x) + 0.5, Math.floor(y) + 0.5));
    return lightCache.get(cell);
  };

  let time = 0;
  let width = 2;
  let height = 1;
  let quality = 0;
  let particles = [];
  let flashes = [];
  let recoil = 0;
  let muzzle = 0;
  let shake = 0;
  let bob = 0;
  let swap = 0;
  let shownWeapon = 'pistol';
  const last = { x: 0, y: 0 };

  function applySize() {
    const ratio = Math.min(globalThis.devicePixelRatio || 1, [1.5, 1, 0.75][quality]);
    gl.setPixelRatio(ratio);
    gl.setSize(width, height, false);
    const aspect = width / height;
    camera.aspect = aspect;
    // Campo horizontal quase constante, para telas largas não distorcerem demais.
    camera.fov = (2 * Math.atan(Math.tan((92 * Math.PI) / 360) / Math.max(1.3, aspect)) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    overlayCamera.left = -aspect / 2;
    overlayCamera.right = aspect / 2;
    overlayCamera.updateProjectionMatrix();
  }

  function burst(x, y, h, color, count, speed, life = 0.5, size = 0.05) {
    if (particles.length > 260) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      particles.push({ x, y, h, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vh: 0.5 + Math.random() * speed, color, life: life * (0.6 + Math.random() * 0.8), size: size * (0.6 + Math.random()) });
    }
  }

  function handle(events) {
    for (const e of events) {
      if (e.type === 'shot') {
        recoil = { pistol: 0.5, shotgun: 1, plasma: 0.35 }[e.weapon];
        muzzle = 1;
        if (e.weapon === 'shotgun') shake = Math.max(shake, 0.5);
        flashes.push({ x: e.x, y: e.y, color: e.weapon === 'plasma' ? LIGHT_COLORS.plasma : LIGHT_COLORS.muzzle, life: 0.09, max: 0.09, reach: 7 });
      } else if (e.type === 'hit') burst(e.x, e.y, 0.6, gooColor(e.enemy), 5, 1.6);
      else if (e.type === 'kill') {
        const big = e.enemy === 'guardian';
        burst(e.x, e.y, 0.6, gooColor(e.enemy), big ? 90 : 20, big ? 4 : 2.4, 0.7, 0.07);
        flashes.push({ x: e.x, y: e.y, color: gooColor(e.enemy), life: 0.3, max: 0.3, reach: 4 });
        shake = Math.max(shake, big ? 2 : 0.25);
      } else if (e.type === 'spark') {
        burst(e.x, e.y, 0.62, e.kind ? LIGHT_COLORS[e.kind] : [1, 0.8, 0.4], 4, 1.2, 0.3, 0.035);
        if (e.kind) flashes.push({ x: e.x, y: e.y, color: LIGHT_COLORS[e.kind], life: 0.15, max: 0.15, reach: 3 });
      } else if (e.type === 'hurt') shake = Math.max(shake, 0.3 + e.amount / 20);
      else if (e.type === 'spawn') { burst(e.x, e.y, 0.3, [1, 0.3, 0.3], 14, 1.8, 0.6); flashes.push({ x: e.x, y: e.y, color: [1.3, 0.3, 0.3], life: 0.6, max: 0.6, reach: 4 }); }
      else if (e.type === 'pickup') burst(e.x, e.y, 0.4, [0.8, 1, 0.9], 8, 1.4, 0.4, 0.035);
    }
  }

  function enemyFrame(e) {
    if (e.mode === 'dead') return 'dead';
    if (e.flash > 0) return 'hurt';
    if (['windup', 'burst', 'charge'].includes(e.mode)) return 'attack';
    if (e.mode === 'sleep') return 'walk0';
    return Math.floor(time * 6 + e.x + e.y) % 2 ? 'walk1' : 'walk0';
  }

  function collectSprites(state, dt) {
    spriteCount = 0;
    const { player } = state;
    const near = (x, y) => Math.abs(x - player.x) < 26 && Math.abs(y - player.y) < 26;
    for (const e of state.enemies) {
      if (!near(e.x, e.y)) continue;
      const size = SPRITE_SIZE[e.type];
      const light = lightAt(e.x, e.y);
      const frame = enemyFrame(e);
      if (frame === 'dead') {
        const k = Math.min(1, e.deadTime / 0.18);
        sprite(e.x, 0, e.y, size * (0.8 + k * 0.3), size * (1.3 - k * 0.5), `${e.type}_dead`, light);
        continue;
      }
      const grow = e.mode === 'spawn' ? Math.max(0.05, 1 - e.timer / ENEMY_SPAWN) : 1;
      const float = e.type === 'watcher' ? 0.2 + Math.sin(time * 3 + e.x) * 0.06 : 0;
      const warn = e.mode === 'windup' ? 1 + Math.sin(time * 40) * 0.04 : 1;
      sprite(e.x, 0.012, e.y, e.r * 2.6, e.r * 2.6, 'shadow', light, 0, 1);
      sprite(e.x, float, e.y, size * warn, size * grow * warn, `${e.type}_${frame}`, light);
    }
    for (const i of state.items) {
      if (!near(i.x, i.y)) continue;
      const key = i.type.startsWith('key_');
      const special = key || i.type === 'shotgun' || i.type === 'plasma';
      const size = special ? 0.62 : 0.42;
      const lift = special ? 0.22 + Math.sin(time * 3) * 0.06 : 0;
      sprite(i.x, 0.011, i.y, size * 0.9, size * 0.9, 'shadow', [1, 1, 1], 0, 1);
      sprite(i.x, lift, i.y, size, size, i.type, lightAt(i.x, i.y).map((v) => v + 0.25));
    }
    for (const p of state.projectiles) {
      const size = p.kind === 'fire' ? 0.4 : 0.3;
      sprite(p.x, 0.58 - size / 2, p.y, size, size, `p_${p.kind}`, [1, 1, 1], 1);
    }
    particles = particles.filter((p) => {
      p.life -= dt;
      p.vh -= 7 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.h = Math.max(0.02, p.h + p.vh * dt);
      if (p.h <= 0.02) { p.vx *= 0.8; p.vy *= 0.8; }
      sprite(p.x, p.h, p.y, p.size, p.size, 'dot', p.color, 1);
      return p.life > 0;
    });
  }

  function collectLights(state, dt) {
    const { player } = state;
    flashes = flashes.filter((f) => { f.life -= dt; return f.life > 0; });
    const list = flashes.map((f) => ({ ...f, power: f.life / f.max }));
    for (const p of state.projectiles) list.push({ x: p.x, y: p.y, color: LIGHT_COLORS[p.kind], power: 0.9, reach: 4 });
    for (const i of state.items) {
      if (!i.type.startsWith('key_')) continue;
      const color = { key_red: [1, 0.2, 0.15], key_blue: [0.2, 0.45, 1.2], key_yellow: [1, 0.85, 0.2] }[i.type];
      list.push({ x: i.x, y: i.y, color, power: 0.8 + Math.sin(time * 4) * 0.2, reach: 4.5 });
    }
    const score = (l) => Math.hypot(l.x - player.x, l.y - player.y) - l.power * 3;
    list.sort((a, b) => score(a) - score(b));
    const allowed = quality === 2 ? 1 : MAX_LIGHTS;
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = i < allowed ? list[i] : null;
      uniforms.uLightPos.value[i].set(l?.x ?? 0, l ? 0.7 : -99, l?.y ?? 0, l?.reach ?? 1);
      uniforms.uLightColor.value[i].set(...(l ? l.color.map((c) => c * l.power) : [0, 0, 0]));
    }
  }

  function placeWeapon(player, dt) {
    if (player.weapon !== shownWeapon) { swap += dt * 7; if (swap >= 1) shownWeapon = player.weapon; } else swap = Math.max(0, swap - dt * 7);
    recoil = Math.max(0, recoil - dt * 5);
    muzzle = Math.max(0, muzzle - dt * 12);
    const size = shownWeapon === 'pistol' ? 0.5 : 0.6;
    const x = Math.sin(bob) * 0.014;
    const y = size / 2 - 0.05 - Math.abs(Math.cos(bob)) * 0.014 - recoil * 0.07 - swap * 0.45;
    const light = lightAt(player.x, player.y);
    for (const name of ['pistol', 'shotgun', 'plasma']) {
      const mesh = weapons[name];
      mesh.visible = name === shownWeapon;
      mesh.position.set(x, y, 0);
      mesh.scale.set(size * (1 + recoil * 0.06), size * (1 + recoil * 0.06), 1);
      mesh.material.uniforms.uLight.value.set(...light.map((v) => Math.min(1.5, 0.4 + v * 0.75 + muzzle * 0.5)));
    }
    weapons.flash.position.set(x, y + size * (shownWeapon === 'pistol' ? 0.12 : 0.28), 0);
    const spread = shownWeapon === 'shotgun' ? 0.6 : 0.36;
    weapons.flash.scale.set(spread, spread, 1);
    weapons.flash.visible = muzzle > 0;
    weapons.flash.material.uniforms.uPower.value = muzzle;
    weapons.flash.material.uniforms.uColor.value.set(...(shownWeapon === 'plasma' ? [0.3, 0.8, 1] : [1, 0.75, 0.35]));
  }

  applySize();

  return {
    resize(w, h) { width = Math.max(1, w); height = Math.max(1, h); applySize(); },
    setQuality(level) { if (level !== quality) { quality = level; applySize(); } },
    setGame(game) {
      particles = [];
      flashes = [];
      recoil = muzzle = shake = swap = 0;
      shownWeapon = game.state.player.weapon;
      Object.assign(last, game.state.player);
    },
    render(game, events, dt, showWeapon = true) {
      const { state, world } = game;
      const { player } = state;
      time += dt;
      handle(events);
      const walked = Math.hypot(player.x - last.x, player.y - last.y);
      Object.assign(last, { x: player.x, y: player.y });
      bob += Math.min(walked, 0.3) * 5;
      shake = Math.max(0, shake - dt * 3.5);
      const jolt = () => (Math.random() - 0.5) * shake * 0.035;
      const fallen = state.phase === 'dead' ? 0.4 : 0;
      camera.position.set(player.x + jolt(), EYE - fallen + Math.sin(bob * 2) * 0.012 + jolt(), player.y + jolt());
      camera.rotation.set(0, -player.angle - Math.PI / 2, fallen ? 0.35 : jolt() * 0.4);
      sprites.material.uniforms.uRight.value.set(-Math.sin(player.angle), 0, Math.cos(player.angle));
      uniforms.uPulse.value = 0.92 + Math.sin(time * 2.2) * 0.08;
      for (const d of doors) {
        d.mesh.position.y = world.doorState.get(d.id).open * (WALL - 0.06);
        d.mesh.visible = world.doorState.get(d.id).open < 0.98;
      }
      collectSprites(state, dt);
      collectLights(state, dt);
      spriteGeometry.instanceCount = spriteCount;
      for (const attribute of Object.values(spriteData)) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, spriteCount * attribute.itemSize);
        attribute.needsUpdate = true;
      }
      placeWeapon(player, dt);
      gl.clear();
      gl.render(scene, camera);
      if (showWeapon && state.phase === 'play') { gl.clearDepth(); gl.render(overlay, overlayCamera); }
    },
  };
}
