// 3D 뒷모습. 머리카락 한 가닥마다 뿌리 자리만 주고, 길이와 웨이브는 그래픽 카드에서 계산한다. 바뀔 때만 다시 그린다.
import * as THREE from 'three';
const BG = '#c9bde8', CAPE = '#d6de62', SKIN = '#e6b394';
const LENGTH = [0.66, 1.42, 2.55];                    // 단발, 중단발, 긴 머리: 귀 높이에서 끝까지 내려오는 길이
const WAVE = [[0, 4.4], [1, 5.3], [0.8, 8.8]];        // 생머리, 굵은 웨이브, 잔 웨이브: 출렁이는 폭과 촘촘함

const VERT = `
uniform float uLen,uWave,uFreq,uCurl,uWide;
attribute vec4 aA,aB;   // 뿌리 방향, 뿌리 높이, 안팎 층, 무작위 / 다발 방향, 다발 무작위, 무작위 둘
varying vec3 vT,vN,vP;varying vec4 vR;varying float vS;
float gBand;
vec3 curve(float t){
  float r0=.9,L1=(1.5708-aA.y)*r0,drop=uLen*(1.-.10*aB.z*aB.z)+.05*(aA.w-.5),u=t*(L1+drop);
  float phi=mix(aA.x,aB.x,.48*smoothstep(.05,1.,t)*smoothstep(0.,1.2,u));
  phi*=mix(1.,.86,smoothstep(0.,1.2,u));
  float th=min(aA.y+u/r0,1.5708),k=max(u-L1,0.),lay=aA.z;
  float arc=aA.y*r0+u,w=smoothstep(.7,1.9,arc)*uWave,ph=sin(aB.x*3.6)*1.25+aB.y*1.7+aA.w*.3,an=arc*uFreq+ph;gBand=w*sin(an);
  float rad=1.+.13*lay+.05*smoothstep(0.,.7,k)-.24*smoothstep(.55,1.55,k)+w*(.085*cos(an)*(5./uFreq)+.08);
  float e=smoothstep(.62,1.,t);rad-=uCurl*.30*e*e*(1.15-lay*.5);
  rad+=pow(aB.w,14.)*.09*t;
  vec3 p=vec3(sin(th)*sin(phi)*.80,cos(th)*.98,sin(th)*cos(phi)*.90)*vec3(rad,1.+.10*lay,rad);
  p.y-=k;
  float s=w*.10*sin(an+.9)*(5./uFreq);p.x+=cos(phi)*s;p.z-=sin(phi)*s;
  // 어깨 아래에서는 등 뒤나 가슴 앞으로 갈라져 흐른다.
  float fall=smoothstep(.85,1.65,k),back=.50+.20*cos(phi)+.13*lay+w*.05*cos(an);
  p.z=mix(p.z,abs(aB.x)<1.9?max(p.z*.9,back):min(p.z,-.62-.08*lay),fall);
  p.x*=mix(1.,1.08,fall);
  return p;}
void main(){
  float t=position.y,d=.012;vec3 p=curve(t);float band=gBand;vec3 q=curve(min(t+d,1.)),o=curve(max(t-d,0.));
  vec4 mv=modelViewMatrix*vec4(p,1.);vec3 T=normalize(normalMatrix*(q-o)),V=normalize(-mv.xyz);
  vec3 side=normalize(cross(T,V)),n=normalize(vec3(p.x/.7,max(p.y,0.)*1.1,(p.z-(p.y<-1.2?.12:0.))/.8));
  vT=T;vN=normalize(normalMatrix*n+side*position.x*.35-T*band*.75);vP=-mv.xyz;vR=vec4(aA.z,aA.w,aB.y,aB.z);vS=t;
  float wd=uWide*(1.-.75*t*t*t)*mix(.8,1.25,aB.w);
  mv.xyz+=side*position.x*wd;gl_Position=projectionMatrix*mv;}`;
const FRAG = `
uniform vec3 uColor,uTip;
varying vec3 vT,vN,vP;varying vec4 vR;varying float vS;
float lobe(vec3 T,vec3 H,float e){float d=dot(T,H);return smoothstep(-1.,0.,d)*pow(sqrt(max(1.-d*d,0.)),e);}
void main(){
  vec3 T=normalize(vT),N=normalize(vN),V=normalize(vP),L=normalize(vec3(-.5,.9,.75)),R=normalize(vec3(.95,.25,-.1));
  float s=(vR.y-.5)*.34,ao=mix(.16,1.,smoothstep(0.,.95,vR.x))*mix(.7,1.12,vR.z);
  vec3 c=mix(uColor,uTip,smoothstep(.35,1.,vS))*mix(.72,1.3,vR.w);
  float d=dot(N,L),df=smoothstep(-.55,1.,d),vis=smoothstep(-.25,.55,d);
  vec3 H=normalize(L+V),H2=normalize(R+V);
  vec3 col=c*(df*1.3+.26)*ao;
  col+=vec3(1.,.95,.9)*lobe(normalize(T+N*(s+.10)),H,120.)*.15*vis*ao;
  col+=(c*2.6+.02)*lobe(normalize(T+N*(s-.16)),H,24.)*vis*ao;
  col+=(c*1.8+vec3(.05,.045,.07))*lobe(normalize(T+N*s),H2,14.)*pow(1.-max(dot(N,V),0.),1.6)*ao;
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

export async function start(canvas, { still = false, onLost, cover = () => 0 } = {}) {
  const small = Math.min(innerWidth, innerHeight) < 700, COUNT = small ? 9000 : 17000, SEG = small ? 26 : 34;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 1, 40), all = new THREE.Group(); scene.background = new THREE.Color(BG); scene.add(all);
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // 머리카락: 가닥 하나는 좁은 띠이고, 같은 띠를 가닥 수만큼 되풀이해 그린다.
  const geo = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) { pos.push(-1, i / SEG, 0, 1, i / SEG, 0); if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.instanceCount = COUNT;
  const A = new Float32Array(COUNT * 4), B = new Float32Array(COUNT * 4), clumps = Array.from({ length: 330 }, () => [(R() * 2 - 1) * 2.62, R()]);
  for (let i = 0; i < COUNT; i++) {
    const phi = (R() * 2 - 1) * 2.62, low = Math.abs(phi) > 1.75 ? 1.15 : 1.72, th = Math.acos(1 - R() * (1 - Math.cos(low))), lay = Math.max(0, Math.min(1, 1 - (th / 1.72) * 0.75 + (R() - 0.5) * 0.45));
    let best = clumps[0]; for (const c of clumps) if (Math.abs(c[0] - phi) < Math.abs(best[0] - phi) && (c[1] * 7 | 0) % 3 === (i % 3)) best = c;
    A.set([phi, th, lay, R()], i * 4); B.set([best[0], best[1], R(), R()], i * 4);
  }
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4));
  const U = { uLen: { value: LENGTH[1] }, uWave: { value: 0 }, uFreq: { value: 4.4 }, uCurl: { value: 1 }, uWide: { value: small ? 0.0125 : 0.0088 }, uColor: { value: new THREE.Color('#4a2817') }, uTip: { value: new THREE.Color('#4a2817') } };
  const hair = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, side: THREE.DoubleSide })); hair.frustumCulled = false; all.add(hair);

  // 머리, 목, 커트보
  scene.add(new THREE.HemisphereLight('#ffffff', '#a08fc4', 1.75)); const sun = new THREE.DirectionalLight('#fff4e6', 1.75); sun.position.set(-5, 9, 7.5); scene.add(sun);
  const skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 }), cape = new THREE.MeshStandardMaterial({ color: CAPE, roughness: 0.62, side: THREE.DoubleSide }), cap = new THREE.MeshBasicMaterial();
  for (const m of [skin, cape]) m.onBeforeCompile = (s) => {   // 머리카락이 드리우는 그늘
    s.uniforms.uLen = U.uLen; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=(modelMatrix*vec4(position,1.)).xyz;vO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform float uLen;').replace('#include <opaque_fragment>', 'float sh=smoothstep(1.12,.45,abs(vO.x+.0))*smoothstep(-uLen-.5,-uLen+.12,vO.y);outgoingLight*=mix(vec3(1),vec3(.50,.42,.50),max(sh,smoothstep(-1.3,-.7,vO.y)*.6));\n#include <opaque_fragment>');
  };
  const loft = (rows, fold, mat) => {
    const curve = rows.map((r) => new THREE.Vector4(...r)), g = new THREE.BufferGeometry(), p = [], ix = [], N = 96, M = 60;
    const at = (v) => { const f = v * (curve.length - 1), i = Math.min(curve.length - 2, Math.floor(f)), t = f - i, P = (j) => curve[Math.max(0, Math.min(curve.length - 1, j))], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); return ['x', 'y', 'z', 'w'].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)); };
    for (let j = 0; j <= M; j++) { const [y, rx, rz, cz] = at(j / M); for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, q = 1 + fold * j / M * (0.03 * Math.sin(a * 11 + 1) + 0.022 * Math.sin(a * 17 + j * 0.03)); p.push(Math.sin(a) * rx * q, y, Math.cos(a) * rz * q + cz); if (i < N && j < M) { const k = j * (N + 1) + i; ix.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); } } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); all.add(m); return m;
  };
  const ball = (x, y, z, m, ...a) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48, ...a), m); o.scale.set(x, y, z); all.add(o); return o; };
  ball(0.75, 0.95, 0.85, skin); const jaw = ball(0.56, 0.6, 0.5, skin); jaw.position.set(0, -0.5, -0.36);
  ball(0.79, 0.975, 0.89, cap, Math.PI * 1.5 - 2.45, 4.9, 0, 1.78).rotation.y = Math.PI;
  loft([[-0.5, 0.42, 0.44, 0.06], [-0.9, 0.37, 0.39, 0.05], [-1.2, 0.41, 0.41, 0.04], [-1.45, 0.62, 0.46, 0.02], [-1.7, 0.8, 0.4, 0]], 0, skin);
  loft([[-1.2, 0.47, 0.47, 0.04], [-1.24, 0.5, 0.5, 0.04], [-1.36, 0.72, 0.55, 0.02], [-1.52, 1.12, 0.62, 0], [-1.78, 1.45, 0.7, 0], [-2.3, 1.68, 0.84, 0], [-3.1, 1.85, 1, 0], [-4.4, 2.05, 1.15, 0], [-6.5, 2.3, 1.35, 0]], 1, cape);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.475, 0.032, 12, 80), cape); band.rotation.x = Math.PI / 2; band.position.set(0, -1.19, 0.04); all.add(band);

  let rot = -0.42, want = -0.42, frame = 0, last = 0, drag = null, dead = false, visible = true, rest = false, settle = 0, quality = 1, slow = 0;
  const goal = { uLen: LENGTH[1], uWave: 0, uFreq: 4.4, uCurl: 1 }, tint = new THREE.Color('#4a2817'), tip = new THREE.Color('#4a2817');
  const api = { frames: 0,
    set({ length, wave, color, end }) { goal.uLen = LENGTH[length]; [goal.uWave, goal.uFreq] = WAVE[wave]; goal.uCurl = wave ? 0 : [1, 0.75, 0.25][length]; tint.set(color); tip.set(end || color); go(); },
    turn(a) { want = a; go(); },
    shot(w, h, dist, y, x = 0) { finish(); const ow = canvas.width, oh = canvas.height; renderer.setPixelRatio(1); renderer.setSize(w * 2, h * 2, false); aim(w / h, dist, y, x); renderer.render(scene, camera); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, w, h); fit(); draw(); return c.toDataURL('image/jpeg', 0.9); } };
  const aim = (a, dist, y, x) => { camera.aspect = a; camera.position.set(0, y + 1.1, dist); camera.lookAt(0, y, 0); camera.setViewOffset(1000 * a, 1000, -x * 1000, 0, 1000 * a, 1000); camera.updateProjectionMatrix(); };
  const draw = () => { if (dead) return; all.rotation.y = rot; cap.color.copy(U.uColor.value).multiplyScalar(0.22); renderer.render(scene, camera); api.frames++; };
  const finish = () => { if (dead || drag) return; cancelAnimationFrame(frame); frame = 0; clearTimeout(settle); rot = want; for (const k in goal) U[k].value = goal[k]; U.uColor.value.copy(tint); U.uTip.value.copy(tip); rest = true; fit(1); draw(); };
  const go = () => { rest = false; clearTimeout(settle); if (still) return finish(); settle = setTimeout(finish, 2200); if (!frame && !dead && visible && !document.hidden) { last = 0; frame = requestAnimationFrame(loop); } };
  const loop = (now) => {
    frame = 0; if (rest) return; const gap = last ? now - last : 16, dt = Math.min(0.1, gap / 1000), e = 1 - Math.exp(-dt * 4.2); last = now; let far = Math.abs(want - rot);
    for (const k in goal) { far = Math.max(far, Math.abs(goal[k] - U[k].value)); U[k].value += (goal[k] - U[k].value) * e; }
    rot += (want - rot) * (1 - Math.exp(-dt * 9)); U.uColor.value.lerp(tint, e); U.uTip.value.lerp(tip, e); far = Math.max(far, Math.abs(tint.r - U.uColor.value.r));
    slow = gap > 34 && gap < 900 ? slow + 1 : 0; if (slow > 4 && quality > 0.5) { quality *= 0.8; slow = 0; fit(quality); }   // 느린 기기에서는 움직이는 동안 화질을 낮춘다.
    if (drag || far > 0.003) { draw(); frame = requestAnimationFrame(loop); } else finish();
  };
  const fit = (q = quality) => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q); renderer.setSize(w, h, false); // 아래를 가리는 칸(cover)을 뺀 자리에 정수리부터 긴 머리 끝까지 들어오게 한다.
    const tall = 4.25 / Math.max(0.4, 1 - cover() / h); aim(w / h, tall / 2 / Math.tan(13 * Math.PI / 180) + 0.7, 1.3 - tall / 2, 0); };
  canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, want }; canvas.setPointerCapture(e.pointerId); go(); });
  canvas.addEventListener('pointermove', (e) => { if (drag && drag.id === e.pointerId) { want = Math.max(-1.15, Math.min(1.15, drag.want + (e.clientX - drag.x) * 0.006)); if (still) { rot = want; draw(); } } });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; go(); });
  canvas.addEventListener('webglcontextlost', () => { dead = true; if (onLost) onLost(); });
  document.addEventListener('visibilitychange', go); new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) go(); }).observe(canvas);
  fit(); draw(); new ResizeObserver(() => { fit(); draw(); go(); }).observe(canvas); go();
  return api;
}
