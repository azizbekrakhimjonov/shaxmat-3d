import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type PieceType = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';
export type PieceColor = 'w' | 'b';

export const PIECE_SCALE_MULT: Record<PieceType, number> = {
  pawn: 0.80,
  rook: 0.88,
  knight: 0.86,
  bishop: 0.87,
  queen: 0.91,
  king: 0.95,
};

export const PIECE_HEIGHTS_ENHANCED: Record<PieceType, number> = {
  pawn: 0.34,
  rook: 0.48,
  knight: 0.46,
  bishop: 0.49,
  queen: 0.53,
  king: 0.60,
};

export interface PieceMaterialSuite {
  whitePieceMat: THREE.MeshPhysicalMaterial;
  blackPieceMat: THREE.MeshPhysicalMaterial;
  whiteDetailStoneMat: THREE.MeshPhysicalMaterial;
  blackDetailStoneMat: THREE.MeshPhysicalMaterial;
  whiteGoldTrimMat: THREE.MeshPhysicalMaterial;
  blackGoldTrimMat: THREE.MeshPhysicalMaterial;
  forgedSteelMat: THREE.MeshPhysicalMaterial;
  whiteArcaneMat: THREE.MeshPhysicalMaterial;
  blackArcaneMat: THREE.MeshPhysicalMaterial;
  lightBoardTileMat: THREE.MeshPhysicalMaterial;
  darkBoardTileMat: THREE.MeshPhysicalMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
}

export interface PieceDesignSystem {
  materials: PieceMaterialSuite;
  attachIdentityDetails: (root: THREE.Object3D, type: PieceType, color: PieceColor) => THREE.Mesh | null;
  setLowEndQuality: (lowEnd: boolean) => void;
}

/**
 * Precomputed 256x256 tileable marble/stone noise DataTexture (computed once at init).
 * Replaces ~72 per-fragment 3D hash evaluations with fast hardware bilinear texture lookups.
 * R: smooth FBM warp, G: mid-scale mineral swirl, B: fine micro-chisel grain.
 */
function createMarbleNoiseTexture(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const fract = (v: number) => v - Math.floor(v);
  const hash2 = (x: number, y: number, s: number) =>
    fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123);

  const periodicNoise = (u: number, v: number, period: number, seed: number) => {
    const gx = u * period;
    const gy = v * period;
    const x0 = Math.floor(gx) % period;
    const y0 = Math.floor(gy) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = hash2(x0, y0, seed);
    const n10 = hash2(x1, y0, seed);
    const n01 = hash2(x0, y1, seed);
    const n11 = hash2(x1, y1, seed);
    return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fbmWarp =
        periodicNoise(u, v, 4, 1.3) * 0.55 +
        periodicNoise(u, v, 8, 5.7) * 0.30 +
        periodicNoise(u, v, 16, 11.1) * 0.15;
      const midSwirl =
        periodicNoise(u, v, 6, 19.4) * 0.60 +
        periodicNoise(u, v, 14, 27.8) * 0.40;
      const microGrain =
        periodicNoise(u, v, 32, 41.2) * 0.60 +
        periodicNoise(u, v, 64, 59.6) * 0.40;

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(fbmWarp * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(midSwirl * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(microGrain * 255)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function applyStoneShader(
  mat: THREE.MeshPhysicalMaterial,
  noiseTex: THREE.DataTexture,
  options: { isBlack: boolean; isAttachment?: boolean; isBoardTile?: boolean; isRookMasonry?: boolean }
) {
  const { isBlack, isAttachment = false, isBoardTile = false, isRookMasonry = false } = options;
  const cacheTag = `mk-chess-stone-fast-${isBlack ? 'b' : 'w'}-${isRookMasonry ? 'rook' : isAttachment ? 'att' : isBoardTile ? 'tile' : 'body'}-v5`;
  mat.customProgramCacheKey = () => cacheTag;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHeightBias = { value: isAttachment ? 1.25 : 0.0 };
    shader.uniforms.uNoiseMap = { value: noiseTex };

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vPieceLocalPos;
      varying vec3 vPieceLocalNormal;`
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vPieceLocalPos = position;
      vPieceLocalNormal = normal;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vPieceLocalPos;
      varying vec3 vPieceLocalNormal;
      uniform float uHeightBias;
      uniform sampler2D uNoiseMap;`
    );

    if (isBoardTile) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 tileUv1 = vPieceLocalPos.xz * 1.45 + vec2(0.17, 0.24);
        vec2 tileUv2 = vPieceLocalPos.xz * 4.80 + vec2(0.35, 0.11);
        vec3 n1 = texture2D(uNoiseMap, tileUv1).rgb;
        vec3 n2 = texture2D(uNoiseMap, tileUv2).rgb;
        float warp = n1.r;
        float grain = n2.b;
        vec3 sp = vPieceLocalPos * 6.5;
        float vein = pow(1.0 - abs(sin(sp.x * 2.2 + sp.z * 1.9 + warp * 5.2)), 6.0);
        float secondaryVein = pow(1.0 - abs(sin(sp.x * 4.1 - sp.z * 3.4 + n1.g * 4.5)), 8.0);
        ${
          isBlack
            ? `
            // Rich Dark Walnut / Smoked Espresso Marble Tile
            vec3 baseDark = vec3(0.175, 0.118, 0.082);
            vec3 cloudDark = vec3(0.255, 0.176, 0.125);
            vec3 veinLight = vec3(0.42, 0.31, 0.22);
            vec3 goldTrace = vec3(0.56, 0.42, 0.23);
            vec3 col = mix(baseDark, cloudDark, warp);
            col = mix(col, veinLight, vein * 0.40);
            col = mix(col, goldTrace, secondaryVein * 0.24);
            col *= mix(0.94, 1.06, grain);
            diffuseColor.rgb = col;
            `
            : `
            // Warm Cream Travertine / Ivory Marble Tile
            vec3 baseLight = vec3(0.905, 0.840, 0.725);
            vec3 cloudLight = vec3(0.795, 0.720, 0.595);
            vec3 veinDark = vec3(0.58, 0.49, 0.37);
            vec3 goldTrace = vec3(0.76, 0.62, 0.38);
            vec3 col = mix(baseLight, cloudLight, warp * 0.76);
            col = mix(col, veinDark, vein * 0.36);
            col = mix(col, goldTrace, secondaryVein * 0.22);
            col *= mix(0.95, 1.05, grain);
            diffuseColor.rgb = col;
            `
        }`
      );
      return;
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 localSamplePos = vPieceLocalPos + vec3(0.0, uHeightBias, 0.0);
      vec3 sp = localSamplePos * 3.4;
      vec2 uvA = localSamplePos.xz * 0.52 + localSamplePos.yy * vec2(0.31, -0.27);
      vec2 uvB = localSamplePos.xy * 1.45 + localSamplePos.zz * vec2(0.42, 0.58);
      vec3 texA = texture2D(uNoiseMap, uvA).rgb;
      vec3 texB = texture2D(uNoiseMap, uvB).rgb;
      float warp1 = texA.r;
      float warp2 = texA.g;
      float microGrain = texB.b;
      float fineChisel = texB.g;

      // Diagonal flowing Calacatta / Espresso-Bronze mineral veins
      float veinField = sin(sp.x * 2.6 + sp.y * 1.45 + sp.z * 2.1 + warp1 * 5.6);
      float primaryVein = pow(1.0 - abs(veinField), 7.5);
      float secondaryField = sin(sp.x * 4.8 - sp.y * 2.3 + sp.z * 3.9 + warp2 * 4.8);
      float secondaryVein = pow(1.0 - abs(secondaryField), 10.0);

      // Cheap upward bevel accent & pedestal contact AO
      float ridgeHighlight = clamp(abs(vPieceLocalNormal.y) * 0.35 + (1.0 - abs(vPieceLocalNormal.x)) * 0.15, 0.0, 0.55);
      float baseAO = smoothstep(0.01, 0.22, localSamplePos.y);
      float stoneCavity = mix(0.78, 1.0, baseAO) * mix(0.93, 1.05, fineChisel);

      ${
        isRookMasonry
          ? `
          // Carved castle ashlar masonry courses & staggered block mortar seams
          float courseVal = vPieceLocalPos.y * 8.5;
          float courseIdx = floor(courseVal);
          float courseF = fract(courseVal);
          float hGroove = 1.0 - smoothstep(0.0, 0.08, min(courseF, 1.0 - courseF));
          float ang = atan(vPieceLocalPos.z, vPieceLocalPos.x) / 6.2831853 + 0.5;
          float colVal = ang * 10.0 + mod(courseIdx, 2.0) * 0.5;
          float colF = fract(colVal);
          float vGroove = 1.0 - smoothstep(0.0, 0.06, min(colF, 1.0 - colF));
          float masonryMask = clamp(max(hGroove, vGroove * 0.85), 0.0, 1.0);
          stoneCavity *= mix(1.0, 0.62, masonryMask);
          `
          : ''
      }

      ${
        isBlack
          ? `
          // Rich Dark Espresso-Charcoal Carved Marble & Warm Bronze Veins
          vec3 deepCharcoal = vec3(0.125, 0.112, 0.100);
          vec3 espressoCloud = vec3(0.215, 0.188, 0.165);
          vec3 bronzeCalcite = vec3(0.47, 0.39, 0.30);
          vec3 goldMineral = vec3(0.66, 0.52, 0.27);
          vec3 stoneCol = mix(deepCharcoal, espressoCloud, warp1 * 0.85);
          stoneCol = mix(stoneCol, bronzeCalcite, primaryVein * 0.40);
          stoneCol = mix(stoneCol, goldMineral, secondaryVein * 0.34);
          stoneCol *= mix(0.93, 1.07, microGrain);
          stoneCol = mix(stoneCol, stoneCol * 1.16 + vec3(0.024, 0.020, 0.016), ridgeHighlight * 0.28);
          stoneCol *= stoneCavity;
          diffuseColor.rgb = stoneCol;
          `
          : `
          // Warm Creamy Ivory / Alabaster Carved Marble with Caramel Veining
          vec3 warmIvory = vec3(0.955, 0.912, 0.832);
          vec3 alabasterCloud = vec3(0.848, 0.788, 0.688);
          vec3 caramelVein = vec3(0.61, 0.50, 0.38);
          vec3 champagneVein = vec3(0.79, 0.64, 0.39);
          vec3 stoneCol = mix(warmIvory, alabasterCloud, warp1 * 0.68);
          stoneCol = mix(stoneCol, caramelVein, primaryVein * 0.44);
          stoneCol = mix(stoneCol, champagneVein, secondaryVein * 0.28);
          stoneCol *= mix(0.95, 1.04, microGrain);
          stoneCol = mix(stoneCol, vec3(0.975, 0.950, 0.905), ridgeHighlight * 0.18);
          stoneCol *= stoneCavity;
          diffuseColor.rgb = stoneCol;
          `
      }`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec2 uvR = (vPieceLocalPos.xz + vPieceLocalPos.yy * 0.7) * 2.2 + vec2(0.0, uHeightBias * 0.4);
      float rGrain = texture2D(uNoiseMap, uvR).b;
      roughnessFactor = clamp(roughnessFactor + (rGrain - 0.5) * 0.12, 0.14, 0.85);`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      vec3 viewDirW = normalize(vViewPosition);
      float rimFresnel = pow(1.0 - clamp(abs(dot(normal, viewDirW)), 0.0, 1.0), 2.8);
      ${
        isBlack
          ? `
          reflectedLight.indirectSpecular += vec3(0.28, 0.22, 0.16) * rimFresnel * 0.38;
          reflectedLight.indirectDiffuse += vec3(0.065, 0.052, 0.042) * diffuseColor.rgb;
          `
          : `
          float upperWrap = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
          reflectedLight.indirectDiffuse += vec3(0.14, 0.115, 0.088) * upperWrap * diffuseColor.rgb;
          reflectedLight.indirectSpecular += vec3(0.22, 0.19, 0.14) * rimFresnel * 0.22;
          `
      }`
    );
  };
  mat.needsUpdate = true;
}

function applyBrushedMetalShader(
  mat: THREE.MeshPhysicalMaterial,
  noiseTex: THREE.DataTexture,
  isSteel: boolean
) {
  const tag = isSteel ? 'wizard-damascus-steel-fast-v4' : 'wizard-antique-gold-fast-v4';
  mat.customProgramCacheKey = () => tag;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNoiseMap = { value: noiseTex };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vMetalPos;
      varying vec3 vMetalNormal;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vMetalPos = position;
      vMetalNormal = normal;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vMetalPos;
      varying vec3 vMetalNormal;
      uniform sampler2D uNoiseMap;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 mSample = texture2D(uNoiseMap, vMetalPos.xz * 3.5 + vMetalPos.yy * 1.4).rgb;
      float mNoise = mSample.r;
      float mBrush = mSample.b;
      ${
        isSteel
          ? `
          float damascus = 0.5 + 0.5 * sin(vMetalPos.y * 42.0 + vMetalPos.x * 18.0 + mNoise * 7.5);
          diffuseColor.rgb *= mix(0.84, 1.08, damascus * 0.65 + mBrush * 0.35);
          `
          : `
          diffuseColor.rgb *= mix(0.88, 1.08, mBrush * 0.6 + mNoise * 0.4);
          `
      }`
    );
  };
  mat.needsUpdate = true;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(4, 5, 9, 0.85)');
  grad.addColorStop(0.55, 'rgba(4, 5, 9, 0.48)');
  grad.addColorStop(0.82, 'rgba(4, 5, 9, 0.14)');
  grad.addColorStop(1.0, 'rgba(4, 5, 9, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMountOnBone(root: THREE.Object3D, boneName: string): THREE.Group | null {
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  const bone = root.getObjectByName(boneName);
  if (!bone) return null;

  const bonePos = new THREE.Vector3();
  const boneQuat = new THREE.Quaternion();
  const boneScale = new THREE.Vector3();
  bone.matrixWorld.decompose(bonePos, boneQuat, boneScale);

  const mount = new THREE.Group();
  mount.name = `IdentityMount_${boneName}`;
  mount.quaternion.copy(boneQuat).invert();
  bone.add(mount);
  return mount;
}

/**
 * Smooth fluted Royal Dome Helmet / Vizier Crown that completely encases Head_Mitre
 * into a regal knightly-sage silhouette without any ecclesiastical mitre shape.
 */
function buildBishopHelmDomeGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.130),
    new THREE.Vector2(0.118, 0.130),
    new THREE.Vector2(0.126, 0.165),
    new THREE.Vector2(0.122, 0.235),
    new THREE.Vector2(0.104, 0.315),
    new THREE.Vector2(0.072, 0.395),
    new THREE.Vector2(0.036, 0.455),
    new THREE.Vector2(0.0, 0.485),
  ];
  return new THREE.LatheGeometry(pts, 32);
}

/**
 * Turned royal helmet spire finial for the top of the Bishop's dome crown.
 */
function buildBishopHelmFinialGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.030, 0.005),
    new THREE.Vector2(0.018, 0.022),
    new THREE.Vector2(0.022, 0.044),
    new THREE.Vector2(0.008, 0.080),
    new THREE.Vector2(0.0, 0.098),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/**
 * Slender, softly contoured shoulder pauldron shell for imperial armor silhouettes.
 */
function buildRoyalPauldronGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.080, 24, 16, 0, Math.PI, 0, Math.PI * 0.54);
  geo.scale(1.02, 0.62, 0.95);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved annular fortress merlon with rounded bevels matching the cylindrical Rook parapet.
 */
function buildCurvedMerlonGeo(
  rInner: number,
  rOuter: number,
  arcAngleRad: number,
  height: number
): THREE.BufferGeometry {
  const halfA = arcAngleRad * 0.5;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOuter, -halfA, halfA, false);
  shape.absarc(0, 0, rInner, halfA, -halfA, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.007,
    bevelSegments: 4,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth conical stone watchtower roof matching classic carved castle Rook silhouettes.
 */
function buildWatchtowerCupolaGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.155, 0.0),
    new THREE.Vector2(0.158, 0.014),
    new THREE.Vector2(0.136, 0.036),
    new THREE.Vector2(0.084, 0.115),
    new THREE.Vector2(0.032, 0.185),
    new THREE.Vector2(0.0, 0.225),
  ];
  return new THREE.LatheGeometry(pts, 32);
}

/**
 * Turned rounded finial collar for the top of the Rook conical roof.
 */
function buildRookSpireFinialGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.024, 0.004),
    new THREE.Vector2(0.015, 0.018),
    new THREE.Vector2(0.020, 0.032),
    new THREE.Vector2(0.0, 0.038),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/**
 * Turned 2-tier circular carved marble pedestal for the Rook watchtower matching Pawn..King bases.
 */
function buildRookBasePedestalGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.365, 0.0),
    new THREE.Vector2(0.368, 0.024),
    new THREE.Vector2(0.348, 0.046),
    new THREE.Vector2(0.342, 0.070),
    new THREE.Vector2(0.320, 0.105),
    new THREE.Vector2(0.285, 0.125),
    new THREE.Vector2(0.0, 0.125),
  ];
  return new THREE.LatheGeometry(pts, 36);
}

/**
 * Tapering lower watchtower drum for the carved stone castle Rook.
 */
function buildRookTowerLowerGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.278, 0.0),
    new THREE.Vector2(0.260, 0.16),
    new THREE.Vector2(0.224, 0.40),
    new THREE.Vector2(0.214, 0.52),
    new THREE.Vector2(0.0, 0.52),
  ];
  return new THREE.LatheGeometry(pts, 32);
}

/**
 * Upper watchtower shaft widening into the machicolated cornice parapet.
 */
function buildRookTowerUpperGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.216, 0.0),
    new THREE.Vector2(0.214, 0.24),
    new THREE.Vector2(0.228, 0.34),
    new THREE.Vector2(0.256, 0.42),
    new THREE.Vector2(0.264, 0.46),
    new THREE.Vector2(0.0, 0.46),
  ];
  return new THREE.LatheGeometry(pts, 32);
}

/**
 * Sculpted Latin Cross relief emblem for the Pawn's royal shield.
 */
function buildCrossEmblemGeo(size = 0.055): THREE.ExtrudeGeometry {
  const t = size * 0.14;
  const h = size * 0.95;
  const w = size * 0.62;
  const yBar = size * 0.18;
  const s = new THREE.Shape();
  s.moveTo(-t, -h);
  s.lineTo(t, -h);
  s.lineTo(t, yBar - t);
  s.lineTo(w, yBar - t);
  s.lineTo(w, yBar + t);
  s.lineTo(t, yBar + t);
  s.lineTo(t, h * 0.68);
  s.lineTo(-t, h * 0.68);
  s.lineTo(-t, yBar + t);
  s.lineTo(-w, yBar + t);
  s.lineTo(-w, yBar - t);
  s.lineTo(-t, yBar - t);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.004);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Classic Knight-style Heater Shield with raised gold rim for Pawn vanguard.
 */
function buildHeaterShieldGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width * 0.48, height * 0.44);
  s.quadraticCurveTo(0, height * 0.52, width * 0.48, height * 0.44);
  s.quadraticCurveTo(width * 0.46, -height * 0.12, 0, -height * 0.56);
  s.quadraticCurveTo(-width * 0.46, -height * 0.12, -width * 0.48, height * 0.44);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Delicate turned Staunton finial profile for Pawn kettle-helm crest.
 */
function buildPawnFinialGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.038, 0.0),
    new THREE.Vector2(0.024, 0.014),
    new THREE.Vector2(0.016, 0.028),
    new THREE.Vector2(0.032, 0.048),
    new THREE.Vector2(0.032, 0.068),
    new THREE.Vector2(0.018, 0.082),
    new THREE.Vector2(0.0, 0.086),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/**
 * Smoothly rounded Heraldic Kite Medallion Boss for Royal Guard shields and chestplates.
 */
function buildHeraldicShieldBossGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, height * 0.52);
  shape.quadraticCurveTo(width * 0.42, height * 0.45, width * 0.46, height * 0.18);
  shape.quadraticCurveTo(width * 0.42, -height * 0.25, 0, -height * 0.54);
  shape.quadraticCurveTo(-width * 0.42, -height * 0.25, -width * 0.46, height * 0.18);
  shape.quadraticCurveTo(-width * 0.42, height * 0.45, 0, height * 0.52);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

interface SharedInsigniaGeometries {
  contactDisc: THREE.CircleGeometry;
  // Shared armor & stole accents
  pauldronShell: THREE.BufferGeometry;
  pauldronRim: THREE.TorusGeometry;
  heraldicChestShield: THREE.ExtrudeGeometry;
  gorgetCollar: THREE.TorusGeometry;
  royalStoleStrip: THREE.BoxGeometry;
  // King
  kingCrownCap: THREE.SphereGeometry;
  kingFillet: THREE.TorusGeometry;
  kingArchTube: THREE.TubeGeometry;
  kingOrb: THREE.SphereGeometry;
  kingCross: THREE.ExtrudeGeometry;
  kingGem: THREE.SphereGeometry;
  swordCrossguard: THREE.BoxGeometry;
  // Queen
  queenFillet: THREE.TorusGeometry;
  queenPetal: THREE.ExtrudeGeometry;
  queenPearl: THREE.SphereGeometry;
  queenCodex: THREE.BoxGeometry;
  queenCodexFrame: THREE.BoxGeometry;
  queenTridentBar: THREE.BoxGeometry;
  queenTridentTine: THREE.CylinderGeometry;
  // Bishop (Royal Strategist / Vizier Commander — fluted dome helm, halberd spear, round buckler)
  bishopHelmDome: THREE.LatheGeometry;
  bishopHelmFinial: THREE.LatheGeometry;
  bishopMitreCollar: THREE.TorusGeometry;
  bishopHelmRibCurve: THREE.TubeGeometry;
  bishopApexOrb: THREE.SphereGeometry;
  bishopBrowGem: THREE.SphereGeometry;
  bishopSpearBlade: THREE.ConeGeometry;
  bishopSpearCrossbar: THREE.BoxGeometry;
  bishopSpearWing: THREE.ConeGeometry;
  bishopBucklerDisc: THREE.CylinderGeometry;
  bishopBucklerRim: THREE.TorusGeometry;
  // Knight
  knightHarnessRing: THREE.TorusGeometry;
  knightHelmCrest: THREE.TorusGeometry;
  knightHelmOrb: THREE.SphereGeometry;
  knightLanceCollar: THREE.TorusGeometry;
  // Rook (Pure Sculpted Architectural Castle Watchtower)
  rookBasePedestal: THREE.LatheGeometry;
  rookTowerLower: THREE.LatheGeometry;
  rookTowerUpper: THREE.LatheGeometry;
  rookButtressPier: THREE.BoxGeometry;
  rookTurretDeck: THREE.CylinderGeometry;
  rookCorniceRing: THREE.TorusGeometry;
  rookUpperCorniceRing: THREE.TorusGeometry;
  rookCorbelBracket: THREE.CylinderGeometry;
  rookMerlonArc: THREE.BufferGeometry;
  rookMerlonCopingArc: THREE.BufferGeometry;
  rookCrestStud: THREE.SphereGeometry;
  rookLanternCrystal: THREE.SphereGeometry;
  rookCupolaRoof: THREE.LatheGeometry;
  rookSpireFinial: THREE.LatheGeometry;
  rookPortcullisRecess: THREE.BoxGeometry;
  rookPortcullisArchRecess: THREE.CylinderGeometry;
  rookPortcullisArch: THREE.TorusGeometry;
  rookPortcullisFramePillar: THREE.CylinderGeometry;
  rookPortcullisBar: THREE.CylinderGeometry;
  rookPortcullisCrossBar: THREE.CylinderGeometry;
  rookLancetRecess: THREE.BoxGeometry;
  rookLancetFrame: THREE.BoxGeometry;
  // Pawn
  pawnCollar: THREE.TorusGeometry;
  pawnKettleBrim: THREE.TorusGeometry;
  pawnFinial: THREE.LatheGeometry;
  pawnShieldBody: THREE.ExtrudeGeometry;
  pawnShieldRim: THREE.ExtrudeGeometry;
  pawnShieldCross: THREE.ExtrudeGeometry;
  // Unified double-gold-ringed pedestals
  baseRingStandard: THREE.TorusGeometry;
  baseRingRoyalUpper: THREE.TorusGeometry;
}

function buildSharedInsigniaGeometries(): SharedInsigniaGeometries {
  const kingArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.146, 0.340, 0),
    new THREE.Vector3(0.126, 0.415, 0),
    new THREE.Vector3(0.062, 0.468, 0),
    new THREE.Vector3(0.0, 0.482, 0),
  ]);

  // Compact, lower royal crown finial (+)
  const crossShape = new THREE.Shape();
  crossShape.moveTo(-0.0055, 0.0);
  crossShape.lineTo(0.0055, 0.0);
  crossShape.lineTo(0.0048, 0.016);
  crossShape.quadraticCurveTo(0.012, 0.014, 0.021, 0.014);
  crossShape.quadraticCurveTo(0.024, 0.025, 0.021, 0.036);
  crossShape.quadraticCurveTo(0.012, 0.034, 0.005, 0.034);
  crossShape.quadraticCurveTo(0.007, 0.045, 0.0, 0.052);
  crossShape.quadraticCurveTo(-0.007, 0.045, -0.005, 0.034);
  crossShape.quadraticCurveTo(-0.012, 0.034, -0.021, 0.036);
  crossShape.quadraticCurveTo(-0.024, 0.025, -0.021, 0.014);
  crossShape.quadraticCurveTo(-0.012, 0.014, -0.0048, 0.016);
  crossShape.closePath();

  const kingCross = new THREE.ExtrudeGeometry(crossShape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 3,
    curveSegments: 12,
  });
  kingCross.translate(0, 0, -0.0035);

  const petalShape = new THREE.Shape();
  petalShape.moveTo(-0.011, 0.0);
  petalShape.lineTo(0.011, 0.0);
  petalShape.quadraticCurveTo(0.015, 0.042, 0.006, 0.082);
  petalShape.quadraticCurveTo(0.0, 0.102, -0.006, 0.082);
  petalShape.quadraticCurveTo(-0.015, 0.042, -0.011, 0.0);
  petalShape.closePath();

  const queenPetal = new THREE.ExtrudeGeometry(petalShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.0025,
    bevelSegments: 4,
    curveSegments: 14,
  });
  queenPetal.translate(0, 0, -0.003);

  const bishopRibCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.125, 0.155, 0),
    new THREE.Vector3(0.118, 0.255, 0),
    new THREE.Vector3(0.074, 0.395, 0),
    new THREE.Vector3(0.0, 0.485, 0),
  ]);

  const rookMerlonArc = buildCurvedMerlonGeo(0.208, 0.268, (34 * Math.PI) / 180, 0.098);
  const rookMerlonCopingArc = buildCurvedMerlonGeo(0.204, 0.272, (36 * Math.PI) / 180, 0.012);

  return {
    contactDisc: new THREE.CircleGeometry(0.42, 32),
    pauldronShell: buildRoyalPauldronGeo(),
    pauldronRim: new THREE.TorusGeometry(0.082, 0.0085, 10, 24, Math.PI),
    heraldicChestShield: buildHeraldicShieldBossGeo(0.072, 0.092, 0.012),
    gorgetCollar: new THREE.TorusGeometry(0.114, 0.008, 10, 28),
    royalStoleStrip: new THREE.BoxGeometry(0.042, 0.36, 0.014),
    kingCrownCap: new THREE.SphereGeometry(0.126, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.50),
    kingFillet: new THREE.TorusGeometry(0.150, 0.0085, 12, 36),
    kingArchTube: new THREE.TubeGeometry(kingArchCurve, 18, 0.0065, 10, false),
    kingOrb: new THREE.SphereGeometry(0.015, 18, 14),
    kingCross,
    kingGem: new THREE.SphereGeometry(0.010, 14, 10),
    swordCrossguard: new THREE.BoxGeometry(0.145, 0.016, 0.022),
    queenFillet: new THREE.TorusGeometry(0.122, 0.0075, 12, 36),
    queenPetal,
    queenPearl: new THREE.SphereGeometry(0.011, 14, 10),
    queenCodex: new THREE.BoxGeometry(0.088, 0.115, 0.024),
    queenCodexFrame: new THREE.BoxGeometry(0.096, 0.123, 0.014),
    queenTridentBar: new THREE.BoxGeometry(0.086, 0.012, 0.014),
    queenTridentTine: new THREE.CylinderGeometry(0.003, 0.0055, 0.095, 10),
    bishopHelmDome: buildBishopHelmDomeGeo(),
    bishopHelmFinial: buildBishopHelmFinialGeo(),
    bishopMitreCollar: new THREE.TorusGeometry(0.122, 0.010, 12, 36),
    bishopHelmRibCurve: new THREE.TubeGeometry(bishopRibCurve, 18, 0.0058, 10, false),
    bishopApexOrb: new THREE.SphereGeometry(0.015, 16, 12),
    bishopBrowGem: new THREE.SphereGeometry(0.013, 14, 10),
    bishopSpearBlade: new THREE.ConeGeometry(0.024, 0.135, 4),
    bishopSpearCrossbar: new THREE.BoxGeometry(0.072, 0.012, 0.014),
    bishopSpearWing: new THREE.ConeGeometry(0.011, 0.042, 6),
    bishopBucklerDisc: new THREE.CylinderGeometry(0.082, 0.082, 0.018, 28),
    bishopBucklerRim: new THREE.TorusGeometry(0.082, 0.008, 10, 28),
    knightHarnessRing: new THREE.TorusGeometry(0.145, 0.009, 10, 28),
    knightHelmCrest: new THREE.TorusGeometry(0.096, 0.009, 10, 28),
    knightHelmOrb: new THREE.SphereGeometry(0.019, 16, 12),
    knightLanceCollar: new THREE.TorusGeometry(0.024, 0.006, 10, 22),
    rookBasePedestal: buildRookBasePedestalGeo(),
    rookTowerLower: buildRookTowerLowerGeo(),
    rookTowerUpper: buildRookTowerUpperGeo(),
    rookButtressPier: new THREE.BoxGeometry(0.095, 0.25, 0.095),
    rookTurretDeck: new THREE.CylinderGeometry(0.214, 0.214, 0.018, 32),
    rookCorniceRing: new THREE.TorusGeometry(0.254, 0.011, 12, 40),
    rookUpperCorniceRing: new THREE.TorusGeometry(0.262, 0.008, 12, 40),
    rookCorbelBracket: new THREE.CylinderGeometry(0.015, 0.009, 0.058, 16),
    rookMerlonArc,
    rookMerlonCopingArc,
    rookCrestStud: new THREE.SphereGeometry(0.011, 14, 10),
    rookLanternCrystal: new THREE.SphereGeometry(0.026, 18, 14),
    rookCupolaRoof: buildWatchtowerCupolaGeo(),
    rookSpireFinial: buildRookSpireFinialGeo(),
    rookPortcullisRecess: new THREE.BoxGeometry(0.118, 0.140, 0.036),
    rookPortcullisArchRecess: new THREE.CylinderGeometry(0.059, 0.059, 0.036, 20),
    rookPortcullisArch: new THREE.TorusGeometry(0.062, 0.009, 10, 24, Math.PI),
    rookPortcullisFramePillar: new THREE.CylinderGeometry(0.009, 0.009, 0.145, 12),
    rookPortcullisBar: new THREE.CylinderGeometry(0.0045, 0.0045, 0.165, 10),
    rookPortcullisCrossBar: new THREE.CylinderGeometry(0.004, 0.004, 0.112, 10),
    rookLancetRecess: new THREE.BoxGeometry(0.036, 0.145, 0.028),
    rookLancetFrame: new THREE.BoxGeometry(0.052, 0.162, 0.016),
    pawnCollar: new THREE.TorusGeometry(0.082, 0.008, 12, 28),
    pawnKettleBrim: new THREE.TorusGeometry(0.132, 0.014, 12, 32),
    pawnFinial: buildPawnFinialGeo(),
    pawnShieldBody: buildHeaterShieldGeo(0.155, 0.210, 0.018),
    pawnShieldRim: buildHeaterShieldGeo(0.168, 0.224, 0.010),
    pawnShieldCross: buildCrossEmblemGeo(0.044),
    baseRingStandard: new THREE.TorusGeometry(0.348, 0.011, 12, 36),
    baseRingRoyalUpper: new THREE.TorusGeometry(0.328, 0.010, 12, 36),
  };
}

export function createPieceDesignSystem(): PieceDesignSystem {
  const marbleNoiseTex = createMarbleNoiseTexture();

  const whitePieceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    sheen: 0.12,
    sheenColor: new THREE.Color(0xf7efe0),
    envMapIntensity: 1.05,
  });
  applyStoneShader(whitePieceMat, marbleNoiseTex, { isBlack: false });

  const blackPieceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.27,
    metalness: 0.06,
    clearcoat: 0.62,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.25,
  });
  applyStoneShader(blackPieceMat, marbleNoiseTex, { isBlack: true });

  const whiteDetailStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.44,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.05,
  });
  applyStoneShader(whiteDetailStoneMat, marbleNoiseTex, { isBlack: false, isAttachment: true });

  const blackDetailStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.27,
    metalness: 0.06,
    clearcoat: 0.64,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.25,
  });
  applyStoneShader(blackDetailStoneMat, marbleNoiseTex, { isBlack: true, isAttachment: true });

  const whiteGoldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3be58,
    roughness: 0.21,
    metalness: 0.92,
    clearcoat: 0.38,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.45,
  });
  applyBrushedMetalShader(whiteGoldTrimMat, marbleNoiseTex, false);

  const blackGoldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99c3c,
    roughness: 0.24,
    metalness: 0.91,
    clearcoat: 0.34,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.38,
  });
  applyBrushedMetalShader(blackGoldTrimMat, marbleNoiseTex, false);

  const forgedSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6edf5,
    roughness: 0.16,
    metalness: 0.95,
    clearcoat: 0.32,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.55,
  });
  applyBrushedMetalShader(forgedSteelMat, marbleNoiseTex, true);

  const whiteRookStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.38,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.05,
  });
  applyStoneShader(whiteRookStoneMat, marbleNoiseTex, { isBlack: false, isRookMasonry: true });

  const blackRookStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.56,
    clearcoatRoughness: 0.20,
    envMapIntensity: 1.20,
  });
  applyStoneShader(blackRookStoneMat, marbleNoiseTex, { isBlack: true, isRookMasonry: true });

  const darkRecessMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a1410,
    roughness: 0.65,
    metalness: 0.15,
    clearcoat: 0.15,
  });

  // Burnished Antique Gold accents (replaces bright emissive arcane crystals for classical museum look)
  const whiteArcaneMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6bf60,
    emissive: 0x2d1d06,
    emissiveIntensity: 0.10,
    roughness: 0.20,
    metalness: 0.90,
    clearcoat: 0.40,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.45,
  });

  const blackArcaneMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99c3c,
    emissive: 0x221504,
    emissiveIntensity: 0.08,
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.36,
    clearcoatRoughness: 0.20,
    envMapIntensity: 1.38,
  });

  const lightBoardTileMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.85,
  });
  applyStoneShader(lightBoardTileMat, marbleNoiseTex, { isBlack: false, isBoardTile: true });

  const darkBoardTileMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.10,
    clearcoat: 0.52,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.95,
  });
  applyStoneShader(darkBoardTileMat, marbleNoiseTex, { isBlack: true, isBoardTile: true });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const geos = buildSharedInsigniaGeometries();

  function addMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    castShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /**
   * Mounts symmetric Royal Guard armored shoulder pauldrons onto L/R shoulder bones.
   */
  function attachRoyalShoulderPauldrons(
    root: THREE.Object3D,
    leftBone: string,
    rightBone: string,
    stoneMat: THREE.Material,
    goldMat: THREE.Material,
    scale = 1.0,
    offsetY = 0.02
  ) {
    const specs: Array<{ bone: string; sign: number }> = [
      { bone: leftBone, sign: -1 },
      { bone: rightBone, sign: 1 },
    ];
    for (const s of specs) {
      const mnt = createMountOnBone(root, s.bone);
      if (!mnt) continue;
      const g = new THREE.Group();
      g.position.set(s.sign * 0.015, offsetY, 0);
      g.rotation.z = -s.sign * 0.36;
      g.rotation.y = s.sign > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.scale.setScalar(scale);
      addMesh(g, geos.pauldronShell, stoneMat, [0, 0, 0]);
      addMesh(g, geos.pauldronRim, goldMat, [0, 0.004, 0], [Math.PI / 2, 0, 0]);
      mnt.add(g);
    }
  }

  type MatSlot = 'stone' | 'rook' | 'gold' | 'steel' | 'dark' | 'arcane';
  interface CachedMergedPart {
    boneName: string;
    matSlot: MatSlot;
    castShadow: boolean;
    geometry: THREE.BufferGeometry;
  }
  const mergedDetailCache = new Map<PieceType, CachedMergedPart[]>();

  function resolveMatSlot(mat: THREE.Material): MatSlot {
    if (mat === whiteRookStoneMat || mat === blackRookStoneMat) return 'rook';
    if (mat === whiteGoldTrimMat || mat === blackGoldTrimMat) return 'gold';
    if (mat === forgedSteelMat) return 'steel';
    if (mat === darkRecessMat) return 'dark';
    if (mat === whiteArcaneMat || mat === blackArcaneMat) return 'arcane';
    return 'stone';
  }

  function matForSlot(slot: MatSlot, color: PieceColor): THREE.Material {
    switch (slot) {
      case 'rook':
        return color === 'w' ? whiteRookStoneMat : blackRookStoneMat;
      case 'gold':
        return color === 'w' ? whiteGoldTrimMat : blackGoldTrimMat;
      case 'steel':
        return forgedSteelMat;
      case 'dark':
        return darkRecessMat;
      case 'arcane':
        return color === 'w' ? whiteArcaneMat : blackArcaneMat;
      case 'stone':
      default:
        return color === 'w' ? whiteDetailStoneMat : blackDetailStoneMat;
    }
  }

  function toMergableNonIndexed(geo: THREE.BufferGeometry, mat4: THREE.Matrix4): THREE.BufferGeometry {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') {
        g.deleteAttribute(key);
      }
    }
    g.applyMatrix4(mat4);
    return g;
  }

  function applyMergedDetailsFromCache(root: THREE.Object3D, type: PieceType, color: PieceColor): THREE.Mesh | null {
    const cached = mergedDetailCache.get(type);
    if (!cached) return null;

    let contactMesh: THREE.Mesh | null = null;
    const baseMount = createMountOnBone(root, 'Base');
    if (baseMount) {
      contactMesh = new THREE.Mesh(geos.contactDisc, contactShadowMat);
      contactMesh.position.set(0, -0.016, 0);
      contactMesh.rotation.x = -Math.PI / 2;
      contactMesh.castShadow = false;
      contactMesh.receiveShadow = false;
      contactMesh.renderOrder = 1;
      baseMount.add(contactMesh);
    }

    const mountByBone = new Map<string, THREE.Group>();
    if (baseMount) mountByBone.set('Base', baseMount);

    for (const part of cached) {
      let mnt = mountByBone.get(part.boneName);
      if (!mnt) {
        const created = createMountOnBone(root, part.boneName);
        if (!created) continue;
        mnt = created;
        mountByBone.set(part.boneName, mnt);
      }
      const mesh = new THREE.Mesh(part.geometry, matForSlot(part.matSlot, color));
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      mnt.add(mesh);
    }
    return contactMesh;
  }

  function attachIdentityDetails(root: THREE.Object3D, type: PieceType, color: PieceColor): THREE.Mesh | null {
    if (mergedDetailCache.has(type)) {
      return applyMergedDetailsFromCache(root, type, color);
    }

    const stoneMat = color === 'w' ? whiteDetailStoneMat : blackDetailStoneMat;
    const rookMasonryMat = color === 'w' ? whiteRookStoneMat : blackRookStoneMat;
    const goldMat = color === 'w' ? whiteGoldTrimMat : blackGoldTrimMat;
    const arcaneMat = color === 'w' ? whiteArcaneMat : blackArcaneMat;

    // 1. Uniform 2-Tier Double-Gold-Ringed Pedestal on ALL 6 Pieces (matching reference style)
    let contactMesh: THREE.Mesh | null = null;
    const baseMount = createMountOnBone(root, 'Base');
    if (baseMount) {
      contactMesh = new THREE.Mesh(geos.contactDisc, contactShadowMat);
      contactMesh.position.set(0, -0.016, 0);
      contactMesh.rotation.x = -Math.PI / 2;
      contactMesh.castShadow = false;
      contactMesh.receiveShadow = false;
      contactMesh.renderOrder = 1;
      baseMount.add(contactMesh);

      if (type === 'rook') {
        addMesh(baseMount, geos.rookBasePedestal, stoneMat, [0, -0.018, 0]);
        addMesh(baseMount, geos.baseRingStandard, goldMat, [0, 0.012, 0], [Math.PI / 2, 0, 0], false);
        addMesh(baseMount, geos.baseRingRoyalUpper, goldMat, [0, 0.060, 0], [Math.PI / 2, 0, 0], false);
      } else {
        addMesh(baseMount, geos.baseRingStandard, goldMat, [0, 0.010, 0], [Math.PI / 2, 0, 0], false);
        addMesh(baseMount, geos.baseRingRoyalUpper, goldMat, [0, 0.052, 0], [Math.PI / 2, 0, 0], false);
      }
    }

    // 2. Sculpted Royal Silhouette Details Matching Reference Design
    if (type === 'king') {
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 0.68, 0.016);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        addMesh(torsoMnt, geos.gorgetCollar, goldMat, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
        addMesh(torsoMnt, geos.royalStoleStrip, goldMat, [0, 0.05, 0.196]);
        const chestCrest = addMesh(torsoMnt, geos.heraldicChestShield, goldMat, [0, 0.18, 0.212]);
        chestCrest.scale.setScalar(0.82);
        addMesh(torsoMnt, geos.kingGem, arcaneMat, [0, 0.19, 0.223]);
      }

      const swordMnt = createMountOnBone(root, 'Greatsword_Bone');
      if (swordMnt) {
        addMesh(swordMnt, geos.swordCrossguard, goldMat, [0, 0.10, 0.015]);
        addMesh(swordMnt, geos.kingGem, arcaneMat, [0, 0.14, 0.018]);
      }

      const mnt = createMountOnBone(root, 'Head_Crown');
      if (mnt) {
        // Dark royal cap beneath compact imperial gold crown arches + low small (+) finial
        const cap = addMesh(mnt, geos.kingCrownCap, darkRecessMat, [0, 0.33, 0]);
        cap.scale.set(1, 0.78, 1);
        addMesh(mnt, geos.kingFillet, goldMat, [0, 0.336, 0], [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          addMesh(mnt, geos.kingGem, goldMat, [Math.cos(ang) * 0.154, 0.342, Math.sin(ang) * 0.154]);
        }
        for (let i = 0; i < 4; i++) {
          addMesh(mnt, geos.kingArchTube, goldMat, [0, 0, 0], [0, (i * Math.PI) / 2, 0]);
        }
        addMesh(mnt, geos.kingOrb, goldMat, [0, 0.492, 0]);
        addMesh(mnt, geos.kingCross, goldMat, [0, 0.496, 0]);
      }
    } else if (type === 'queen') {
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 0.58, 0.012);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        addMesh(torsoMnt, geos.gorgetCollar, goldMat, [0, 0.31, 0], [Math.PI / 2, 0, 0]);
        addMesh(torsoMnt, geos.royalStoleStrip, goldMat, [0, 0.02, 0.172]);
        const brooch = addMesh(torsoMnt, geos.heraldicChestShield, goldMat, [0, 0.16, 0.184]);
        brooch.scale.setScalar(0.68);
      }

      const codexMnt = createMountOnBone(root, 'Dagger_Shield_Bone');
      if (codexMnt) {
        // Royal gold-rimmed codex/tablet held in Queen's right hand
        addMesh(codexMnt, geos.queenCodex, stoneMat, [0.02, 0.04, 0.03], [0.15, -0.25, 0.08]);
        addMesh(codexMnt, geos.queenCodexFrame, goldMat, [0.02, 0.04, 0.03], [0.15, -0.25, 0.08]);
        addMesh(codexMnt, geos.kingGem, goldMat, [0.02, 0.04, 0.048], [0.15, -0.25, 0.08]);
      }

      const tridentMnt = createMountOnBone(root, 'Mace_Scepter_Bone');
      if (tridentMnt) {
        // 3-pronged gilded Trident Scepter atop Queen's staff
        addMesh(tridentMnt, geos.knightLanceCollar, goldMat, [0, 0.25, 0], [Math.PI / 2, 0, 0]);
        addMesh(tridentMnt, geos.queenTridentBar, goldMat, [0, 0.265, 0]);
        addMesh(tridentMnt, geos.queenTridentTine, goldMat, [0, 0.315, 0]);
        addMesh(tridentMnt, geos.queenTridentTine, goldMat, [-0.038, 0.312, 0]);
        addMesh(tridentMnt, geos.queenTridentTine, goldMat, [0.038, 0.312, 0]);
      }

      const mnt = createMountOnBone(root, 'Head_Crown');
      if (mnt) {
        // Open 8-point royal crown with gilded spires & pearls (clear open center)
        addMesh(mnt, geos.queenFillet, goldMat, [0, 0.42, 0], [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const spokeHolder = new THREE.Group();
          spokeHolder.position.set(0, 0.42, 0);
          spokeHolder.rotation.y = ang;

          const petal = new THREE.Mesh(geos.queenPetal, goldMat);
          petal.position.set(0.118, 0.0, 0);
          petal.rotation.y = Math.PI / 2;
          petal.rotation.x = 0.24;
          petal.castShadow = true;
          spokeHolder.add(petal);

          const pearl = new THREE.Mesh(geos.queenPearl, goldMat);
          pearl.position.set(0.144, 0.098, 0);
          pearl.castShadow = true;
          spokeHolder.add(pearl);
          mnt.add(spokeHolder);
        }
      }
    } else if (type === 'bishop') {
      // Royal Strategist / War-Commander ("Fil"): fluted marble dome helm-crown, battle halberd spear, round buckler
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 0.62, 0.014);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        addMesh(torsoMnt, geos.gorgetCollar, goldMat, [0, 0.30, 0], [Math.PI / 2, 0, 0]);
        const crest = addMesh(torsoMnt, geos.heraldicChestShield, goldMat, [0, 0.14, 0.185]);
        crest.scale.setScalar(0.76);
        addMesh(torsoMnt, geos.bishopBrowGem, arcaneMat, [0, 0.15, 0.196]);
      }

      const bucklerMnt = createMountOnBone(root, 'Tome_Bone');
      if (bucklerMnt) {
        // Royal round marble & gold buckler shield (replaces priest's tome/bible)
        const bRot: [number, number, number] = [Math.PI / 2 + 0.18, 0.25, -0.10];
        addMesh(bucklerMnt, geos.bishopBucklerDisc, stoneMat, [0, 0.03, 0.036], bRot);
        addMesh(bucklerMnt, geos.bishopBucklerRim, goldMat, [0, 0.03, 0.044], [0.18, 0.25, -0.10]);
        addMesh(bucklerMnt, geos.bishopApexOrb, goldMat, [0, 0.03, 0.052]);
      }

      const mnt = createMountOnBone(root, 'Head_Mitre');
      if (mnt) {
        // Fluted Royal Dome Helm-Crown enclosing the head top cleanly (zero priest mitre)
        addMesh(mnt, geos.bishopHelmDome, stoneMat, [0, 0, 0]);
        addMesh(mnt, geos.bishopMitreCollar, goldMat, [0, 0.152, 0], [Math.PI / 2, 0, 0]);
        addMesh(mnt, geos.bishopBrowGem, goldMat, [0, 0.158, 0.128]);
        for (let i = 0; i < 4; i++) {
          addMesh(mnt, geos.bishopHelmRibCurve, goldMat, [0, 0, 0], [0, (i * Math.PI) / 2, 0]);
        }
        addMesh(mnt, geos.bishopHelmFinial, goldMat, [0, 0.480, 0]);
        addMesh(mnt, geos.bishopApexOrb, goldMat, [0, 0.568, 0]);
      }

      const spearMnt = createMountOnBone(root, 'Crozier_Bone');
      if (spearMnt) {
        // Royal Winged Halberd / Spear-Tipped Battle Standard atop staff (replaces bishop's crook)
        addMesh(spearMnt, geos.knightLanceCollar, goldMat, [0, 0.635, 0.036], [Math.PI / 2, 0, 0]);
        addMesh(spearMnt, geos.bishopSpearCrossbar, goldMat, [0, 0.655, 0.036]);
        addMesh(spearMnt, geos.bishopSpearWing, goldMat, [-0.032, 0.678, 0.036], [0, 0, 0.25]);
        addMesh(spearMnt, geos.bishopSpearWing, goldMat, [0.032, 0.678, 0.036], [0, 0, -0.25]);
        addMesh(spearMnt, geos.bishopSpearBlade, forgedSteelMat, [0, 0.722, 0.036], [0, Math.PI / 4, 0]);
      }
    } else if (type === 'knight') {
      const chestMnt = createMountOnBone(root, 'Horse_Chest');
      if (chestMnt) {
        // Golden pectoral horse harness strap & center medallion boss
        addMesh(chestMnt, geos.knightHarnessRing, goldMat, [0, -0.01, 0.14], [Math.PI / 2.6, 0, 0]);
        const breastplate = addMesh(chestMnt, geos.heraldicChestShield, goldMat, [0, 0.01, 0.228]);
        breastplate.scale.setScalar(0.82);
        addMesh(chestMnt, geos.bishopBrowGem, goldMat, [0, 0.02, 0.240]);
      }

      const horseHeadMnt = createMountOnBone(root, 'Horse_Head');
      if (horseHeadMnt) {
        addMesh(horseHeadMnt, geos.knightLanceCollar, goldMat, [0, 0.04, 0.16], [Math.PI / 3, 0, 0]);
      }

      const riderMnt = createMountOnBone(root, 'Rider_Head');
      if (riderMnt) {
        // Sallet/kettle helmet rim & rounded gold finial orb matching reference photo
        addMesh(riderMnt, geos.knightHelmCrest, goldMat, [0, 0.11, 0], [Math.PI / 2.2, 0, 0]);
        addMesh(riderMnt, geos.knightHelmOrb, goldMat, [0, 0.235, -0.01]);
      }

      const shieldMnt = createMountOnBone(root, 'Shield_Bone');
      if (shieldMnt) {
        const boss = addMesh(shieldMnt, geos.heraldicChestShield, goldMat, [-0.035, 0, 0.02], [0, -Math.PI / 3, 0]);
        boss.scale.setScalar(0.72);
      }

      const lanceMnt = createMountOnBone(root, 'Lance_Bone');
      if (lanceMnt) {
        addMesh(lanceMnt, geos.knightLanceCollar, goldMat, [0, 0.22, 0.18], [Math.PI / 4, 0, 0]);
      }
    } else if (type === 'rook') {
      // Pure Sculpted Carved Stone Castle Watchtower (matching the architectural Rook in reference design)
      const lowerMnt = createMountOnBone(root, 'Tower_Lower');
      if (lowerMnt) {
        addMesh(lowerMnt, geos.rookTowerLower, rookMasonryMat, [0, -0.08, 0]);
        // 4 Battered Lower Castle Corner Buttress Piers
        for (let i = 0; i < 4; i++) {
          const bAng = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const buttress = addMesh(
            lowerMnt,
            geos.rookButtressPier,
            rookMasonryMat,
            [Math.cos(bAng) * 0.232, 0.055, Math.sin(bAng) * 0.232],
            [0, -bAng, 0]
          );
          buttress.rotation.z = -0.14;
        }
      }

      const portcullisMnt = createMountOnBone(root, 'Portcullis_Bone');
      if (portcullisMnt) {
        // Arched Portcullis Castle Gate + Dark Recess + Gold Bars + Heraldic Keystone Shield
        addMesh(portcullisMnt, geos.rookPortcullisRecess, darkRecessMat, [0, 0.06, -0.010]);
        addMesh(portcullisMnt, geos.rookPortcullisArchRecess, darkRecessMat, [0, 0.130, -0.010], [Math.PI / 2, 0, 0]);
        addMesh(portcullisMnt, geos.rookPortcullisArch, goldMat, [0, 0.130, 0.012], [0, 0, 0]);
        addMesh(portcullisMnt, geos.rookPortcullisFramePillar, goldMat, [-0.062, 0.062, 0.012]);
        addMesh(portcullisMnt, geos.rookPortcullisFramePillar, goldMat, [0.062, 0.062, 0.012]);

        for (const bx of [-0.036, -0.012, 0.012, 0.036]) {
          addMesh(portcullisMnt, geos.rookPortcullisBar, goldMat, [bx, 0.080, 0.008]);
        }
        for (const by of [0.032, 0.078, 0.122]) {
          addMesh(portcullisMnt, geos.rookPortcullisCrossBar, goldMat, [0, by, 0.008], [0, 0, Math.PI / 2]);
        }

        const gateBoss = addMesh(portcullisMnt, geos.heraldicChestShield, goldMat, [0, 0.205, 0.016]);
        gateBoss.scale.setScalar(0.68);
      }

      const upperMnt = createMountOnBone(root, 'Tower_Upper');
      if (upperMnt) {
        addMesh(upperMnt, geos.rookTowerUpper, rookMasonryMat, [0, 0.04, 0]);
        // Narrow Gold-Framed Lancet Arrow-Slit Window on Front Face (+Z)
        addMesh(upperMnt, geos.rookLancetFrame, goldMat, [0, 0.19, 0.214]);
        addMesh(upperMnt, geos.rookLancetRecess, darkRecessMat, [0, 0.19, 0.216]);
      }

      const mnt = createMountOnBone(root, 'Battlement_Crown');
      if (mnt) {
        addMesh(mnt, geos.rookTurretDeck, rookMasonryMat, [0, 0.205, 0], [0, 0, 0], false);
        addMesh(mnt, geos.rookCorniceRing, goldMat, [0, 0.188, 0], [Math.PI / 2, 0, 0]);
        addMesh(mnt, geos.rookUpperCorniceRing, stoneMat, [0, 0.212, 0], [Math.PI / 2, 0, 0]);

        // 12 sculpted stone corbels beneath overhanging parapet
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const corbel = addMesh(
            mnt,
            geos.rookCorbelBracket,
            rookMasonryMat,
            [Math.cos(ang) * 0.236, 0.158, Math.sin(ang) * 0.236],
            [0, -ang + Math.PI / 2, 0]
          );
          corbel.rotation.x = 0.22;
        }

        // 6 Crenellated Castle Battlements
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const mGroup = new THREE.Group();
          mGroup.position.set(0, 0.212, 0);
          mGroup.rotation.y = ang;
          addMesh(mGroup, geos.rookMerlonArc, rookMasonryMat, [0, 0, 0]);
          addMesh(mGroup, geos.rookMerlonCopingArc, stoneMat, [0, 0.100, 0]);
          mnt.add(mGroup);
        }

        // Smooth Conical Carved Stone Watchtower Spire Roof + Antique Gold Ball Finial
        addMesh(mnt, geos.rookCupolaRoof, rookMasonryMat, [0, 0.212, 0]);
        addMesh(mnt, geos.rookSpireFinial, goldMat, [0, 0.425, 0]);
        addMesh(mnt, geos.rookLanternCrystal, goldMat, [0, 0.468, 0]);
      }
    } else if (type === 'pawn') {
      // Royal Foot Guard: wide kettle-helm brim + gold finial, large heater shield with gold cross, sword guard
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 0.50, 0.012);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        addMesh(torsoMnt, geos.gorgetCollar, goldMat, [0, 0.21, 0], [Math.PI / 2, 0, 0]);
      }

      const shieldMnt = createMountOnBone(root, 'Shield_Bone');
      if (shieldMnt) {
        const shRot: [number, number, number] = [0.08, -0.35, 0];
        addMesh(shieldMnt, geos.pawnShieldRim, goldMat, [-0.01, -0.02, 0.032], shRot);
        addMesh(shieldMnt, geos.pawnShieldBody, stoneMat, [-0.01, -0.02, 0.037], shRot);
        addMesh(shieldMnt, geos.pawnShieldCross, goldMat, [-0.014, -0.01, 0.049], shRot);
      }

      const swordMnt = createMountOnBone(root, 'Sword_Bone');
      if (swordMnt) {
        addMesh(swordMnt, geos.swordCrossguard, goldMat, [0, 0.04, 0.01], [0, 0, 0]);
      }

      const mnt = createMountOnBone(root, 'Head');
      if (mnt) {
        // Classic wide-brimmed Kettle Helmet (Chapel-de-fer) + gold brim & ball finial
        addMesh(mnt, geos.pawnKettleBrim, stoneMat, [0, 0.145, 0.005], [Math.PI / 2, 0, 0]);
        addMesh(mnt, geos.pawnCollar, goldMat, [0, 0.148, 0.005], [Math.PI / 2, 0, 0]);
        addMesh(mnt, geos.pawnFinial, goldMat, [0, 0.238, 0]);
      }
    }

    // Merge static detail meshes per bone mount & material and cache per PieceType
    // Cuts ~450 attachment draw calls across 32 pieces down to ~80 cached draw calls
    const cachedParts: CachedMergedPart[] = [];
    root.updateMatrixWorld(true);
    const mountGroups: THREE.Group[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.Group && obj.name.startsWith('IdentityMount_')) {
        mountGroups.push(obj);
      }
    });

    for (const mnt of mountGroups) {
      const boneName = mnt.name.slice('IdentityMount_'.length);
      const mntWorldInv = new THREE.Matrix4().copy(mnt.matrixWorld).invert();
      const buckets = new Map<string, { matSlot: MatSlot; castShadow: boolean; geos: THREE.BufferGeometry[] }>();
      const toRemove: THREE.Object3D[] = [];

      mnt.traverse((child) => {
        if (child === mnt) return;
        if (child === contactMesh) return;
        if (child instanceof THREE.Mesh && child.geometry) {
          const relMat = new THREE.Matrix4().multiplyMatrices(mntWorldInv, child.matrixWorld);
          const singleMat = Array.isArray(child.material) ? child.material[0] : child.material;
          const matSlot = resolveMatSlot(singleMat);
          const castShadow = Boolean(child.castShadow);
          const bucketKey = `${matSlot}_${castShadow ? 1 : 0}`;
          let b = buckets.get(bucketKey);
          if (!b) {
            b = { matSlot, castShadow, geos: [] };
            buckets.set(bucketKey, b);
          }
          b.geos.push(toMergableNonIndexed(child.geometry, relMat));
        }
        if (child.parent === mnt && child !== contactMesh) {
          toRemove.push(child);
        }
      });

      for (const rem of toRemove) {
        mnt.remove(rem);
      }

      for (const b of buckets.values()) {
        const merged = mergeGeometries(b.geos, false);
        for (const g of b.geos) g.dispose();
        if (!merged) continue;
        cachedParts.push({
          boneName,
          matSlot: b.matSlot,
          castShadow: b.castShadow,
          geometry: merged,
        });
        const mergedMesh = new THREE.Mesh(merged, matForSlot(b.matSlot, color));
        mergedMesh.castShadow = b.castShadow;
        mergedMesh.receiveShadow = true;
        mnt.add(mergedMesh);
      }
    }
    mergedDetailCache.set(type, cachedParts);

    return contactMesh;
  }

  const allPhysicalMats: Array<{
    mat: THREE.MeshPhysicalMaterial;
    origClearcoat: number;
    origSheen: number;
    origEnv: number;
  }> = [
    whitePieceMat,
    blackPieceMat,
    whiteDetailStoneMat,
    blackDetailStoneMat,
    whiteGoldTrimMat,
    blackGoldTrimMat,
    forgedSteelMat,
    whiteRookStoneMat,
    blackRookStoneMat,
    darkRecessMat,
    whiteArcaneMat,
    blackArcaneMat,
    lightBoardTileMat,
    darkBoardTileMat,
  ].map((mat) => ({
    mat,
    origClearcoat: mat.clearcoat ?? 0,
    origSheen: mat.sheen ?? 0,
    origEnv: mat.envMapIntensity ?? 1,
  }));

  function setLowEndQuality(lowEnd: boolean) {
    for (const item of allPhysicalMats) {
      if (lowEnd) {
        item.mat.clearcoat = 0;
        item.mat.sheen = 0;
        item.mat.envMapIntensity = Math.min(item.origEnv, 0.72);
      } else {
        item.mat.clearcoat = item.origClearcoat;
        item.mat.sheen = item.origSheen;
        item.mat.envMapIntensity = item.origEnv;
      }
      item.mat.needsUpdate = true;
    }
  }

  return {
    materials: {
      whitePieceMat,
      blackPieceMat,
      whiteDetailStoneMat,
      blackDetailStoneMat,
      whiteGoldTrimMat,
      blackGoldTrimMat,
      forgedSteelMat,
      whiteArcaneMat,
      blackArcaneMat,
      lightBoardTileMat,
      darkBoardTileMat,
      contactShadowMat,
    },
    attachIdentityDetails,
    setLowEndQuality,
  };
}

/**
 * Generates ornate dark obsidian & antique gold engraved chessboard border plaques featuring
 * Classical Roman Numerals (I..VIII) along rank edges and Classical Serif Alphabet (A..H)
 * along file edges, complete with 3D beveled gold corner medallions.
 */
export function createBoardCoordinateBorder(
  boardGroup: THREE.Group,
  boardSqSize: number,
  boardSurfaceY: number,
  maxAnisotropy: number,
  goldMat: THREE.Material,
  darkStoneMat: THREE.Material
) {
  const halfB = 4.0 * boardSqSize;
  const rimW = 0.122;
  const rimH = 0.044;
  const spanLen = halfB * 2;
  const aniso = Math.min(8, Math.max(1, maxAnisotropy || 1));

  function makeInscriptionTexture(
    labels: string[],
    horizontal: boolean,
    reverseOrder: boolean
  ): THREE.CanvasTexture {
    const W = horizontal ? 1536 : 192;
    const H = horizontal ? 192 : 1536;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    // Deep dark walnut & smoked espresso veined backdrop matching dark board tiles
    const bgGrad = horizontal
      ? ctx.createLinearGradient(0, 0, 0, H)
      : ctx.createLinearGradient(0, 0, W, 0);
    bgGrad.addColorStop(0.0, '#18100b');
    bgGrad.addColorStop(0.5, '#271b12');
    bgGrad.addColorStop(1.0, '#140d09');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Outer & inner antique gold inlaid border rules
    ctx.strokeStyle = '#c89e3c';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.strokeStyle = 'rgba(245, 215, 110, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    const ordered = reverseOrder ? [...labels].reverse() : labels;
    const cellSpan = (horizontal ? W : H) / 8;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < 8; i++) {
      const center = (i + 0.5) * cellSpan;

      // Subtle engraved square divider ticks & corner diamonds between glyphs
      if (i > 0) {
        const divPos = i * cellSpan;
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.42)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(divPos, 24);
          ctx.lineTo(divPos, H - 24);
        } else {
          ctx.moveTo(24, divPos);
          ctx.lineTo(W - 24, divPos);
        }
        ctx.stroke();

        // Tiny gold lozenge ornament on divider center
        ctx.fillStyle = '#d4af37';
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(divPos, H * 0.5 - 7);
          ctx.lineTo(divPos + 7, H * 0.5);
          ctx.lineTo(divPos, H * 0.5 + 7);
          ctx.lineTo(divPos - 7, H * 0.5);
        } else {
          ctx.moveTo(W * 0.5, divPos - 7);
          ctx.lineTo(W * 0.5 + 7, divPos);
          ctx.lineTo(W * 0.5, divPos + 7);
          ctx.lineTo(W * 0.5 - 7, divPos);
        }
        ctx.closePath();
        ctx.fill();
      }

      const glyph = ordered[i];
      const fontSize = horizontal
        ? 86
        : glyph.length >= 4
          ? 56
          : glyph.length === 3
            ? 64
            : 76;
      ctx.font = `700 ${fontSize}px "Cinzel", "Georgia", "Times New Roman", serif`;

      const gx = horizontal ? center : W * 0.5;
      const gy = horizontal ? H * 0.52 : center;

      // Chiseled dark shadow + bright gilded leaf fill
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(glyph, gx + 2, gy + 3);

      const textGrad = ctx.createLinearGradient(0, gy - fontSize * 0.45, 0, gy + fontSize * 0.45);
      textGrad.addColorStop(0.0, '#fff2bc');
      textGrad.addColorStop(0.5, '#e8c458');
      textGrad.addColorStop(1.0, '#9e741e');
      ctx.fillStyle = textGrad;
      ctx.fillText(glyph, gx, gy);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    return tex;
  }

  const alphabet = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const numeralsTopToBottom = ['VIII', 'VII', 'VI', 'V', 'IV', 'III', 'II', 'I'];

  // Base stone border beams + top inscribed gold-inlaid faces
  const horizBaseGeo = new THREE.BoxGeometry(spanLen, rimH, rimW);
  const vertBaseGeo = new THREE.BoxGeometry(rimW, rimH, spanLen);
  const horizTopGeo = new THREE.PlaneGeometry(spanLen, rimW);
  const vertTopGeo = new THREE.PlaneGeometry(rimW, spanLen);
  const innerRailHorizGeo = new THREE.BoxGeometry(spanLen + 0.016, rimH + 0.004, 0.012);
  const innerRailVertGeo = new THREE.BoxGeometry(0.012, rimH + 0.004, spanLen + 0.016);

  const southTex = makeInscriptionTexture(alphabet, true, false);
  const northTex = makeInscriptionTexture(alphabet, true, true);
  const westTex = makeInscriptionTexture(numeralsTopToBottom, false, false);
  const eastTex = makeInscriptionTexture(numeralsTopToBottom, false, true);

  const mkFaceMat = (map: THREE.CanvasTexture) =>
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.34,
      metalness: 0.42,
      envMapIntensity: 1.0,
    });

  const topY = boardSurfaceY - rimH * 0.44 + rimH * 0.5 + 0.0015;

  // South (+Z, White side: A..H left-to-right upright)
  const southBase = new THREE.Mesh(horizBaseGeo, darkStoneMat);
  southBase.position.set(0, boardSurfaceY - rimH * 0.44, halfB + rimW * 0.5);
  southBase.receiveShadow = true;
  boardGroup.add(southBase);

  const southFace = new THREE.Mesh(horizTopGeo, mkFaceMat(southTex));
  southFace.position.set(0, topY, halfB + rimW * 0.5);
  southFace.rotation.x = -Math.PI / 2;
  southFace.receiveShadow = true;
  boardGroup.add(southFace);

  // North (-Z, Black side: rotated PI so glyphs face Black upright and align over A..H files)
  const northBase = new THREE.Mesh(horizBaseGeo, darkStoneMat);
  northBase.position.set(0, boardSurfaceY - rimH * 0.44, -(halfB + rimW * 0.5));
  northBase.receiveShadow = true;
  boardGroup.add(northBase);

  const northFace = new THREE.Mesh(horizTopGeo, mkFaceMat(northTex));
  northFace.position.set(0, topY, -(halfB + rimW * 0.5));
  northFace.rotation.order = 'YXZ';
  northFace.rotation.x = -Math.PI / 2;
  northFace.rotation.y = Math.PI;
  northFace.receiveShadow = true;
  boardGroup.add(northFace);

  // West (-X, I..VIII from White's rank 1 up to rank 8, upright for White)
  const westBase = new THREE.Mesh(vertBaseGeo, darkStoneMat);
  westBase.position.set(-(halfB + rimW * 0.5), boardSurfaceY - rimH * 0.44, 0);
  westBase.receiveShadow = true;
  boardGroup.add(westBase);

  const westFace = new THREE.Mesh(vertTopGeo, mkFaceMat(westTex));
  westFace.position.set(-(halfB + rimW * 0.5), topY, 0);
  westFace.rotation.x = -Math.PI / 2;
  westFace.receiveShadow = true;
  boardGroup.add(westFace);

  // East (+X, rotated PI around Y so VIII..I faces Black upright and matches each row)
  const eastBase = new THREE.Mesh(vertBaseGeo, darkStoneMat);
  eastBase.position.set(halfB + rimW * 0.5, boardSurfaceY - rimH * 0.44, 0);
  eastBase.receiveShadow = true;
  boardGroup.add(eastBase);

  const eastFace = new THREE.Mesh(vertTopGeo, mkFaceMat(eastTex));
  eastFace.position.set(halfB + rimW * 0.5, topY, 0);
  eastFace.rotation.order = 'YXZ';
  eastFace.rotation.x = -Math.PI / 2;
  eastFace.rotation.y = Math.PI;
  eastFace.receiveShadow = true;
  boardGroup.add(eastFace);

  // Inner & outer raised antique gold trim rails
  for (const s of [-1, 1]) {
    const hInner = new THREE.Mesh(innerRailHorizGeo, goldMat);
    hInner.position.set(0, boardSurfaceY - rimH * 0.44, s * (halfB + 0.005));
    boardGroup.add(hInner);
    const hOuter = new THREE.Mesh(innerRailHorizGeo, goldMat);
    hOuter.position.set(0, boardSurfaceY - rimH * 0.44, s * (halfB + rimW - 0.004));
    boardGroup.add(hOuter);

    const vInner = new THREE.Mesh(innerRailVertGeo, goldMat);
    vInner.position.set(s * (halfB + 0.005), boardSurfaceY - rimH * 0.44, 0);
    boardGroup.add(vInner);
    const vOuter = new THREE.Mesh(innerRailVertGeo, goldMat);
    vOuter.position.set(s * (halfB + rimW - 0.004), boardSurfaceY - rimH * 0.44, 0);
    boardGroup.add(vOuter);
  }

  // 4 Ornamental Corner Plinths & Smooth Gold Rosette Medallions
  const cornerPlinthGeo = new THREE.BoxGeometry(rimW + 0.012, rimH + 0.004, rimW + 0.012);
  const cornerBossGeo = new THREE.CylinderGeometry(0.034, 0.040, 0.012, 24);
  const cornerStudGeo = new THREE.SphereGeometry(0.015, 16, 12);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (halfB + rimW * 0.5);
      const cz = sz * (halfB + rimW * 0.5);
      const plinth = new THREE.Mesh(cornerPlinthGeo, darkStoneMat);
      plinth.position.set(cx, boardSurfaceY - rimH * 0.44, cz);
      plinth.receiveShadow = true;
      boardGroup.add(plinth);

      const boss = new THREE.Mesh(cornerBossGeo, goldMat);
      boss.position.set(cx, topY + 0.005, cz);
      boss.rotation.y = Math.PI / 8;
      boardGroup.add(boss);

      const stud = new THREE.Mesh(cornerStudGeo, goldMat);
      stud.position.set(cx, topY + 0.016, cz);
      boardGroup.add(stud);
    }
  }
}
