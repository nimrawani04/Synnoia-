import React, { useEffect, useRef } from "react";

interface FibreStageProps {
  /** Shared mutable ref updated smoothly each rAF frame with story time τ ∈ [3.2, 22.6] */
  tauRef: React.MutableRefObject<number>;
  /** Shared mutable ref updated with normalized scroll progress s ∈ [0, 18] */
  scrollSRef: React.MutableRefObject<number>;
  /** Callback called inside the single rAF loop so DOM transforms stay synced with WebGL2 */
  onTick?: (tau: number, s: number, introT: number) => void;
}

/** Fritsch–Carlson monotone cubic interpolation over sorted keyframes */
export function makeTrack(keys: Array<[number, number]>): (t: number) => number {
  const n = keys.length;
  const xs = keys.map((k) => k[0]);
  const ys = keys.map((k) => k[1]);
  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(xs[i + 1] - xs[i]);
    dy.push(ys[i + 1] - ys[i]);
    m.push(dy[i] / (dx[i] || 1e-6));
  }
  const c1: number[] = [0];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      c1.push(0);
    } else {
      const common = dx[i - 1] + dx[i];
      c1.push((3 * common) / ((common + dx[i]) / m[i - 1] + (common + dx[i - 1]) / m[i]));
    }
  }
  c1.push(0);

  return (t: number) => {
    if (t <= xs[0]) return ys[0];
    if (t >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && t > xs[i + 1]) i++;
    const h = dx[i] || 1e-6;
    const u = (t - xs[i]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * ys[i] +
      (u3 - 2 * u2 + u) * h * c1[i] +
      (-2 * u3 + 3 * u2) * ys[i + 1] +
      (u3 - u2) * h * c1[i + 1]
    );
  };
}

/** Piecewise linear scroll s ∈ [0, 18] → story time τ ∈ [3.2, 22.6] */
export function mapScrollToTau(s: number): number {
  const pts: Array<[number, number]> = [
    [0.0, 3.2],
    [2.5, 5.7],
    [3.0, 7.0],
    [10.5, 14.5],
    [11.1, 15.7],
    [18.0, 22.6],
  ];
  if (s <= pts[0][0]) return pts[0][1];
  if (s >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [s0, t0] = pts[i];
    const [s1, t1] = pts[i + 1];
    if (s <= s1) {
      const f = (s - s0) / (s1 - s0);
      return t0 + (t1 - t0) * f;
    }
  }
  return 22.6;
}

// Monotone tracks from brief
const trIntroLen = makeTrack([
  [0.2, 0],
  [0.4, 0.26],
  [0.6, 0.43],
  [1.0, 0.72],
  [1.5, 0.9],
  [2.1, 1.0],
]);
const trHeroAlpha = makeTrack([
  [3.2, 1.0],
  [7.0, 1.0],
  [8.4, 0.72],
  [9.8, 0.35],
  [11.6, 0.0],
]);
const trHeroSpread = makeTrack([
  [3.2, 1.0],
  [4.6, 1.15],
  [7.0, 1.0],
  [8.4, 0.42],
  [11.0, 0.25],
]);
const trHeroWave = makeTrack([
  [3.2, 0.035],
  [4.6, 0.22],
  [7.0, 0.14],
  [8.8, 0.05],
]);
const trWallX = makeTrack([
  [3.2, 0.47],
  [3.6, 0.48],
  [4.6, 0.53],
  [7.0, 0.55],
  [10.0, 0.78],
]);
const trBrushReveal = makeTrack([
  [4.4, 0.0],
  [4.6, 0.08],
  [4.9, 0.42],
  [5.3, 0.72],
  [5.9, 1.0],
]);
const trBrushAlpha = makeTrack([
  [4.35, 0.0],
  [4.6, 0.95],
  [9.2, 1.0],
  [10.6, 0.55],
  [11.8, 0.0],
]);
const trBrushDroop = makeTrack([
  [4.6, 1.0],
  [7.0, 0.95],
  [7.6, 0.45],
  [8.4, 0.12],
  [9.4, 0.04],
]);
const trBrushSpread = makeTrack([
  [4.6, 0.52],
  [7.0, 0.56],
  [8.2, 0.86],
  [9.4, 1.0],
]);
const trNodeX = makeTrack([
  [4.6, 0.59],
  [7.0, 0.6],
  [8.5, 0.92],
  [9.8, 1.08],
]);
const trNodeY = makeTrack([
  [4.6, 0.5],
  [7.0, 0.5],
  [8.8, 0.26],
  [9.8, 0.18],
]);
const trHourglassAlpha = makeTrack([
  [9.0, 0.0],
  [9.6, 0.85],
  [12.2, 1.0],
  [15.7, 1.0],
  [16.3, 0.0],
]);
const trHourglassMorph = makeTrack([
  [9.0, 0.0],
  [11.2, 0.12],
  [12.6, 0.45],
  [13.8, 1.0],
  [15.5, 1.0],
]);
const trHourglassTwist = makeTrack([
  [10.0, 0.25],
  [12.4, 0.7],
  [13.4, 1.65],
  [14.5, 2.75],
  [15.8, 3.1],
]);
const trHourglassRoll = makeTrack([
  [9.0, 0.0],
  [12.0, -0.35],
  [13.0, -0.95],
  [13.6, -2.05],
  [14.5, -3.14],
]);
const trHourglassRadius = makeTrack([
  [9.0, 0.14],
  [11.5, 0.44],
  [13.4, 0.72],
  [14.5, 1.08],
  [15.65, 0.95],
  [16.3, 0.04],
]);
const trTubeAlpha = makeTrack([
  [15.8, 0.0],
  [16.25, 1.0],
  [18.15, 1.0],
  [18.7, 0.0],
]);
const trTubeScale = makeTrack([
  [16.0, 0.68],
  [16.8, 0.94],
  [17.6, 1.24],
  [18.5, 1.85],
]);
const trTubePush = makeTrack([
  [16.0, 0.0],
  [17.2, 0.35],
  [18.5, 1.0],
]);
const trIrisAlpha = makeTrack([
  [18.4, 0.0],
  [18.75, 1.0],
  [21.8, 0.88],
  [22.6, 0.72],
]);
const trIrisInner = makeTrack([
  [18.55, 0.025],
  [19.0, 0.06],
  [19.6, 0.16],
  [20.4, 0.32],
]);
const trIrisOuter = makeTrack([
  [18.55, 0.06],
  [19.0, 0.17],
  [19.6, 0.46],
  [20.6, 0.96],
]);
const trIrisY = makeTrack([
  [18.5, 0.5],
  [20.2, 0.38],
  [22.6, 0.34],
]);
const trBokehAlpha = makeTrack([
  [3.2, 1.0],
  [4.6, 0.0],
]);

// ---------- GLSL Shaders ----------
const FIBRE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aSeg;       // (t ∈ [0..1], side ∈ [-1, 1])
layout(location = 1) in vec4 aSeed1;     // random seeds
layout(location = 2) in vec4 aSeed2;

uniform vec2 uRes;
uniform float uTime;
uniform float uDpr;
uniform float uMode;        // 0=hero fan, 1=brush, 2=hourglass, 3=tube, 4=iris
uniform float uAlpha;
uniform float uLen;
uniform float uSpread;
uniform float uWaveAmp;
uniform float uDroop;
uniform float uWallX;
uniform vec2 uOrigin;       // screen coords (0..1, 0=top)
uniform float uMorph;
uniform float uTwist;
uniform float uRoll;
uniform float uRadius;
uniform float uScale;
uniform float uPush;
uniform float uInnerR;
uniform float uOuterR;
uniform float uIrisY;
uniform float uParallax;

out float vSide;
out float vT;
out float vBright;
out float vEdgeFade;

vec2 screenToNDC(vec2 p) {
  return vec2(p.x * 2.0 - 1.0, (1.0 - p.y) * 2.0 - 1.0);
}

vec3 evalPoint(float t, out float brightMod) {
  float aspect = uRes.x / max(1.0, uRes.y);
  brightMod = 1.0;

  // MODE 0: Hero fan from right edge pointing left with travelling wave & ragged wall
  if (uMode < 0.5) {
    float layer = floor(aSeed1.x * 7.0) / 6.0;
    float anglePick = mix(aSeed1.y, layer, 0.55);
    float baseAng = (anglePick - 0.5) * 2.05 * uSpread;
    float bendLate = mix(1.0 - exp(-t * 3.8), 1.0 - exp(-t * t * 6.5), aSeed1.z);
    float waveFreq = 1.6 + aSeed2.x * 2.0;
    float wave = sin(t * waveFreq * 3.14 + aSeed1.w * 6.28 - uTime * (0.65 + aSeed2.y * 0.9))
                 * uWaveAmp * smoothstep(0.0, 0.35, t);
    float curl = (aSeed1.w - 0.5) * 0.42 * t * t * uSpread;
    float ang = 3.14159 + baseAng * bendLate + wave + curl;
    float reach = t * uLen * (0.86 + aSeed2.z * 0.28);
    vec2 p = uOrigin + vec2(cos(ang) * reach / max(0.7, aspect * 0.72), sin(ang) * reach * 0.62);
    p.y += uParallax * (aSeed2.w - 0.5) * 0.04;
    // Ragged particle wall fade on left of uWallX
    float wallOffset = (aSeed2.w - 0.5) * 0.045;
    float wallEdge = uWallX + wallOffset;
    float leftDim = smoothstep(wallEdge - 0.14, wallEdge + 0.04, p.x);
    brightMod = mix(0.28, 1.0, leftDim);
    // Highlight bead right at the wall crossing
    float wallSpark = exp(-pow((p.x - wallEdge) * 32.0, 2.0));
    brightMod += wallSpark * 1.15;
    return vec3(p, 0.3 + aSeed1.z * 0.6);
  }

  // MODE 1: Node brush splitting from glowing node with gravity droop
  if (uMode < 1.5) {
    float stemEnd = 0.22;
    float fanT = max(0.0, (t - stemEnd) / (1.0 - stemEnd));
    float sideSign = aSeed1.x < 0.5 ? -1.0 : 1.0;
    float ang = sideSign * (0.06 + aSeed1.y * 1.05 * uSpread) * (1.0 - exp(-fanT * 3.5));
    float wave = sin(fanT * 6.0 + aSeed1.w * 6.28 - uTime * (0.8 + aSeed2.x * 0.7)) * 0.07 * fanT;
    float droop = uDroop * fanT * fanT * 0.42;
    float dirX = -cos(ang + wave);
    float dirY = sin(ang + wave);
    vec2 stemPos = mix(vec2(1.06, 0.5), uOrigin, min(1.0, t / stemEnd));
    vec2 brushPos = uOrigin + vec2(dirX * fanT * 0.56, dirY * fanT * 0.52 + droop);
    vec2 p = t < stemEnd ? stemPos : brushPos;
    brightMod = t < stemEnd ? 1.55 : (0.7 + aSeed2.y * 0.55);
    return vec3(p, 0.25 + aSeed1.z * 0.5);
  }

  // MODE 2: Horn morphing into twisted ruled hourglass (72 woven lines)
  if (uMode < 2.5) {
    float idx72 = floor(aSeed1.x * 72.0) / 72.0;
    float theta = idx72 * 6.283185 + (aSeed1.y - 0.5) * 0.08;
    float x = mix(-0.46, 0.46, t);
    float rHorn = mix(0.05, 0.42, pow(t, 1.4)) * (0.7 + aSeed2.z * 0.5);
    float th0 = theta + uRoll;
    float th1 = theta + uRoll + uTwist;
    vec2 p0 = vec2(cos(th0) * uRadius * 0.55, sin(th0) * uRadius * 0.55);
    vec2 p1 = vec2(cos(th1) * uRadius * 0.55, sin(th1) * uRadius * 0.55);
    vec2 ringP = mix(p0, p1, t);
    vec2 hornP = vec2(x, sin(theta + uRoll) * rHorn);
    vec2 mixed = mix(hornP, vec2(ringP.x * 0.55 + x * 0.65, ringP.y), uMorph);
    // Perspective squash
    vec2 screen = vec2(0.5 + mixed.x * 0.86 / max(0.75, aspect * 0.62), 0.5 + mixed.y * 0.52);
    float z = 0.5 + 0.5 * cos(mix(th0, th1, t));
    brightMod = 0.55 + z * 0.9;
    return vec3(screen, z);
  }

  // MODE 3: Satin Catmull-Rom looping tube flying past camera
  if (uMode < 3.5) {
    float u = t * 6.283185;
    vec2 center = vec2(
      -0.68 + t * 1.42 + sin(u * 1.15 - 0.6) * 0.16,
      0.34 - sin(u * 0.95) * 0.52 + cos(u * 1.7) * 0.12
    );
    float ph = aSeed1.x * 6.283185;
    float tubeR = (0.045 + uPush * 0.04) * (0.7 + 0.3 * aSeed2.x);
    vec2 offset = vec2(cos(ph) * tubeR * 0.65, sin(ph) * tubeR);
    vec2 scaled = (center + offset) * uScale;
    vec2 screen = vec2(0.5 + scaled.x * 0.72 / max(0.8, aspect * 0.62), 0.5 + scaled.y * 0.66);
    float rim = pow(abs(cos(ph)), 1.7);
    brightMod = 0.18 + rim * 1.48;
    return vec3(screen, rim);
  }

  // MODE 4: Radial 720-fibre Iris behind the rising dashboard
  float ang = aSeed1.x * 6.283185 + aSeed1.y * 0.08 + uTime * 0.03 * (aSeed2.z > 0.5 ? 1.0 : -1.0);
  float rJitter = 0.86 + aSeed1.z * 0.24;
  float r = mix(uInnerR, uOuterR * rJitter, t);
  float pulse = 1.0 + sin(uTime * 1.6 + aSeed1.w * 6.28) * 0.03;
  vec2 offset = vec2(cos(ang) * r * pulse / max(0.7, aspect * 0.58), sin(ang) * r * pulse * 0.78);
  vec2 screen = vec2(0.5 + offset.x, uIrisY + offset.y);
  brightMod = mix(1.45, 0.55, t);
  return vec3(screen, 0.8 - t * 0.5);
}

void main() {
  float t = aSeg.x;
  float side = aSeg.y;
  float bCur, bPrev, bNext;
  vec3 pCur = evalPoint(t, bCur);
  vec3 pPrev = evalPoint(max(0.0, t - 0.015), bPrev);
  vec3 pNext = evalPoint(min(1.0, t + 0.015), bNext);

  vec2 ndc = screenToNDC(pCur.xy);
  vec2 dir = normalize(screenToNDC(pNext.xy) - screenToNDC(pPrev.xy) + vec2(1e-5));
  vec2 normal = vec2(-dir.y, dir.x);

  float basePx = (1.6 + aSeed2.w * 2.4) * uDpr;
  if (uMode > 1.5 && uMode < 2.5) basePx *= 1.15;
  if (uMode > 2.5 && uMode < 3.5) basePx *= (1.6 + uPush * 2.2);
  if (uMode > 3.5) basePx *= 0.95;

  vec2 offsetNDC = normal * side * (basePx / max(1.0, uRes.y)) * 2.0;
  gl_Position = vec4(ndc + offsetNDC, 0.0, 1.0);

  vSide = side;
  vT = t;
  vBright = bCur * (0.45 + aSeed2.y * 0.85) * uAlpha;
  float revealFade = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.92, 1.0, t));
  vEdgeFade = revealFade;
}
`;

const FIBRE_FS = `#version 300 es
precision highp float;
in float vSide;
in float vT;
in float vBright;
in float vEdgeFade;

uniform float uMode;
out vec4 outColor;

vec3 toLinear(vec3 c) { return c * c; }

void main() {
  float x = vSide;
  float body = exp(-x * x * 2.6);
  float core = exp(-x * x * 14.0);
  float intensity = (body * 0.6 + core * 0.95) * vBright * vEdgeFade;

  vec3 colHi = toLinear(vec3(0.969, 0.902, 0.769));   // #f7e6c4
  vec3 colGold = toLinear(vec3(0.906, 0.741, 0.392)); // #e7bd64
  vec3 colDeep = toLinear(vec3(0.647, 0.431, 0.212)); // #a56e36

  vec3 col = mix(colDeep, colGold, smoothstep(0.95, 0.2, vT));
  if (uMode > 3.5) {
    col = mix(colHi, colDeep, smoothstep(0.05, 0.95, vT));
  } else {
    col = mix(col, colHi, clamp(core * 0.85, 0.0, 1.0));
  }
  outColor = vec4(col * intensity * 0.25, 1.0);
}
`;

const QUAD_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  float w[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 sum = texture(uTex, vUv).rgb * w[0];
  for (int i = 1; i < 5; i++) {
    vec2 off = uDir * float(i) * 1.35;
    sum += texture(uTex, vUv + off).rgb * w[i];
    sum += texture(uTex, vUv - off).rgb * w[i];
  }
  outColor = vec4(sum, 1.0);
}
`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSharp;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
out vec4 outColor;
void main() {
  vec3 c = texture(uSharp, vUv).rgb
         + texture(uBlur1, vUv).rgb * 0.26
         + texture(uBlur2, vUv).rgb * 0.34;
  vec3 mapped = 1.0 - exp(-c * 0.95);
  vec3 stage = vec3(0.055, 0.035, 0.016); // #0e0904
  outColor = vec4(stage + mapped * (1.0 - stage), 1.0);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const p = gl.createProgram()!;
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  return p;
}

function createFbo(gl: WebGL2RenderingContext, w: number, h: number, useHalf: boolean) {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    useHalf ? gl.RGBA16F : gl.RGBA8,
    Math.max(1, w),
    Math.max(1, h),
    0,
    gl.RGBA,
    useHalf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    null
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo, w: Math.max(1, w), h: Math.max(1, h) };
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildSeeds(count: number, seedBase: number): Float32Array {
  const r = seededRand(seedBase);
  const arr = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    arr[i * 8 + 0] = r();
    arr[i * 8 + 1] = r();
    arr[i * 8 + 2] = r();
    arr[i * 8 + 3] = r();
    arr[i * 8 + 4] = r();
    arr[i * 8 + 5] = r();
    arr[i * 8 + 6] = r();
    arr[i * 8 + 7] = r();
  }
  return arr;
}

export const FibreStage: React.FC<FibreStageProps> = ({ tauRef, scrollSRef, onTick }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });

    let raf = 0;
    let lastTs = performance.now();
    const startTs = lastTs;
    let sSm = 0;

    if (!gl) {
      // Plain fallback stage loop so scroll choreography still works without WebGL2
      const fallbackTick = (now: number) => {
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;
        const K = 0.22 * window.innerHeight;
        const targetS = Math.max(0, Math.min(18, window.scrollY / Math.max(1, K)));
        sSm = reduced ? targetS : targetS + (sSm - targetS) * Math.exp(-dt / 0.15);
        const tau = mapScrollToTau(sSm);
        scrollSRef.current = sSm;
        tauRef.current = tau;
        onTickRef.current?.(tau, sSm, reduced ? 4.0 : (now - startTs) / 1000);
        raf = requestAnimationFrame(fallbackTick);
      };
      raf = requestAnimationFrame(fallbackTick);
      return () => cancelAnimationFrame(raf);
    }

    const useHalf = Boolean(gl.getExtension("EXT_color_buffer_float"));
    const fibreProg = linkProgram(gl, FIBRE_VS, FIBRE_FS);
    const blurProg = linkProgram(gl, QUAD_VS, BLUR_FS);
    const compProg = linkProgram(gl, QUAD_VS, COMPOSITE_FS);

    // Build instanced strip geometry (72 segments per strand)
    const SEGS = 72;
    const stripData = new Float32Array((SEGS + 1) * 4);
    for (let i = 0; i <= SEGS; i++) {
      const t = i / SEGS;
      stripData[i * 4 + 0] = t;
      stripData[i * 4 + 1] = -1;
      stripData[i * 4 + 2] = t;
      stripData[i * 4 + 3] = 1;
    }

    const MAX_INST = 720;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);

    const segBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, segBuf);
    gl.bufferData(gl.ARRAY_BUFFER, stripData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const seedData = buildSeeds(MAX_INST, 20261224);
    const seedBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
    gl.bufferData(gl.ARRAY_BUFFER, seedData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    const emptyVao = gl.createVertexArray()!;

    // Uniform locations
    const u = {
      res: gl.getUniformLocation(fibreProg, "uRes"),
      time: gl.getUniformLocation(fibreProg, "uTime"),
      dpr: gl.getUniformLocation(fibreProg, "uDpr"),
      mode: gl.getUniformLocation(fibreProg, "uMode"),
      alpha: gl.getUniformLocation(fibreProg, "uAlpha"),
      len: gl.getUniformLocation(fibreProg, "uLen"),
      spread: gl.getUniformLocation(fibreProg, "uSpread"),
      waveAmp: gl.getUniformLocation(fibreProg, "uWaveAmp"),
      droop: gl.getUniformLocation(fibreProg, "uDroop"),
      wallX: gl.getUniformLocation(fibreProg, "uWallX"),
      origin: gl.getUniformLocation(fibreProg, "uOrigin"),
      morph: gl.getUniformLocation(fibreProg, "uMorph"),
      twist: gl.getUniformLocation(fibreProg, "uTwist"),
      roll: gl.getUniformLocation(fibreProg, "uRoll"),
      radius: gl.getUniformLocation(fibreProg, "uRadius"),
      scale: gl.getUniformLocation(fibreProg, "uScale"),
      push: gl.getUniformLocation(fibreProg, "uPush"),
      innerR: gl.getUniformLocation(fibreProg, "uInnerR"),
      outerR: gl.getUniformLocation(fibreProg, "uOuterR"),
      irisY: gl.getUniformLocation(fibreProg, "uIrisY"),
      parallax: gl.getUniformLocation(fibreProg, "uParallax"),
    };
    const uBlurTex = gl.getUniformLocation(blurProg, "uTex");
    const uBlurDir = gl.getUniformLocation(blurProg, "uDir");
    const uCompSharp = gl.getUniformLocation(compProg, "uSharp");
    const uCompB1 = gl.getUniformLocation(compProg, "uBlur1");
    const uCompB2 = gl.getUniformLocation(compProg, "uBlur2");

    let sharpFbo = createFbo(gl, 2, 2, useHalf);
    let b1a = createFbo(gl, 2, 2, useHalf);
    let b1b = createFbo(gl, 2, 2, useHalf);
    let b2a = createFbo(gl, 2, 2, useHalf);
    let b2b = createFbo(gl, 2, 2, useHalf);

    const resize = () => {
      const dpr = Math.min(1.6, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      [sharpFbo, b1a, b1b, b2a, b2b].forEach((f) => {
        gl.deleteTexture(f.tex);
        gl.deleteFramebuffer(f.fbo);
      });
      sharpFbo = createFbo(gl, w, h, useHalf);
      b1a = createFbo(gl, w >> 2, h >> 2, useHalf);
      b1b = createFbo(gl, w >> 2, h >> 2, useHalf);
      b2a = createFbo(gl, w >> 3, h >> 3, useHalf);
      b2b = createFbo(gl, w >> 3, h >> 3, useHalf);
    };

    resize();
    window.addEventListener("resize", resize);

    const drawBlurPass = (src: typeof sharpFbo, dst: typeof sharpFbo, dx: number, dy: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.useProgram(blurProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(uBlurTex, 0);
      gl.uniform2f(uBlurDir, dx / dst.w, dy / dst.h);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const introT = reduced ? 4.0 : (now - startTs) / 1000;
      const tSec = now / 1000;

      const K = 0.22 * window.innerHeight;
      const targetS = Math.max(0, Math.min(18, window.scrollY / Math.max(1, K)));
      sSm = reduced ? targetS : targetS + (sSm - targetS) * Math.exp(-dt / 0.15);
      const tau = mapScrollToTau(sSm);
      scrollSRef.current = sSm;
      tauRef.current = tau;
      onTickRef.current?.(tau, sSm, introT);

      const dpr = Math.min(1.6, window.devicePixelRatio || 1);
      const portrait = window.innerWidth <= 820 || window.innerWidth < window.innerHeight;

      // Render fibres into offscreen HDR/RGBA buffer
      gl.bindFramebuffer(gl.FRAMEBUFFER, sharpFbo.fbo);
      gl.viewport(0, 0, sharpFbo.w, sharpFbo.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      gl.useProgram(fibreProg);
      gl.bindVertexArray(vao);
      gl.uniform2f(u.res, sharpFbo.w, sharpFbo.h);
      gl.uniform1f(u.time, tSec);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1f(u.parallax, sSm * 0.08);

      // 0: Hero Fan
      const hAlpha = trHeroAlpha(tau);
      if (hAlpha > 0.01) {
        const lenIntro = reduced ? 1.0 : trIntroLen(introT);
        const countRatio = reduced ? 1.0 : Math.min(1.0, Math.max(0.3, (introT - 0.3) / 1.7));
        gl.uniform1f(u.mode, 0.0);
        gl.uniform1f(u.alpha, hAlpha);
        gl.uniform1f(u.len, (portrait ? 1.25 : 0.96) * lenIntro);
        gl.uniform1f(u.spread, trHeroSpread(tau) * (portrait ? 0.85 : 1.0));
        gl.uniform1f(u.waveAmp, trHeroWave(tau));
        gl.uniform1f(u.wallX, trWallX(tau));
        gl.uniform2f(u.origin, 1.02, portrait ? 0.24 : 0.54);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, Math.floor(300 * countRatio));
      }

      // 1: Node Brush
      const bAlpha = trBrushAlpha(tau);
      if (bAlpha > 0.01) {
        const reveal = trBrushReveal(tau);
        gl.uniform1f(u.mode, 1.0);
        gl.uniform1f(u.alpha, bAlpha);
        gl.uniform1f(u.spread, trBrushSpread(tau));
        gl.uniform1f(u.droop, trBrushDroop(tau));
        gl.uniform2f(u.origin, trNodeX(tau), trNodeY(tau));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, Math.max(8, Math.floor(420 * reveal)));
      }

      // 2: Beam -> Twist -> Hourglass
      const hgAlpha = trHourglassAlpha(tau);
      if (hgAlpha > 0.01) {
        gl.uniform1f(u.mode, 2.0);
        gl.uniform1f(u.alpha, hgAlpha);
        gl.uniform1f(u.morph, trHourglassMorph(tau));
        gl.uniform1f(u.twist, trHourglassTwist(tau));
        gl.uniform1f(u.roll, trHourglassRoll(tau));
        gl.uniform1f(u.radius, trHourglassRadius(tau) * (portrait ? 0.68 : 1.0));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, 240);
      }

      // 3: Satin Catmull-Rom Tube
      const tbAlpha = trTubeAlpha(tau);
      if (tbAlpha > 0.01) {
        gl.uniform1f(u.mode, 3.0);
        gl.uniform1f(u.alpha, tbAlpha);
        gl.uniform1f(u.scale, trTubeScale(tau) * (portrait ? 0.72 : 1.0));
        gl.uniform1f(u.push, trTubePush(tau));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, 180);
      }

      // 4: Radial 720-fibre Iris
      const irAlpha = trIrisAlpha(tau);
      if (irAlpha > 0.01) {
        gl.uniform1f(u.mode, 4.0);
        gl.uniform1f(u.alpha, irAlpha * (0.75 + 0.25 * trBokehAlpha(tau)));
        gl.uniform1f(u.innerR, trIrisInner(tau) * (portrait ? 0.65 : 1.0));
        gl.uniform1f(u.outerR, trIrisOuter(tau) * (portrait ? 0.65 : 1.0));
        gl.uniform1f(u.irisY, portrait ? 0.34 : trIrisY(tau));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, 720);
      }

      gl.disable(gl.BLEND);

      // Two-level separable 9-tap Gaussian bloom
      drawBlurPass(sharpFbo, b1a, 1, 0);
      drawBlurPass(b1a, b1b, 0, 1);
      drawBlurPass(b1b, b2a, 1, 0);
      drawBlurPass(b2a, b2b, 0, 1);

      // Tone curve composite over #0e0904
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(compProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sharpFbo.tex);
      gl.uniform1i(uCompSharp, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, b1b.tex);
      gl.uniform1i(uCompB1, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, b2b.tex);
      gl.uniform1i(uCompB2, 2);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [tauRef, scrollSRef]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
};
