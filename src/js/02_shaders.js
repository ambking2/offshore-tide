// ---------------------------------------------------------------------------
// GLSL shaders — all custom, no textures, no libraries.
// ---------------------------------------------------------------------------
const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(hash12(vec2(i,3.7)), hash12(vec2(i+1.0,3.7)), f); }
float noise2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash12(i),hash12(i+vec2(1.0,0.0)),f.x), mix(hash12(i+vec2(0.0,1.0)),hash12(i+vec2(1.0,1.0)),f.x), f.y); }
float noise3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  float a = mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y);
  float b = mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y);
  return mix(a, b, f.z); }
float fbm2(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*noise2(p); p=p*2.03+vec2(17.1,9.2); a*=0.5; } return s; }
float fbm3(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<3;i++){ s+=a*noise3(p); p=p*2.03+vec3(11.3,7.1,5.7); a*=0.5; } return s; }
float caustic(vec2 p, float t){
  vec2 q = p * 2.15;
  float a = sin(q.x * 1.9 + t * 0.78 + sin(q.y * 1.45 - t * 0.55) * 1.9);
  float b = sin(q.y * 2.15 - t * 0.64 + sin(q.x * 1.25 + t * 0.48) * 1.8);
  float c = sin((q.x + q.y) * 1.3 + t * 0.42 + sin(q.x * 0.85 - q.y * 1.15 + t * 0.31) * 1.6);
  float v = abs(a + b + c) / 3.0;
  float net = 1.0 - smoothstep(0.06, 0.52, v);
  return net * net * 2.2 + pow(max(0.0, 1.0 - v), 9.0) * 1.5;
}
`;

// --- Fullscreen / post ------------------------------------------------------
const FS_VS = `#version 300 es
precision highp float;
out vec2 vUV;
void main(){
  vec2 p = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 4.0 - 1.0;
  vUV = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const BG_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 o;
uniform float uTime, uNight, uStorm, uFlash, uBoltSeed, uAspect, uLoop, uUnderwater;
${GLSL_NOISE}
float starLayer(vec2 uv, float scale, float seed){
  vec2 g = uv * vec2(uAspect, 1.0) * scale;
  vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  float rnd = hash12(id + seed);
  float present = step(0.835, rnd);
  vec2 off = (vec2(hash12(id + seed + 1.3), hash12(id + seed + 2.7)) - 0.5) * 0.72;
  float d = length(f - off);
  float size = mix(0.035, 0.105, hash12(id + seed + 4.1));
  float tw = 0.62 + 0.38 * sin(uTime * (1.2 + rnd * 3.2) + rnd * 40.0);
  float core = 1.0 - smoothstep(0.0, size, d);
  float halo = exp(-d * 34.0) * 0.35;
  return present * (core + halo) * tw * (0.45 + 0.9 * hash12(id + seed + 6.2));
}
float bolt(vec2 uv, float seed){
  float y = uv.y;
  float s = seed * 0.137;
  float bx = 0.22 + 0.56 * hash12(vec2(seed, 3.1));
  float wob = (noise1(y * 13.0 + s) - 0.5) * 0.085 + (noise1(y * 31.0 + s * 2.3) - 0.5) * 0.034 + (noise1(y * 67.0 + s * 4.1) - 0.5) * 0.014;
  float mx = bx + wob;
  float dx = abs(uv.x - mx);
  float core = 1.0 - smoothstep(0.0, 0.0022, dx);
  float glow = (1.0 - smoothstep(0.0, 0.026, dx)) * 0.32 + (1.0 - smoothstep(0.0, 0.0065, dx)) * 0.55;
  float main = core + glow;
  float by = 0.4 + 0.16 * hash12(vec2(seed, 8.3));
  float span = 0.26 + 0.14 * hash12(vec2(seed, 5.7));
  float t = (y - by) / span;
  float segOn = step(0.0, t) * step(t, 1.0);
  float bxo = bx + wob + t * 0.13 + (noise1(y * 23.0 + s * 3.0) - 0.5) * 0.045 * t;
  float bdx = abs(uv.x - bxo);
  float br = segOn * ((1.0 - smoothstep(0.0, 0.0013, bdx)) + (1.0 - smoothstep(0.0, 0.013, bdx)) * 0.26);
  float by2 = 0.54 + 0.12 * hash12(vec2(seed, 12.1));
  float t2 = (y - by2) / (span * 0.55);
  float act2 = step(0.0, t2) * step(t2, 1.0);
  float bx2 = bx + wob - t2 * 0.1 + (noise1(y * 19.0 + s * 7.0) - 0.5) * 0.04 * t2;
  float br2 = act2 * (1.0 - smoothstep(0.0, 0.011, abs(uv.x - bx2))) * 0.18;
  float mask = smoothstep(0.16, 0.3, y) * (1.0 - smoothstep(0.88, 0.99, y));
  return (main + (br + br2) * 0.62) * mask;
}
void main(){
  vec2 uv = vUV;
  float asp = uAspect;
  vec2 suv = (uv - 0.5) * vec2(asp, 1.0);
  // night sky
  vec3 nTop = vec3(0.0025, 0.006, 0.021);
  vec3 nMid = vec3(0.008, 0.026, 0.064);
  vec3 nLow = vec3(0.022, 0.040, 0.085);
  vec3 night = mix(nLow, nMid, smoothstep(0.0, 0.5, uv.y));
  night = mix(night, nTop, smoothstep(0.4, 1.0, uv.y));
  // daylight sky
  vec3 dTop = vec3(0.03, 0.125, 0.40);
  vec3 dMid = vec3(0.085, 0.32, 0.65);
  vec3 dLow = vec3(0.5, 0.7, 0.84);
  vec3 day = mix(dLow, dMid, smoothstep(0.0, 0.52, uv.y));
  day = mix(day, dTop, smoothstep(0.42, 1.0, uv.y));
  vec3 col = mix(day, night, uNight);
  float dayW = 1.0 - uNight;
  if (dayW > 0.01) {
    vec2 sunUV = vec2(0.83, 0.8);
    float sunD = length((uv - sunUV) * vec2(asp, 1.0));
    col += vec3(1.0, 0.86, 0.6) * (exp(-sunD * 10.0) * 0.45 + exp(-sunD * 3.0) * 0.15) * dayW * (1.0 - 0.55 * uStorm);
    float cl = fbm2(vec2(uv.x * asp * 2.3 + uTime * 0.012 + 3.0, uv.y * 3.4 + 1.0));
    float cl2 = fbm2(vec2(uv.x * asp * 5.2 - uTime * 0.018 + 9.0, uv.y * 6.8 + 4.0));
    float cm = smoothstep(0.5, 0.8, cl * 0.72 + cl2 * 0.36) * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.72, 1.0, uv.y) * 0.55);
    vec3 cloudCol = mix(vec3(0.8, 0.89, 0.96), vec3(1.0, 0.96, 0.9), smoothstep(0.45, 0.9, cl2));
    col = mix(col, cloudCol, cm * dayW * 0.5);
  }
  // soft studio glow behind the bottle
  float gd = length(suv * vec2(0.8, 1.25));
  col += mix(vec3(0.035, 0.115, 0.18), vec3(0.012, 0.036, 0.085), uNight) * exp(-gd * gd * 2.6) * 0.4;
  // subtle sunset glow, low on the right
  float sd = length((uv - vec2(0.86, 0.02)) * vec2(asp, 1.0));
  float glow = exp(-sd * 4.2) * 0.42 + exp(-sd * 11.0) * 0.24;
  col += vec3(0.42, 0.145, 0.085) * glow * (0.4 + 0.4 * uNight) * (1.0 - 0.6 * uStorm);
  float sd2 = length((uv - vec2(0.08, 0.04)) * vec2(asp, 1.0));
  col += vec3(0.085, 0.14, 0.36) * exp(-sd2 * 4.4) * 0.32 * (0.6 + 0.4 * uNight);
  // soft nebula wisps
  float neb = fbm2(suv * 2.2 + vec2(4.0, 1.0));
  col += mix(vec3(0.015, 0.035, 0.07), vec3(0.008, 0.014, 0.04), uNight) * smoothstep(0.45, 0.85, neb) * 0.6;
  // stars
  float starVis = uNight * (1.0 - 0.82 * uStorm);
  if (starVis > 0.01) {
    float s1 = starLayer(uv, 24.0, 2.0) + starLayer(uv, 41.0, 13.0) * 0.7 + starLayer(uv, 67.0, 29.0) * 0.45;
    vec3 starCol = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.86, 0.7), smoothstep(0.3, 0.9, hash12(floor(uv * vec2(asp, 1.0) * 24.0) + 5.0)));
    col += starCol * s1 * starVis * 0.72;
    // a few bright pinpoints with tiny glints
    vec2 g = uv * vec2(asp, 1.0) * 13.0;
    vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    float br = step(0.93, hash12(id + 41.7));
    vec2 off = (vec2(hash12(id + 3.1), hash12(id + 7.9)) - 0.5) * 0.55;
    vec2 q = f - off;
    float gl = br * (exp(-dot(q, q) * 210.0) + exp(-abs(q.x) * 90.0) * exp(-abs(q.y) * 16.0) * 0.45 + exp(-abs(q.y) * 90.0) * exp(-abs(q.x) * 16.0) * 0.45);
    col += vec3(0.82, 0.9, 1.0) * gl * starVis * 0.68;
  }
  // storm cloud bank
  if (uStorm > 0.01) {
    float cl = fbm2(vec2(uv.x * 3.2 * asp + uTime * 0.05, uv.y * 5.0 + 3.0));
    float cl2 = fbm2(vec2(uv.x * 7.0 * asp - uTime * 0.09, uv.y * 8.0 + 1.0));
    float mask = smoothstep(0.42, 0.78, cl * 0.7 + cl2 * 0.4) * smoothstep(0.15, 0.75, uv.y);
    vec3 cloudCol = mix(vec3(0.035, 0.055, 0.09), vec3(0.09, 0.13, 0.19), cl2);
    col = mix(col, cloudCol, mask * uStorm * 0.82);
    col += vec3(0.35, 0.46, 0.62) * uFlash * (0.35 + mask * 1.2);
  }
  // lightning bolt
  if (uFlash > 0.004) {
    float b = bolt(uv, uBoltSeed);
    col += vec3(0.72, 0.86, 1.0) * b * uFlash * 4.2;
  }
  col += vec3(0.28, 0.4, 0.6) * uFlash * 0.12;
  if (uUnderwater > 0.001) {
    vec3 uwTop = vec3(0.055, 0.34, 0.42);
    vec3 uwMid = vec3(0.018, 0.135, 0.225);
    vec3 uwBot = vec3(0.006, 0.035, 0.072);
    vec3 uwc = mix(uwBot, uwMid, smoothstep(0.0, 0.55, uv.y));
    uwc = mix(uwc, uwTop, smoothstep(0.42, 1.0, uv.y));
    float rays = fbm2(vec2(uv.x * asp * 2.6 + uTime * 0.04, uv.y * 1.8 - uTime * 0.06));
    uwc += vec3(0.14, 0.42, 0.44) * smoothstep(0.52, 0.95, rays) * smoothstep(0.3, 0.95, uv.y) * 0.55;
    float ca = caustic(suv * 2.0 + vec2(0.0, uTime * 0.04), uTime);
    uwc += vec3(0.09, 0.3, 0.33) * ca * 0.11 * smoothstep(0.25, 1.0, uv.y);
    uwc += vec3(0.1, 0.22, 0.34) * uFlash * 0.55;
    col = mix(col, uwc, uUnderwater);
  }
  o = vec4(max(col, 0.0), 1.0);
}`;

// --- Voxel instancing -------------------------------------------------------
const VOXEL_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in mat4 aModel;
layout(location=6) in vec4 aColor;
layout(location=7) in vec4 aMat;
uniform mat4 uViewProj, uModel, uShadowVP;
uniform float uTime;
out vec3 vWorldPos, vNormal, vLocalPos;
out vec4 vColor, vMat, vShadowCoord;
void main(){
  mat4 wm = uModel * aModel;
  vec3 world = (wm * vec4(aPos, 1.0)).xyz;
  float sway = aMat.w;
  if (sway > 0.0) {
    float baseY = (wm * vec4(0.0, 0.0, 0.0, 1.0)).y;
    float depthF = clamp((world.y + 4.0) * 0.46, 0.0, 2.3);
    float ph = uTime * 1.22 + world.x * 0.72 + world.z * 0.86 + baseY * 0.8;
    world.x += sin(ph) * sway * depthF;
    world.z += cos(ph * 0.83 + 1.3) * sway * depthF * 0.62;
  }
  mat3 M = mat3(wm);
  vec3 sc2 = vec3(dot(M[0], M[0]), dot(M[1], M[1]), dot(M[2], M[2]));
  vec3 n = normalize(M * (aNormal / max(sc2, vec3(1e-8))));
  vWorldPos = world; vNormal = n; vLocalPos = aPos; vColor = aColor; vMat = aMat;
  vShadowCoord = uShadowVP * vec4(world + n * 0.03, 1.0);
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

const VOXEL_FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vWorldPos, vNormal, vLocalPos;
in vec4 vColor, vMat, vShadowCoord;
out vec4 fragColor;
uniform vec3 uCamPos, uSunDir, uSunColor, uSkyColor, uGroundColor, uUnderTint;
uniform float uTime, uFlash, uWaterLevel, uUnderLight, uEmissive, uNight;
uniform int uNumLights;
uniform vec4 uLightPos[12];
uniform vec4 uLightColor[12];
uniform sampler2DShadow uShadowMap;
uniform vec2 uShadowTexel;
${GLSL_NOISE}
float shadowFactor(vec4 sc4, vec3 N, vec3 L){
  vec3 sc = sc4.xyz / max(sc4.w, 1e-5);
  vec3 proj = sc * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;
  float bias = 0.0011 + 0.0018 * (1.0 - max(dot(N, L), 0.0));
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    sum += texture(uShadowMap, vec3(proj.xy + vec2(float(x), float(y)) * uShadowTexel, proj.z - bias));
  }
  return sum / 9.0;
}
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 albedo = vColor.rgb;
  float rough = clamp(vMat.x, 0.06, 1.0);
  float metal = clamp(vMat.y, 0.0, 1.0);
  float wear = vMat.z;
  float emis = vColor.a;
  if (wear > 0.01) {
    float n1 = fbm3(vWorldPos * 2.1 + 7.0);
    float streak = fbm3(vec3(vWorldPos.x * 5.2, vWorldPos.y * 0.85, vWorldPos.z * 5.2));
    float rust = smoothstep(0.50, 0.80, n1 * 0.62 + streak * 0.52) * wear;
    vec3 rustCol = vec3(0.19, 0.055, 0.022);
    albedo = mix(albedo, rustCol, rust * 0.62);
    albedo *= 1.0 - wear * 0.2 * smoothstep(0.3, 0.75, fbm3(vWorldPos * 0.85 + 2.0));
    albedo *= 0.9 + 0.16 * streak;
  }
  float ao = mix(0.66, 1.0, smoothstep(-0.5, 0.35, vLocalPos.y));
  ao *= mix(1.0, 0.8, smoothstep(0.0, 0.6, -N.y));
  vec3 lit = vec3(0.0);
  float ndl = max(dot(N, uSunDir), 0.0);
  float sh = shadowFactor(vShadowCoord, N, uSunDir);
  vec3 H = normalize(uSunDir + V);
  float specPow = mix(170.0, 10.0, rough);
  float specAmt = pow(max(dot(N, H), 0.0), specPow) * mix(0.06, 0.85, metal) * (1.0 - rough * 0.55);
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  lit += (albedo * (1.0 - metal) * ndl + F0 * specAmt * ndl * 1.6) * uSunColor * sh;
  float hemi = 0.5 + 0.5 * N.y;
  vec3 amb = mix(uGroundColor, uSkyColor, hemi);
  lit += albedo * amb * ao;
  if (metal > 0.02) {
    vec3 R = reflect(-V, N);
    vec3 env = mix(uGroundColor * 1.5, uSkyColor, clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    lit += env * F0 * (0.22 + 0.78 * fres) * metal * ao * 2.2;
  }
  for (int i = 0; i < 12; i++) {
    if (i >= uNumLights) break;
    vec3 lp = uLightPos[i].xyz; float range = uLightPos[i].w;
    vec3 d = lp - vWorldPos; float dist = length(d);
    if (dist < range) {
      vec3 L = d / max(dist, 1e-4);
      float att = pow(clamp(1.0 - dist / range, 0.0, 1.0), 2.0) / (1.0 + dist * dist * 0.42);
      float nl = max(dot(N, L), 0.0);
      vec3 Hp = normalize(L + V);
      float sp = pow(max(dot(N, Hp), 0.0), specPow) * mix(0.08, 1.0, metal);
      lit += (albedo * (1.0 - metal) * nl * (0.45 + 0.55 * ao) + F0 * sp * 1.5) * uLightColor[i].rgb * att * 7.5;
    }
  }
  lit += albedo * vec3(0.55, 0.72, 1.0) * uFlash * (0.22 + 0.55 * max(N.y, 0.0));
  float under = 1.0 - smoothstep(uWaterLevel - 0.22, uWaterLevel + 0.04, vWorldPos.y);
  if (under > 0.001) {
    float depth = clamp((uWaterLevel - vWorldPos.y) / 3.9, 0.0, 1.0);
    float ca = caustic(vWorldPos.xz + vec2(uTime * 0.07, -uTime * 0.045), uTime);
    float upF = 0.32 + 0.68 * max(N.y, 0.0);
    vec3 caCol = vec3(0.2, 0.92, 0.92);
    lit += albedo * caCol * ca * upF * uUnderLight * (1.0 - depth * 0.5) * 0.86;
    vec3 absorb = exp(-depth * vec3(0.6, 0.16, 0.09) * 1.85);
    lit = mix(lit * vec3(0.48, 0.85, 0.98), lit * absorb, 0.8) + albedo * vec3(0.007, 0.052, 0.072) * (1.0 - depth * 0.35) * uUnderLight;
  }
  if (emis > 0.001) {
    float flick = 1.0 + 0.045 * sin(uTime * 8.0 + vWorldPos.x * 6.0 + vWorldPos.z * 4.0);
    lit += albedo * emis * uEmissive * flick;
  }
  fragColor = vec4(max(lit, 0.0), 1.0);
}`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=2) in mat4 aModel;
layout(location=7) in vec4 aMat;
uniform mat4 uModel, uShadowVP;
uniform float uTime;
void main(){
  mat4 wm = uModel * aModel;
  vec3 world = (wm * vec4(aPos, 1.0)).xyz;
  float sway = aMat.w;
  if (sway > 0.0) {
    float baseY = (wm * vec4(0.0, 0.0, 0.0, 1.0)).y;
    float depthF = clamp((world.y + 4.0) * 0.46, 0.0, 2.3);
    float ph = uTime * 1.22 + world.x * 0.72 + world.z * 0.86 + baseY * 0.8;
    world.x += sin(ph) * sway * depthF;
    world.z += cos(ph * 0.83 + 1.3) * sway * depthF * 0.62;
  }
  gl_Position = uShadowVP * vec4(world, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main(){}`;

// --- Water ------------------------------------------------------------------
const WATER_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aParam;
uniform mat4 uViewProj;
uniform float uTime, uWaveAmp;
out vec3 vWorldPos, vNormal;
out float vHeight;
out vec2 vParam;
const float W = 6.28318530718 / 27.0;
float waveH(vec2 p, float t, out vec2 g){
  float h = 0.0; g = vec2(0.0);
  vec2 d1 = vec2(0.55, 0.28); float ph1 = dot(p, d1) - t * 6.0 * W + 0.3;
  h += sin(ph1) * 0.15; g += cos(ph1) * 0.15 * d1;
  vec2 d2 = vec2(-0.34, 0.72); float ph2 = dot(p, d2) + t * 9.0 * W + 1.7;
  h += sin(ph2) * 0.1; g += cos(ph2) * 0.1 * d2;
  vec2 d3 = vec2(0.95, -0.62); float ph3 = dot(p, d3) - t * 13.0 * W + 0.8;
  h += sin(ph3) * 0.065; g += cos(ph3) * 0.065 * d3;
  vec2 d4 = vec2(-1.25, -0.8); float ph4 = dot(p, d4) + t * 18.0 * W + 2.4;
  h += sin(ph4) * 0.04; g += cos(ph4) * 0.04 * d4;
  return h;
}
void main(){
  vec2 g; float h0 = waveH(aPos.xz, uTime, g);
  float edge = (1.0 - smoothstep(0.80, 1.0, abs(aParam.x))) * aParam.y;
  float h = h0 * uWaveAmp * edge;
  g *= uWaveAmp * edge;
  vec3 world = vec3(aPos.x, h, aPos.z);
  vWorldPos = world;
  vNormal = normalize(vec3(-g.x * 2.65, 1.0, -g.y * 2.65));
  vHeight = h0 * edge;
  vParam = aParam;
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos, vNormal;
in float vHeight;
in vec2 vParam;
out vec4 fragColor;
uniform vec3 uCamPos, uSunDir, uSunColor, uSkyTop, uSkyHorizon, uDeepColor, uShallowColor, uFoamColor, uFoamTint;
uniform vec3 uShipPos, uShipDir;
uniform float uTime, uWaveAmp, uStorm, uNight, uSwell, uUnderLight, uFlash, uShipSpeed, uWaterLevel;
uniform vec4 uWake[10];
uniform vec4 uRipples[6];
uniform int uNumLights;
uniform vec4 uLightPos[12];
uniform vec4 uLightColor[12];
${GLSL_NOISE}
float legFoamAt(vec2 p, vec2 c, float t, float n, float n2){
  vec2 dv = p - c;
  float d = length(dv);
  float ang = atan(dv.y, dv.x);
  float wob = 0.13 * sin(ang * 5.0 + t * 1.6 + c.x * 2.0) + 0.07 * sin(ang * 9.0 - t * 2.2);
  float dd = d + wob * (0.35 + 0.65 * d);
  float ring = 1.0 - smoothstep(0.2, 0.56, dd + (n - 0.5) * 0.3);
  float patchy = smoothstep(0.22, 0.72, n2 + 0.26 * sin(ang * 4.0 + t * 1.9 + c.y));
  float pulse = 0.68 + 0.32 * sin(t * 2.2 + ang * 3.0);
  return ring * patchy * pulse;
}
void main(){
  vec2 p = vWorldPos.xz;
  float hn = vHeight / max(uWaveAmp, 0.05);
  // small analytic chop
  float phA = p.x * 5.1 + p.y * 3.2 + uTime * 2.1;
  float phB = p.x * -3.7 + p.y * 6.4 - uTime * 1.65;
  float phC = p.x * 8.6 - p.y * 4.1 + uTime * 2.8;
  vec2 detail = vec2(cos(phA) * 5.1 * 0.5 + cos(phB) * -3.7 * 0.5 + cos(phC) * 8.6 * 0.22,
                     cos(phA) * 3.2 * 0.5 + cos(phB) * 6.4 * 0.5 + cos(phC) * -4.1 * 0.22);
  float chop = 0.042 + 0.058 * uStorm + 0.026 * uSwell;
  float fn = fbm2(p * 3.1 + vec2(uTime * 0.16, -uTime * 0.12));
  float fn2 = fbm2(p * 7.2 - vec2(uTime * 0.24, uTime * 0.15) + 4.0);
  // click splashes / dolphin rings
  vec2 rippleGrad = vec2(0.0);
  float rippleFoam = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 r = uRipples[i];
    if (r.w > 0.001) {
      vec2 dv = p - r.xy; float d = length(dv) + 1e-4;
      float rad = 0.14 + r.z * 1.25;
      float band = 1.0 - smoothstep(0.0, 0.1, abs(d - rad) + (fn2 - 0.5) * 0.12);
      float ang = atan(dv.y, dv.x);
      float fade = (1.0 - smoothstep(0.5, 2.3, r.z)) * r.w;
      rippleFoam += band * fade * smoothstep(0.3, 0.75, fn2 + 0.24 * sin(ang * 3.0 + r.z * 5.0)) * 0.6;
      float wv = sin((d - rad) * 24.0) * exp(-abs(d - rad) * 8.0) * fade;
      rippleGrad += (dv / d) * wv * 0.55;
    }
  }
  vec3 N = normalize(vNormal + vec3(-detail.x * chop - rippleGrad.x, 0.0, -detail.y * chop - rippleGrad.y));
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 skyR = mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.55));
  float crestMix = smoothstep(-0.22, 0.28, hn);
  float sculpt = clamp(0.5 + 0.5 * dot(N, normalize(vec3(-0.35, 0.8, 0.5))), 0.0, 1.0);
  float facet = clamp(0.5 + 0.5 * dot(N, normalize(vec3(0.45, 0.65, -0.4))), 0.0, 1.0);
  vec3 body = mix(uDeepColor, uShallowColor, clamp(0.04 + 0.32 * crestMix + 0.36 * sculpt + 0.16 * facet, 0.0, 1.0));
  body *= 0.78 + 0.44 * crestMix;
  body += uShallowColor * 0.34 * smoothstep(0.16, 0.62, hn) * (0.35 + 0.65 * crestMix);
  body += uDeepColor * 0.5 * (1.0 - crestMix);
  body += vec3(0.008, 0.1, 0.11) * uUnderLight * (1.0 - crestMix) * 0.28;
  vec3 col = mix(body, skyR, clamp(fres * 0.42 + 0.025, 0.0, 0.72));
  vec3 Hs = normalize(uSunDir + V);
  float nh = max(dot(N, Hs), 0.0);
  float sunSpec = pow(nh, 260.0) * 3.4 + pow(nh, 34.0) * 0.22;
  col += uSunColor * sunSpec * 0.5;
  vec3 H2 = normalize(normalize(vec3(-0.25, 0.86, 0.45)) + V);
  float nh2 = max(dot(N, H2), 0.0);
  col += vec3(0.6, 0.78, 0.95) * (pow(nh2, 180.0) * 0.85 + pow(nh2, 22.0) * 0.03) * (0.55 + 0.45 * uNight);
  vec3 H3 = normalize(normalize(vec3(0.5, 0.72, -0.4)) + V);
  float nh3 = max(dot(N, H3), 0.0);
  col += vec3(1.0, 0.88, 0.7) * (pow(nh3, 140.0) * 0.6 + pow(nh3, 18.0) * 0.022) * (0.45 + 0.55 * uNight);
  vec3 lightFoam = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    if (i >= uNumLights) break;
    vec3 lp = uLightPos[i].xyz; float range = uLightPos[i].w;
    vec3 d = lp - vWorldPos; float dist = length(d);
    if (dist < range) {
      vec3 L = d / max(dist, 1e-4);
      float att = pow(clamp(1.0 - dist / range, 0.0, 1.0), 2.0) / (1.0 + dist * dist * 0.45);
      float nhp = max(dot(N, normalize(L + V)), 0.0);
      col += uLightColor[i].rgb * (pow(nhp, 70.0) * 1.5 + 0.035) * att;
      lightFoam += uLightColor[i].rgb * att * 1.2;
    }
  }
  // --- foam ---
  float stormAmt = clamp(uStorm + uSwell * 0.45, 0.0, 1.4);
  float th = 0.052 - 0.05 * uStorm - 0.022 * uSwell;
  float crest = smoothstep(th + 0.09, th + 0.42, hn + (fn - 0.5) * 0.24 + (fn2 - 0.5) * 0.08);
  crest *= (0.48 + 0.62 * uStorm + 0.34 * uSwell) * (0.45 + 0.55 * fn2);
  float wallFoam = smoothstep(0.84, 0.985, abs(vParam.x)) * (0.28 + 0.42 * stormAmt) * smoothstep(0.3, 0.7, fn2);
  float legs = 0.0;
  legs += legFoamAt(p, vec2(-8.05, -1.55), uTime, fn, fn2);
  legs += legFoamAt(p, vec2(-8.05, 1.55), uTime, fn, fn2);
  legs += legFoamAt(p, vec2(-2.65, -1.55), uTime, fn, fn2);
  legs += legFoamAt(p, vec2(-2.65, 1.55), uTime, fn, fn2);
  legs = clamp(legs, 0.0, 1.0) * 0.6;
  // buoy ring
  float bd = length(p - vec2(3.25, 0.1));
  float buoyFoam = (1.0 - smoothstep(0.24, 0.58, bd + (fn - 0.5) * 0.2)) * (0.55 + 0.45 * sin(uTime * 2.4 + bd * 14.0) * 0.5 + 0.25);
  // ship bow & hull foam
  vec2 sd = normalize(uShipDir.xz + vec2(1e-5));
  vec2 rel = p - uShipPos.xz;
  float along = dot(rel, sd);
  float across = dot(rel, vec2(-sd.y, sd.x));
  float hullFoam = 1.0 - smoothstep(0.62, 0.97, length(vec2((along - 0.06) / 1.3, across / 0.58)));
  hullFoam *= (0.18 + 0.36 * fn2) * (0.7 + 0.3 * uShipSpeed);
  vec2 bowP = uShipPos.xz + sd * 1.08;
  float bowD = length(p - bowP);
  float bowFoam = (1.0 - smoothstep(0.16, 0.64, bowD + (fn2 - 0.5) * 0.3)) * (0.5 + 0.45 * fn) * 0.9;
  float back = -along;
  float arm = abs(across) - (0.42 + back * 0.36);
  float wakeArms = (1.0 - smoothstep(0.06, 0.34, abs(arm) + (fn - 0.5) * 0.22)) * (1.0 - smoothstep(0.15, 2.8, back)) * step(0.0, back) * 0.72;
  float trail = 0.0;
  for (int i = 0; i < 10; i++) {
    float age = uWake[i].z;
    if (uWake[i].w > 0.001 && age < 3.3) {
      float d = length(p - uWake[i].xy);
      float w = 0.22 + age * 0.2;
      trail += (1.0 - smoothstep(w * 0.22, w, d + (fn - 0.5) * 0.24)) * (1.0 - age / 3.3) * uWake[i].w * 0.72;
    }
  }
  float foam = crest + wallFoam * 0.55 + legs * 0.62 + buoyFoam * 0.55 + hullFoam * 0.55 + bowFoam * 0.85 + wakeArms * 0.8 + trail * 0.85 + rippleFoam * 0.85;
  foam = clamp(foam, 0.0, 1.0);
  foam *= 0.7 + 0.3 * fn2;
  foam = smoothstep(0.12, 0.86, foam);
  vec3 foamCol = uFoamColor * uFoamTint + lightFoam * 0.75 + vec3(0.25, 0.42, 0.55) * uFlash * 0.8;
  col = mix(col, foamCol, foam);
  float alpha = mix(0.41, 0.92, fres);
  alpha = clamp(alpha + foam * 0.92, 0.0, 1.0);
  // underwater caustic glow glimpsed through the surface
  col += vec3(0.02, 0.11, 0.12) * uUnderLight * (1.0 - fres) * 0.25;
  if (uCamPos.y < 0.0) {
    float ca = caustic(p * 0.85 + vec2(uTime * 0.05, 0.0), uTime);
    vec3 uwCol = mix(uDeepColor * 1.15, uShallowColor * 0.85, 0.62);
    uwCol += uSkyHorizon * 0.32 + vec3(0.22, 0.52, 0.56) * (0.32 + 0.22 * ca) * (0.62 + 0.38 * uNight);
    uwCol += vec3(0.38, 0.72, 0.78) * smoothstep(0.25, 0.85, hn) * 0.3;
    uwCol = mix(uwCol, foamCol, foam * 0.8);
    col = uwCol;
    alpha = clamp(0.94 + 0.04 * foam, 0.0, 0.99);
  }
  fragColor = vec4(max(col, 0.0), alpha);
}`;

// --- Glass bottle -----------------------------------------------------------
const GLASS_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
uniform mat4 uViewProj;
out vec3 vWorldPos, vNormal;
void main(){
  vWorldPos = aPos; vNormal = aNormal;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const GLASS_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos, vNormal;
out vec4 fragColor;
uniform vec3 uCamPos, uSunDir, uSunColor, uSkyTop, uSkyHorizon, uTint;
uniform float uNight, uFlash, uInnerPass, uEmissive, uTime, uStorm;
${GLSL_NOISE}
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = 0.03 + 0.97 * pow(1.0 - ndv, 4.6);
  vec3 R = reflect(-V, N);
  vec3 env = mix(uSkyHorizon, uSkyTop, clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
  env += vec3(0.42, 0.14, 0.06) * smoothstep(0.15, 1.0, -R.x * 0.5 + 0.5) * (0.22 + 0.22 * uNight);
  env += vec3(0.12, 0.26, 0.36) * smoothstep(0.2, 0.95, R.y) * 0.5;
  vec3 H = normalize(uSunDir + V);
  float nh = max(dot(N, H), 0.0);
  float spec = pow(nh, 900.0) * 0.5;
  vec3 H2 = normalize(normalize(vec3(-0.42, 0.82, 0.58)) + V);
  float nh2 = max(dot(N, H2), 0.0);
  float spec2 = pow(nh2, 1400.0) * 0.07;
  vec3 H3 = normalize(normalize(vec3(0.72, 0.3, 0.62)) + V);
  float spec3 = pow(max(dot(N, H3), 0.0), 700.0) * 0.1;
  float rim = pow(1.0 - ndv, 3.4);
  float edge = pow(1.0 - ndv, 6.5);
  vec3 col = mix(uTint * 0.24, env, 0.5);
  col += uSunColor * spec * 0.3 + vec3(0.78, 0.9, 1.0) * (spec2 + spec3) * (0.68 + 0.3 * uNight);
  col += vec3(0.28, 0.52, 0.76) * rim * 0.16 + vec3(0.58, 0.82, 1.0) * edge * 0.66;
  col += vec3(0.5, 0.68, 0.9) * uFlash * 0.1;
  float alpha = 0.003 + fres * 0.075 + edge * 0.44 + (spec + spec3) * 0.16 + spec2 * 0.02 + rim * 0.014;
  if (uInnerPass > 0.5) {
    col = uTint * 0.4 + env * 0.09 + vec3(0.2, 0.42, 0.62) * rim * 0.24 + vec3(0.38, 0.62, 0.84) * edge * 0.34;
    alpha = 0.004 + fres * 0.028 + edge * 0.12 + rim * 0.016;
    float uw = smoothstep(0.1, -0.14, vWorldPos.y);
    if (uw > 0.001) {
      float depth = clamp(-vWorldPos.y / 4.2, 0.0, 1.0);
      vec3 uwc = mix(vec3(0.032, 0.25, 0.33), vec3(0.006, 0.045, 0.095), smoothstep(0.0, 0.9, depth));
      uwc = mix(uwc, vec3(0.075, 0.4, 0.46), exp(-depth * 4.2) * 0.6);
      float ca = caustic(vec2(vWorldPos.x * 0.5, vWorldPos.z * 0.5) + vec2(uTime * 0.03, 0.0), uTime);
      uwc += vec3(0.05, 0.2, 0.22) * ca * 0.34 * (1.0 - depth * 0.55);
      float rays = smoothstep(0.38, 0.88, fbm2(vec2(vWorldPos.x * 0.62 + uTime * 0.025, vWorldPos.y * 0.82 - uTime * 0.045)));
      uwc += vec3(0.07, 0.24, 0.26) * rays * 0.55 * (1.0 - depth * 0.65);
      uwc *= (0.72 + 0.42 * uNight) * (1.0 - 0.32 * uStorm);
      uwc += vec3(0.1, 0.22, 0.34) * uFlash * 0.4;
      col = mix(col, uwc, uw);
      alpha = mix(alpha, 0.975, uw);
    }
  }
  fragColor = vec4(max(col, 0.0), clamp(alpha, 0.0, 0.98));
}`;

// --- Lathe props: cork, orange binding, polished brass ----------------------
const PROP_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;
layout(location=3) in vec4 aMat;
uniform mat4 uViewProj;
out vec3 vWorldPos, vNormal;
out vec4 vColor, vMat;
void main(){
  vWorldPos = aPos; vNormal = aNormal; vColor = aColor; vMat = aMat;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const PROP_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos, vNormal;
in vec4 vColor, vMat;
out vec4 fragColor;
uniform vec3 uCamPos, uSunDir, uSunColor, uSkyColor, uGroundColor;
uniform float uTime, uFlash, uNight;
uniform int uNumLights;
uniform vec4 uLightPos[12];
uniform vec4 uLightColor[12];
${GLSL_NOISE}
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 base = vColor.rgb;
  float rough = vMat.x, metal = vMat.y, pattern = vMat.z;
  if (pattern > 0.5 && pattern < 1.5) {
    float n1 = noise3(vWorldPos * 15.0);
    float n2 = noise3(vWorldPos * 44.0 + 5.0);
    float n3 = fbm3(vWorldPos * 4.5 + 2.0);
    float pore = smoothstep(0.52, 0.76, n1 * 0.6 + n2 * 0.56);
    base *= 0.78 + 0.46 * n3;
    base = mix(base, base * vec3(0.3, 0.2, 0.13), pore * 0.78);
    base *= 0.92 + 0.15 * sin(vWorldPos.x * 22.0 + n3 * 9.0);
    base = mix(base, vec3(0.78, 0.58, 0.36), smoothstep(0.62, 0.9, n3) * 0.28);
    rough = 0.94;
  } else if (pattern > 1.5 && pattern < 2.5) {
    float ang = atan(vWorldPos.z, vWorldPos.y);
    float weave = sin(vWorldPos.x * 128.0 + ang * 17.0) * sin(ang * 58.0 - vWorldPos.x * 32.0);
    float cord = sin(ang * 128.0 + vWorldPos.x * 14.0);
    base *= 0.85 + 0.15 * weave;
    base = mix(base, base * 1.2 + vec3(0.055, 0.02, 0.0), smoothstep(0.25, 0.9, weave) * 0.42);
    base *= 0.95 + 0.05 * cord;
    rough = 0.82;
  } else if (pattern > 2.5) {
    rough = 0.2; metal = 0.96;
    base *= 0.92 + 0.1 * noise3(vWorldPos * 26.0);
  }
  vec3 F0 = mix(vec3(0.04), base, metal);
  vec3 lit = vec3(0.0);
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 H = normalize(uSunDir + V);
  float sp = pow(max(dot(N, H), 0.0), mix(180.0, 14.0, rough)) * mix(0.05, 0.95, metal);
  lit += (base * (1.0 - metal) * (ndl * 0.85 + 0.15) + F0 * sp * 1.8 * ndl) * uSunColor;
  float hemi = 0.5 + 0.5 * N.y;
  lit += base * (1.0 - metal * 0.4) * mix(uGroundColor, uSkyColor, hemi) * 0.95;
  if (metal > 0.02) {
    vec3 R = reflect(-V, N);
    vec3 env = mix(uGroundColor * 1.6, uSkyColor * 1.25, clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
    env += vec3(0.6, 0.2, 0.08) * smoothstep(0.2, 1.0, -R.x * 0.5 + 0.5) * 0.4;
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    lit += env * F0 * (0.38 + 0.8 * fres) * metal * 2.35;
  }
  for (int i = 0; i < 12; i++) {
    if (i >= uNumLights) break;
    vec3 lp = uLightPos[i].xyz; float range = uLightPos[i].w;
    vec3 d = lp - vWorldPos; float dist = length(d);
    if (dist < range) {
      vec3 L = d / max(dist, 1e-4);
      float att = pow(clamp(1.0 - dist / range, 0.0, 1.0), 2.0) / (1.0 + dist * dist * 0.45);
      float nl = max(dot(N, L), 0.0);
      vec3 Hp = normalize(L + V);
      float spp = pow(max(dot(N, Hp), 0.0), mix(160.0, 12.0, rough)) * mix(0.1, 1.0, metal);
      lit += (base * (1.0 - metal) * nl + F0 * spp * 1.6) * uLightColor[i].rgb * att * 6.5;
    }
  }
  lit += base * vec3(0.55, 0.72, 1.0) * uFlash * 0.28;
  fragColor = vec4(max(lit, 0.0), 1.0);
}`;

// --- Basin (sand bed hugging the lower glass) -------------------------------
const BASIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
uniform mat4 uViewProj;
out vec3 vWorldPos, vNormal;
void main(){ vWorldPos = aPos; vNormal = aNormal; gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const BASIN_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos, vNormal;
out vec4 fragColor;
uniform vec3 uCamPos, uSunDir, uSunColor, uSkyColor, uGroundColor, uBasinDeep, uBasinSand, uUnderTint;
uniform float uTime, uFlash, uUnderLight, uWaterLevel;
uniform int uNumLights;
uniform vec4 uLightPos[12];
uniform vec4 uLightColor[12];
${GLSL_NOISE}
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float n1 = fbm3(vWorldPos * 2.2 + 3.0);
  float n2 = noise3(vWorldPos * 8.5 + 7.0);
  float depth = clamp((uWaterLevel - vWorldPos.y) / 3.9, 0.0, 1.0);
  vec3 base = mix(uBasinDeep, uBasinSand, smoothstep(0.34, 0.74, n1 * 0.72 + n2 * 0.34));
  base *= 0.86 + 0.3 * n2;
  // pebbles / dark patches
  float blotch = smoothstep(0.55, 0.8, fbm3(vWorldPos * 4.4 + 11.0));
  base = mix(base, uBasinDeep * 0.7, blotch * 0.45);
  vec3 lit = vec3(0.0);
  float ndl = max(dot(N, uSunDir), 0.0);
  lit += base * (uSunColor * ndl * 0.55 + mix(uGroundColor, uSkyColor, 0.5 + 0.5 * N.y) * 0.9);
  for (int i = 0; i < 12; i++) {
    if (i >= uNumLights) break;
    vec3 lp = uLightPos[i].xyz; float range = uLightPos[i].w;
    vec3 d = lp - vWorldPos; float dist = length(d);
    if (dist < range) {
      vec3 L = d / max(dist, 1e-4);
      float att = pow(clamp(1.0 - dist / range, 0.0, 1.0), 2.0) / (1.0 + dist * dist * 0.42);
      lit += base * uLightColor[i].rgb * max(dot(N, L), 0.0) * att * 5.0;
    }
  }
  float ca = caustic(vWorldPos.xz + vec2(uTime * 0.07, -uTime * 0.045), uTime);
  vec3 absorb = exp(-depth * vec3(0.58, 0.15, 0.085) * 1.8);
  lit = mix(lit * vec3(0.48, 0.85, 0.98), lit * absorb, 0.8);
  lit += base * vec3(0.24, 0.92, 0.92) * ca * (0.35 + 0.65 * max(N.y, 0.0)) * uUnderLight * (1.0 - depth * 0.42) * 0.82;
  lit += base * vec3(0.007, 0.052, 0.072) * (1.0 - depth * 0.35) * uUnderLight;
  lit += base * vec3(0.55, 0.72, 1.0) * uFlash * 0.25;
  fragColor = vec4(max(lit, 0.0), 1.0);
}`;

// --- Volumetric light cones -------------------------------------------------
const BEAM_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in mat4 aModel;
layout(location=6) in vec4 aColor;
layout(location=7) in vec4 aParams;
uniform mat4 uViewProj;
out vec3 vWorldPos, vNormal;
out vec4 vColor, vParams;
out float vAxial;
void main(){
  vec4 wp = aModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(aModel) * aNormal);
  vColor = aColor; vParams = aParams;
  vAxial = -aPos.y;
  gl_Position = uViewProj * wp;
}`;

const BEAM_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos, vNormal;
in vec4 vColor, vParams;
in float vAxial;
out vec4 fragColor;
uniform vec3 uCamPos;
uniform float uTime;
${GLSL_NOISE}
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float facing = abs(dot(N, V));
  float axial = clamp(vAxial, 0.0, 1.0);
  float fade = pow(max(0.0, 1.0 - axial), 1.35) * smoothstep(0.0, 0.07, axial);
  float edge = pow(facing, 1.5);
  float dust = 0.72 + 0.28 * noise3(vWorldPos * 2.6 + vec3(0.0, -uTime * 0.55, 0.0));
  float a = fade * edge * dust * vColor.a * vParams.x;
  fragColor = vec4(vColor.rgb * a * 1.15, a);
}`;

// --- Billboard particles ----------------------------------------------------
const PART_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aCenter;
layout(location=2) in vec2 aSize;
layout(location=3) in vec4 aColor;
layout(location=4) in vec4 aParams;
uniform mat4 uViewProj;
uniform vec3 uCamRight, uCamUp;
out vec2 vUV;
out vec4 vColor;
out vec4 vParams;
void main(){
  float rot = aParams.x, shape = aParams.y;
  vec2 c = aPos.xy;
  vec2 uv = c * 2.0;
  vec2 q = vec2(c.x * aSize.x, c.y * aSize.y);
  float cs = cos(rot), sn = sin(rot);
  vec2 qr = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  vec3 wp;
  if ((shape > 2.5 && shape < 3.5) || (shape > 5.5 && shape < 6.5)) {
    wp = aCenter + vec3(qr.x, 0.0, qr.y);
  } else {
    wp = aCenter + uCamRight * qr.x + uCamUp * qr.y;
  }
  vUV = uv; vColor = aColor; vParams = aParams;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

const PART_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in vec4 vColor, vParams;
out vec4 fragColor;
${GLSL_NOISE}
void main(){
  float shape = vParams.y, seed = vParams.z;
  float r = length(vUV);
  float a = 0.0;
  vec3 col = vColor.rgb;
  if (shape < 0.5) {
    a = exp(-r * r * 4.2) * (1.0 - smoothstep(0.82, 1.0, r));
  } else if (shape < 1.5) {
    a = exp(-r * r * 15.0) + exp(-r * r * 4.0) * 0.22;
    a *= 1.0 - smoothstep(0.82, 1.0, r);
  } else if (shape < 2.5) {
    float lx = 1.0 - smoothstep(0.0, 0.55, abs(vUV.x));
    float ly = 1.0 - smoothstep(0.5, 1.0, abs(vUV.y));
    a = lx * lx * ly;
  } else if (shape < 3.5) {
    float ring = 1.0 - smoothstep(0.0, 0.14, abs(r - 0.78));
    float ring2 = 1.0 - smoothstep(0.0, 0.1, abs(r - 0.46));
    float n = noise2(vUV * 4.2 + seed * 9.0);
    a = (ring * 0.92 + ring2 * 0.32) * smoothstep(0.22, 0.66, n + 0.32) * (1.0 - smoothstep(0.9, 1.0, r));
  } else if (shape < 4.5) {
    float n = noise2(vUV * 2.2 + seed * 13.0);
    float n2 = noise2(vUV * 5.3 - seed * 7.0);
    a = (1.0 - smoothstep(0.22, 1.0, r + (n - 0.5) * 0.46)) * (0.5 + 0.5 * n2);
  } else if (shape < 5.5) {
    float rim = smoothstep(0.52, 0.82, r) * (1.0 - smoothstep(0.86, 1.0, r));
    float hl = exp(-pow(length(vUV - vec2(-0.32, 0.34)) * 5.2, 2.0));
    a = rim * 0.85 + hl * 0.95 + 0.07 * (1.0 - smoothstep(0.0, 1.0, r));
  } else if (shape < 6.5) {
    float n = noise2(vUV * 2.7 + seed * 11.0);
    float n2 = noise2(vUV * 5.8 - seed * 4.0);
    a = (1.0 - smoothstep(0.12, 1.0, r + (n - 0.5) * 0.55)) * (0.42 + 0.58 * n2);
  } else if (shape < 7.5) {
    float n = noise2(vUV * 3.1 + seed * 17.0);
    a = pow(max(0.0, 1.0 - r - (n - 0.5) * 0.35), 1.6) * (0.68 + 0.32 * n);
    col = mix(col, vec3(1.0, 0.92, 0.7), (1.0 - smoothstep(0.0, 0.55, r)) * 0.6);
  } else {
    a = 1.0 - smoothstep(0.35, 1.0, r);
  }
  a = clamp(a, 0.0, 1.0) * vColor.a;
  if (a < 0.003) discard;
  fragColor = vec4(max(col, 0.0), a);
}`;

// --- Post-processing --------------------------------------------------------
const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 o;
uniform sampler2D uScene;
uniform float uThreshold, uIntensity;
void main(){
  vec3 c = texture(uScene, vUV).rgb;
  float br = max(c.r, max(c.g, c.b));
  float k = max(0.0, br - uThreshold) / max(br, 1e-4);
  o = vec4(c * k * uIntensity, 1.0);
}`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uDir;
void main(){
  vec3 c = texture(uTex, vUV).rgb * 0.227027;
  c += (texture(uTex, vUV + uDir * 1.384615).rgb + texture(uTex, vUV - uDir * 1.384615).rgb) * 0.316216;
  c += (texture(uTex, vUV + uDir * 3.230769).rgb + texture(uTex, vUV - uDir * 3.230769).rgb) * 0.070270;
  o = vec4(c, 1.0);
}`;

const COMP_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 o;
uniform sampler2D uScene, uBloom;
uniform float uBloomStrength, uExposure, uTime, uFlash, uVignette;
uniform vec2 uRes;
${GLSL_NOISE}
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec3 c = texture(uScene, vUV).rgb;
  vec3 bloom = texture(uBloom, vUV).rgb;
  c += bloom * uBloomStrength;
  c *= uExposure;
  c = aces(c);
  // gentle contrast and saturation
  c = pow(c, vec3(1.0 / 2.2));
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(lum), c, 1.09);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  vec2 q = (vUV - 0.5) * vec2(1.0, 1.05);
  float vig = 1.0 - smoothstep(0.28, 0.82, length(q));
  c *= mix(1.0 - 0.34 * uVignette, 1.0, vig);
  c += (hash12(vUV * uRes + fract(uTime) * 71.0) - 0.5) * 0.016;
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
