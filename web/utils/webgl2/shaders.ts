// GLSL ES 3.00 shaders for Elite: The New Kind WebGL2 Engine

export const SHIP_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aMat;
layout(location = 4) in vec2 aUv;

uniform mat4 uProj;
uniform mat3 uModelRot;
uniform vec3 uModelPos;
uniform float uTime;

out vec3 vNormal;
out vec3 vColor;
out vec3 vViewPos;
out vec3 vLocalPos;
out float vMat;
out vec2 vUv;

void main() {
  vec3 pos = aPos;
  // Animate thruster plasma exhaust cone apex with flickering length pulse + lateral turbulence
  if (aMat > 1.5 && aMat < 2.5 && aUv.x < -0.5 && aUv.y > 0.75) {
    float phase = aPos.x * 0.23 + aPos.y * 0.19;
    float pulse = 1.0 + 0.18 * sin(uTime * 31.0 + phase) + 0.10 * sin(uTime * 47.0 - phase * 1.7);
    pos.z -= 4.2 * (pulse - 0.85);
    pos.x += sin(uTime * 37.0 + phase * 1.3) * 1.15;
    pos.y += cos(uTime * 41.0 + phase * 0.9) * 1.15;
  }
  vec3 viewPos = uModelRot * pos + uModelPos;
  vViewPos = viewPos;
  vLocalPos = pos;
  vNormal = normalize(uModelRot * aNormal);
  vColor = aColor;
  vMat = aMat;
  vUv = aUv;
  gl_Position = uProj * vec4(viewPos, 1.0);
}
`;

export const SHIP_FRAG = `#version 300 es
precision highp float;

in vec3 vNormal;
in vec3 vColor;
in vec3 vViewPos;
in vec3 vLocalPos;
in float vMat;
in vec2 vUv;

uniform vec3 uLightDir;
uniform int uDepthOnly;
uniform int uFlatMode;
uniform float uTime;
uniform sampler2D uAtlas;
uniform sampler2D uAtlasMask;
uniform int uUseAtlas;
uniform float uCloakAlpha;

out vec4 fragColor;

vec3 applyHullBump(
  vec3 baseN,
  vec2 bumpXY,
  float strength,
  vec3 dp1,
  vec3 dp2,
  vec2 duv1,
  vec2 duv2
) {
  float uvDet = duv1.x * duv2.y - duv1.y * duv2.x;
  if (abs(uvDet) < 1e-8) return baseN;

  float uvFootprint = max(length(duv1), length(duv2));
  float bumpFade = 1.0 - smoothstep(0.004, 0.025, uvFootprint);
  if (bumpFade <= 0.001) return baseN;

  float invDet = 1.0 / uvDet;
  vec3 T = (dp1 * duv2.y - dp2 * duv1.y) * invDet;
  vec3 B = (dp2 * duv1.x - dp1 * duv2.x) * invDet;

  float tLen2 = dot(T, T);
  float bLen2 = dot(B, B);
  if (tLen2 < 1e-8 || bLen2 < 1e-8) return baseN;

  T *= inversesqrt(tLen2);
  B *= inversesqrt(bLen2);
  float s = strength * bumpFade;
  return normalize(baseN + (T * bumpXY.x + B * bumpXY.y) * s);
}

void main() {
  if (uDepthOnly == 1) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Evaluate screen-space derivatives unconditionally (GLSL ES 3.00 spec-safe across mobile GPUs)
  vec3 dp1 = dFdx(vViewPos);
  vec3 dp2 = dFdy(vViewPos);
  vec2 duv1 = dFdx(vUv);
  vec2 duv2 = dFdy(vUv);

  bool hasAtlas = (uUseAtlas == 1 && vUv.x >= 0.0);

  // Sample 4-view projected SVG texture atlas (negative UV sentinel = procedural 3D thruster cones)
  vec3 baseCol = hasAtlas
    ? texture(uAtlas, vUv).rgb
    : vColor;

  if (uFlatMode == 1) {
    fragColor = vec4(baseCol, 1.0);
    return;
  }

  // Material 4: Pitch-black docking bay interior (preserve golden SVG rim border)
  if (vMat > 3.5 && dot(baseCol, baseCol) < 0.015) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Packed dark-line PBR material map: R=bumpX, G=bumpY, B=height/AO, A=specMask
  vec4 matMap = hasAtlas
    ? texture(uAtlasMask, vUv)
    : vec4(0.5, 0.5, 1.0, 1.0);
  vec2 bumpXY = matMap.rg * 2.0 - 1.0;
  float height = matMap.b;
  float specMask = matMap.a;

  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLightDir);
  vec3 V = normalize(-vViewPos);
  vec3 H = normalize(L + V);

  float ndl = dot(N, L);
  float ndv = max(dot(N, V), 0.0);
  float ndh = max(dot(N, H), 0.0);

  // Material 2: Turbulent animated emissive ion/plasma thruster core & 3D exhaust plume cone
  if (vMat > 1.5 && vMat < 2.5) {
    float axialT = (vUv.x < -0.5) ? clamp(vUv.y, 0.0, 1.0) : 0.35;
    // Scrolling plasma turbulence waves moving backward along exhaust axis (-Z)
    float w1 = sin(vLocalPos.z * 0.48 + uTime * 30.0 + sin(vLocalPos.x * 0.55 + uTime * 16.0) * 1.35);
    float w2 = sin(vLocalPos.y * 0.62 - uTime * 23.0 + vLocalPos.z * 0.72 + uTime * 19.0);
    float diamond = 0.5 + 0.5 * sin(axialT * 18.0 - uTime * 34.0 + vLocalPos.x * 0.12);
    float turb = 0.80 + 0.22 * w1 + 0.14 * w2;
    float core = pow(ndv, 1.15);

    // Incandescent throat -> saturated plasma mid-cone -> flickering bright shock-diamond tip
    float heat = clamp((1.0 - axialT * 0.72) * 0.78 + core * 0.52 + diamond * 0.26 * axialT, 0.0, 1.35);
    vec3 whiteHot = vec3(1.0, 0.96, 0.82);
    vec3 plasma = mix(baseCol * (1.18 + 0.28 * diamond), whiteHot, smoothstep(0.55, 1.15, heat));
    vec3 col = plasma * turb + baseCol * 0.25 * (1.0 - axialT * 0.35);
    if (uCloakAlpha < 0.99) {
      float scan = 0.72 + 0.28 * sin(gl_FragCoord.y * 0.65 + uTime * 28.0);
      fragColor = vec4(clamp(mix(col, vec3(0.32, 0.82, 1.0), 0.55) * scan, 0.0, 1.0), clamp(uCloakAlpha * 0.65 * scan, 0.03, 0.75));
      return;
    }
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

  // Material 3: Matte weathered asteroid / boulder / mineral rock
  if (vMat > 2.5 && vMat < 3.5) {
    if (hasAtlas) {
      N = applyHullBump(N, bumpXY, 1.4, dp1, dp2, duv1, duv2);
      ndl = dot(N, L);
    }
    float cavityAO = mix(0.68, 1.0, height);
    float diffuse = (0.52 + 0.54 * max(ndl, -0.18)) * cavityAO;
    float bounce = max(-ndl, 0.0) * 0.10 * cavityAO;
    vec3 col = baseCol * diffuse + vec3(0.04, 0.05, 0.07) * bounce;
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

  // Material 1: Glossy tinted cockpit canopy glass (dark frame mullions stay matte & bumped)
  if (vMat > 0.5 && vMat < 1.5) {
    if (hasAtlas) {
      N = applyHullBump(N, bumpXY, 0.7, dp1, dp2, duv1, duv2);
      ndl = dot(N, L);
      ndv = max(dot(N, V), 0.0);
      ndh = max(dot(N, H), 0.0);
    }
    float cavityAO = mix(0.65, 1.0, height);
    float diffuse = (0.66 + 0.34 * max(ndl, -0.1)) * cavityAO;
    float spec = pow(ndh, mix(8.0, 64.0, specMask)) * 0.80 * specMask;
    float fresnel = pow(1.0 - ndv, 2.2) * 0.40 * specMask;
    vec3 skyTint = vec3(0.78, 0.94, 1.0);
    vec3 col = baseCol * diffuse + skyTint * (spec + fresnel);
    if (uCloakAlpha < 0.99) {
      float edgeGlow = pow(1.0 - ndv, 1.8);
      float scan = 0.72 + 0.28 * sin(gl_FragCoord.y * 0.65 + uTime * 28.0);
      col = mix(col, vec3(0.32, 0.82, 1.0) * (0.65 + 0.75 * edgeGlow), 0.55) * scan;
      fragColor = vec4(clamp(col, 0.0, 1.0), clamp(uCloakAlpha * (0.55 + 0.65 * edgeGlow) * scan, 0.04, 0.88));
      return;
    }
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

  // Material 0: PBR-inspired brushed metallic spacecraft hull alloy with engraved matte seams
  if (hasAtlas) {
    N = applyHullBump(N, bumpXY, 1.25, dp1, dp2, duv1, duv2);
    ndl = dot(N, L);
    ndv = max(dot(N, V), 0.0);
    ndh = max(dot(N, H), 0.0);
  }

  float cavityAO = mix(0.60, 1.0, height);
  float keyLight = (0.72 + 0.36 * ndl) * cavityAO;
  float fillLight = max(-ndl, 0.0) * 0.08 * cavityAO;
  // Dark panel lines are high-roughness matte (zero white specular / rim glare)
  float shininess = mix(6.0, 42.0, specMask);
  float spec = pow(ndh, shininess) * 0.34 * specMask;
  float rim = pow(1.0 - ndv, 2.8) * 0.17 * specMask * mix(0.25, 1.0, height);

  vec3 specTint = mix(vec3(1.0), baseCol, 0.34);
  vec3 col = baseCol * keyLight + vec3(0.06, 0.09, 0.15) * fillLight + specTint * spec + vec3(0.75, 0.86, 1.0) * rim;
  if (uCloakAlpha < 0.99) {
    float edgeGlow = pow(1.0 - ndv, 1.8);
    float scan = 0.72 + 0.28 * sin(gl_FragCoord.y * 0.65 + uTime * 28.0);
    vec3 cloakTint = vec3(0.32, 0.82, 1.0);
    col = mix(col, cloakTint * (0.65 + 0.75 * edgeGlow), 0.55) * scan;
    fragColor = vec4(clamp(col, 0.0, 1.0), clamp(uCloakAlpha * (0.55 + 0.65 * edgeGlow) * scan, 0.04, 0.88));
    return;
  }
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// General 3D/2D line & triangle color shader (wireframes, lasers, motion dust streaks, HUD)
export const LINE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;

uniform mat4 uTransform;
uniform float uDepthBias;

out vec4 vColor;

void main() {
  vColor = aColor;
  vec4 clip = uTransform * vec4(aPos, 1.0);
  clip.z -= uDepthBias * clip.w;
  gl_Position = clip;
}
`;

export const LINE_FRAG = `#version 300 es
precision highp float;

in vec4 vColor;
out vec4 fragColor;

void main() {
  fragColor = vColor;
}
`;

// Point sprite shader for deep-space celestial stars & 3D explosion sparks
export const POINT_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
layout(location = 2) in float aSize;

uniform mat4 uProj;
uniform float uPixelRatio;

out vec4 vColor;

void main() {
  vColor = aColor;
  gl_Position = uProj * vec4(aPos, 1.0);
  gl_PointSize = aSize * uPixelRatio;
}
`;

export const POINT_FRAG = `#version 300 es
precision highp float;

in vec4 vColor;
uniform int uSoftGlow;

out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c) * 2.0;
  if (d > 1.0) discard;

  if (uSoftGlow == 2) {
    // Lamp-post optical glare: tight hot core + exponential bloom + subtle 4-point diffraction cross
    vec2 ac = abs(c) * 2.0;
    float core = exp(-d * d * 20.0);
    float halo = pow(max(0.0, 1.0 - d), 2.5) * 0.52;
    float hStreak = exp(-ac.y * 26.0) * exp(-ac.x * 2.6) * 0.62;
    float vStreak = exp(-ac.x * 30.0) * exp(-ac.y * 4.2) * 0.28;
    float intensity = core + halo + hStreak + vStreak;
    vec3 tint = mix(vColor.rgb, vec3(1.0, 0.98, 0.94), clamp(core * 0.9 + hStreak * 0.32, 0.0, 1.0));
    fragColor = vec4(tint, clamp(vColor.a * intensity, 0.0, 1.0));
    return;
  }

  float alpha = uSoftGlow == 1
    ? smoothstep(1.0, 0.1, d)
    : smoothstep(1.0, 0.55, d);

  fragColor = vec4(vColor.rgb, vColor.a * alpha);
}
`;

// Fullscreen / Billboard Quad Vertex Shader for Raycasted / SDF Planet & Sun
export const QUAD_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aQuad; // -1..+1

uniform vec2 uCenterNDC;
uniform vec2 uHalfSizeNDC;

out vec2 vLocal; // -1..+1 inside the quad
out vec2 vNdc;   // -1..+1 clip/NDC coordinates

void main() {
  vLocal = aQuad;
  vec2 pos = uCenterNDC + aQuad * uHalfSizeNDC;
  vNdc = pos;
  gl_Position = vec4(pos, 0.995, 1.0);
}
`;

// True 3D Perspective Ray-Sphere + Procedural FBM Planet Shader (supports all 4 Elite planet styles!)
export const PLANET_FRAG = `#version 300 es
precision highp float;

in vec2 vLocal;
in vec2 vNdc;

uniform int uStyle;        // 0: Wireframe, 1: Green, 2: SNES, 3: Fractal
uniform float uSeed;
uniform mat3 uPlanetRot;   // Inverse (transpose) of planet view-space orientation matrix
uniform vec3 uLightDir;    // View-space sunlight direction locked to planet world frame
uniform float uQuadMargin; // Outer glow radius ratio (e.g. 1.42 so atmosphere halo never clips)
uniform vec3 uPlanetDir;   // Unit vector from camera to planet center in view space
uniform float uSinRadius;  // Planet radius / distance (sin of angular radius)
uniform vec2 uProjScale;   // (sx, sy) from projection matrix
uniform float uCyOffsetNDC;

out vec4 fragColor;

// Fast 3D hash & value noise for deterministic fractal continents
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    v += amp * noise3D(p);
    p = p * 2.07 + vec3(13.1, 7.7, 5.3);
    amp *= 0.5;
  }
  return v;
}

void main() {
  // Exact 3D view-space ray through this pixel (+Z forward)
  vec3 rayDir = normalize(vec3(
    vNdc.x / uProjScale.x,
    (vNdc.y - uCyOffsetNDC) / uProjScale.y,
    1.0
  ));

  float b = dot(uPlanetDir, rayDir);
  if (b <= 0.0) discard;

  // Precision-safe angular offset from planet center (no float32 cancellation even for distant planets)
  vec3 perpCross = cross(uPlanetDir, rayDir);
  float sinTheta = length(perpCross);
  float d = sinTheta / uSinRadius;

  // Outer atmospheric rim halo (Styles 1, 2, 3)
  if (d > 1.0) {
    if (uStyle == 0 || d > uQuadMargin) discard;
    float outerFade = smoothstep(uQuadMargin, uQuadMargin * 0.86, d);
    float halo = exp(-(d - 1.0) * 14.0) * 0.48 * outerFade;
    if (halo < 0.002) discard;
    vec3 haloCol = uStyle == 1 ? vec3(0.24, 0.95, 0.40) : vec3(0.36, 0.72, 1.0);
    fragColor = vec4(haloCol, halo);
    return;
  }

  // Exact 3D view-space sphere surface normal at ray-sphere hit point
  float ndv = sqrt(max(0.0, 1.0 - d * d));
  vec3 N = normalize(cross(perpCross, rayDir) / uSinRadius - rayDir * ndv);
  vec3 localN = normalize(uPlanetRot * N);

  if (uStyle == 0) {
    // Wireframe Planet: crisp anti-aliased sphere outline + seam-free latitude/longitude meridians
    float fw = max(fwidth(d), 0.002);
    float rim = smoothstep(1.0 - fw * 2.2, 1.0 - fw * 0.4, d);

    float lat = asin(clamp(localN.y, -1.0, 1.0)); // -pi/2 .. pi/2
    float lon = atan(localN.x, localN.z);         // -pi .. pi

    float latWave = abs(sin(lat * 6.0));
    float lonWave = abs(sin(lon * 6.0));
    float latLines = latWave / max(fwidth(latWave), 0.001);
    float lonLines = lonWave / max(fwidth(lonWave), 0.001);
    float grid = max(1.0 - smoothstep(0.0, 1.35, latLines), 1.0 - smoothstep(0.0, 1.35, lonLines)) * 0.58;

    float alpha = max(rim, grid);
    // Solid black disc occludes stars behind wireframe planet
    vec3 wireCol = mix(vec3(0.35, 0.85, 1.0), vec3(1.0, 1.0, 1.0), rim);
    fragColor = vec4(wireCol * alpha, 1.0);
    return;
  }

  float rawNdl = dot(N, uLightDir);
  float ndl = max(rawNdl, 0.0);
  float wrap = clamp((rawNdl + 0.14) / 1.14, 0.0, 1.0);
  float lighting = 0.15 + 0.93 * pow(wrap, 0.85);
  float fresnel = pow(1.0 - ndv, 3.0);

  vec3 albedo = vec3(0.15, 0.72, 0.25);

  if (uStyle == 1) {
    // Classic BBC/TNK Green Planet
    albedo = vec3(0.16, 0.76, 0.28);
  } else if (uStyle == 2) {
    // SNES Banded Planet (authentic Elite:TNK horizontal bands on true 3D sphere)
    float y = localN.y * 0.5 + 0.5;
    float band = sin(y * 28.0 + uSeed * 0.1) * 0.5 + 0.5;
    if (abs(localN.y) > 0.82) {
      albedo = vec3(0.88, 0.95, 1.0); // Polar caps
    } else if (abs(localN.y) > 0.62) {
      albedo = mix(vec3(0.15, 0.38, 0.72), vec3(0.35, 0.65, 0.85), band);
    } else {
      albedo = mix(vec3(0.14, 0.58, 0.26), vec3(0.82, 0.68, 0.36), smoothstep(0.35, 0.75, band));
    }
  } else {
    // Style 3: Real-time 3D Fractal Continents & Oceans (FBM on sphere)
    vec3 seedOffset = vec3(
      fract(uSeed * 0.173) * 41.0,
      fract(uSeed * 0.317) * 41.0,
      fract(uSeed * 0.619) * 41.0
    );
    float h = fbm(localN * 3.1 + seedOffset);
    float polar = abs(localN.y) + (h - 0.5) * 0.22;

    if (polar > 0.86) {
      albedo = vec3(0.92, 0.96, 1.0); // Polar ice
    } else if (h > 0.53) {
      float elev = smoothstep(0.53, 0.78, h);
      albedo = mix(vec3(0.16, 0.62, 0.24), vec3(0.58, 0.52, 0.34), elev);
      if (h > 0.74) albedo = mix(albedo, vec3(0.9, 0.92, 0.95), smoothstep(0.74, 0.84, h));
    } else {
      float depth = smoothstep(0.28, 0.53, h);
      albedo = mix(vec3(0.04, 0.14, 0.44), vec3(0.12, 0.38, 0.78), depth);
    }
  }

  vec3 atmoColor = uStyle == 1 ? vec3(0.3, 1.0, 0.45) : vec3(0.42, 0.76, 1.0);
  vec3 finalCol = albedo * lighting + atmoColor * fresnel * (0.35 + 0.55 * ndl);

  // Pixel-exact anti-aliased sphere limb blending seamlessly into the outer atmospheric glow
  float fw = max(fwidth(d), 0.0015);
  float edge = 1.0 - smoothstep(1.0 - fw * 1.5, 1.0, d);
  vec3 haloCol = uStyle == 1 ? vec3(0.24, 0.95, 0.40) : vec3(0.36, 0.72, 1.0);
  vec3 outCol = mix(haloCol, finalCol, edge);
  float outAlpha = mix(0.48, 1.0, edge);
  fragColor = vec4(outCol, outAlpha);
}
`;

// Volumetric SDF Sun Shader with animated solar plasma & corona
export const SUN_FRAG = `#version 300 es
precision highp float;

in vec2 vLocal;
uniform float uTime;
uniform int uWireframe;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  float d = length(vLocal);
  if (d > 1.0) discard;

  if (uWireframe == 1) {
    // Classic crisp white wireframe Sun circle (matches planet style 0 + occludes stars inside)
    float coreRadius = 0.56;
    if (d > coreRadius + 0.08) discard;

    float fw = max(fwidth(d), 0.002);
    float rim = 1.0 - smoothstep(fw * 0.6, fw * 2.4, abs(d - coreRadius));

    if (d > coreRadius) {
      if (rim <= 0.01) discard;
      fragColor = vec4(vec3(rim), rim);
      return;
    }

    // Subtle classic Elite flickering horizontal solar shimmer inside the crisp white disc
    float innerRim = (1.0 - smoothstep(fw * 0.6, fw * 2.0, abs(d - coreRadius * 0.78))) * 0.3;
    float scan = sin(vLocal.y * 85.0);
    float flicker = noise2D(vec2(floor(vLocal.y * 14.0), floor(uTime * 10.0)));
    float chord = sqrt(max(0.0, coreRadius * coreRadius - vLocal.y * vLocal.y));
    float barMask = step(abs(vLocal.x), chord * (0.45 + 0.48 * flicker));
    float bars = step(0.55, scan) * barMask * 0.22;

    float bright = clamp(max(rim, max(innerRim, bars)), 0.0, 1.0);
    // Solid black interior occludes stars behind the Sun disc
    fragColor = vec4(vec3(bright), 1.0);
    return;
  }

  float angle = atan(vLocal.y, vLocal.x);
  float rays = noise2D(vec2(angle * 4.5, uTime * 0.35)) * 0.14 +
               noise2D(vec2(angle * 11.0 - uTime * 0.4, 2.0)) * 0.07;

  // Core disk at d <= 0.52, corona radiating out to d = 1.0
  float coreRadius = 0.52;
  if (d < coreRadius) {
    float rNorm = d / coreRadius;
    float gran = noise2D(vLocal * 10.0 + vec2(uTime * 0.25, -uTime * 0.18));
    vec3 coreCol = mix(vec3(1.0, 1.0, 0.96), vec3(1.0, 0.88, 0.35), rNorm * 0.85 + gran * 0.15);
    fragColor = vec4(coreCol, 1.0);
    return;
  }

  float t = clamp((d - coreRadius) / (1.0 - coreRadius), 0.0, 1.0);
  float corona = exp(-t * (4.2 - rays * 6.0)) * (1.0 - t);
  vec3 col = mix(vec3(1.0, 0.72, 0.15), vec3(1.0, 0.28, 0.02), t);
  float coronaAlpha = clamp(corona * 1.4, 0.0, 1.0);
  // Premultiplied RGB preserves the exact luminous corona while occluding stars behind the solar disk & dense inner corona
  vec3 coronaRgb = col * (1.2 * corona) * coronaAlpha;
  float occlude = clamp(corona * 1.15, 0.0, 1.0);
  fragColor = vec4(coronaRgb, occlude);
}
`;
