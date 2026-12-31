// Detailed two-world scenery for AI Race (version 2.0 look; `?look=classic` turns it off).
// REAL side: brick shopping street, sun-lit PBR. AI side: glass road over a neon city.
// Models and textures: Poly Haven (CC0), assembled into assets/world/street.glb.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DIR = 'assets/world/';
const FOG = { real: { color: 0xe9d9c0, den: 0.0098 }, ai: { color: 0x5c2ab0, den: 0.0066 } };
const H90 = Math.PI / 2;
const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

function canvasTex(w, h, draw, { flip = false, srgb = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (flip) { t.repeat.x = -1; t.offset.x = 1; } // the game canvas is mirrored with CSS, so text is stored flipped
  return t;
}

/** Distance haze that melts into the sky colour of each world. */
function haze(m, side) {
  const f = FOG[side];
  m.fog = false;
  if (side === 'real' && m.envMapIntensity === 1) m.envMapIntensity = 1.3;
  m.onBeforeCompile = sh => {
    sh.uniforms.hzC = { value: new THREE.Color(f.color) }; sh.uniforms.hzD = { value: f.den };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 hzV;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nhzV=mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 hzV;uniform vec3 hzC;uniform float hzD;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n{float d=max(length(hzV)-14.,0.)*hzD;gl_FragColor.rgb=mix(gl_FragColor.rgb,hzC,1.-exp(-d*d));}');
  };
  m.customProgramCacheKey = () => 'haze-' + side;
  return m;
}

// ───────────────────────── REAL materials
function realMaterials(aniso) {
  const L = new THREE.TextureLoader(), cache = {};
  const tex = (n, srgb, rep = 1) => cache[n + rep] ??= (() => {
    const t = L.load(DIR + n + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(rep); t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const pbr = (n, o = {}, size = 1) => {
    const { arm = true, ns = 1, ...rest } = o; const r = 1 / size, a = arm ? tex(n + '_arm', false, r) : null;
    return haze(new THREE.MeshStandardMaterial({ map: tex(n + '_diff', true, r), normalMap: tex(n + '_nor', false, r), normalScale: new THREE.Vector2(ns, ns), aoMap: a, roughnessMap: a, metalnessMap: a, metalness: a ? 1 : 0, roughness: 1, ...rest }), 'real');
  };
  const flat = (color, roughness = 0.6, metalness = 0, o = {}) => haze(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }), 'real');
  // kit textures are authored for glTF (unflipped V)
  const kit = (n, o) => { const m = pbr(n, o); for (const t of [m.map, m.normalMap, m.aoMap]) if (t) t.flipY = false; return m; };

  const interior = canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6b5335'); gr.addColorStop(0.5, '#3d2c1d'); gr.addColorStop(1, '#1b1410'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let s = 0; s < 4; s++) { const y = 130 + s * 88; g.fillStyle = '#1c130c'; g.fillRect(0, y, w, 9);
      for (let x = 6; x < w; x += 14 + Math.random() * 22) { const bw = 9 + Math.random() * 20, bh = 24 + Math.random() * 46; g.fillStyle = `hsl(${Math.random() * 360},${12 + Math.random() * 26}%,${16 + Math.random() * 28}%)`; g.fillRect(x, y - bh, bw, bh); } }
    for (let i = 0; i < 7; i++) { const x = 70 + i * 148, r = g.createRadialGradient(x, 34, 2, x, 34, 120); r.addColorStop(0, 'rgba(255,226,170,1)'); r.addColorStop(0.12, 'rgba(255,205,130,.6)'); r.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = r; g.fillRect(x - 130, 0, 260, 220); }
  });
  const shopglass = haze(new THREE.MeshStandardMaterial({ color: 0x0c1216, roughness: 0.04, metalness: 0.0, envMapIntensity: 1.7, transparent: true, opacity: 0.38, depthWrite: false }), 'real');
  const SIGNS = [['REAL BREAD CO.', '#16382c', '#f3e3bd', 'Georgia'], ['HUMAN MADE BOOKS', '#15181c', '#f1ede2', 'Oswald'], ['Film & Photo', '#7c1f1a', '#fff3da', 'Georgia'], ['ANALOG RECORDS', '#1b2a49', '#ffd98a', 'Oswald'], ["Rosa's Deli", '#efe6d2', '#8a1f1f', 'Georgia'], ['HARDWARE & TOOLS', '#c8962c', '#1a1712', 'Oswald']];
  const sign = i => { const [t, bg, fg, f] = SIGNS[i]; return haze(new THREE.MeshStandardMaterial({ roughness: 0.55, map: canvasTex(1024, 80, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 54px ${f}, serif`; g.letterSpacing = '5px'; g.fillText(t, w / 2, h / 2 + 3);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.13})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 9, 1); }
  }, { flip: true }) }), 'real'); };
  const stripes = (a, b) => canvasTex(512, 64, (g, w, h) => { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * w / 12, 0, w / 12 + 1, h); } });
  const awn = [stripes('#1f5b45', '#e9e2cf'), stripes('#9c2a22', '#efe8d8'), stripes('#24406e', '#e8e4d8')].map(map => flat(0xffffff, 0.9, 0, { map, side: THREE.DoubleSide }));

  const M = {
    apt_objects: kit('apt_objects'), plaster: kit('plaster'), apt_trim1: kit('apt_trim1'), apt_trim2: kit('apt_trim2'), fac_trim: kit('fac_trim'), fac_win: kit('fac_win'),
    fire1: kit('fire1'), fire2: kit('fire2', { side: THREE.DoubleSide }), aircon: kit('aircon'), aircon2: kit('aircon2'), polewood: kit('polewood'), polewood2: kit('polewood2'),
    hydrant: kit('hydrant'), trashcan: kit('trashcan'), trashbag: kit('trashbag'), ubox: kit('ubox'), manhole: kit('manhole'), planter: kit('planter'), coveredcar: kit('coveredcar'),
    glass: haze(new THREE.MeshStandardMaterial({ color: 0x1a242c, roughness: 0.08, metalness: 0.85, envMapIntensity: 1.5 }), 'real'), shopglass,
    interior: haze(new THREE.MeshBasicMaterial({ map: interior, color: 0xffe9cc }), 'real'), interior_side: flat(0x4a3826, 0.9), interior_dark: flat(0x15110e, 0.9),
    stone: pbr('asphalt_04', { color: 0xcfc4b0 }, 2), roof: flat(0x3a3836, 0.95), signboard: flat(0x14100d, 0.5), door: flat(0x4a1d15, 0.4), brass: flat(0xc79a45, 0.3, 1),
    metal_dark: flat(0x1f2123, 0.5, 0.7), wood: flat(0x5b4330, 0.9), shutter: flat(0x80858a, 0.45, 0.7), steel: flat(0x6d7375, 0.45, 0.8), steel_green: flat(0x23332b, 0.5, 0.4), lampglow: flat(0xf4f1e6, 0.4),
    traffic_body: flat(0xd19a1f, 0.5), tl_red: flat(0x3a0806, 0.3), tl_amber: flat(0x3a2606, 0.3), tl_green: haze(new THREE.MeshBasicMaterial({ color: 0x3dffb0 }), 'real'),
    carglass: haze(new THREE.MeshStandardMaterial({ color: 0x0b0f12, roughness: 0.05, metalness: 0.2, envMapIntensity: 1.6, transparent: true, opacity: 0.94 }), 'real'),
    chrome: flat(0xb9bdc0, 0.18, 1), rubber: flat(0x121212, 0.8), tyre: flat(0x17171a, 0.88), hub: flat(0xb4b7b8, 0.4, 0.35), seam: flat(0x0a0a0a, 0.9), headlight: flat(0xf3f4ea, 0.12, 0.3), indicator: flat(0xe07a14, 0.25), taillight: flat(0x9b1010, 0.2),
    plate: flat(0xe9e3c6, 0.5, 0, { map: canvasTex(128, 34, (g, w, h) => { g.fillStyle = '#f0ead0'; g.fillRect(0, 0, w, h); g.fillStyle = '#14305c'; g.font = '700 27px Oswald,sans-serif'; g.textAlign = 'center'; g.fillText('R34L 85', w / 2, 27); }, { flip: true }) }),
    sign_park: flat(0xffffff, 0.5, 0, { side: THREE.DoubleSide, map: canvasTex(136, 200, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b3231c'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12); g.lineWidth = 11; g.beginPath(); g.arc(w / 2, 68, 42, 0, 7); g.stroke(); g.fillStyle = '#111'; g.font = '700 62px Arial'; g.textAlign = 'center'; g.fillText('P', w / 2, 91); g.strokeStyle = '#b3231c'; g.beginPath(); g.moveTo(w / 2 - 29, 39); g.lineTo(w / 2 + 29, 97); g.stroke(); g.fillStyle = '#b3231c'; g.font = '700 19px Arial'; g.fillText('NO PARKING', w / 2, 144); g.fillText('8AM - 6PM', w / 2, 170); }, { flip: true }) }),
    sign_street: flat(0xffffff, 0.5, 0, { side: THREE.DoubleSide, map: canvasTex(512, 116, (g, w, h) => { g.fillStyle = '#0d6b45'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = '#fff'; g.font = '700 66px Oswald,Arial'; g.textAlign = 'center'; g.fillText('REAL ST', w / 2, 82); }, { flip: true }) }),
    asphalt: pbr('asphalt_02', { color: 0xd6d6da, ns: 1.3 }, 20 / 7), sidewalk: pbr('concrete_pavement', { color: 0xf2e8da, ns: 1.2 }, 20 / 11), curb: pbr('asphalt_04', { color: 0xe6ddcf }, 2),
    wire: flat(0x0c0c0d, 0.8),
  };
  const bricks = { bldA: ['red_brick_03', 0xffd9c8, 1.25], bldB: ['large_red_bricks', 0xe9d3c4, 1.35], bldC: ['yellow_brick', 0xffeed8, 2], bldD: ['red_brick_03', 0xffb79c, 1.25], bldE: ['brick_wall_10', 0xffd8c0, 1.9], bldF: ['yellow_brick', 0xffc9a4, 2] };
  const paints = [0xc4581c, 0x6d8a2a, 0xd9d4c6, 0x1f3f66, 0x8c1c1c].map(c => haze(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, metalness: 0.0, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.4, specularIntensity: 0.4 }), 'real'));
  const walls = {}; for (const [k, [n, c, s]] of Object.entries(bricks)) walls[k] = pbr(n, { color: c, ns: 1.2 }, s);
  const get = (name, variant, i = 0) => /^wall/.test(name) ? walls[variant] : /^sign\d/.test(name) ? M[name] ??= sign(+name[4]) : /^awning/.test(name) ? awn[{ bldA: 0, bldC: 1, bldE: 2 }[variant] ?? 0] : name === 'paint' ? paints[i % paints.length] : M[name];
  return { M, get };
}

/** Paint, cracks, patches and stains for one 20 m tile; u = 0..5.4 m across, v = along the road. */
function roadDecal(seed) {
  let s = seed * 977 + 13; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return canvasTex(1024, 3792, (g, w, h) => {
    const px = w / 5.4; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 5; i++) { const pw = (0.6 + R() * 1.3) * px, ph = (0.8 + R() * 2.6) * px, x = R() * (w - pw), y = R() * (h - ph); g.fillStyle = `rgba(${R() < 0.6 ? '24,23,24' : '120,116,110'},${0.22 + R() * 0.2})`; g.fillRect(x, y, pw, ph); g.strokeStyle = 'rgba(8,8,9,.55)'; g.lineWidth = 5; g.strokeRect(x, y, pw, ph); }
    for (const x of [0.5, 1.5, 2.5]) { const gr = g.createLinearGradient((x - 0.42) * px, 0, (x + 0.42) * px, 0); gr.addColorStop(0, 'rgba(15,14,14,0)'); gr.addColorStop(0.5, 'rgba(15,14,14,.17)'); gr.addColorStop(1, 'rgba(15,14,14,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    for (let i = 0; i < 26; i++) { const park = R() < 0.6, x = (park ? 3.2 + R() * 2 : R() * 3) * px, y = R() * h, r = (0.1 + R() * 0.5) * px; for (let k = 0; k < 6; k++) { const a = x + (R() - 0.5) * r * 1.5, b = y + (R() - 0.5) * r * 1.5, q = r * (0.3 + R() * 0.7), gr = g.createRadialGradient(a, b, 0, a, b, q); gr.addColorStop(0, 'rgba(8,7,8,.24)'); gr.addColorStop(0.6, 'rgba(8,7,8,.14)'); gr.addColorStop(1, 'rgba(8,7,8,0)'); g.fillStyle = gr; g.fillRect(a - q, b - q, q * 2, q * 2); } }
    const paint = (x, y, pw, ph) => { g.fillStyle = 'rgba(236,232,220,.93)'; g.fillRect(x - pw / 2, y, pw, ph); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < pw * ph / 90; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + R() * 0.6})`; const q = 1 + R() * R() * 9; g.fillRect(x - pw / 2 + R() * pw, y + R() * ph, q, q * (0.5 + R())); } g.globalCompositeOperation = 'source-over'; };
    for (let k = 0; k < 8; k++) for (const x of [1, 2]) paint(x * px, (k * 2.5 + 0.4) * px * (h / (20 * px)), 0.085 * px, 1.25 * px);
    paint(3.06 * px, 0, 0.1 * px, h);
    for (let k = 0; k < 4; k++) paint(4.55 * px, k * 5 * h / 20, 1.5 * px, 0.08 * px);
    const crack = (x, y, n, wd) => { g.strokeStyle = 'rgba(9,8,8,.78)'; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); let a = R() * 6.28; for (let i = 0; i < n; i++) { a += (R() - 0.5) * 1.3; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); if (R() < 0.13 && n > 8) { const X = x, Y = y; g.stroke(); crack(X, Y, 7, wd * 0.6); g.strokeStyle = 'rgba(9,8,8,.78)'; g.lineWidth = wd; g.beginPath(); g.moveTo(X, Y); } } g.stroke(); };
    for (let i = 0; i < 17; i++) crack(R() * w, R() * h, 10 + R() * 26, 1.6 + R() * 2.4);
    for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(10,10,12,.7)'; g.lineWidth = 13; g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let k = 0; k < 22; k++) { x += (R() - 0.5) * 34; y += 38; g.lineTo(x, y); } g.stroke(); }
  });
}

// ───────────────────────── AI shaders
const AI_GLSL = `
float h1(float n){return fract(sin(n*127.1+11.7)*43758.5453);} float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}`;

/** Facade shader. Every face knows its size in metres, so windows line up with corners, floors and parapets. */
function towerMaterial(time) {
  return new THREE.ShaderMaterial({
    uniforms: { time, hz: { value: new THREE.Color(FOG.ai.color) }, den: { value: FOG.ai.den } },
    vertexShader: `attribute float kind; attribute vec2 size; varying vec3 W,N; varying vec2 P; varying float D; flat varying vec2 Z; flat varying float K,S;
      void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); W=w.xyz; N=normalize(mat3(m)*normal); K=kind; Z=size; P=uv*size;
        vec3 o=m[3].xyz-modelMatrix[3].xyz; S=fract(sin(dot(o.xz,vec2(12.9,78.2)))*4375.5); vec4 v=viewMatrix*w; D=length(v.xyz); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform float time,den; uniform vec3 hz; varying vec3 W,N; varying vec2 P; varying float D; flat varying vec2 Z; flat varying float K,S; ${AI_GLSL}
      float box(vec2 f,vec2 lo,vec2 hi,vec2 a){vec2 q=smoothstep(lo-a,lo+a,f)*(1.-smoothstep(hi-a,hi+a,f));return q.x*q.y;}
      vec3 skyc(vec3 r){float y=r.y; vec3 c=mix(vec3(.42,.12,.62),vec3(.10,.03,.27),smoothstep(-.05,.6,y)); c=mix(c,vec3(.55,.1,.5),smoothstep(.0,-.5,y)*.7); return c*(.55+.9*fbm(r.xz/(abs(y)+.35)*1.3+S*9.));}
      vec3 tint(float r){return r<.42?vec3(1.,.62,.30):r<.72?vec3(.32,.70,1.):r<.9?vec3(1.,.25,.62):vec3(.75,.85,1.);}
      void main(){ vec3 n=normalize(N),V=normalize(cameraPosition-W); vec3 R=reflect(-V,n); float nv=abs(dot(n,V)),fr=pow(1.-nv,4.); vec3 c;
        vec3 neon=S<.34?vec3(.0,.72,.82):S<.67?vec3(.95,.07,.5):vec3(.42,.22,1.);
        float key=max(dot(n,normalize(vec3(.75,.35,-.55))),0.), up=.5+.5*n.y; vec3 amb=mix(vec3(.10,.018,.085),vec3(.035,.035,.085),up)+key*vec3(.13,.15,.21);
        if(K>.5&&K<1.5){ c=neon*1.2; }
        else if(K>3.5){ // animated advertising screen
          vec2 q=P/Z; vec2 px=floor(P*7.)/7./Z; float t=time*.35+S*20.,m=floor(mod(t*.35,3.)); vec3 A=neon,B=neon.gbr;
          float v=m<.5?smoothstep(.02,.0,abs(px.y-.5-.28*sin(px.x*7.+t*3.)*sin(t+px.x*3.)))+.5*step(px.y,.12+.55*h1(floor(px.x*14.)+floor(t*3.))):m<1.5?smoothstep(.03,.0,abs(length((px-.5)*vec2(Z.x/Z.y,1.))-fract(t*.6)*.6))+smoothstep(.16,.15,length((px-.5)*vec2(Z.x/Z.y,1.))):step(.5,fbm(px*vec2(5.,9.)+vec2(0.,t)));
          c=mix(A*.13,mix(A,B,q.y)*1.15,clamp(v,0.,1.))*(.72+.28*step(.35,fract(P.y*7.))); c*=smoothstep(0.,.03,q.x)*smoothstep(0.,.03,1.-q.x)*smoothstep(0.,.015,q.y)*smoothstep(0.,.015,1.-q.y); }
        else if(n.y>.6||K>1.5){ // hull plates, roofs, ledges and machinery
          vec2 g=(abs(n.y)>.6?W.xz:P); vec2 id=floor(g/vec2(1.6,1.1)),f=fract(g/vec2(1.6,1.1)); float aa=clamp(fwidth(g.x)+fwidth(g.y),0.,.5); float seam=box(f,vec2(.035),vec2(.965),vec2(.02+aa*.5));
          vec3 alb=vec3(.30,.29,.42)*(.62+.5*h2(id+S*7.))*(.8+.35*fbm(g*1.7)); if(abs(n.y)<.5&&Z.x>.7&&Z.y>.5&&Z.y<4.5){ float lv=box(P/Z,vec2(.14,.2),vec2(.86,.8),vec2(.02)); alb*=mix(1.,.25+.75*smoothstep(.3,.6,fract(P.y*5.)),lv*(1.-smoothstep(.1,.5,fwidth(P.y)*5.))); } // louvred vents
          if(n.y>.6){ float pud=smoothstep(.52,.6,fbm(W.xz*.35+S*9.)); alb*=1.-.6*pud; c=vec3(0.); alb+=skyc(R)*pud*.5; }
          c=alb*amb*2.1*mix(.45,1.,seam)+skyc(R)*(.025+fr*.3)*seam; }
        else { float T=fract(S*7.31); float fh=T<.36?3.4:T<.7?3.1:3.6; vec2 cw=vec2(T<.36?1.55:T<.7?1.05:4.2,fh); vec2 mg=vec2(min(.55,Z.x*.08),1.1);
          vec2 I=max(Z-mg*2.,.2),N2=max(floor(I/cw+.5),1.),cs=I/N2,q=(P-mg)/cs; q.y=(Z.y-mg.y-P.y)/cs.y; vec2 id=floor(q),f=vec2(fract(q.x),1.-fract(q.y)); vec2 a=clamp(fwidth(P)/cs,vec2(0.),vec2(.5))*.7+.006;
          float in_=step(0.,q.x)*step(q.x,N2.x)*step(0.,q.y); vec2 lo=T<.36?vec2(.045,.10):T<.7?vec2(.24,.14):vec2(.02,.34),hi=T<.36?vec2(.955,.93):T<.7?vec2(.76,.88):vec2(.98,.86); float win=box(f,lo,hi,a)*in_;
          float mul=T>.7?1.-.75*smoothstep(.5-.03,.5-.0,abs(fract(f.x*4.)-.5))*(1.-smoothstep(.02,.12,a.x)):1.;
          vec2 rid=T<.36?vec2(floor(id.x/2.),id.y):id; float r=h2(rid+S*91.),fl=h2(vec2(id.y,S*31.)),zone=fbm(vec2(id.x*.13,id.y*.09)+S*40.); float on=step(.80-.42*smoothstep(.38,.68,zone),r)*step(.12,fl); on=max(on,step(.955,fl));
          vec3 tc=tint(h2(rid*1.3+S*17.)); // each lit window is a small room seen in perspective
          vec3 vd=-V; vec3 tx=normalize(cross(vec3(0.,1.,0.),n)); vec2 dv=vec2(dot(vd,tx),vd.y)/max(-dot(vd,n),.12); vec2 rm=(f-.5)*cs; float back=1.6; vec2 bk=rm+dv*back; float wl=step(abs(bk.x),cs.x*.5)*step(abs(bk.y),cs.y*.5); float ceil_=step(cs.y*.5,bk.y);
          float mul0=1.; vec3 room=tc*(.20+.42*wl*(.55+.45*h2(floor(bk*2.2)+rid))+.55*ceil_)*(.55+.75*h2(rid+5.)); float far_=smoothstep(.10,.34,max(a.x,a.y)); room=mix(room,tc*.42*(.5+.7*h2(rid+5.)),far_);
          float bl=h2(rid+8.); room*=mix(1.,.30+.22*step(.5,fract(q.y*22.)),step(.62,bl)*step(f.y,1.)*step(1.-(bl-.5)*1.5,f.y)*(1.-far_)); // half-drawn blinds
          room*=.62+.6*f.y; float mu=min(abs(f.x-.5)*cs.x,abs(f.y-.36)*cs.y); mul0=mix(1.,.16+.84*smoothstep(.03,.06,mu),1.-smoothstep(.03,.12,a.x));
          vec3 refl=skyc(R+vec3(h2(id+2.)-.5,h2(id+3.)-.5,0.)*.05); vec3 glass=vec3(.010,.012,.035)+refl*(.16+.84*fr)*(T<.36?.85:.6);
          vec3 wall=vec3(.25,.26,.34)*(.75+.35*fbm(P*vec2(1.3,.35)+S*20.))*amb*1.9; wall*=mix(.62,1.,smoothstep(0.,.08,abs(fract(q.y)-.02)));
          if(T>.36&&T<.7) wall*=.78+.42*smoothstep(.12,.2,f.x)*smoothstep(.12,.2,1.-f.x);
          c=mix(wall+skyc(R)*fr*.22,(glass*.62+on*room*1.75)*mul*mul0,win);
          float ao=smoothstep(0.,2.6,Z.y-P.y); c*=.55+.45*ao; // shade under the ledge above
          float ed=min(P.x,Z.x-P.x); c+=neon*.10*exp(-ed*1.5)*step(.45,fract(S*3.7)); }
        c*=.55+.45*smoothstep(-26.,10.,W.y);
        float low=smoothstep(2.,-30.,W.y); vec3 street=mix(vec3(.62,.10,.55),vec3(.10,.26,.72),fbm(W.xz*.05)); c+=street*low*.07;
        float hf=1.+.9*smoothstep(8.,-26.,W.y), d=max(D-30.,0.)*den*1.12*hf; vec3 fc=mix(mix(hz,street,.35)*.85,hz,smoothstep(-20.,14.,W.y)); fc=mix(fc,vec3(.17,.06,.42),smoothstep(16.,75.,W.y)); c=mix(c,fc,1.-exp(-d*d)); gl_FragColor=vec4(c,1.); }`,
  });
}

/** Collects quads that carry face-size UVs. kind: 0 facade, 1 neon, 2 hull plating, 4 screen. */
class TowerBuilder {
  constructor(seed) { this.p = []; this.n = []; this.u = []; this.z = []; this.k = []; this.i = []; this.s = seed * 7919 + 17; }
  r() { return (this.s = (this.s * 16807) % 2147483647) / 2147483647; }
  quad(a, b, c, d, kind) { // counter-clockwise seen from outside, a-b is the bottom edge
    const A = new THREE.Vector3(...a), e1 = new THREE.Vector3(...b).sub(A), e2 = new THREE.Vector3(...d).sub(A), nn = e1.clone().cross(e2).normalize(), o = this.p.length / 3, w = e1.length(), h = e2.length();
    this.p.push(...a, ...b, ...c, ...d); for (let j = 0; j < 4; j++) { this.n.push(nn.x, nn.y, nn.z); this.z.push(w, h); this.k.push(kind); } this.u.push(0, 0, 1, 0, 1, 1, 0, 1); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** Vertical prism between two outlines (same point count, clockwise from above = outward faces). */
  loft(lo, hi, y0, y1, kind = 0, cap = true) {
    const m = lo.length; for (let j = 0; j < m; j++) { const k = (j + 1) % m; this.quad([lo[j][0], y0, lo[j][1]], [lo[k][0], y0, lo[k][1]], [hi[k][0], y1, hi[k][1]], [hi[j][0], y1, hi[j][1]], kind); }
    if (cap) { const o = this.p.length / 3; hi.forEach(q => { this.p.push(q[0], y1, q[1]); this.n.push(0, 1, 0); this.z.push(1, 1); this.k.push(2); this.u.push(0, 0); }); for (let j = 1; j < m - 1; j++) this.i.push(o, o + j, o + j + 1); }
  }
  rect(w, d, x = 0, z = 0) { return [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]]; }
  ngon(m, rx, rz = rx, rot = 0, x = 0, z = 0) { return [...Array(m)].map((_, j) => { const t = -j / m * Math.PI * 2 + rot; return [x + Math.cos(t) * rx, z + Math.sin(t) * rz]; }); }
  box(w, h, d, x, y, z, kind = 2) { this.loft(this.rect(w, d, x, z), this.rect(w, d, x, z), y, y + h, kind); }
  ledge(pts, y, h = 0.6, grow = 1.06, kind = 2) { const c = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]), g = pts.map(q => [c[0] + (q[0] - c[0]) * grow, c[1] + (q[1] - c[1]) * grow]); this.loft(g, g, y, y + h, kind); }
  mast(x, y, z, h, w = 0.35) { this.loft(this.rect(w, w, x, z), this.rect(w * 0.3, w * 0.3, x, z), y, y + h, 2); this.box(w * 1.6, 0.35, w * 1.6, x, y + h * 0.55, z, 2); this.box(0.24, 0.24, 0.24, x, y + h, z, 1); }
  /** Plant rooms, ducts, tanks and railings. */
  roof(w, d, y, x = 0, z = 0, count = 9) {
    for (let j = 0; j < count; j++) { const a = 0.7 + this.r() * w * 0.2, b = 0.7 + this.r() * d * 0.2, h = 0.5 + this.r() * 1.7, X = x + (this.r() - 0.5) * (w - a - 1.2), Z = z + (this.r() - 0.5) * (d - b - 1.2); this.box(a, h, b, X, y, Z); if (this.r() < 0.5) { const q = this.ngon(10, a * 0.3, a * 0.3, 0, X, Z); this.loft(q, q, y + h, y + h + 0.3); } }
    for (let j = 0; j < 3; j++) { const X = x + (this.r() - 0.5) * w * 0.7; this.box(0.22, 0.22, d * 0.7, X, y + 0.25, z); }
    for (const e of [-1, 1]) { this.box(w, 0.9, 0.18, x, y, z + e * d / 2); this.box(0.18, 0.9, d, x + e * w / 2, y, z); }
  }
  /** Machinery and balconies bolted to the four sides of a rectangular body. */
  greeble(w, d, y0, y1, count) { for (let j = 0; j < count; j++) { const h = 0.8 + this.r() * 3.4, l = 0.6 + this.r() * 2, t = 0.25 + this.r() * 0.8, y = y0 + this.r() * (y1 - y0 - h), e = this.r() < 0.5 ? -1 : 1; if (this.r() < 0.5) this.box(l, h, t, (this.r() - 0.5) * (w - l), y, e * (d + t) / 2); else this.box(t, h, l, e * (w + t) / 2, y, (this.r() - 0.5) * (d - l)); } }
  ribs(w, d, y0, y1, step, t = 0.35) { const nx = Math.round(w / step), nz = Math.round(d / step); for (const e of [-1, 1]) { for (let j = 0; j <= nx; j++) this.box(t * 0.7, y1 - y0, t, -w / 2 + w * j / nx, y0, e * (d + t) / 2); for (let j = 0; j <= nz; j++) this.box(t, y1 - y0, t * 0.7, e * (w + t) / 2, y0, -d / 2 + d * j / nz); } }
  line(pts, y, h = 0.14) { this.ledge(pts, y, h, 1.075, 1); }
  screen(w, h, x, y, z, ry) { const c = Math.cos(ry), s = Math.sin(ry), q = (a, b, o) => [x + a * c + o * s, y + b, z - a * s + o * c]; this.quad(q(-w / 2, 0, 0.36), q(w / 2, 0, 0.36), q(w / 2, h, 0.36), q(-w / 2, h, 0.36), 4); for (const [a, b, l, t] of [[0, -0.2, w + 0.5, 0.2], [0, h, w + 0.5, 0.2]]) { this.quad(q(a - l / 2, b, 0.42), q(a + l / 2, b, 0.42), q(a + l / 2, b + t, 0.42), q(a - l / 2, b + t, 0.42), 2); } for (const e of [-1, 1]) this.quad(q(e * w / 2 - 0.15, -0.2, 0.42), q(e * w / 2 + 0.15, -0.2, 0.42), q(e * w / 2 + 0.15, h + 0.2, 0.42), q(e * w / 2 - 0.15, h + 0.2, 0.42), 2); }
  done() { const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('size', F(this.z, 2)); g.setAttribute('kind', F(this.k, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

/** y = 0 is road level; every body continues down into the haze. The +x side faces the road. */
function towerGeo(kind) {
  const B = new TowerBuilder(kind + 1), H = Math.PI / 2;
  if (kind === 0) { // art-deco setbacks
    let w = 11, y = -60; for (const [h, k] of [[70, 0.8], [13, 0.78], [10, 0.74], [7, 0.6]]) { const q = B.rect(w, w); B.loft(q, q, y, y + h); B.ribs(w, w, y, y + h, w / 4, 0.42); B.ledge(q, y + h, 0.7, 1.09); y += h; if (h > 8) B.line(q, y - 0.5); w *= k; }
    B.loft(B.rect(w, w), B.rect(w * 0.3, w * 0.3), y + 0.7, y + 6, 2); B.mast(0, y + 5.5, 0, 15, 0.5); B.greeble(11, 11, -14, 8, 26); B.screen(5.4, 9, 5.5, -7, 0, H);
  }
  if (kind === 1) { // two interlocking slabs with a glowing slot
    const a = B.rect(6, 13, -3.4), b = B.rect(5.4, 10, 3.2, 0.6); B.loft(a, a, -60, 31); B.loft(b, b, -60, 19); B.box(1.2, 88, 8.6, 0.1, -60, 0, 2); B.box(0.2, 70, 0.3, 0.45, -42, 5.7, 1); B.box(0.2, 70, 0.3, 0.45, -42, -4.5, 1);
    B.ledge(a, 31, 0.7); B.ledge(b, 19, 0.7); B.roof(5, 12, 31.7, -3.4, 0, 9); B.roof(4.6, 9, 19.7, 3.2, 0.6, 8); B.mast(-3.4, 32, 3, 13); B.mast(-4.6, 32, -2, 8); for (let y = -8; y < 18; y += 6.4) B.box(1.5, 0.35, 8.8, 6.5, y, 0.6); B.screen(6, 5, 5.9, 9, 0.6, H);
  }
  if (kind === 2) { // twisting glass tower
    const n = 22, y0 = -60, st = 5; for (let j = 0; j < n; j++) { const f = t => { const e = Math.max(0, (t - 8) / 14), c = 6.2 * (1 - e * 0.34), a = t * 0.075; return B.ngon(6, c, c * 0.86, a); }; B.loft(f(j), f(j + 1), y0 + j * st, y0 + (j + 1) * st - 0.35, 0, false); B.ledge(f(j + 1), y0 + (j + 1) * st - 0.35, 0.35, 1.035, j % 4 === 3 ? 1 : 2); }
    const y = y0 + n * st; B.loft(B.ngon(6, 3.6, 3.1, n * 0.075), B.ngon(6, 1, 0.8, n * 0.075), y, y + 5, 2); B.mast(0, y + 4, 0, 18, 0.5);
  }
  if (kind === 3) { // low block seen from above
    const q = B.rect(13, 12); B.loft(q, q, -60, -1); B.ribs(13, 12, -60, -1.2, 2.2, 0.35); B.ledge(q, -1, 0.5, 1.05); B.line(q, -0.75); B.greeble(13, 12, -22, -2, 30); B.roof(12, 11, -0.5, 0, 0, 22); const h = B.ngon(28, 2.3, 2.3, 0, 3, 2.6); B.loft(h, h, -0.5, 0.45, 2); const h2 = B.ngon(28, 1.5, 1.5, 0, 3, 2.6), h3 = B.ngon(28, 1.36, 1.36, 0, 3, 2.6); B.loft(h2, h2, 0.45, 0.5, 1); B.loft(h3, h3, 0.5, 0.52, 2); B.mast(-4.6, -0.5, -3.6, 7, 0.22); B.mast(-5.2, -0.5, -2.4, 4.6, 0.18); B.mast(4.8, -0.5, -4.6, 5.4, 0.2);
  }
  if (kind === 4) { // supertall with buttresses and crown
    const f = (t, w, d) => B.rect(w * (1 - t * 0.3), d * (1 - t * 0.3)); let y = -60; for (let j = 0; j < 5; j++) { const h = 22, a = f(j / 5, 10, 12), b = f((j + 0.8) / 5, 10, 12); B.loft(a, b, y, y + h - 1); B.ledge(b, y + h - 1, 1, 1.08); if (j > 1) B.line(b, y + h - 1.4); y += h; }
    for (const e of [-1, 1]) for (const g of [-1, 1]) B.loft(B.rect(1.5, 1.5, e * 5.6, g * 6.4), B.rect(0.8, 0.8, e * 3.8, g * 4.6), -60, y + 6, 2); const c = B.rect(5, 6.2); B.loft(c, B.rect(3, 4), y, y + 7); B.line(c, y + 0.2); B.mast(0, y + 7, 0, 24, 0.7); B.greeble(9, 10.6, -10, 26, 24);
  }
  if (kind === 5) { // round tower with ring decks
    let y = -60; const c = B.ngon(28, 5.4), d = B.ngon(28, 4.2); B.loft(c, c, y, 24); for (let k = -4; k < 24; k += 7) { B.ledge(c, k, 0.5, 1.16); B.ledge(c, k + 0.5, 0.12, 1.165, 1); } B.ledge(c, 24, 0.8, 1.1); B.loft(d, d, 24.8, 34); B.ledge(d, 34, 0.7, 1.3); B.line(d, 33.2); const g = B.ngon(28, 5); B.loft(B.ngon(28, 5.4), g, 34.7, 37.5, 0); B.loft(g, B.ngon(28, 1.2), 37.5, 40.5, 2); B.mast(0, 40.5, 0, 16, 0.6); for (const e of [0, 2.1, 4.2]) { const x = Math.cos(e) * 5.7, z = Math.sin(e) * 5.7; B.box(1.1, 84, 1.1, x, -60, z); }
  }
  if (kind === 6) { // stacked shifting volumes
    let y = -60; for (const [h, w, d, x, z] of [[58, 10, 10, 0, 0], [11, 12.5, 8, 1, 0.8], [9, 8.5, 11.5, -0.6, -0.6], [12, 9.8, 7.6, 0.7, 0.6], [7, 6.4, 8.8, -0.8, 0]]) { const q = B.rect(w, d, x, z); B.loft(q, q, y, y + h); B.ledge(q, y + h, 0.5, 1.04); B.roof(w * 0.96, d * 0.96, y + h + 0.5, x, z, 4); if (h < 20) B.line(q, y + 0.1); y += h + 0.5; } B.mast(1, y, 1, 11); B.mast(-2, y, -2, 7); B.greeble(10, 10, -16, -3, 18); B.screen(6.4, 7, 7.2, 1.5, 0.8, H);
  }
  if (kind === 7) { // enclosed sky bridge along z
    B.box(3, 0.5, 26, 0, -0.5, 0); const q = B.rect(2.6, 26); B.loft(q, q, 0, 3.4); B.ledge(q, 3.4, 0.4, 1.02); for (let k = -12; k <= 12; k += 3) { B.box(3.1, 4.2, 0.3, 0, -0.4, k); } B.box(0.16, 0.16, 26, 1.56, -0.35, 0, 1); B.box(0.16, 0.16, 26, -1.56, -0.35, 0, 1);
  }
  return B.done();
}

const holoMaterial = (time, a, b, h) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  uniforms: { time, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, H: { value: h } },
  vertexShader: `varying vec3 N,W; varying float Y; uniform float time,H; void main(){ Y=position.y/H; vec3 p=position; float g=step(.965,sin(time*1.3+floor(Y*14.)*2.4)*.5+.5); p.x+=g*H*.05*sin(time*60.+Y*40.);
    vec4 w=modelMatrix*vec4(p,1.); W=w.xyz; N=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 a,b; uniform float time; varying vec3 N,W; varying float Y; void main(){ vec3 V=normalize(cameraPosition-W); vec3 n=normalize(N); float f=pow(1.-abs(dot(n,V)),1.6);
    float l=max(dot(n,normalize(vec3(.6,.5,-.7))),0.); float s=.62+.38*sin(W.y*44.-time*6.); float band=smoothstep(.93,1.,sin(W.y*.9-time*1.4));
    vec3 c=mix(a,b,smoothstep(.1,.9,Y))*(f*1.0+l*.6+.06)*s+band*.2*b; gl_FragColor=vec4(c*smoothstep(0.,.08,Y),1.); }`,
});

function makeSky(time) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 64, 40), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { time, onlyAi: { value: 0 }, hzR: { value: new THREE.Color(FOG.real.color) }, hzA: { value: new THREE.Color(FOG.ai.color) } },
    vertexShader: 'varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float time,onlyAi; uniform vec3 hzR,hzA; varying vec3 d; ${AI_GLSL}
      vec3 real(vec3 v){ float y=max(v.y,0.),az=atan(v.x,v.z); vec3 c=mix(hzR,vec3(.44,.64,.83),smoothstep(0.,.2,y)); c=mix(c,vec3(.13,.32,.64),smoothstep(.12,.75,y));
        vec2 p=v.xz/(y+.12)*.8; float n=fbm(p*vec2(1.,2.2)+time*.004),n2=fbm(p*3.1+5.); float k=smoothstep(.5,.82,n*.8+n2*.25)*smoothstep(.02,.2,y); return mix(c,vec3(1.,.97,.92),k*.62); }
      vec3 ai(vec3 v){ float y=max(v.y,0.),az=atan(v.x,v.z); vec3 c=mix(hzA*1.05,vec3(.24,.07,.55),smoothstep(0.,.3,y)); c=mix(c,vec3(.045,.018,.17),smoothstep(.22,.8,y));
        vec2 p=v.xz/(y+.16); float n=fbm(p*1.1+vec2(time*.01,0.)),n2=fbm(p*2.6-time*.012); float k=smoothstep(.38,.8,n); c=mix(c,vec3(.62,.2,.92)*(.45+.8*n2),k*.62*smoothstep(.0,.16,y)*(1.-smoothstep(.6,1.,y)*.6)); c+=pow(max(n2-.52,0.)*2.4,2.)*vec3(.9,.25,.9)*.7;
        float t=pow(h1(floor(time*1.1)),26.)*exp(-fract(time*1.1)*7.); c+=t*k*vec3(.8,.7,1.2)*2.;
        for(int i=0;i<2;i++){ float q=i==0?34.:21.,id=floor(az*q+float(i)*.4),h=.03+.2*pow(h1(id+float(i)*50.),1.7)*(i==0?.7:1.1),e=fract(az*q+float(i)*.4); h+=step(abs(e-.5),.05)*.05*step(.6,h1(id+3.)); float s=step(y,h)*step(.06,e);
          vec3 b=mix(hzA,vec3(.2,.07,.45),(i==0?.32:.55)*smoothstep(0.,.12,y)); float w=step(.88,h2(floor(vec2(az*q*7.,y*210.))+id)); c=mix(c,b+w*vec3(.5,.35,.75)*.22,s); }
        return c; }
      void main(){ vec3 v=normalize(d); float x=v.x+sin(v.y*70.+time*2.)*.0012; vec3 c=mix(ai(v),real(v),smoothstep(-.0015,.0015,x)*(1.-onlyAi)); c+=(1.-onlyAi)*vec3(.75,.9,1.)*(exp(-abs(x)*420.)*.4+exp(-abs(x)*46.)*.05); gl_FragColor=vec4(c,1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -100; return m;
}

/** @returns {{populate(tile, baseZ): void, update(dt): void}} */
export function installWorld(ctx) {
  const { scene, camera, renderer, finalComposer, bloomPass, lights, player, C, S, L_AI, L_REAL, L_AVATAR, L_BLOOM, makeLoader, pathXZ, yawAt, horizonBB, crowd, coinMat } = ctx;
  document.documentElement.dataset.world = '1';
  const time = { value: 0 }, mobile = ctx.isMobile;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.fog = null;
  for (const t of [finalComposer.renderTarget1, finalComposer.renderTarget2]) { t.samples = mobile ? 0 : 4; t.dispose(); }
  const { M, get } = realMaterials(renderer.capabilities.getMaxAnisotropy());

  // ── light: one low sun raking across the facades, sky light from a photographed street
  for (const l of lights) l.visible = false;
  const sun = new THREE.DirectionalLight(0xffe2bd, 5.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(mobile ? 1024 : 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2;
  Object.assign(sun.shadow.camera, { left: -30, right: 46, top: 34, bottom: -34, near: 1, far: 160 });
  scene.add(sun, sun.target);
  new RGBELoader().load(DIR + 'env.hdr', t => { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose(); });
  const glow = new THREE.PointLight(0xff4fc0, 0, 7, 1.6); scene.add(glow);
  const sky = makeSky(time); sky.layers.enableAll(); scene.add(sky);

  coinMat.color.set(0xffb81c); coinMat.emissive.set(0x9a5200); coinMat.emissiveIntensity = 0.5; coinMat.metalness = 0.9; coinMat.roughness = 0.24;

  // ── ribbons following the curve, UV in metres
  const at = (lat, z, base) => { const p = pathXZ(lat, z); return [p.x, p.z - base]; };
  function ribbon(base, a, b, ya, yb, mat, layer, uvn) {
    const n = 26, v = [], u = [], ix = [];
    for (let i = 0; i <= n; i++) { const lz = i / n * C.TILE_LEN, z = base + lz, p = at(a, z, base), q = at(b, z, base); v.push(p[0], ya, p[1], q[0], yb, q[1]); uvn ? u.push(0, i / n, 1, i / n) : u.push(a + (ya - yb), lz, b, lz); }
    for (let i = 0; i < n; i++) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.layers.set(layer); m.receiveShadow = layer === L_REAL; m.userData.roadContent = true; return m;
  }
  const decals = [1, 2, 3].map(s => haze(new THREE.MeshStandardMaterial({ map: roadDecal(s), transparent: true, depthWrite: false, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }), 'real'));
  for (const m of [M.asphalt, M.sidewalk, M.curb]) m.side = THREE.DoubleSide;

  // ── glass road with a planar reflection of the neon city
  const refRT = new THREE.WebGLRenderTarget(mobile ? 256 : 640, mobile ? 144 : 360, { type: THREE.HalfFloatType });
  const refCam = new THREE.PerspectiveCamera(), refMat = new THREE.Matrix4();
  const glassRoad = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, uniforms: { time, tR: { value: refRT.texture }, rm: { value: refMat }, hz: { value: new THREE.Color(FOG.ai.color) }, pz: { value: 0 }, px: { value: 0 } },
    vertexShader: 'uniform mat4 rm; varying vec4 R; varying vec3 W; varying vec2 vU; void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);W=w.xyz;R=rm*w;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D tR; uniform vec3 hz; uniform float time,pz,px; varying vec4 R; varying vec3 W; varying vec2 vU; ${AI_GLSL}
      float ln(float x,float w){float d=abs(fract(x-.5)-.5),a=fwidth(x);return smoothstep(w+a,w,d);} float gl(float x,float k){float d=abs(fract(x-.5)-.5);return exp(-d*k);}
      void main(){ vec3 V=cameraPosition-W; float D=length(V); V/=D; vec2 q=vec2(vU.x,W.z/1.25); vec2 uv=R.xy/R.w; float rn=(ns(W.xz*7.)-.5); uv+=rn*.007; vec3 r=vec3(0.); for(int i=-2;i<=2;i++) r+=texture2D(tR,uv+vec2(0.,float(i)*.006)).rgb; r/=5.;
        float fr=.16+.84*pow(1.-max(V.y,0.),4.); vec3 c=vec3(.008,.05,.075)+r*fr*1.05; float g=max(ln(q.x,.022),ln(q.y,.022)); float h=gl(q.x,17.)+gl(q.y,17.); vec3 t=vec3(.0,.72,.68);
        float pulse=smoothstep(.0,1.,1.-abs(fract(W.z*.018-time*.35)*2.-1.)*6.); c+=t*(g*.95+h*.1)*(1.+pulse*.8); c+=vec3(1.,.2,.7)*exp(-length(vec2(W.x-px,(W.z-pz)*.75))*2.2)*.55;
        c+=t*.18*smoothstep(.55,1.,h2(floor(q)+floor(time*.7)))*step(.93,h2(floor(q)*1.3));
        float d=max(D-18.,0.)*${FOG.ai.den}; c=mix(c,hz,1.-exp(-d*d)); gl_FragColor=vec4(c,mix(.94,1.,g)); }`,
  });
  const neonMat = (c, k = 1.15) => { const m = haze(new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }), 'ai'); return m; };
  const N = { cyan: neonMat(0x00d8d4), pink: neonMat(0xff1f9c), violet: neonMat(0x8a55ff, 1.5), white: neonMat(0xcfefff, 1.2) };
  const dark = haze(new THREE.MeshStandardMaterial({ color: 0x0c0a1c, roughness: 0.35, metalness: 0.6 }), 'ai');

  // ── instanced towers; layout repeats every 160 m so tiles stay deterministic
  const TG = [0, 1, 2, 3, 4, 5, 6, 7].map(towerGeo), tMat = towerMaterial(time);
  const towers = [
    // near roofs, seen from above
    [3, -14.5, 6, 1, -5, 0.06], [3, -15, 27, 0.9, -8, -0.08], [3, -14, 47, 0.85, -4.5, 0.1], [3, -15, 70, 1, -7, 0], [3, -14.5, 92, 0.95, -5, 0.08], [3, -14.5, 114, 0.9, -3.4, -0.06], [3, -14.5, 137, 1, -6, 0.1], [3, -15, 154, 0.9, -7.5, 0],
    // main street wall
    [6, -25, 14, 0.95, -4, 0.1], [2, -29, 33, 0.95, -6, 0], [1, -26, 53, 1, -5, -0.08], [5, -27, 73, 0.95, -4, 0], [0, -26, 90, 1, -6, 0.08], [6, -28, 107, 1.05, -8, -0.1], [1, -25, 125, 0.95, -3, 0.1], [5, -30, 143, 1.05, -4, 0],
    // tall second row
    [4, -44, 22, 1, -8, 0], [0, -46, 45, 1.35, -4, 0.1], [2, -45, 66, 1.3, -2, 0], [6, -47, 84, 1.45, -4, 0.15], [4, -44, 101, 1.05, -4, 0.1], [1, -48, 119, 1.5, 0, 0], [0, -45, 136, 1.3, -5, 0.1], [5, -47, 156, 1.5, -4, 0],
    // distant giants
    [4, -74, 10, 1.6, 0, 0.2], [2, -72, 48, 1.9, 0, 0], [0, -78, 80, 2.1, 0, 0.1], [4, -73, 116, 1.75, 0, 0], [5, -76, 146, 2.1, 0, 0],
    // bridges between them
    [7, -30, 24, 0.75, 7, 0.1], [7, -29, 64, 0.8, 12, 0], [7, -31, 98, 0.9, 4, -0.05], [7, -29, 134, 0.8, 9, 0.1],
  ];
  const HOLO = [['bust', -16.5, 40, 7.5, -7, 0x22e6ff, 0xff4fd0], ['horse', -13.5, 70, 8, -6.2, 0xff4fa8, 0x9a6bff], ['bust', -13.5, 114, 9, -2.6, 0xff5cc8, 0x38e0ff]];
  const cone = new THREE.ConeGeometry(1, 1, 40, 1, true); cone.translate(0, -0.5, 0); cone.rotateX(Math.PI);
  const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time }, vertexShader: 'varying float y;varying vec3 p;void main(){y=position.y;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float time;varying float y;varying vec3 p;void main(){float a=(1.-y)*(1.-y)*.42*(.75+.25*sin(atan(p.x,p.z)*22.+time));gl_FragColor=vec4(vec3(.25,.75,1.)*a,1.);}' });
  const SIG = [['SYNTH', '#ff4fd0'], ['PROMPT', '#35f0ff'], ['DREAM.AI', '#b48bff'], ['FAKE?', '#ffd34f'], ['NEURAL', '#35f0ff']];
  const signMats = SIG.map(([t, c]) => haze(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: 0xffffff, map: canvasTex(160, 640, (g, w, h) => {
    g.fillStyle = '#0a0618'; g.fillRect(0, 0, w, h); g.strokeStyle = c; g.shadowColor = c; g.shadowBlur = 22; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; const k = (h - 80) / t.length; g.font = `700 ${Math.min(92, k * 0.95)}px Oswald,Arial`; [...t].forEach((ch, i) => { for (let r = 0; r < 2; r++) g.fillText(ch, w / 2, 44 + k * (i + 0.5)); });
  }, { flip: true }) }), 'ai'));

  // ── drifting mist between the rows of towers, fading out near the camera and at its own edges
  const mistMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time, a: { value: new THREE.Color(0x8a3fd6) }, b: { value: new THREE.Color(0x3d5fe0) } },
    vertexShader: 'varying vec2 u;varying vec3 W;varying float D;void main(){u=uv;vec4 w=modelMatrix*vec4(position,1.);W=w.xyz;vec4 v=viewMatrix*w;D=length(v.xyz);gl_Position=projectionMatrix*v;}',
    fragmentShader: `uniform float time;uniform vec3 a,b;varying vec2 u;varying vec3 W;varying float D;${AI_GLSL}
      void main(){vec2 e=smoothstep(0.,.32,u)*smoothstep(0.,.32,1.-u);float n=fbm(vec2(W.z*.045+time*.05,W.y*.11-time*.02)+W.x*.3);float k=smoothstep(.3,.8,n)*e.x*pow(e.y,1.4)*smoothstep(22.,55.,D);gl_FragColor=vec4(mix(b,a,clamp(u.y*1.3,0.,1.))*(.5+.45*n),k*.34);}` });
  const mistGeo = new THREE.PlaneGeometry(1, 1);

  // ── floating wire cubes
  const cubeGeo = (() => { const p = [], t = 0.055; for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) { let g = new THREE.BoxGeometry(1 + t, t, t); g.translate(0, a, b); p.push(g); g = new THREE.BoxGeometry(t, 1 + t, t); g.translate(a, 0, b); p.push(g); g = new THREE.BoxGeometry(t, t, 1 + t); g.translate(a, b, 0); p.push(g); } return mergeGeometries(p); })();
  const coreGeo = new THREE.BoxGeometry(0.93, 0.93, 0.93), coreMat = haze(new THREE.MeshStandardMaterial({ color: 0x1a1140, roughness: 0.12, metalness: 0.9, transparent: true, opacity: 0.8 }), 'ai');
  const frameGeo = (() => { const p = [], W2 = 3.4, H = 2.7, t = 0.065; for (const x of [0, 0.7]) { for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(t, H, t); g.translate(-x, H / 2, s * W2 / 2); p.push(g); } for (const y of [0, H]) { const g = new THREE.BoxGeometry(t, t, W2 + t); g.translate(-x, y, 0); p.push(g); } } for (const s of [-1, 1]) for (const y of [0, H]) { const g = new THREE.BoxGeometry(0.7, t * 0.7, t * 0.7); g.translate(-0.35, y, s * W2 / 2); p.push(g); } return mergeGeometries(p); })();

  // ── flying traffic
  const fly = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.1, 1.5), new THREE.MeshBasicMaterial(), 60); fly.layers.set(L_AI); fly.layers.enable(L_BLOOM); fly.frustumCulled = false;
  const flyD = [...Array(60)].map((_, i) => ({ x: -10 - hash(i) * 34, y: [-7, -3, 4, 9, 15][i % 5] + hash(i + 70), v: (i % 2 ? -1 : 1) * (9 + hash(i + 30) * 12), o: hash(i + 9) * 200 }));
  flyD.forEach((f, i) => fly.setColorAt(i, new THREE.Color(f.v > 0 ? 0xff3a7a : 0xbfefff).multiplyScalar(2.6))); scene.add(fly);

  // ── seam shards: the street breaking up into the grid
  const shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), haze(new THREE.MeshStandardMaterial({ color: 0x57534f, roughness: 0.9, emissive: 0x0b6f72, emissiveIntensity: 0.55 }), 'real'), 150);
  shards.layers.set(L_REAL); shards.castShadow = true; shards.frustumCulled = false; scene.add(shards);

  const spin = [];
  let kit = null; const tiles = new Map();
  const dir = new THREE.Vector3(-19, 27, -22);

  const place = (G, name, lat, z, base, y = 0, ry = 0, s = 1, pi = 0) => {
    const src = kit[name]; if (!src) return null; const g = new THREE.Group();
    for (const o of src.children) { const mn = o.userData.mat, m = get(mn, name, pi); if (!m) { console.warn('no material', name, mn); continue; } const c = new THREE.Mesh(o.geometry, m); c.castShadow = !/glass|interior|sign\d|decal/.test(mn); c.receiveShadow = true; c.layers.set(L_REAL); g.add(c); }
    const p = at(lat, z, base); g.position.set(p[0], y, p[1]); g.rotation.y = yawAt(z) + ry; g.scale.setScalar(s); G.add(g); return g;
  };
  /** Items of a pattern with the given period whose z falls in this tile. */
  const each = (base, period, list, fn) => { for (let k = Math.floor((base - period) / period); k * period < base + C.TILE_LEN; k++) list.forEach((it, i) => { const z = k * period + it[0]; if (z >= base && z < base + C.TILE_LEN) fn(it, z, k, i); }); };
  // [centre z, model]: 9 + 12 + 6 + 9 + 6 + 9 m of frontage, plus a 3 m alley
  const BLD = [[4.5, 'bldB'], [12, 'bldC'], [19.5, 'bldA'], [30, 'bldD'], [39, 'bldE'], [46.5, 'bldF']], BP = 54, WALK = 0.14, FRONT = 8.7;

  function wires(G, z0, base, len) {
    const P = (l, y, z) => { const p = pathXZ(l, z); return new THREE.Vector3(p.x, y, p.z - base); };
    const parts = []; for (const [dl, y, sag] of [[-0.75, 7.75, 0.7], [-0.32, 7.75, 0.62], [0.3, 7.75, 0.75], [-0.25, 6.4, 0.55], [0.25, 6.4, 0.66]]) { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = P(6.05 + dl, y, z0), b = P(6.05 + dl, y, z0 + len); pts.push(a.lerp(b, t).setY(y - sag * 4 * t * (1 - t))); } parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.017, 4)); }
    { const a = P(6.05, 6.7, z0), b = P(FRONT, 8.2, z0 + 7), pts = [0, 0.25, 0.5, 0.75, 1].map(t => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 1.4 * t * (1 - t))); parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.014, 4)); }
    const m = new THREE.Mesh(mergeGeometries(parts), M.wire); m.castShadow = true; m.layers.set(L_REAL); m.userData.own = true; G.add(m);
  }

  function dressReal(G, base) {
    each(base, BP, BLD, ([, n], z) => place(G, n, FRONT, z, base, WALK, -Math.PI / 2));
    each(base, 54, [[3.4, 'carHatch', 0], [14.5, 'carSedan', 1], [20.4, 'carHatch', 3], [31.5, 'coveredCar', 0], [37.6, 'carSedan', 2], [48, 'carHatch', 4]], ([, n, c], z, k) => place(G, n, 4.42 + (hash(z) - 0.5) * 0.12, z, base, 0, (hash(z + 5) - 0.5) * 0.05, 1, c + (k & 1)));
    each(base, 27, [[9]], (_, z) => { place(G, 'pole', 6.05, z, base, WALK - 0.1, 0, 1.38); wires(G, z, base, 27); });
    each(base, 27, [[22.5]], (_, z) => place(G, 'lamp', 5.85, z, base, WALK, -Math.PI / 2));
    each(base, 108, [[25.5]], (_, z) => place(G, 'traffic', 5.8, z, base, WALK, -Math.PI / 2));
    each(base, 54, [[6.2, 'hydrant', 5.95, 1.15], [11, 'trash', 6.1, 1], [11.7, 'bag', 6.15, 1.1], [16.6, 'planter', 8.2, 1.2], [22.3, 'planter', 8.2, 1.2], [28.5, 'trash', 6.05, 1], [34, 'ubox', 6.1, 1], [42.5, 'hydrant', 5.95, 1.15], [51.9, 'trash', 8.9, 1], [52.6, 'bag', 8.8, 1.2], [52.2, 'bag', 9.6, 1]], ([, n, l, s], z) => place(G, n, l, z, base, WALK, n === 'planter' ? -Math.PI / 2 : hash(z) * 6, s));
    each(base, 40, [[13]], (_, z) => { const m = place(G, 'manhole', 1.5, z, base, 0.0, 0, 1); if (m) m.position.y = -0.03; });
  }

  function dressAi(G, base) {
    const byKind = TG.map(() => []);
    each(base, 160, towers.map(t => [t[2], ...t]), ([, k, lat, , s, y, ry], z) => { const p = at(lat, z, base); byKind[k].push(new THREE.Matrix4().compose(new THREE.Vector3(p[0], y, p[1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s))); });
    byKind.forEach((l, k) => { if (!l.length) return; const m = new THREE.InstancedMesh(TG[k], tMat, l.length); l.forEach((x, i) => m.setMatrixAt(i, x)); m.layers.set(L_AI); m.frustumCulled = false; m.userData.inst = true; G.add(m); });
    each(base, 20, [[4, -20.5, -7, 46, 20], [10, -37, -2, 60, 30], [16, -60, 6, 80, 46]], ([, lat, y, w, h], z) => { const p = at(lat, z, base), m = new THREE.Mesh(mistGeo, mistMat); m.position.set(p[0], y, p[1]); m.rotation.y = H90; m.scale.set(w, h, 1); m.layers.set(L_AI); m.renderOrder = 2; G.add(m); });
    each(base, 160, HOLO.map(h => [h[2], ...h]), ([, n, lat, , s, y, a, b], z) => {
      const src = kit?.[n]?.children[0]; if (!src) return; src.geometry.computeBoundingBox(); const h = src.geometry.boundingBox.max.y, m = new THREE.Mesh(src.geometry, holoMaterial(time, a, b, h)); const p = at(lat, z, base), k = s / h; m.scale.setScalar(k); m.position.set(p[0], y + 3.2, p[1]); m.rotation.y = Math.PI - 0.55; m.layers.set(L_AI); m.layers.enable(L_BLOOM); m.userData.spin = 0; G.add(m);
      const c = new THREE.Mesh(cone, coneMat); c.position.set(p[0], y, p[1]); c.scale.set(3.4, 8, 3.4); c.layers.set(L_AI); G.add(c); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.09, 8, 40), N.cyan); ring.rotation.x = Math.PI / 2; ring.position.set(p[0], y + 0.3, p[1]); ring.layers.set(L_AI); ring.layers.enable(L_BLOOM); ring.userData.own = true; G.add(ring); });
    each(base, 160, [[15, -9.8, 3, 0], [41, -16, 6, 1], [63, -10.5, 4, 2], [84, -15.5, 7, 3], [101, -10.5, 3.5, 4], [131, -16, 6, 0], [149, -10, 4, 1]], ([, lat, y, i], z) => { const p = at(lat, z, base), m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 6.8), signMats[i]); m.position.set(p[0], y, p[1]); m.rotation.y = Math.PI + 0.35; m.layers.set(L_AI); m.layers.enable(L_BLOOM); m.userData.own = true; G.add(m); });
    each(base, 10, [[5]], (_, z, k) => { const p = at(-3.7, z, base), m = new THREE.Mesh(frameGeo, k % 3 === 2 ? N.pink : N.cyan); m.position.set(p[0], 0.02, p[1]); m.rotation.y = yawAt(z); m.layers.set(L_AI); m.layers.enable(L_BLOOM); G.add(m); });
    each(base, 20, [[3, -6.2, 3.4, 0.8], [9, -8.4, 5.6, 1.1], [14, -5.6, 1.9, 0.65], [18, -9.5, 2.2, 1.3]], ([, lat, y, s], z, k, i) => { const g = new THREE.Group(), p = at(lat - hash(z) * 2, z, base); const e = new THREE.Mesh(cubeGeo, [N.cyan, N.pink, N.violet, N.cyan][i]), c = new THREE.Mesh(coreGeo, coreMat); e.layers.set(L_AI); e.layers.enable(L_BLOOM); c.layers.set(L_AI); g.add(e, c); g.position.set(p[0], y + hash(z + 2) * 2, p[1]); g.scale.setScalar(s); g.userData.s = hash(z) * 6; G.add(g); spin.push(g); });
  }

  function populate(tile, base) {
    const old = tile.userData.worldGroup;
    if (old) { tile.remove(old); old.traverse(o => { if (o.userData.own || o.userData.roadContent) o.geometry.dispose(); if (o.userData.inst) o.dispose(); const i = spin.indexOf(o); if (i >= 0) spin.splice(i, 1); }); }
    const G = new THREE.Group(); tile.userData.worldGroup = G; tile.add(G); tiles.set(tile, base);
    G.add(ribbon(base, 0, 5.4, 0, 0, M.asphalt, L_REAL), ribbon(base, 5.4, 5.42, -0.01, WALK, M.curb, L_REAL), ribbon(base, 5.42, 5.6, WALK, WALK, M.curb, L_REAL), ribbon(base, 5.6, 16, WALK, WALK, M.sidewalk, L_REAL));
    const d = ribbon(base, 0, 5.4, 0.004, 0.004, decals[Math.abs(Math.round(base / 20)) % 3], L_REAL, true); d.renderOrder = 1; G.add(d);
    const r = ribbon(base, -3, 0, 0, 0, glassRoad, L_AI); G.add(r);
    for (const [a, b, y, m] of [[-3.1, -2.98, 0.03, N.cyan], [-0.03, 0.03, 0.012, N.white]]) { const s = ribbon(base, a, b, y, y, m, L_AI); s.material.side = THREE.DoubleSide; s.layers.enable(L_BLOOM); G.add(s); }
    G.add(ribbon(base, -3.12, -3.1, -0.5, 0.05, dark, L_AI)); dark.side = THREE.DoubleSide;
    if (kit) dressReal(G, base);
    dressAi(G, base);
  }

  makeLoader().load(DIR + 'street.glb', gltf => {
    kit = {}; gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if (!o.isMesh) return; const [g, m] = o.name.split('__'); o.userData.mat = m; o.geometry.applyMatrix4(o.matrixWorld); (kit[g] ??= { children: [] }).children.push(o); });
    for (const [t, b] of [...tiles]) populate(t, b);
    document.documentElement.dataset.worldReady = '1';
  });

  // Contact shadows. Only the REAL side and the player are sampled: holograms and glass should not darken anything.
  const aoCam = new THREE.PerspectiveCamera(); let ao = null;
  if (!mobile) {
    ao = new GTAOPass(scene, aoCam, 960, 540);
    ao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1.5, rings: 2, samples: 12 });
    finalComposer.insertPass(ao, 1);
  }

  const post = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, time }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tDiffuse;uniform float time;varying vec2 u;void main(){vec3 c=texture2D(tDiffuse,u).rgb;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.1);c=c*c*(3.-2.*c)*.35+c*.65;vec2 v=u-.5;c*=1.-.32*smoothstep(.12,.6,dot(v,v)*1.35);c+=(fract(sin(dot(u+fract(time),vec2(12.9,78.2)))*43758.5)-.5)*.018;gl_FragColor=vec4(c,1.);}` }));
  finalComposer.addPass(post);
  if (!mobile) finalComposer.addPass(new SMAAPass(960, 540));

  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0);
  const plane = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02)];
  function reflect() {
    camera.updateMatrixWorld(); refCam.copy(camera, false); refCam.layers.set(L_AI);
    a.setFromMatrixPosition(camera.matrixWorld); b.set(0, 0, -1).applyQuaternion(camera.quaternion).add(a); a.y *= -1; b.y *= -1;
    refCam.position.copy(a); refCam.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(n); refCam.lookAt(b); refCam.updateMatrixWorld(); refCam.projectionMatrix.copy(camera.projectionMatrix);
    refMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(refCam.projectionMatrix).multiply(refCam.matrixWorldInverse);
    const cp = renderer.clippingPlanes, sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; glassRoad.visible = false; sky.material.uniforms.onlyAi.value = 1; // the glass only mirrors its own world
    renderer.setRenderTarget(refRT); renderer.clear(); renderer.render(scene, refCam); renderer.setRenderTarget(null);
    renderer.clippingPlanes = cp; renderer.shadowMap.autoUpdate = sh; glassRoad.visible = true; sky.material.uniforms.onlyAi.value = 0;
  }

  // ── lower the quality one step at a time when this device can't keep up (`?quality=high` pins full quality)
  const STEPS = [
    () => { if (ao) ao.enabled = false; },
    () => ctx.setPixelRatio(Math.min(renderer.getPixelRatio(), 1)),
    () => { sun.shadow.mapSize.setScalar(1024); sun.shadow.map?.dispose(); sun.shadow.map = null; reflectEvery = 2; },
    () => ctx.setPixelRatio(0.7),
  ];
  let reflectEvery = 1, frame = 0, last = 0, step = new URLSearchParams(location.search).get('quality') === 'high' ? STEPS.length : 0; const times = [];
  function watchSpeed() {
    const now = performance.now(), ms = now - last; last = now;
    if (S.mode !== 'PLAYING' || step >= STEPS.length) { times.length = 0; return; }
    if (ms > 1500) return; // tab was in the background
    times.push(ms); if (times.length < 50) return;
    const mid = times.sort((x, y) => x - y)[25]; times.length = 0;
    if (mid > 24) { STEPS[step++](); document.documentElement.dataset.qualityStep = step; }
  }

  function update(dt) {
    watchSpeed();
    time.value += dt; const t = time.value, pz = S.pZ;
    for (const o of ctx.legacy()) if (o) o.visible = false;
    for (const c of crowd) c.model.visible = false;
    if (horizonBB.group) for (const c of horizonBB.group.children) if (c.geometry?.type === 'CylinderGeometry') c.visible = false;
    renderer.toneMappingExposure = 1.0; bloomPass.strength = Math.min(bloomPass.strength, 1) * 0.5; bloomPass.radius = 0.62;
    sky.position.copy(camera.position);
    const c = pathXZ(4, pz + 24); sun.target.position.set(c.x, 0, c.z); sun.position.copy(sun.target.position).addScaledVector(dir, 2);
    player.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const onAi = S.curX < 0; glow.position.set(player.position.x, 0.35, player.position.z - 0.3); glow.intensity += ((onAi ? 9 : 0) - glow.intensity) * 0.15;
    glassRoad.uniforms.pz.value = player.position.z; glassRoad.uniforms.px.value = onAi ? player.position.x : -99;
    for (const g of spin) { g.rotation.set(t * 0.3 + g.userData.s, t * 0.42 + g.userData.s * 2, 0); }
    flyD.forEach((f, i) => { const z = pz - 20 + (((f.o + f.v * t - pz) % 200) + 200) % 200, p = pathXZ(f.x, z); fly.setMatrixAt(i, mm.makeTranslation(p.x, f.y, p.z)); }); fly.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < shards.count; i++) { const z = Math.floor((pz - 6 - i * 0.55) / 82.5 + 1) * 82.5 + i * 0.55, h = hash(i * 3.1), k = hash(i * 7.7), p = pathXZ(-0.05 - h * h * 0.55, z), s = 0.03 + (1 - h) * 0.1 * (0.4 + k); q.setFromEuler(e.set(k * 6 + t * 0.4 * k, h * 6 + t * 0.3, 0)); shards.setMatrixAt(i, mm.compose(a.set(p.x, 0.04 + h * 0.5 + Math.sin(t * 1.4 + i) * 0.04, p.z), q, b.set(s, s * (0.5 + k), s))); } shards.instanceMatrix.needsUpdate = true;
    aoCam.copy(camera, false); aoCam.layers.set(L_REAL); aoCam.layers.enable(L_AVATAR);
    if (frame++ % reflectEvery === 0) reflect();
  }
  return { populate, update };
}
