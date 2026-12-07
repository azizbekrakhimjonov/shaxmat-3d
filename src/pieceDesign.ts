import * as THREE from 'three';

export type PieceType = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';
export type PieceColor = 'w' | 'b';

export const PIECE_SCALE_MULT: Record<PieceType, number> = {
  pawn: 0.90,
  rook: 1.00,
  knight: 0.98,
  bishop: 0.99,
  queen: 1.03,
  king: 1.07,
};

export const PIECE_HEIGHTS_ENHANCED: Record<PieceType, number> = {
  pawn: 0.37,
  rook: 0.54,
  knight: 0.51,
  bishop: 0.55,
  queen: 0.59,
  king: 0.66,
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
}

const STONE_GLSL_HELPERS = `
  float pcHash3(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float pcNoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(pcHash3(i + vec3(0.0, 0.0, 0.0)), pcHash3(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(pcHash3(i + vec3(0.0, 1.0, 0.0)), pcHash3(i + vec3(1.0, 1.0, 0.0)), f.x),
        f.y
      ),
      mix(
        mix(pcHash3(i + vec3(0.0, 0.0, 1.0)), pcHash3(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(pcHash3(i + vec3(0.0, 1.0, 1.0)), pcHash3(i + vec3(1.0, 1.0, 1.0)), f.x),
        f.y
      ),
      f.z
    );
  }

  float pcFbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    vec3 shift = vec3(13.7, 29.3, 7.1);
    for (int i = 0; i < 3; i++) {
      v += a * pcNoise3(p);
      p = p * 2.04 + shift;
      a *= 0.5;
    }
    return v;
  }
`;

function applyStoneShader(
  mat: THREE.MeshPhysicalMaterial,
  options: { isBlack: boolean; isAttachment?: boolean; isBoardTile?: boolean }
) {
  const { isBlack, isAttachment = false, isBoardTile = false } = options;
  const cacheTag = `wizard-stone-${isBlack ? 'b' : 'w'}-${isAttachment ? 'att' : isBoardTile ? 'tile' : 'body'}-v3`;
  mat.customProgramCacheKey = () => cacheTag;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHeightBias = { value: isAttachment ? 1.25 : 0.0 };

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
      ${STONE_GLSL_HELPERS}`
    );

    if (isBoardTile) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 sp = vPieceLocalPos * 6.5 + vec3(1.7, 0.3, 2.4);
        float warp = pcFbm(sp);
        float grain = pcNoise3(sp * 9.0);
        float vein = pow(1.0 - abs(sin(sp.x * 2.2 + sp.z * 1.9 + warp * 5.2)), 6.0);
        float secondaryVein = pow(1.0 - abs(sin(sp.x * 4.1 - sp.z * 3.4 + warp * 4.5)), 8.0);
        ${
          isBlack
            ? `
            vec3 baseDark = vec3(0.085, 0.095, 0.125);
            vec3 cloudDark = vec3(0.135, 0.148, 0.185);
            vec3 veinLight = vec3(0.38, 0.41, 0.46);
            vec3 goldTrace = vec3(0.54, 0.44, 0.24);
            vec3 col = mix(baseDark, cloudDark, warp);
            col = mix(col, veinLight, vein * 0.42);
            col = mix(col, goldTrace, secondaryVein * 0.26);
            col *= mix(0.94, 1.06, grain);
            diffuseColor.rgb = col;
            `
            : `
            vec3 baseLight = vec3(0.84, 0.80, 0.72);
            vec3 cloudLight = vec3(0.75, 0.70, 0.61);
            vec3 veinDark = vec3(0.52, 0.48, 0.42);
            vec3 goldTrace = vec3(0.76, 0.64, 0.40);
            vec3 col = mix(baseLight, cloudLight, warp * 0.75);
            col = mix(col, veinDark, vein * 0.38);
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
      float warp1 = pcFbm(sp);
      float warp2 = pcFbm(sp * 1.9 + vec3(4.2, 1.8, 6.7));
      float microGrain = pcNoise3(localSamplePos * 46.0);
      float fineChisel = pcNoise3(localSamplePos * 22.0);

      // Diagonal flowing Calacatta / Nero Marquina mineral veins
      float veinField = sin(sp.x * 2.6 + sp.y * 1.45 + sp.z * 2.1 + warp1 * 5.6);
      float primaryVein = pow(1.0 - abs(veinField), 7.5);
      float secondaryField = sin(sp.x * 4.8 - sp.y * 2.3 + sp.z * 3.9 + warp2 * 4.8);
      float secondaryVein = pow(1.0 - abs(secondaryField), 10.0);

      // Geometric carved curvature & pedestal contact AO
      vec3 dNdx = dFdx(vPieceLocalNormal);
      vec3 dNdy = dFdy(vPieceLocalNormal);
      float edgeCurv = clamp(length(dNdx) + length(dNdy), 0.0, 1.0);
      float ridgeHighlight = smoothstep(0.08, 0.55, edgeCurv);
      float baseAO = smoothstep(0.01, 0.22, localSamplePos.y);
      float stoneCavity = mix(0.76, 1.0, baseAO) * mix(0.92, 1.05, fineChisel);

      ${
        isBlack
          ? `
          // Royal Nero Marquina / Polished Volcanic Basalt
          vec3 deepObsidian = vec3(0.115, 0.128, 0.165);
          vec3 slateCloud = vec3(0.185, 0.205, 0.255);
          vec3 silverCalcite = vec3(0.52, 0.56, 0.64);
          vec3 goldMineral = vec3(0.66, 0.53, 0.27);
          vec3 stoneCol = mix(deepObsidian, slateCloud, warp1 * 0.85);
          stoneCol = mix(stoneCol, silverCalcite, primaryVein * 0.42);
          stoneCol = mix(stoneCol, goldMineral, secondaryVein * 0.34);
          stoneCol *= mix(0.92, 1.08, microGrain);
          stoneCol = mix(stoneCol, stoneCol * 1.28 + vec3(0.04, 0.045, 0.055), ridgeHighlight * 0.62);
          stoneCol *= stoneCavity;
          diffuseColor.rgb = stoneCol;
          `
          : `
          // Royal Carrara / Calacatta Carved Marble
          vec3 warmIvory = vec3(0.935, 0.905, 0.845);
          vec3 alabasterCloud = vec3(0.845, 0.805, 0.735);
          vec3 taupeVein = vec3(0.56, 0.515, 0.455);
          vec3 champagneVein = vec3(0.78, 0.66, 0.42);
          vec3 stoneCol = mix(warmIvory, alabasterCloud, warp1 * 0.68);
          stoneCol = mix(stoneCol, taupeVein, primaryVein * 0.46);
          stoneCol = mix(stoneCol, champagneVein, secondaryVein * 0.28);
          stoneCol *= mix(0.95, 1.04, microGrain);
          stoneCol = mix(stoneCol, vec3(0.985, 0.965, 0.925), ridgeHighlight * 0.32);
          stoneCol *= stoneCavity;
          diffuseColor.rgb = stoneCol;
          `
      }`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float rGrain = pcNoise3((vPieceLocalPos + vec3(0.0, uHeightBias, 0.0)) * 34.0);
      float rEdge = clamp(length(dFdx(vPieceLocalNormal)) + length(dFdy(vPieceLocalNormal)), 0.0, 1.0);
      roughnessFactor = clamp(roughnessFactor + (rGrain - 0.5) * 0.14 - rEdge * 0.10, 0.14, 0.85);`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      vec3 viewDirW = normalize(vViewPosition);
      float rimFresnel = pow(1.0 - clamp(abs(dot(normal, viewDirW)), 0.0, 1.0), 2.8);
      ${
        isBlack
          ? `
          reflectedLight.indirectSpecular += vec3(0.24, 0.27, 0.34) * rimFresnel * 0.42;
          reflectedLight.indirectDiffuse += vec3(0.055, 0.050, 0.048) * diffuseColor.rgb;
          `
          : `
          float upperWrap = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
          reflectedLight.indirectDiffuse += vec3(0.12, 0.105, 0.085) * upperWrap * diffuseColor.rgb;
          reflectedLight.indirectSpecular += vec3(0.20, 0.18, 0.14) * rimFresnel * 0.22;
          `
      }`
    );
  };
  mat.needsUpdate = true;
}

function applyBrushedMetalShader(mat: THREE.MeshPhysicalMaterial, isSteel: boolean) {
  const tag = isSteel ? 'wizard-damascus-steel-v3' : 'wizard-antique-gold-v3';
  mat.customProgramCacheKey = () => tag;
  mat.onBeforeCompile = (shader) => {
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
      ${STONE_GLSL_HELPERS}`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float mNoise = pcFbm(vMetalPos * 14.0);
      float mBrush = pcNoise3(vec3(vMetalPos.x * 65.0, vMetalPos.y * 12.0, vMetalPos.z * 65.0));
      float mCurv = clamp(length(dFdx(vMetalNormal)) + length(dFdy(vMetalNormal)), 0.0, 1.0);
      ${
        isSteel
          ? `
          float damascus = 0.5 + 0.5 * sin(vMetalPos.y * 42.0 + vMetalPos.x * 18.0 + mNoise * 7.5);
          diffuseColor.rgb *= mix(0.84, 1.08, damascus * 0.65 + mBrush * 0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.98, 1.0), smoothstep(0.15, 0.65, mCurv) * 0.25);
          `
          : `
          diffuseColor.rgb *= mix(0.86, 1.08, mBrush * 0.6 + mNoise * 0.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.18, smoothstep(0.15, 0.65, mCurv) * 0.30);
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
 * Smooth contoured curved gothic Mitre lobe deformed from a high-res sphere.
 */
function buildSculptedMitreLobeGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 28, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const clampedY = Math.max(-0.18, vy);
    const normH = (clampedY + 0.18) / 1.18;

    const swell = 1.0 + Math.sin(normH * Math.PI) * 0.14;
    const tipTaper = Math.pow(Math.max(0.03, 1.0 - Math.pow(normH, 1.55) * 0.94), 0.72);
    const widthX = 0.084 * swell * tipTaper;
    const depthZ = 0.038 * swell * Math.pow(Math.max(0.06, 1.0 - normH * 0.85), 0.65);

    const zSculpt = vz < 0 ? vz * 0.65 : vz;
    const ySculpt = normH * 0.265;

    pos.setXYZ(i, vx * widthX, ySculpt, zSculpt * depthZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Layered Royal Guard curved shoulder pauldron shell for imperial armor silhouettes.
 */
function buildRoyalPauldronGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.115, 22, 14, 0, Math.PI, 0, Math.PI * 0.58);
  geo.scale(1.12, 0.76, 1.05);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved annular fortress merlon matching the cylindrical parapet of the Rook tower.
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
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Royal Watchtower Spire Cupola roof for the Rook's central beacon lantern.
 */
function buildWatchtowerCupolaGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.132, 0.0),
    new THREE.Vector2(0.136, 0.014),
    new THREE.Vector2(0.115, 0.032),
    new THREE.Vector2(0.088, 0.072),
    new THREE.Vector2(0.048, 0.125),
    new THREE.Vector2(0.020, 0.165),
    new THREE.Vector2(0.0, 0.195),
  ];
  return new THREE.LatheGeometry(pts, 8);
}

/**
 * Delicate turned Staunton finial profile for Pawn Royal Guard helmet crest.
 */
function buildPawnFinialGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.064, 0.0),
    new THREE.Vector2(0.068, 0.012),
    new THREE.Vector2(0.044, 0.024),
    new THREE.Vector2(0.034, 0.034),
    new THREE.Vector2(0.052, 0.056),
    new THREE.Vector2(0.054, 0.074),
    new THREE.Vector2(0.040, 0.094),
    new THREE.Vector2(0.018, 0.106),
    new THREE.Vector2(0.0, 0.112),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/**
 * Sculpted Heraldic Kite / Diamond Medallion Boss for Royal Guard shields and chestplates.
 */
function buildHeraldicShieldBossGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, height * 0.55);
  shape.lineTo(width * 0.5, height * 0.22);
  shape.quadraticCurveTo(width * 0.44, -height * 0.25, 0, -height * 0.58);
  shape.quadraticCurveTo(-width * 0.44, -height * 0.25, -width * 0.5, height * 0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

interface SharedInsigniaGeometries {
  contactDisc: THREE.CircleGeometry;
  // Shared Royal Guard soldier armor geometries
  pauldronShell: THREE.BufferGeometry;
  pauldronRim: THREE.TorusGeometry;
  heraldicChestShield: THREE.ExtrudeGeometry;
  gauntletCuff: THREE.TorusGeometry;
  gorgetCollar: THREE.TorusGeometry;
  // King
  kingFillet: THREE.TorusGeometry;
  kingArchTube: THREE.TubeGeometry;
  kingOrb: THREE.SphereGeometry;
  kingCross: THREE.ExtrudeGeometry;
  kingGem: THREE.OctahedronGeometry;
  // Queen
  queenFillet: THREE.TorusGeometry;
  queenPetal: THREE.ExtrudeGeometry;
  queenPearl: THREE.SphereGeometry;
  queenCenterGem: THREE.OctahedronGeometry;
  queenCenterCradle: THREE.TorusGeometry;
  // Bishop
  bishopMitreLobe: THREE.BufferGeometry;
  bishopMitreCollar: THREE.TorusGeometry;
  bishopOrphreyArc: THREE.TubeGeometry;
  bishopApexOrb: THREE.SphereGeometry;
  bishopBrowGem: THREE.OctahedronGeometry;
  bishopCrozierRing: THREE.TorusGeometry;
  bishopCrozierGem: THREE.OctahedronGeometry;
  // Knight
  knightManePlate: THREE.ExtrudeGeometry;
  knightChamfronFin: THREE.ExtrudeGeometry;
  knightHelmCrest: THREE.ExtrudeGeometry;
  knightLanceCollar: THREE.TorusGeometry;
  // Rook (Grand Royal Watchtower Fortress)
  rookTurretDeck: THREE.CylinderGeometry;
  rookCorniceRing: THREE.TorusGeometry;
  rookUpperCorniceRing: THREE.TorusGeometry;
  rookCorbelBracket: THREE.BoxGeometry;
  rookMerlonArc: THREE.BufferGeometry;
  rookMerlonCopingArc: THREE.BufferGeometry;
  rookCrestStud: THREE.OctahedronGeometry;
  rookLanternPlinth: THREE.CylinderGeometry;
  rookLanternRib: THREE.CylinderGeometry;
  rookLanternCrystal: THREE.OctahedronGeometry;
  rookCupolaRoof: THREE.LatheGeometry;
  rookSpireFinial: THREE.ConeGeometry;
  rookPortcullisArch: THREE.TorusGeometry;
  rookPortcullisBar: THREE.CylinderGeometry;
  // Pawn
  pawnCollar: THREE.TorusGeometry;
  pawnFinial: THREE.LatheGeometry;
  pawnHelmRidge: THREE.TorusGeometry;
  // Base collars
  baseRingStandard: THREE.TorusGeometry;
  baseRingRoyalUpper: THREE.TorusGeometry;
  baseOctagonPlinth: THREE.CylinderGeometry;
}

function buildSharedInsigniaGeometries(): SharedInsigniaGeometries {
  const kingArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.155, 0.35, 0),
    new THREE.Vector3(0.138, 0.45, 0),
    new THREE.Vector3(0.068, 0.525, 0),
    new THREE.Vector3(0.0, 0.545, 0),
  ]);

  const crossShape = new THREE.Shape();
  crossShape.moveTo(-0.011, 0.0);
  crossShape.lineTo(0.011, 0.0);
  crossShape.lineTo(0.009, 0.042);
  crossShape.lineTo(0.046, 0.037);
  crossShape.lineTo(0.050, 0.052);
  crossShape.lineTo(0.050, 0.074);
  crossShape.lineTo(0.046, 0.088);
  crossShape.lineTo(0.010, 0.082);
  crossShape.lineTo(0.017, 0.122);
  crossShape.lineTo(0.0, 0.130);
  crossShape.lineTo(-0.017, 0.122);
  crossShape.lineTo(-0.010, 0.082);
  crossShape.lineTo(-0.046, 0.088);
  crossShape.lineTo(-0.050, 0.074);
  crossShape.lineTo(-0.050, 0.052);
  crossShape.lineTo(-0.046, 0.037);
  crossShape.lineTo(-0.009, 0.042);
  crossShape.closePath();

  const kingCross = new THREE.ExtrudeGeometry(crossShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.0035,
    bevelSegments: 2,
  });
  kingCross.translate(0, 0, -0.007);

  const petalShape = new THREE.Shape();
  petalShape.moveTo(-0.014, 0.0);
  petalShape.lineTo(0.014, 0.0);
  petalShape.quadraticCurveTo(0.020, 0.045, 0.008, 0.085);
  petalShape.lineTo(0.0, 0.114);
  petalShape.lineTo(-0.008, 0.085);
  petalShape.quadraticCurveTo(-0.020, 0.045, -0.014, 0.0);
  petalShape.closePath();

  const queenPetal = new THREE.ExtrudeGeometry(petalShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.0025,
    bevelSegments: 2,
  });
  queenPetal.translate(0, 0, -0.004);

  const orphreyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.01, 0.044),
    new THREE.Vector3(0, 0.145, 0.038),
    new THREE.Vector3(0, 0.26, 0.010),
  ]);

  const maneShape = new THREE.Shape();
  maneShape.moveTo(-0.020, 0.0);
  maneShape.lineTo(0.020, 0.0);
  maneShape.lineTo(0.032, 0.060);
  maneShape.lineTo(0.0, 0.096);
  maneShape.lineTo(-0.028, 0.050);
  maneShape.closePath();
  const knightManePlate = new THREE.ExtrudeGeometry(maneShape, {
    depth: 0.030,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  knightManePlate.translate(0, 0, -0.015);

  const chamfronShape = new THREE.Shape();
  chamfronShape.moveTo(0, 0);
  chamfronShape.quadraticCurveTo(0.046, 0.038, 0.014, 0.115);
  chamfronShape.quadraticCurveTo(-0.018, 0.065, -0.028, 0.01);
  chamfronShape.closePath();
  const knightChamfronFin = new THREE.ExtrudeGeometry(chamfronShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.0035,
    bevelSegments: 2,
  });
  knightChamfronFin.translate(0, 0, -0.009);

  const helmCrestShape = new THREE.Shape();
  helmCrestShape.moveTo(0.035, 0.0);
  helmCrestShape.quadraticCurveTo(0.080, 0.082, -0.025, 0.118);
  helmCrestShape.quadraticCurveTo(-0.115, 0.072, -0.125, -0.025);
  helmCrestShape.quadraticCurveTo(-0.045, 0.018, 0.035, 0.0);
  const knightHelmCrest = new THREE.ExtrudeGeometry(helmCrestShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.0035,
    bevelSegments: 2,
  });
  knightHelmCrest.translate(0, 0, -0.008);

  // Curved annular stone battlements for the Rook Watchtower parapet
  const rookMerlonArc = buildCurvedMerlonGeo(0.228, 0.294, (36 * Math.PI) / 180, 0.128);
  const rookMerlonCopingArc = buildCurvedMerlonGeo(0.220, 0.302, (38 * Math.PI) / 180, 0.016);

  return {
    contactDisc: new THREE.CircleGeometry(0.45, 28),
    pauldronShell: buildRoyalPauldronGeo(),
    pauldronRim: new THREE.TorusGeometry(0.118, 0.011, 8, 20, Math.PI),
    heraldicChestShield: buildHeraldicShieldBossGeo(0.105, 0.128, 0.018),
    gauntletCuff: new THREE.TorusGeometry(0.086, 0.010, 8, 20),
    gorgetCollar: new THREE.TorusGeometry(0.135, 0.011, 8, 26),
    kingFillet: new THREE.TorusGeometry(0.162, 0.0095, 10, 32),
    kingArchTube: new THREE.TubeGeometry(kingArchCurve, 14, 0.0075, 8, false),
    kingOrb: new THREE.SphereGeometry(0.028, 16, 12),
    kingCross,
    kingGem: new THREE.OctahedronGeometry(0.015, 0),
    queenFillet: new THREE.TorusGeometry(0.132, 0.0085, 10, 32),
    queenPetal,
    queenPearl: new THREE.SphereGeometry(0.013, 10, 8),
    queenCenterGem: new THREE.OctahedronGeometry(0.029, 0),
    queenCenterCradle: new THREE.TorusGeometry(0.028, 0.006, 8, 20),
    bishopMitreLobe: buildSculptedMitreLobeGeo(),
    bishopMitreCollar: new THREE.TorusGeometry(0.094, 0.0095, 10, 28),
    bishopOrphreyArc: new THREE.TubeGeometry(orphreyCurve, 10, 0.0068, 8, false),
    bishopApexOrb: new THREE.SphereGeometry(0.020, 14, 10),
    bishopBrowGem: new THREE.OctahedronGeometry(0.019, 0),
    bishopCrozierRing: new THREE.TorusGeometry(0.044, 0.0065, 8, 22),
    bishopCrozierGem: new THREE.OctahedronGeometry(0.028, 0),
    knightManePlate,
    knightChamfronFin,
    knightHelmCrest,
    knightLanceCollar: new THREE.TorusGeometry(0.030, 0.0075, 8, 18),
    rookTurretDeck: new THREE.CylinderGeometry(0.236, 0.236, 0.020, 28),
    rookCorniceRing: new THREE.TorusGeometry(0.278, 0.013, 10, 36),
    rookUpperCorniceRing: new THREE.TorusGeometry(0.292, 0.010, 10, 36),
    rookCorbelBracket: new THREE.BoxGeometry(0.036, 0.068, 0.044),
    rookMerlonArc,
    rookMerlonCopingArc,
    rookCrestStud: new THREE.OctahedronGeometry(0.016, 0),
    rookLanternPlinth: new THREE.CylinderGeometry(0.118, 0.146, 0.038, 8),
    rookLanternRib: new THREE.CylinderGeometry(0.010, 0.012, 0.135, 8),
    rookLanternCrystal: new THREE.OctahedronGeometry(0.046, 0),
    rookCupolaRoof: buildWatchtowerCupolaGeo(),
    rookSpireFinial: new THREE.ConeGeometry(0.016, 0.062, 8),
    rookPortcullisArch: new THREE.TorusGeometry(0.072, 0.010, 8, 20, Math.PI),
    rookPortcullisBar: new THREE.CylinderGeometry(0.0065, 0.0065, 0.135, 8),
    pawnCollar: new THREE.TorusGeometry(0.088, 0.009, 10, 24),
    pawnFinial: buildPawnFinialGeo(),
    pawnHelmRidge: new THREE.TorusGeometry(0.118, 0.0075, 8, 24, Math.PI),
    baseRingStandard: new THREE.TorusGeometry(0.365, 0.015, 10, 32),
    baseRingRoyalUpper: new THREE.TorusGeometry(0.398, 0.016, 10, 32),
    baseOctagonPlinth: new THREE.CylinderGeometry(0.392, 0.415, 0.048, 8),
  };
}

export function createPieceDesignSystem(): PieceDesignSystem {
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
  applyStoneShader(whitePieceMat, { isBlack: false });

  const blackPieceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.27,
    metalness: 0.06,
    clearcoat: 0.62,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.25,
  });
  applyStoneShader(blackPieceMat, { isBlack: true });

  const whiteDetailStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.44,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.05,
  });
  applyStoneShader(whiteDetailStoneMat, { isBlack: false, isAttachment: true });

  const blackDetailStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.27,
    metalness: 0.06,
    clearcoat: 0.64,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.25,
  });
  applyStoneShader(blackDetailStoneMat, { isBlack: true, isAttachment: true });

  const whiteGoldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3be58,
    roughness: 0.21,
    metalness: 0.92,
    clearcoat: 0.38,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.45,
  });
  applyBrushedMetalShader(whiteGoldTrimMat, false);

  const blackGoldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99c3c,
    roughness: 0.24,
    metalness: 0.91,
    clearcoat: 0.34,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.38,
  });
  applyBrushedMetalShader(blackGoldTrimMat, false);

  const forgedSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6edf5,
    roughness: 0.16,
    metalness: 0.95,
    clearcoat: 0.32,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.55,
  });
  applyBrushedMetalShader(forgedSteelMat, true);

  const whiteArcaneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe48a,
    emissive: 0xffb732,
    emissiveIntensity: 0.98,
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const blackArcaneMat = new THREE.MeshPhysicalMaterial({
    color: 0xff9b4a,
    emissive: 0xe64a19,
    emissiveIntensity: 1.08,
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const lightBoardTileMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.85,
  });
  applyStoneShader(lightBoardTileMat, { isBlack: false, isBoardTile: true });

  const darkBoardTileMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.10,
    clearcoat: 0.52,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.95,
  });
  applyStoneShader(darkBoardTileMat, { isBlack: true, isBoardTile: true });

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

  function attachIdentityDetails(root: THREE.Object3D, type: PieceType, color: PieceColor): THREE.Mesh | null {
    const stoneMat = color === 'w' ? whiteDetailStoneMat : blackDetailStoneMat;
    const goldMat = color === 'w' ? whiteGoldTrimMat : blackGoldTrimMat;
    const arcaneMat = color === 'w' ? whiteArcaneMat : blackArcaneMat;

    // 1. Ground Contact Shadow & Royal Stepped Plinth Ring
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

      if (type === 'king' || type === 'queen') {
        addMesh(baseMount, geos.baseRingRoyalUpper, goldMat, [0, 0.028, 0], [Math.PI / 2, 0, 0], false);
        addMesh(baseMount, geos.baseRingStandard, goldMat, [0, 0.004, 0], [Math.PI / 2, 0, 0], false);
      } else if (type === 'rook') {
        addMesh(baseMount, geos.baseOctagonPlinth, stoneMat, [0, 0.010, 0], [0, Math.PI / 8, 0], true);
        addMesh(baseMount, geos.baseRingRoyalUpper, goldMat, [0, 0.036, 0], [Math.PI / 2, 0, 0], false);
        addMesh(baseMount, geos.baseRingStandard, goldMat, [0, 0.004, 0], [Math.PI / 2, 0, 0], false);
      } else if (type === 'bishop' || type === 'knight') {
        addMesh(baseMount, geos.baseRingStandard, goldMat, [0, 0.008, 0], [Math.PI / 2, 0, 0], false);
      } else {
        addMesh(baseMount, geos.baseRingStandard, goldMat, [0, 0.006, 0], [Math.PI / 2, 0, 0], false);
      }
    }

    // 2. Unified Royal Guard Soldiers Armor, Heraldry & Piece Crowns
    if (type === 'king') {
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 1.05, 0.025);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        addMesh(torsoMnt, geos.gorgetCollar, goldMat, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
        const chestCrest = addMesh(torsoMnt, geos.heraldicChestShield, goldMat, [0, 0.14, 0.215]);
        chestCrest.scale.setScalar(1.08);
        addMesh(torsoMnt, geos.kingGem, arcaneMat, [0, 0.15, 0.232]);
      }

      const swordMnt = createMountOnBone(root, 'Greatsword_Bone');
      if (swordMnt) {
        addMesh(swordMnt, geos.kingGem, arcaneMat, [0, 0.06, 0.028]);
      }

      const mnt = createMountOnBone(root, 'Head_Crown');
      if (mnt) {
        addMesh(mnt, geos.kingFillet, goldMat, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          addMesh(mnt, geos.kingGem, arcaneMat, [Math.cos(ang) * 0.164, 0.345, Math.sin(ang) * 0.164]);
        }
        for (let i = 0; i < 4; i++) {
          addMesh(mnt, geos.kingArchTube, goldMat, [0, 0, 0], [0, (i * Math.PI) / 2, 0]);
        }
        addMesh(mnt, geos.kingOrb, goldMat, [0, 0.56, 0]);
        addMesh(mnt, geos.kingCross, goldMat, [0, 0.585, 0]);
        addMesh(mnt, geos.kingGem, arcaneMat, [0, 0.65, 0.011]);
        addMesh(mnt, geos.kingGem, arcaneMat, [0, 0.65, -0.011]);
      }
    } else if (type === 'queen') {
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 0.92, 0.02);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        addMesh(torsoMnt, geos.gorgetCollar, goldMat, [0, 0.31, 0], [Math.PI / 2, 0, 0]);
        const brooch = addMesh(torsoMnt, geos.heraldicChestShield, goldMat, [0, 0.14, 0.185]);
        brooch.scale.setScalar(0.86);
        addMesh(torsoMnt, geos.queenPearl, arcaneMat, [0, 0.15, 0.200]);
      }

      const mnt = createMountOnBone(root, 'Head_Crown');
      if (mnt) {
        addMesh(mnt, geos.queenFillet, goldMat, [0, 0.42, 0], [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const spokeHolder = new THREE.Group();
          spokeHolder.position.set(0, 0.42, 0);
          spokeHolder.rotation.y = ang;

          const petal = new THREE.Mesh(geos.queenPetal, goldMat);
          petal.position.set(0.128, 0.0, 0);
          petal.rotation.y = Math.PI / 2;
          petal.rotation.x = 0.28;
          petal.castShadow = true;
          spokeHolder.add(petal);

          const pearl = new THREE.Mesh(geos.queenPearl, i % 2 === 0 ? arcaneMat : stoneMat);
          pearl.position.set(0.160, 0.112, 0);
          pearl.castShadow = true;
          spokeHolder.add(pearl);
          mnt.add(spokeHolder);
        }
        addMesh(mnt, geos.queenCenterCradle, goldMat, [0, 0.475, 0], [Math.PI / 2, 0, 0]);
        const gem = addMesh(mnt, geos.queenCenterGem, arcaneMat, [0, 0.495, 0]);
        gem.scale.set(0.9, 1.35, 0.9);
      }
    } else if (type === 'bishop') {
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 0.86, 0.02);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        addMesh(torsoMnt, geos.gorgetCollar, goldMat, [0, 0.30, 0], [Math.PI / 2, 0, 0]);
        const chestShield = addMesh(torsoMnt, geos.heraldicChestShield, goldMat, [0, 0.14, 0.188]);
        chestShield.scale.setScalar(0.84);
        addMesh(torsoMnt, geos.bishopBrowGem, arcaneMat, [0, 0.15, 0.204]);
      }

      const mnt = createMountOnBone(root, 'Head_Mitre');
      if (mnt) {
        addMesh(mnt, geos.bishopMitreCollar, goldMat, [0, 0.265, 0], [Math.PI / 2, 0, 0]);

        const mitreGroup = new THREE.Group();
        mitreGroup.position.set(0, 0.265, 0);
        mitreGroup.rotation.y = 0.36;

        const frontLobe = addMesh(mitreGroup, geos.bishopMitreLobe, stoneMat, [0, 0, 0.026], [0.12, 0, 0]);
        const backLobe = addMesh(mitreGroup, geos.bishopMitreLobe, stoneMat, [0, -0.015, -0.032], [-0.15, Math.PI, 0]);
        frontLobe.scale.set(1.0, 1.05, 1.0);
        backLobe.scale.set(0.96, 0.96, 0.96);

        addMesh(mitreGroup, geos.bishopOrphreyArc, goldMat, [0, 0, 0.024], [0.12, 0, 0]);
        addMesh(mitreGroup, geos.bishopOrphreyArc, goldMat, [0, -0.015, -0.030], [-0.15, Math.PI, 0]);

        addMesh(mitreGroup, geos.bishopApexOrb, goldMat, [0, 0.280, 0.044]);
        addMesh(mitreGroup, geos.bishopBrowGem, arcaneMat, [0, 0.095, 0.068]);
        mnt.add(mitreGroup);
      }

      const crozierMnt = createMountOnBone(root, 'Crozier_Bone');
      if (crozierMnt) {
        addMesh(crozierMnt, geos.bishopCrozierRing, goldMat, [0, 0.664, 0.036], [0, Math.PI / 4, 0]);
        const lantern = addMesh(crozierMnt, geos.bishopCrozierGem, arcaneMat, [0, 0.664, 0.036]);
        lantern.scale.set(0.95, 1.3, 0.95);
      }
    } else if (type === 'knight') {
      const chestMnt = createMountOnBone(root, 'Horse_Chest');
      if (chestMnt) {
        const breastplate = addMesh(chestMnt, geos.heraldicChestShield, goldMat, [0, 0.02, 0.23]);
        breastplate.scale.setScalar(1.08);
        addMesh(chestMnt, geos.bishopBrowGem, arcaneMat, [0, 0.03, 0.246]);
      }

      const neckMnt = createMountOnBone(root, 'Horse_Neck');
      if (neckMnt) {
        for (let i = 0; i < 6; i++) {
          const u = i / 5;
          const plate = addMesh(
            neckMnt,
            geos.knightManePlate,
            i % 2 === 0 ? stoneMat : goldMat,
            [0, -0.05 + u * 0.25, -0.14 + u * 0.06],
            [-0.45 + u * 0.25, Math.PI / 2, 0]
          );
          plate.scale.setScalar(0.86 - u * 0.16);
        }
      }

      const horseHeadMnt = createMountOnBone(root, 'Horse_Head');
      if (horseHeadMnt) {
        addMesh(horseHeadMnt, geos.knightChamfronFin, goldMat, [0, 0.09, 0.08], [0.22, Math.PI / 2, 0]);
        addMesh(horseHeadMnt, geos.bishopBrowGem, arcaneMat, [0, 0.095, 0.19]);
      }

      const riderMnt = createMountOnBone(root, 'Rider_Head');
      if (riderMnt) {
        addMesh(riderMnt, geos.knightHelmCrest, goldMat, [0, 0.27, -0.01], [0, Math.PI / 2, 0]);
      }

      const shieldMnt = createMountOnBone(root, 'Shield_Bone');
      if (shieldMnt) {
        const boss = addMesh(shieldMnt, geos.heraldicChestShield, goldMat, [-0.04, 0, 0.02], [0, -Math.PI / 3, 0]);
        boss.scale.setScalar(0.85);
      }

      const lanceMnt = createMountOnBone(root, 'Lance_Bone');
      if (lanceMnt) {
        addMesh(lanceMnt, geos.knightLanceCollar, goldMat, [0, 0.22, 0.18], [Math.PI / 4, 0, 0]);
      }
    } else if (type === 'rook') {
      // Royal Siege Sentinel Fortress Warrior: pauldrons + cuffs + portcullis gate crest + Watchtower Beacon Crown!
      attachRoyalShoulderPauldrons(root, 'SiegeArm.L', 'SiegeArm.R', stoneMat, goldMat, 1.06, 0.03);

      for (const fistName of ['Fist.L', 'Fist.R']) {
        const fistMnt = createMountOnBone(root, fistName);
        if (fistMnt) {
          addMesh(fistMnt, geos.gauntletCuff, goldMat, [0, 0.08, 0], [Math.PI / 2, 0, 0]);
        }
      }

      const portcullisMnt = createMountOnBone(root, 'Portcullis_Bone');
      if (portcullisMnt) {
        addMesh(portcullisMnt, geos.rookPortcullisArch, goldMat, [0, 0.05, 0.015], [0, 0, 0]);
        for (const bx of [-0.042, 0, 0.042]) {
          addMesh(portcullisMnt, geos.rookPortcullisBar, forgedSteelMat, [bx, 0.015, 0.012]);
        }
        const gateBoss = addMesh(portcullisMnt, geos.heraldicChestShield, goldMat, [0, 0.16, 0.015]);
        gateBoss.scale.setScalar(0.78);
        addMesh(portcullisMnt, geos.rookCrestStud, arcaneMat, [0, 0.17, 0.028]);
      }

      // Battlement_Crown rests at y = 1.06 -> turret top at dy = 0.21 (local y = 1.27)
      const mnt = createMountOnBone(root, 'Battlement_Crown');
      if (mnt) {
        // Recessed stone parapet floor & twin overhanging machicolation cornice rings
        addMesh(mnt, geos.rookTurretDeck, stoneMat, [0, 0.205, 0], [0, 0, 0], false);
        addMesh(mnt, geos.rookCorniceRing, goldMat, [0, 0.188, 0], [Math.PI / 2, 0, 0]);
        addMesh(mnt, geos.rookUpperCorniceRing, goldMat, [0, 0.214, 0], [Math.PI / 2, 0, 0]);

        // 12 sculpted medieval stone corbel brackets beneath the overhanging battlements
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const corbel = addMesh(
            mnt,
            geos.rookCorbelBracket,
            stoneMat,
            [Math.cos(ang) * 0.264, 0.162, Math.sin(ang) * 0.264],
            [0, -ang + Math.PI / 2, 0]
          );
          corbel.rotation.x = 0.18;
        }

        // 6 Prominent Curved Stone Battlements with Gold Coping & Torch Studs
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const mGroup = new THREE.Group();
          mGroup.position.set(0, 0.214, 0);
          mGroup.rotation.y = ang;
          addMesh(mGroup, geos.rookMerlonArc, stoneMat, [0, 0, 0]);
          addMesh(mGroup, geos.rookMerlonCopingArc, goldMat, [0, 0.130, 0]);
          addMesh(
            mGroup,
            geos.rookCrestStud,
            i % 2 === 0 ? arcaneMat : goldMat,
            [0.258 * Math.cos(0), 0.072, 0.258 * Math.sin(0)]
          );
          mnt.add(mGroup);
        }

        // Grand Central Royal Watchtower Beacon Lantern & Cupola Spire (gives the Rook commanding silhouette height!)
        const towerTop = new THREE.Group();
        towerTop.position.set(0, 0.215, 0);
        addMesh(towerTop, geos.rookLanternPlinth, stoneMat, [0, 0.019, 0], [0, Math.PI / 8, 0]);
        addMesh(towerTop, geos.knightChamfronFin, goldMat, [0, 0.04, 0.10], [0, Math.PI / 2, 0]); // tiny royal heraldic spur

        // 4 Gothic Stone/Gold Lantern Pillars surrounding glowing core crystal
        for (let i = 0; i < 4; i++) {
          const pAng = (i / 4) * Math.PI * 2 + Math.PI / 4;
          addMesh(towerTop, geos.rookLanternRib, goldMat, [
            Math.cos(pAng) * 0.095,
            0.105,
            Math.sin(pAng) * 0.095,
          ]);
        }

        const beaconCrystal = addMesh(towerTop, geos.rookLanternCrystal, arcaneMat, [0, 0.108, 0]);
        beaconCrystal.scale.set(0.95, 1.55, 0.95);

        // Octagonal Stone & Gold Cupola Roof + Royal Spire Finial
        addMesh(towerTop, geos.rookCupolaRoof, stoneMat, [0, 0.168, 0], [0, Math.PI / 8, 0]);
        addMesh(towerTop, geos.rookSpireFinial, goldMat, [0, 0.378, 0]);
        addMesh(towerTop, geos.rookCrestStud, arcaneMat, [0, 0.415, 0]);
        mnt.add(towerTop);
      }
    } else if (type === 'pawn') {
      // Royal Palace Vanguard Guard: pauldrons + chest crest + shield boss + helmet crest & Staunton finial
      attachRoyalShoulderPauldrons(root, 'Shoulder.L', 'Shoulder.R', stoneMat, goldMat, 0.72, 0.018);

      const torsoMnt = createMountOnBone(root, 'Torso');
      if (torsoMnt) {
        const chestShield = addMesh(torsoMnt, geos.heraldicChestShield, goldMat, [0, 0.06, 0.145]);
        chestShield.scale.setScalar(0.68);
        addMesh(torsoMnt, geos.kingGem, arcaneMat, [0, 0.07, 0.158]);
      }

      const shieldMnt = createMountOnBone(root, 'Shield_Bone');
      if (shieldMnt) {
        const boss = addMesh(shieldMnt, geos.heraldicChestShield, goldMat, [-0.025, 0, 0.032], [0, -Math.PI / 4, 0]);
        boss.scale.setScalar(0.72);
      }

      const mnt = createMountOnBone(root, 'Head');
      if (mnt) {
        addMesh(mnt, geos.pawnCollar, goldMat, [0, 0.235, 0], [Math.PI / 2, 0, 0]);
        addMesh(mnt, geos.pawnHelmRidge, goldMat, [0, 0.125, 0.015], [0, Math.PI / 2, 0]);
        addMesh(mnt, geos.pawnFinial, stoneMat, [0, 0.245, 0]);
      }
    }

    return contactMesh;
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

    // Deep obsidian veined backdrop
    const bgGrad = horizontal
      ? ctx.createLinearGradient(0, 0, 0, H)
      : ctx.createLinearGradient(0, 0, W, 0);
    bgGrad.addColorStop(0.0, '#10131c');
    bgGrad.addColorStop(0.5, '#191d29');
    bgGrad.addColorStop(1.0, '#0d1018');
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

  // 4 Ornamental Corner Plinths & Gold Rosette Medallions
  const cornerPlinthGeo = new THREE.BoxGeometry(rimW + 0.012, rimH + 0.004, rimW + 0.012);
  const cornerBossGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.014, 8);
  const cornerStudGeo = new THREE.OctahedronGeometry(0.016, 0);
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
