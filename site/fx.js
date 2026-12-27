// Motion layer: everything here is optional. Without WebGL, or with motion off, the page works as plain HTML.
{
const T3 = window.THREE;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => 1 - (1 - t) ** 3;
const inout = t => t * t * (3 - 2 * t);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ptr = { x:0, y:0, px:-1e4, py:-1e4 };
addEventListener('pointermove', e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; ptr.px = e.clientX; ptr.py = e.clientY; }, { passive:true });

/* ---------- shared loaders ---------- */
const bitmap = (url, raw, size) => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.blob(); }).then(b => createImageBitmap(b, { imageOrientation:'flipY', ...(size ? { resizeWidth:size, resizeQuality:'high' } : {}), ...(raw ? { colorSpaceConversion:'none', premultiplyAlpha:'none' } : {}) }));
function texture(bmp, nearest, flat) {
  const x = new T3.Texture(bmp); x.flipY = false; x.generateMipmaps = !nearest && !flat;
  x.minFilter = nearest ? T3.NearestFilter : flat ? T3.LinearFilter : T3.LinearMipmapLinearFilter; x.magFilter = nearest ? T3.NearestFilter : T3.LinearFilter;
  x.anisotropy = nearest ? 1 : 4; x.needsUpdate = true; return x;
}
// flat: no smaller copies are made for photos that are shown near their own size
const tex = (url, flat, size) => bitmap(url, false, size).then(b => texture(b, false, flat));
const map8 = (url, nearest) => bitmap(url, true).then(b => { const x = texture(b, true); x.format = T3.RedFormat; if (!nearest) { x.minFilter = x.magFilter = T3.LinearFilter; } return x; });
// country numbers come as plain data, not as a picture: iPhones shift colours slightly while decoding, and that turned the map into speckles
// The outlines are unpacked in a worker, so millions of points never hold up the page.
const unpack = async url => {
  const r = await fetch(url); if (!r.ok) throw new Error(url);
  const { w, h, d } = await r.json(), s = atob(d), out = new Uint8Array(w * h); let o = 0;
  let was = 0; // a single empty point inside land is a gap between two borders, not water
  for (let i = 0; i < s.length;) { let v = s.charCodeAt(i++); let n = 0, k = 0, b; do { b = s.charCodeAt(i++); n |= (b & 127) << k; k += 7; } while (b > 127); if (!v && n === 1 && was && i < s.length && s.charCodeAt(i)) v = was; if (v) out.fill(v, o, o + n); was = v; o += n; }
  return { w, h, out };
};
const ids = url => outline(url).catch(() => unpack(new URL(url, location.href).href));
const outline = url => new Promise((yes, no) => {
  const file = URL.createObjectURL(new Blob([`const unpack=${unpack};onmessage=e=>unpack(e.data).then(x=>postMessage(x,[x.out.buffer]),()=>postMessage(null))`])), work = new Worker(file);
  const end = f => { work.terminate(); URL.revokeObjectURL(file); f(); };
  work.onmessage = e => end(() => e.data ? yes(e.data) : no(new Error(url))); work.onerror = () => end(no);
  work.postMessage(new URL(url, location.href).href);
});
// A large outline goes to the graphics card in strips, one per frame.
async function strips(r, { w, h, out }) {
  const gl = r.getContext(), t = new T3.DataTexture(null, w, h, T3.RedIntegerFormat, T3.UnsignedByteType), own = gl.createTexture(), rows = 256;
  const bind = () => { r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D, own); };
  bind(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8UI, w, h);
  for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.NEAREST);
  for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE);
  for (let y = 0; y < h; y += rows) await new Promise(ok => queue.push(() => {
    const n = Math.min(rows, h - y); bind();
    for (const [k, x] of [['UNPACK_FLIP_Y_WEBGL', false], ['UNPACK_PREMULTIPLY_ALPHA_WEBGL', false], ['UNPACK_ALIGNMENT', 1]]) gl.pixelStorei(gl[k], x);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, gl.RED_INTEGER, gl.UNSIGNED_BYTE, out.subarray(y * w, (y + n) * w)); ok();
  }));
  Object.assign(r.properties.get(t), { __webglTexture:own, __webglInit:true }); return t;
}
function idTexture(data, w, h) { const t = new T3.DataTexture(data, w, h, T3.RedIntegerFormat, T3.UnsignedByteType); t.internalFormat = 'R8UI'; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
function makeRenderer(canvas, opts = {}) {
  const r = new T3.WebGLRenderer({ canvas, alpha:true, antialias:PHONE || (devicePixelRatio || 1) < 1.5, ...opts });
  guard(canvas); r.debug.checkShaderErrors = false; r.outputColorSpace = T3.LinearSRGBColorSpace; r.setClearColor(0, 0); return r;
}
// Frame budget. Every 0.6 s the median frame time decides: too slow means fewer pixels first, then fewer effects.
// If even the lightest setting cannot hold 30 frames a second, onWeak tells the page to use the still version.
const PHONE = matchMedia('(pointer: coarse)').matches, STEPS = PHONE ? [1, .85, .72, .6] : [1, .82, .66, .5];
let level = 0, quality = 1, onWeak = null, times = [], before = 0, from = 0, weak = 0, skip = 0;
try { level = clamp(+sessionStorage.getItem('tripiva-level-2') || 0, 0, 3); quality = STEPS[level]; } catch {}
const setLevel = n => { level = clamp(n, 0, 3); quality = STEPS[level]; skip = performance.now() + 250; times = []; try { sessionStorage.setItem('tripiva-level-2', level); } catch {} };
function watch(ms, now) {
  if (now < skip || ms > 1000) { times = []; return; }
  times.push(ms); let sum = 0; for (const x of times) sum += x;
  if (sum < 600 || times.length < 5) return;
  const mid = times.sort((a, b) => a - b)[times.length >> 1]; times = [];
  // Fewer pixels did not make it faster, so the screen itself runs at this pace (iPhones hold embedded pages
  // and battery saver at 30 a second). Go back to the sharp picture and stay there.
  if (before && mid > before * .9 && mid < 36) { setLevel(from); skip = Infinity; return; }
  before = 0;
  if (mid <= 20.6) { weak = 0; return; }
  if (level < 3) { before = mid; from = level; setLevel(level + (mid > 45 ? 3 : 2)); return; }
  if (mid > 36) { if (++weak >= 2) { weak = 0; onWeak?.(); } } else weak = 0;
}
// pixel ratio with a ceiling on the total number of pixels, so a large window costs no more than a small one
const ratio = (w, h, max) => Math.min(devicePixelRatio || 1, 2, Math.sqrt(max / Math.max(1, w * h)));
// photos are always drawn at the full size of the screen; a slow device saves on their depth and on the globe's ground instead
const photo = (p, w) => tex(src(p, w), w <= 720, p.img ? w : 0);
// textures go to the graphics card one per frame, never in a burst
const queue = [];
const upload = (r, t) => new Promise(ok => queue.push(() => { r.initTexture(t); t.image?.close?.(); ok(t); }));
// a lost graphics context (sleep, driver reset) cannot draw any more, so the page falls back to the still version
const guard = canvas => canvas.addEventListener('webglcontextlost', () => { if (canvas.gone) return; onWeak?.(true); });

/* ---------- depth photo: walks the depth map from near to far, so near things cover far things ---------- */
const DEPTH_FRAG = `
precision highp float; varying vec2 vUv;
uniform sampler2D uMap,uDep; uniform vec2 uMove; uniform float uAsp,uRev,uDolly,uShade,uAlpha,uSteps; uniform vec3 uTint;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 c=vUv-.5; float k=uAsp/.75; if(k<1.)c.x*=k; else c.y/=k;
  c*=.9; vec2 uv=c+.5,q=uv; float h=1.,d=0.,ph=1.,pd=0.; vec2 pq=uv;
  for(int i=0;i<=20;i++){ h=max(0.,1.-float(i)/uSteps); q=uv-uMove*(h-.4)-c*uDolly*h; d=textureLod(uDep,q,0.).r; if(d>=h)break; ph=h; pd=d; pq=q; }
  float a=clamp((ph-pd)/max(ph-pd+d-h,.0001),0.,1.); q=mix(pq,q,a); d=textureLod(uDep,q,0.).r;
  vec3 col=texture2D(uMap,q,-.5).rgb;
  if(uRev<.999){
  float n=noise(vUv*vec2(9.*uAsp,9.))*.16+noise(vUv*vec2(60.*uAsp,60.))*.05;
  float e=uRev*1.35-(d*.95+n); float on=smoothstep(0.,.03,e);
  float rim=smoothstep(.0,.02,e)*(1.-smoothstep(.02,.09,e));
  vec3 ghost=uTint*(.55+.75*d);
  col=mix(ghost,col,on)+rim*vec3(1.,.93,.85)*.22;
  }
  gl_FragColor=vec4(col*uShade,uAlpha);
}`;
const blank = () => { const t = new T3.DataTexture(new Uint8Array([40, 40, 40, 255]), 1, 1); t.needsUpdate = true; return t; };
function depthMaterial(color, vert) {
  return new T3.ShaderMaterial({ transparent:true, side:T3.DoubleSide, fragmentShader:DEPTH_FRAG,
    vertexShader: vert || `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    uniforms:{ uMap:{ value:blank() }, uDep:{ value:blank() }, uMove:{ value:new T3.Vector2() }, uAsp:{ value:.75 }, uRev:{ value:0 }, uDolly:{ value:0 }, uShade:{ value:1 }, uAlpha:{ value:1 }, uSteps:{ value:18 }, uTint:{ value:new T3.Color(color) } } });
}
// photos uploaded from the admin page have no depth picture, so they stay flat
const src = window.TRIPIVA.src;
const fill = (r, m, p, w = 480, flat = w <= 720) => Promise.all([tex(src(p, w), flat).then(t => upload(r, t)), p.img ? blank() : map8(`/photos/${p.slug}-depth.webp`).then(t => upload(r, t))]).then(([a, b]) => { m.uniforms.uMap.value = a; m.uniforms.uDep.value = b; });

/* ---------- one clock; scenes sleep while off screen ---------- */
const scenes = new Set(); let last = 0, raf = 0;
const inView = s => { const b = s.el.getBoundingClientRect(); return Math.min(b.bottom, innerHeight) - Math.max(b.top, 0); };
function tick(now) {
  raf = requestAnimationFrame(tick);
  if (last && now - last < 9.5) return; // 120 and 144 Hz screens get every second frame; the difference is not visible, the load is
  const ms = last ? now - last : 16, dt = Math.min(.05, ms / 1000 || .016); last = now;
  let drew = false; queue.shift()?.();
  const draw = s => { if (s.frame(dt, now / 1000) === false) return false; s.painted = true; return drew = true; };
  // Of the large scenes only the one that fills more of the window moves; the other keeps its last picture.
  const large = []; let busy = false;
  scenes.forEach(s => { if (!s.live) return; if (s.el) large.push([s, inView(s)]); else draw(s); });
  for (const [s] of large.sort((a, b) => b[1] - a[1])) if (!busy || !s.painted) busy = draw(s) || busy;
  if (drew && !document.hidden) watch(ms, now); else times = [];
}
const io = new IntersectionObserver(list => list.forEach(e => { if (e.target.fx) e.target.fx.live = e.isIntersecting; }), { rootMargin:'0px' });
function add(el, scene) { el.fx = scene; scene.el = el; scene.live = true; scenes.add(scene); io.observe(el); }
const start = () => { cancelAnimationFrame(raf); last = 0; times = []; skip = Math.max(skip, performance.now() + 1200); raf = requestAnimationFrame(tick); };

/* ---------- 1. hero: every photo is a slat that turns like a rotating billboard ---------- */
function hero(places, getActive) {
  const box = document.querySelector('.hero'), strip = document.getElementById('strip');
  const canvas = Object.assign(document.createElement('canvas'), { className:'fx' }); canvas.setAttribute('aria-hidden', 'true'); box.prepend(canvas);
  const r = makeRenderer(canvas), scene = new T3.Scene(), cam = new T3.PerspectiveCamera(28, 1, 10, 9000), geo = new T3.PlaneGeometry(1, 1);
  let compiled;
  const slats = places.map((p, i) => {
    const mat = depthMaterial(p.color), mesh = new T3.Mesh(geo, mat); mesh.visible = false; scene.add(mesh);
    const s = { mesh, mat, u:mat.uniforms, ready:0, lift:0, ry:1.5, rx:0, big:false };
    fill(r, mat, p).then(() => Promise.resolve(compiled)).then(() => { s.ready = performance.now() / 1000; }); return s;
  });
  slats[0].mesh.visible = true; compiled = r.compileAsync(scene, cam).catch(() => {}); slats[0].mesh.visible = false;
  // On large and dense screens the slats get a finer photo, one after another once the opening has played.
  if (strip.clientHeight * Math.min(2, devicePixelRatio || 1) > 660 && !PHONE) setTimeout(async () => {
    for (let i = 0; i < slats.length; i++) await photo(places[i], 720).then(t => upload(r, t)).then(t => { const s = slats[i], old = s.big && s.small ? s.small : s.u.uMap.value; if (s.big && !s.small) { t.dispose(); return; } if (s.big) s.small = t; else s.u.uMap.value = t; old.dispose(); }).catch(() => {});
  }, 2600);
  let W = 0, H = 0, wave = -9, born = performance.now() / 1000, chosen = getActive(), rev = 0; const sharp = [];
  const api = {
    live:true,
    select(i) {
      chosen = i; wave = performance.now() / 1000; rev = 0;
      const s = slats[i];
      if (s.big) return;
      s.big = true;
      // sharp versions are kept for the last few cities only
      photo(places[i], 1080).then(t => upload(r, t)).then(t => { s.small = s.u.uMap.value; s.u.uMap.value = t; sharp.push(s); if (sharp.length > 4) { const o = sharp.splice(sharp.findIndex(x => x !== slats[chosen]), 1)[0]; o.u.uMap.value.dispose(); o.u.uMap.value = o.small; o.small = null; o.big = false; } }).catch(() => { s.big = false; });
    },
    frame(dt, t) {
      const b = box.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height);
      if (w !== W || h !== H) { W = w; H = h; r.setPixelRatio(ratio(W, H, 5e6)); r.setSize(W, H, false); cam.aspect = W / H; cam.position.z = H / 2 / Math.tan(cam.fov * Math.PI / 360); cam.updateProjectionMatrix(); }
      const kids = strip.children, clip = strip.getBoundingClientRect();
      rev = Math.min(1, rev + dt / 1.5);
      for (let i = 0; i < slats.length; i++) {
        const s = slats[i], m = s.mesh, a = kids[i].getBoundingClientRect(), on = i === chosen;
        m.visible = !!s.ready && a.right > -60 && a.left < W + 60;
        if (!m.visible) continue;
        const cx = a.left + a.width / 2, inside = ptr.py > clip.top && ptr.py < clip.bottom;
        const near = inside ? Math.exp(-(((ptr.px - cx) / 95) ** 2)) : 0;
        const intro = ease(clamp((t - Math.max(born + .1, s.ready) - i * .035) / 1.1));
        const flip = clamp((t - wave - Math.abs(i - chosen) * .032) / .85);
        s.lift = damp(s.lift, on ? 1 : near, 9, dt);
        const sway = on ? 0 : Math.sin(t * .75 - i * .33) * .5 * (1 - s.lift);
        s.ry = damp(s.ry, on ? ptr.x * .13 : sway, 8, dt); s.rx = damp(s.rx, on ? ptr.y * .05 : 0, 6, dt);
        m.rotation.set(s.rx, s.ry + (1 - intro) * 2.4 + (on ? 0 : inout(flip) * Math.PI * 2), 0);
        m.position.set(cx - b.left - W / 2, H / 2 - (a.top - b.top + a.height / 2) + (on ? 0 : Math.sin(t * .75 - i * .33) * 5 + s.lift * 12) - (1 - intro) * H * .7, on ? 10 : s.lift * 46);
        m.scale.set(a.width, a.height, 1); m.renderOrder = on ? 50 : Math.round(s.lift * 20);
        const u = s.u; u.uSteps.value = on ? 18 - level * 3 : 5; u.uAsp.value = a.width / a.height;
        u.uRev.value = on ? ease(rev) : 1;
        const g = on ? 1 : .55;
        u.uMove.value.set((ptr.x * -.055 + Math.sin(t * .55 + i) * .022) * g, (ptr.y * .035 + Math.cos(t * .43 + i) * .012) * g);
        u.uDolly.value = on ? .05 + Math.sin(t * .35) * .04 : 0;
        u.uShade.value = on ? 1 : .8 + .2 * Math.cos(m.rotation.y) + s.lift * .1;
      }
      r.render(scene, cam);
    },
    stop() { r.dispose(); canvas.remove(); }
  };
  api.select(chosen); add(box, api); return api;
}

const free = m => { m.uniforms.uMap.value.dispose(); m.uniforms.uDep.value.dispose(); };

/* ---------- 2. a depth photo that can be laid over any <img> ---------- */
function viewer() {
  const canvas = Object.assign(document.createElement('canvas'), { className:'fx lens' }); canvas.setAttribute('aria-hidden', 'true');
  const r = makeRenderer(canvas), scene = new T3.Scene(), cam = new T3.OrthographicCamera(-.5, .5, .5, -.5, 0, 2); cam.position.z = 1;
  { const warm = new T3.Mesh(new T3.PlaneGeometry(1, 1), depthMaterial('#000')), w = new T3.Scene(); w.add(warm); r.compileAsync(w, cam).catch(() => {}); }
  let host = null, mat = null, rev = 0, token = 0, W = 0, H = 0, mx = 0, my = 0, quick = 1;
  const mesh = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial()); scene.add(mesh);
  const api = {
    live:true,
    attach(el, p, w, speed = 1.7) {
      if (host === el) return; api.detach(); host = el; quick = speed; const my = ++token, m = depthMaterial(p.color);
      fill(r, m, p, w).then(() => { if (my !== token) { free(m); return; } mat = m; mesh.material = m; rev = 0; W = 0; host.append(canvas); });
    },
    detach() { token++; host = null; canvas.remove(); if (mat) { free(mat); mat = null; } },
    get host() { return host; },
    frame(dt, t) {
      if (!mat || !host) return false;
      const b = host.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight || !b.width) return false;
      if (Math.round(b.width) !== W || Math.round(b.height) !== H) { W = Math.round(b.width); H = Math.round(b.height); r.setPixelRatio(ratio(W, H, 3e6)); r.setSize(W, H, false); }
      rev = Math.min(1, rev + dt / quick);
      const lx = clamp((ptr.px - b.left) / b.width * 2 - 1, -1.3, 1.3), ly = clamp((ptr.py - b.top) / b.height * 2 - 1, -1.3, 1.3), has = ptr.px > -1e3;
      mx = damp(mx, (has ? lx * -.05 : 0) + Math.sin(t * .6) * .02, 5, dt); my = damp(my, (has ? ly * .035 : 0) + Math.cos(t * .47) * .012, 5, dt);
      const u = mat.uniforms; u.uSteps.value = 18 - level * 3; u.uAsp.value = W / H; u.uRev.value = ease(rev); u.uMove.value.set(mx, my);
      u.uDolly.value = .03 + clamp(-b.top / innerHeight) * .28;
      r.render(scene, cam);
    }
  };
  scenes.add(api); return api;
}

/* ---------- 3. the flight: real terrain, a paper plane, and photos that stand up where they were taken ---------- */
const R = 100, L0 = -14, L1 = 46, B0 = 26, B1 = 68, RELIEF = 1.9;
const rad = Math.PI / 180;
const at = (lon, lat, r = R) => new T3.Vector3(r * Math.cos(lat * rad) * Math.sin(lon * rad), r * Math.sin(lat * rad), r * Math.cos(lat * rad) * Math.cos(lon * rad));
const EARTH_FRAG = `
precision highp float; varying vec2 vLL; varying vec3 vP; varying float vFar;
uniform highp sampler3D uN;float n3(vec3 x){vec3 i=floor(x),f=x-i;return textureLod(uN,(i+f*f*(3.-2.*f)+.5)/32.,0.).r;}
uniform highp usampler2D uId; uniform highp sampler2D uH; uniform vec2 uSize,uHs; uniform vec4 uBox; uniform sampler2D uLit; uniform float uT,uPatch,uFine; uniform vec3 uSea,uInk;
int id(vec2 px){return int(texelFetch(uId,ivec2(clamp(px,vec2(0.),uSize-1.)),0).r);}
vec4 kind(int k){ if(k==0)return vec4(0.); float l=texelFetch(uLit,ivec2(k,0),0).r; return vec4(mix(vec3(.90,.92,.93),uInk,l),1.); }
void main(){
  bool inBox=vLL.x>uBox.x+.5&&vLL.x<uBox.y-.5&&vLL.y>uBox.z+.5&&vLL.y<uBox.w-.5;
  if(uPatch<.5&&inBox)discard;
  vec2 uv=uPatch>.5?vec2((vLL.x-uBox.x)/(uBox.y-uBox.x),(vLL.y-uBox.z)/(uBox.w-uBox.z)):vec2((vLL.x+180.)/360.,(vLL.y+90.)/180.);
  vec2 px=uv*uSize-.5,b=floor(px),f=px-b;
  int a0=id(b),a1=id(b+vec2(1,0)),a2=id(b+vec2(0,1)),a3=id(b+vec2(1,1));
  float edge=(a0!=a1||a0!=a2||a0!=a3)?1.:0.;
  vec4 c=kind(a0); if(edge>.5)c=mix(mix(c,kind(a1),f.x),mix(kind(a2),kind(a3),f.x),f.y);
  float sh=1.; float hh=0.;
  if(c.a>0.){ vec2 e=1./uHs; hh=textureLod(uH,uv,0.).r; float dx=textureLod(uH,uv+vec2(e.x,0),0.).r-textureLod(uH,uv-vec2(e.x,0),0.).r,dy=textureLod(uH,uv+vec2(0,e.y),0.).r-textureLod(uH,uv-vec2(0,e.y),0.).r;
    sh=clamp(1.+(dx*1.-dy*1.)*3.4*mix(.62,1.,uFine),.42,1.5); }
  vec3 land=c.rgb/max(c.a,.001)*sh; land=mix(land,vec3(1.),smoothstep(.66,.86,hh)*.75);
  vec3 sea=uSea; if(c.a<1.){sea*=.82+.16*n3(vP*.3+uT*.03); if(uFine>0.)sea+=uSea*smoothstep(.93,1.,sin(dot(vP,vec3(3.1,4.7,2.3))+n3(vP*.9+uT*.12)*9.+uT*.7))*.35*uFine;}
  vec3 col=mix(sea,land,c.a);
  if(c.a>.99)col=mix(col,col*.62,edge*.7); else if(edge>.5)col=mix(col,vec3(1.),.35);
  vec3 cp=vP*.17+vec3(uT*.018,0.,uT*.008); float cl=smoothstep(.56,.74,n3(cp)*.55+n3(cp*2.1+7.)*.28+n3(cp*4.3+3.)*.17);
  col*=1.-cl*.22;
  col=mix(col,uSea*1.25,vFar);
  gl_FragColor=vec4(col,1.);
}`;
const EARTH_VERT = `varying vec2 vLL;varying vec3 vP;varying float vFar;attribute vec2 ll;uniform sampler2D uH;uniform float uPatch,uFar;uniform vec4 uBox;
void main(){vLL=ll;float h=texture2D(uH,uPatch>.5?vec2((ll.x-uBox.x)/(uBox.y-uBox.x),(ll.y-uBox.z)/(uBox.w-uBox.z)):vec2((ll.x+180.)/360.,(ll.y+90.)/180.)).r;
vec3 p=position*(1.+h*h*${(RELIEF / R).toFixed(4)});vP=p;vec4 mv=modelViewMatrix*vec4(p,1.);vFar=smoothstep(uFar*.9,uFar*2.3,-mv.z)*.8;gl_Position=projectionMatrix*mv;}`;
function shell(lon0, lon1, lat0, lat1, nx, ny, r) {
  const n = (nx + 1) * (ny + 1), pos = new Float32Array(n * 3), ll = new Float32Array(n * 2), idx = new Uint32Array(nx * ny * 6), sx = [], cx = []; let k = 0, q = 0;
  for (let i = 0; i <= nx; i++) { const o = (lon0 + (lon1 - lon0) * i / nx) * rad; sx.push(Math.sin(o)); cx.push(Math.cos(o)); }
  for (let j = 0; j <= ny; j++) { const a = lat0 + (lat1 - lat0) * j / ny, y = r * Math.sin(a * rad), c = r * Math.cos(a * rad); for (let i = 0; i <= nx; i++, k++) { pos[k * 3] = c * sx[i]; pos[k * 3 + 1] = y; pos[k * 3 + 2] = c * cx[i]; ll[k * 2] = lon0 + (lon1 - lon0) * i / nx; ll[k * 2 + 1] = a; } }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = j * (nx + 1) + i; idx[q++] = v; idx[q++] = v + 1; idx[q++] = v + nx + 2; idx[q++] = v; idx[q++] = v + nx + 2; idx[q++] = v + nx + 1; }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('ll', new T3.BufferAttribute(ll, 2)); g.setIndex(new T3.BufferAttribute(idx, 1)); return g;
}
function noise3() {
  const n = 32, d = new Uint8Array(n ** 3); let x = 1234567; for (let i = 0; i < d.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; d[i] = x >>> 24; }
  const t = new T3.Data3DTexture(d, n, n, n); t.format = T3.RedFormat; t.minFilter = t.magFilter = T3.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T3.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
// The globe's shapes are built ahead, one per frame.
const shapes = {};
const built = (name, make) => shapes[name] ||= make();
const PARTS = small => [
  ['noise', noise3], ['patch', () => shell(L0, L1, B0, B1, small ? 180 : 250, small ? 124 : 172, R)],
  ['world', () => shell(-180, 180, -90, 90, small ? 200 : 260, small ? 100 : 130, R - .06)], ['clouds', () => shell(-180, 180, -90, 90, 96, 48, R + 3.2)],
];
async function prepare() { for (const p of PARTS(innerWidth < 700)) { await new Promise(requestAnimationFrame); built(...p); } await new Promise(requestAnimationFrame); }
function flight(box, places, ui) {
  const canvas = box.querySelector('canvas'), labels = box.querySelector('.labels');
  const r = makeRenderer(canvas, { antialias:false }), scene = new T3.Scene(), cam = new T3.PerspectiveCamera(34, 1, 1, 1400);
  const stops = [...places].reverse(), N = stops.length, small = innerWidth < 700;
  PARTS(small).forEach(p => built(...p));
  // phones get relief of half the size; country shapes stay fine unless the graphics card cannot hold them
  const half = PHONE || small || r.capabilities.maxTextureSize < 4096 ? '-s' : '', div = half ? 2 : 1, coarse = r.capabilities.maxTextureSize < 6144 ? '-s' : '', cut = coarse ? 2 : 1;
  // one brightness value per country id; any country in the world can light up
  let countries = []; const lit = new Uint8Array(256), litF = new Float32Array(256), litTex = new T3.DataTexture(lit, 256, 1, T3.RedFormat); litTex.needsUpdate = true;
  const sea = new T3.Color(stops[0].color), v = new T3.Vector3();
  const base = { uN:{ value:shapes.noise }, uLit:{ value:litTex }, uFine:{ value:1 }, uT:{ value:0 }, uSea:{ value:sea }, uInk:{ value:new T3.Color('#f0608e') }, uBox:{ value:new T3.Vector4(L0, L1, B0, B1) }, uFar:{ value:60 } };
  const earth = (geo, patch, w, h, hw, hh) => { const m = new T3.ShaderMaterial({ vertexShader:EARTH_VERT, fragmentShader:EARTH_FRAG, uniforms:{ ...base, uPatch:{ value:patch }, uH:{ value:blank() }, uHs:{ value:new T3.Vector2(hw, hh) }, uId:{ value:idTexture(new Uint8Array(1), 1, 1) }, uSize:{ value:new T3.Vector2(w / cut, h / cut) } } }); const o = new T3.Mesh(geo, m); o.frustumCulled = false; scene.add(o); return m; };
  const mPatch = earth(shapes.patch, 1, 4080, 2856, 2400 / div, 1680 / div), mWorld = earth(shapes.world, 0, 6144, 3072, 2048, 1024);
  let ready = false;
  Promise.all([ids(`/geo/countries${coarse}.json`), ids(`/geo/world${coarse}.json`), map8(`/geo/height${half}.webp`), map8('/geo/world-height-s.webp'), fetch('/geo/names.json').then(r => r.json())]).then(async ([a, b, h, wh, names]) => { for (const t of [h, wh]) await upload(r, t); a = await strips(r, a); b = await strips(r, b); countries = [...new Set(places.map(p => p.en.country))].map(n => [n, names.indexOf(n) + 1]).filter(x => x[1]); mPatch.uniforms.uId.value = a; mWorld.uniforms.uId.value = b; mPatch.uniforms.uH.value = h; mWorld.uniforms.uH.value = wh; await r.compileAsync(scene, cam).catch(() => {});
    // a tiny first picture, so that shapes and shaders are in place before the globe is scrolled into view
    queue.push(() => { r.setSize(32, 32, false); paint(); W = 0; ready = true; box.classList.add('ready'); }); });

  // clouds drift in a thin shell above the land, so they slide against it while flying
  const clouds = new T3.Mesh(shapes.clouds, new T3.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ uN:base.uN, uT:base.uT, uA:{ value:.8 } },
    vertexShader:`varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`precision highp float;varying vec3 q;uniform float uT,uA;uniform highp sampler3D uN;float n3(vec3 x){vec3 i=floor(x),f=x-i;return textureLod(uN,(i+f*f*(3.-2.*f)+.5)/32.,0.).r;}
    void main(){vec3 p=q*.17+vec3(uT*.018,0.,uT*.008)+.25;float n=n3(p)*.5+n3(p*2.1+7.)*.27+n3(p*4.3+3.)*.15+n3(p*8.7)*.08;gl_FragColor=vec4(vec3(1.),smoothstep(.56,.8,n)*uA);}` }));
  clouds.renderOrder = 5; clouds.frustumCulled = false; scene.add(clouds);

  // air glow and stars for the wide shots
  const glow = new T3.Mesh(new T3.PlaneGeometry(330, 330), new T3.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ uA:{ value:1 } }, vertexShader:`varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader:`precision highp float;varying vec2 q;uniform float uA;void main(){float d=length(q)/100.;if(d>1.42||d<.9)discard;gl_FragColor=vec4(.72,.86,1.,uA*.75*pow(clamp(1.-(d-1.)/.42,0.,1.),2.6)*step(.9,d));}` })); glow.renderOrder = -1; scene.add(glow);
  const sp = []; for (let i = 0; i < 1100; i++) { const z = Math.sin(i * 12.9898) * 43758.5 % 1, a = i * 2.39996; const y = 1 - 2 * (i + .5) / 1100, q = Math.sqrt(1 - y * y), d = 620 + z * 60; sp.push(Math.cos(a + z) * q * d, (y + z * .03) * d, Math.sin(a + z) * q * d); }
  const sg = new T3.BufferGeometry(); sg.setAttribute('position', new T3.Float32BufferAttribute(sp, 3));
  const stars = new T3.Points(sg, new T3.PointsMaterial({ color:0xffffff, size:1.7, sizeAttenuation:false, transparent:true, depthWrite:false })); stars.renderOrder = -2; scene.add(stars);

  // route
  const P = stops.map(p => at(p.ll[1], p.ll[0]).normalize());
  const legs = P.slice(1).map((b, i) => ({ a:P[i], b, ang:P[i].angleTo(b) }));
  const along = (i, t, out) => { const g = legs[i], s = Math.sin(g.ang); out.copy(g.a).multiplyScalar(Math.sin((1 - t) * g.ang) / s).addScaledVector(g.b, Math.sin(t * g.ang) / s); return out.multiplyScalar(R + 1.1 + Math.sin(Math.PI * t) * Math.min(9, 1.2 + g.ang * R * .24)); };
  const tp = [], ts = [], ti = [];
  legs.forEach((g, i) => { class C extends T3.Curve { getPoint(t, o = new T3.Vector3()) { return along(i, t, o); } } const n = 48, k = 5, t = new T3.TubeGeometry(new C(), n, .11, k, false), off = tp.length / 3; tp.push(...t.attributes.position.array); for (let a = 0; a <= n; a++) for (let c = 0; c <= k; c++) ts.push(i + a / n); ti.push(...Array.from(t.index.array, x => x + off)); });
  const tg = new T3.BufferGeometry(); tg.setAttribute('position', new T3.Float32BufferAttribute(tp, 3)); tg.setAttribute('s', new T3.Float32BufferAttribute(ts, 1)); tg.setIndex(ti);
  const trail = new T3.Mesh(tg, new T3.ShaderMaterial({ transparent:true, uniforms:{ uS:{ value:0 } }, vertexShader:`attribute float s;varying float q;void main(){q=s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader:`precision highp float;varying float q;uniform float uS;void main(){if(q>uS)discard;float a=mix(1.,.5,clamp((uS-q)*.8,0.,1.));gl_FragColor=vec4(1.,1.,1.,a);}` }));
  trail.renderOrder = 6; trail.frustumCulled = false; scene.add(trail);

  // paper plane: five folded faces
  const pv = { n:[0, 0, 1.5], l:[-1, .22, -1], r:[1, .22, -1], k:[0, -.5, -.95], a:[-.16, .08, -1], b:[.16, .08, -1] };
  const faces = [['n', 'l', 'a', 1], ['n', 'b', 'r', .93], ['n', 'a', 'k', .74], ['n', 'k', 'b', .62]], fp = [], fc = [];
  faces.forEach(([x, y, z, s]) => [x, y, z].forEach(q => { fp.push(...pv[q]); fc.push(s, s, s); }));
  const pg = new T3.BufferGeometry(); pg.setAttribute('position', new T3.Float32BufferAttribute(fp, 3)); pg.setAttribute('color', new T3.Float32BufferAttribute(fc, 3));
  const plane = new T3.Mesh(pg, new T3.MeshBasicMaterial({ vertexColors:true, side:T3.DoubleSide, transparent:true })); plane.renderOrder = 400; scene.add(plane);
  const shadow = new T3.Mesh(new T3.CircleGeometry(1, 20), new T3.MeshBasicMaterial({ color:0, transparent:true, opacity:.25, depthTest:false })); shadow.renderOrder = 4; scene.add(shadow);

  // The ground is drawn into a picture of its own, which may be coarser on slow devices; photos and the plane go over it at full size.
  const far2 = new T3.WebGLRenderTarget(32, 32, { samples:PHONE || (devicePixelRatio || 1) < 1.5 ? 4 : 0 }), flat = new T3.Scene(), lay = new T3.Mesh(new T3.PlaneGeometry(2, 2), new T3.ShaderMaterial({ depthTest:false, depthWrite:false, blending:T3.NoBlending, uniforms:{ t:{ value:far2.texture } }, vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader:'varying vec2 q;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,q);}' }));
  lay.frustumCulled = false; flat.add(lay); plane.layers.set(1);
  const paint = () => { cam.layers.set(0); r.setRenderTarget(far2); r.render(scene, cam); r.setRenderTarget(null); r.render(flat, cam); r.autoClear = false; cam.layers.set(1); r.render(scene, cam); r.autoClear = true; cam.layers.enable(0); };

  // standing photos
  const cg = new T3.PlaneGeometry(.75, 1); cg.translate(0, .5, 0);
  const cards = stops.map((p, i) => { const mat = depthMaterial(p.color); mat.depthTest = false; const m = new T3.Mesh(cg, mat); m.visible = false; m.layers.set(1); scene.add(m);
    const a = document.createElement('a'); a.href = ui.href(p); a.style.display = 'none'; labels.append(a); return { p, m, u:mat.uniforms, up:0, size:0, rev:0, asked:false, ok:false, a, pos:P[i].clone().multiplyScalar(R + 1), w:0 }; });
  const need = i => { const c = cards[i]; if (c && !c.asked) { c.asked = true; fill(r, c.m.material, c.p, 480, false).then(() => { c.ok = true; }); } };
  need(0); need(1);
  // the photo that stands in front gets a finer version, kept for the last three
  const fine = [];
  const sharpen = c => { if (!c || c.fine || !c.ok) return; c.fine = true;
    photo(c.p, PHONE ? 720 : 1080).then(t => upload(r, t)).then(t => { c.small = c.u.uMap.value; c.u.uMap.value = t; fine.push(c); if (fine.length > 3) { const o = fine.shift(); o.u.uMap.value.dispose(); o.u.uMap.value = o.small; o.fine = false; } }).catch(() => {}); };

  let s = 0, goal = 0, playing = true, over = 1, overGoal = 1, intro = 0, zoom = 1, gLon = -60, gLat = 24, hold = false, W = 0, H = 0, Q = 0, shown = -1, dist = 330, yaw = 0, tilt = 0, drag = null, moved = 0, seen = false, still = false, lastHot, rest = 0;
  const pos = new T3.Vector3(), ahead = new T3.Vector3(), ground = P[0].clone(), up = new T3.Vector3(), north = new T3.Vector3(), east = new T3.Vector3(), mid = new T3.Vector3(), look = new T3.Vector3(), mtx = new T3.Matrix4(), q = new T3.Quaternion();
  const FLY = .5; // the first half of every leg is spent at the city, the second half in the air
  const split = x => { const i = Math.min(N - 2, Math.floor(x)), f = x - i; return [i, i === N - 2 && f >= 1 ? 1 : inout(clamp((f - FLY) / (1 - FLY)))]; };
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, tilt, gLon, gLat]; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy)); if (overGoal) { hold = true; const k = dist / 330 * 180 / Math.max(300, H) * 1.1; gLon = drag[4] - dx * k; if (e.pointerType === 'mouse') gLat = clamp(drag[5] + dy * k, -80, 80); return; } yaw = drag[2] - dx * .005; if (e.pointerType === 'mouse') tilt = clamp(drag[3] + dy * .003, -.45, .35); });
  const drop = () => { drag = null; }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('click', e => { if (moved > 6) return; const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; const c = cards.filter(c => c.m.visible && c.box && x > c.box[0] && x < c.box[2] && y > c.box[1] && y < c.box[3]).sort((a, b) => b.m.renderOrder - a.m.renderOrder)[0]; if (c) ui.open(c.p); });

  const api = {
    live:true,
    seek(i) { goal = i; overGoal = 0; intro = 9; }, play(on) { playing = on; if (on) { intro = 9; overGoal = 0; if (goal >= N - 1.05) goal = 0; } ui.state(playing, overGoal); },
    zoom(d) { zoom = clamp(zoom * (d > 0 ? .72 : 1.4), .2, 1.15); hold = true; },
    overview(on) { overGoal = on ? 1 : 0; intro = 9; if (on) { hold = false; zoom = 1; const p = stops[shown < 0 ? 0 : shown]; gLon = p.ll[1]; gLat = clamp(p.ll[0] - 12, -50, 50); playing = false; } ui.state(playing, overGoal); },
    get playing() { return playing; }, get over() { return overGoal; },
    names() { cards.forEach(c => { c.a.textContent = ui.name(c.p); c.a.href = ui.href(c.p); c.w = 0; }); shown = -1; },
    frame(dt, t) {
      const b = box.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height); if (!w || !ready) return false;
      if (w !== W || h !== H || Q !== quality) { W = w; H = h; Q = quality; r.setPixelRatio(ratio(W, H, 5e6)); r.setSize(W, H, false); { const k = ratio(W, H, 2.1e6) * quality; far2.setSize(Math.round(W * k), Math.round(H * k)); } cam.aspect = W / H; cam.updateProjectionMatrix(); still = false; }
      if (!seen) { if (b.top > innerHeight * .55) { if (!still) { still = true; paint(); return; } return false; } else seen = true; }
      // opening shot: the whole globe turns towards the first stop, then the camera dives
      if (seen && intro < 9) { intro += dt; if (intro > 3.4 && !drag && !hold) { intro = 9; overGoal = 0; ui.state(playing, 0); } }
      if (playing && seen && !drag && !overGoal && over < .12) { goal = Math.min(N - 1, goal + dt / 4.4); if (goal >= N - 1 && s > N - 1.02) { rest += dt; if (rest > 3) { rest = 0; api.overview(true); } } else rest = 0; }
      const gap = goal - s; s += Math.sign(gap) * Math.min(Math.abs(gap), dt * Math.max(.32, Math.abs(gap) * 1.6)); 
      over = damp(over, overGoal, 1.6, dt); if (intro < 9 && !hold) { gLon = damp(gLon, stops[0].ll[1], 1.1, dt); } const swing = overGoal && !hold && intro >= 9 ? Math.sin(t * .22) * 16 : 0; mid.copy(at(gLon + swing, gLat)).normalize(); if (!drag && !overGoal) { yaw = damp(yaw, 0, .8, dt); tilt = damp(tilt, 0, .8, dt); }
      const [i, f] = split(s), cur = f > .5 ? i + 1 : i;
      if (cur !== shown) { shown = cur; ui.stop(stops[cur], cur); need(cur); need(cur + 1); need(cur + 2); }
      if (overGoal) cards.forEach((c, k) => { if (k <= cur) need(k); });
      along(i, f, pos); along(i, Math.min(1, f + .02), ahead); if (f > .97) { along(i, .95, look); ahead.copy(pos).multiplyScalar(2).sub(look); }
      // camera follows the ground point, north stays up so the map keeps making sense
      ground.lerp(v.copy(pos).normalize(), 1 - Math.exp(-5 * dt)).normalize();
      const tall = Math.max(1, 1.05 / cam.aspect), far = (27 + Math.sin(Math.PI * f) * legs[i].ang * R * .55) * Math.min(tall, 1.35), wide = 335 * Math.max(1, .92 / cam.aspect) * zoom;
      dist = damp(dist, far + (wide - far) * inout(over), 3, dt);
      up.copy(ground).lerp(mid, inout(over)).normalize(); east.set(0, 1, 0).cross(up).normalize(); north.copy(up).cross(east);
      const ov = inout(clamp(over)), ti = (.86 + tilt) * (1 - ov), ya = yaw + Math.sin(t * .13) * .1 * (1 - over);
      look.copy(up).multiplyScalar(R + 1.5 + dist * .13 * (1 - over));
      cam.position.copy(look).addScaledVector(up, Math.cos(ti) * dist).addScaledVector(north, -Math.sin(ti) * Math.cos(ya) * dist).addScaledVector(east, Math.sin(ti) * Math.sin(ya) * dist);
      cam.up.copy(up).addScaledVector(north, .4); cam.lookAt(look); cam.updateMatrixWorld();
      base.uFar.value = dist * 1.6 + over * 700; base.uFine.value = clamp(1 - (dist - 70) / 90); glow.quaternion.copy(cam.quaternion); glow.material.uniforms.uA.value = clamp((dist - 60) / 160); stars.material.opacity = clamp((dist - 60) / 160) * .9; base.uT.value = t; clouds.material.uniforms.uA.value = .75 - over * .25; clouds.visible = level < 3;
      v.set(0, 0, 0); sea.lerp(tmp.set(overGoal ? '#12357c' : stops[cur].color), 1 - Math.exp(-2.5 * dt));
      // plane
      const air = Math.sin(Math.PI * f), sc = Math.min(dist, 70) * .034;
      up.copy(pos).normalize(); ahead.sub(pos).normalize(); mtx.lookAt(ahead, tmpv.set(0, 0, 0), up); q.setFromRotationMatrix(mtx); plane.quaternion.slerp(q, 1 - Math.exp(-7 * dt));
      plane.position.copy(pos).addScaledVector(up, Math.sin(t * 2.2) * .12 + sc * .25); plane.scale.setScalar(sc * (.55 + .45 * Math.min(1, air * 3))); plane.material.opacity = 1; plane.visible = over < .6;
      shadow.position.copy(up).multiplyScalar(R + .5); shadow.quaternion.setFromUnitVectors(tmpv.set(0, 0, 1), up); shadow.scale.setScalar(sc * .8); shadow.visible = plane.visible && air > .05; shadow.material.opacity = .28 - air * .1;
      trail.material.uniforms.uS.value = i + f;
      // photos stand up on arrival and stay behind as small markers
      const seenBy = {}; const taken = [];
      const cb = canvas.getBoundingClientRect(), hx = ptr.px - cb.left, hy = ptr.py - cb.top;
      const hot = innerWidth < 700 ? null : cards.filter(c => c.box && !c.here && hx > c.box[0] && hx < c.box[2] && hy > c.box[1] && hy < c.box[3]).sort((a, b) => (b === lastHot) - (a === lastHot) || b.m.renderOrder - a.m.renderOrder)[0]; lastHot = hot;
      canvas.style.cursor = hot ? 'pointer' : '';
      const inv = R / cam.position.length();
      const order = cards.map((c, k) => [c, k, cam.position.distanceToSquared(c.pos)]).sort((a, b) => b[2] - a[2]);
      order.forEach(([c, k], z) => {
        const here = k === cur && (k === i ? 1 - f * 2.2 : (f - .5) * 2.2) > .1 && over < .4, was = k < cur || (k === cur && over > .3) || (k === cur && here);
        if (was) seenBy[c.p.en.country] = 1;
        c.up = damp(c.up, was && c.ok ? 1 : 0, 5.5, dt); c.size = damp(c.size, here ? .33 : (.085 - over * .047) * (hot === c ? 4 : 1), 5, dt); if (c.ok && was) c.rev = Math.min(1, c.rev + dt / 1.6); if (!was) c.rev = 0;
        const front = v.copy(c.pos).normalize().dot(tmpv.copy(cam.position).normalize()) > inv + .04; c.m.visible = c.up > .01 && front; if (!c.m.visible) { c.box = null; c.a.style.display = 'none'; return; }
        const hgt = c.size * dist * (small && here ? .8 : 1) * Math.min(tall, 1.2);
        c.m.position.copy(c.pos); c.m.quaternion.copy(cam.quaternion).multiply(qx.setFromAxisAngle(X, -(1 - ease(c.up)) * 1.5)); c.m.scale.setScalar(hgt); c.m.renderOrder = here ? 300 : hot === c ? 290 : 20 + z;
        c.u.uSteps.value = here ? 16 - level * 3 : 5; c.u.uRev.value = ease(c.rev); c.u.uMove.value.set(ptr.x * -.05 + Math.sin(t * .6 + k) * .02, ptr.y * .03); c.u.uDolly.value = here ? .06 : 0;
        v.copy(c.pos).project(cam); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, ph = hgt / dist * H / 2 / Math.tan(cam.fov * rad / 2) * dist / cam.position.distanceTo(c.pos);
        c.box = [x - ph * .375, y - ph, x + ph * .375, y]; c.xy = [x, y]; c.here = here;
      });
      countries.forEach(([n, k]) => { litF[k] = damp(litF[k], seenBy[n] ? 1 : 0, 2.2, dt); const l = Math.round(litF[k] * 255); if (l !== lit[k]) { lit[k] = l; litTex.needsUpdate = true; } });
      cards.forEach(c => { if (c.box && (c.here || c === hot)) taken.push(c.box); });
      [...order].reverse().forEach(([c]) => { if (!c.box) return; if (!c.w) c.w = c.a.offsetWidth || 60; const [x, y] = c.xy, bx = [x - c.w / 2 - 3, y + 1, x + c.w / 2 + 3, y + 25]; const ok = !c.here && c.up > .6 && x > 30 && x < W - 30 && y > 80 && y < H - 170 && !taken.some(o => o[0] < bx[2] && o[2] > bx[0] && o[1] < bx[3] && o[3] > bx[1]); if (ok) taken.push(bx); c.a.style.display = ok ? 'block' : 'none'; if (ok) c.a.style.transform = `translate(${x.toFixed(1)}px,${(y + 2).toFixed(1)}px) translateX(-50%)`; });
      ui.progress(s, N - 1);
      if (!overGoal) sharpen(cards[cur]); if (hot) sharpen(hot);
      paint();
    },
    stop() { r.dispose(); }
  };
  api.names(); add(box, api); return api;
}
let tmp, tmpv, qx, X;

/* ---------- 4. split-flap board ---------- */
const DRUM = ' ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVWYZ';
function board(el, text, animate) {
  const n = +el.dataset.n || 10, want = text.padEnd(n).slice(0, Math.max(n, text.length));
  while (el.children.length < want.length) { const c = document.createElement('i'); c.innerHTML = '<b></b><b></b><b></b><b></b>'; c.v = ' '; el.append(c); }
  while (el.children.length > want.length) el.lastChild.remove();
  [...el.children].forEach((c, k) => {
    const to = want[k] ?? ' ', [top, bot, fa, fb] = c.children; clearTimeout(c.t);
    if (!animate) { c.v = to; top.textContent = bot.textContent = to; fa.textContent = fb.textContent = ''; return; }
    if (c.v === to) return;
    const steps = 3 + (k * 7 + to.charCodeAt(0)) % 5; let j = 0; const from = Math.max(0, DRUM.indexOf(to));
    const turn = () => {
      const next = ++j >= steps ? to : DRUM[(from + j * 5 + k) % DRUM.length], old = c.v, d = j >= steps ? 150 : 75; c.v = next;
      top.textContent = next; bot.textContent = old; fa.textContent = old; fb.textContent = next;
      fa.animate([{ transform:'rotateX(0)' }, { transform:'rotateX(-90deg)' }], { duration:d / 2, easing:'ease-in', fill:'both' });
      fb.animate([{ transform:'rotateX(90deg)' }, { transform:'rotateX(0)' }], { duration:d / 2, delay:d / 2, easing:'ease-out', fill:'both' });
      c.t = setTimeout(j < steps ? turn : () => { bot.textContent = next; }, d);
    };
    c.t = setTimeout(turn, k * 38);
  });
}

let ok = false;
try { const c = document.createElement('canvas'); ok = !!T3 && !!c.getContext('webgl2'); } catch {}
if (ok) { T3.ColorManagement.enabled = false; tmp = new T3.Color(); tmpv = new T3.Vector3(); qx = new T3.Quaternion(); X = new T3.Vector3(1, 0, 0); }
window.FX = { ok, prepare, hero, viewer, flight, board, start, halt:() => cancelAnimationFrame(raf), set weak(f) { onWeak = f; }, get level() { return level; } };
}
