import * as THREE_NS from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  createPieceDesignSystem,
  createBoardCoordinateBorder,
  PIECE_SCALE_MULT,
  PIECE_HEIGHTS_ENHANCED
} from './pieceDesign';
import { soundEngine } from './soundEngine';
import { CHESS_PUZZLES } from './puzzles';

/** @type {any} */
const THREE = THREE_NS;
const SkeletonUtils = { clone: cloneSkeleton };

export function initWizardChess() {
    // =========================================================================
    // Constants & Board Coordinates
    // =========================================================================
    const PIECE_TYPES = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'];
    const PIECE_VALUES = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 20000 };
    const BOARD_SQ_SIZE = 0.34;
    const BOARD_SURFACE_Y = 0.775;

    function boardToWorld(r, c) {
      return new THREE.Vector3(
        (c - 3.5) * BOARD_SQ_SIZE,
        BOARD_SURFACE_Y,
        (r - 3.5) * BOARD_SQ_SIZE
      );
    }

    function easeInOutCubic(x) {
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }

    function smootherstep(x) {
      const t = Math.max(0, Math.min(1, x));
      return t * t * t * (t * (t * 6 - 15) + 10);
    }

    function lerpAngle(a, b, t) {
      let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return a + diff * t;
    }

    function easeOutCubic(x) {
      return 1 - Math.pow(1 - x, 3);
    }

    // =========================================================================
    // Scene, Camera, Renderer, and Cathedral Lighting
    // =========================================================================
    const container = document.getElementById('canvas-container') || document.getElementById('viewport-container');
    if (container) container.innerHTML = '';
    const isAutomatedTest = Boolean(
      navigator.webdriver || new URLSearchParams(window.location.search).get('autotest') === '1'
    );
    const renderer = new THREE.WebGLRenderer({
      antialias: !isAutomatedTest,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: isAutomatedTest
    });

    // Detect low-end / integrated GPU hardware so simpler PCs start smooth automatically
    let detectedGpuString = '';
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        detectedGpuString = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      }
    } catch (e) {}

    const isLowEndHardware = (() => {
      if (isAutomatedTest) return false;
      const gpu = detectedGpuString.toLowerCase();
      const weakGpuPattern =
        /intel|uhd graphics|hd graphics|iris|swiftshader|llvmpipe|mesa|software|mali|adreno \(tm\) [456]/i;
      const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
      const lowMem = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4;
      return weakGpuPattern.test(gpu) || (lowCores && lowMem);
    })();

    let gfxMode = 'auto'; // 'auto' | 'smooth' | 'high'
    try {
      const savedGfx = localStorage.getItem('mk_chess_gfx_mode');
      if (savedGfx === 'auto' || savedGfx === 'smooth' || savedGfx === 'high') {
        gfxMode = savedGfx;
      }
    } catch (e) {}
    let autoDowngradedToSmooth = false;
    let isSmoothMode = gfxMode === 'smooth' || (gfxMode === 'auto' && isLowEndHardware);

    function getTargetPixelRatio() {
      const dpr = window.devicePixelRatio || 1;
      return Math.min(dpr, isSmoothMode ? 1.0 : 1.5);
    }

    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(getTargetPixelRatio());
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isSmoothMode ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a12);
    scene.fog = new THREE.FogExp2(0x080b14, 0.015);

    // Self-contained Cathedral PMREM Environment (inspired by three-gpu-pathtracer & realism-effects)
    function createCathedralPMREMEnvironment(glRenderer) {
      const pmremGen = new THREE.PMREMGenerator(glRenderer);
      pmremGen.compileEquirectangularShader();
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x161412);
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const addPanel = (colorHex, intensity, pos, scl) => {
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(colorHex).multiplyScalar(intensity)
        });
        const m = new THREE.Mesh(boxGeo, mat);
        m.position.fromArray(pos);
        m.scale.fromArray(scl);
        envScene.add(m);
      };
      // Upper warm sunlit gallery & Rose Window light panels
      addPanel(0xffe8c8, 2.5, [0, 9.5, -12.0], [10.0, 2.0, 1.5]);
      addPanel(0xffe2b8, 2.4, [0, 9.5, 12.0], [10.0, 2.0, 1.5]);
      addPanel(0xf5e2c6, 1.9, [-9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
      addPanel(0xf5e2c6, 1.9, [9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
      // Warm twin fire cauldron & travertine bounce panels
      addPanel(0xff9c42, 3.1, [-4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
      addPanel(0xff9c42, 3.1, [4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
      addPanel(0x7c644b, 1.0, [0, -4.0, 0.0], [16.0, 1.0, 24.0]);
      const envTex = pmremGen.fromScene(envScene, 0.04).texture;
      boxGeo.dispose();
      pmremGen.dispose();
      return envTex;
    }

    scene.environment = createCathedralPMREMEnvironment(renderer);
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = 0.44;
    }

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.22, 65);
    camera.position.set(0, 2.22, 2.72);

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.075;
    orbitControls.rotateSpeed = 0.78;
    orbitControls.zoomSpeed = 0.85;
    orbitControls.panSpeed = 0.80;
    orbitControls.maxPolarAngle = Math.PI * 0.88;
    orbitControls.minPolarAngle = 0.05;
    orbitControls.minDistance = 0.95;
    orbitControls.maxDistance = 36.0;
    orbitControls.target.set(0, 0.85, -0.15);
    orbitControls.update();

    const unlockSoundOnce = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockSoundOnce, { once: true, capture: true });
    window.addEventListener('keydown', unlockSoundOnce, { once: true, capture: true });

    // =========================================================================
    // Feature 5: Hold Shift + Mouse Drag (Left=Rotate, Right=Pan) Axis Lock (X or Y)
    // =========================================================================
    let isShiftKeyDown = false;
    const shiftDragState = {
      active: false,
      startX: 0,
      startY: 0,
      lockedAxis: null // 'x' | 'y' | null
    };

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') isShiftKeyDown = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') {
        isShiftKeyDown = false;
        shiftDragState.lockedAxis = null;
      }
    });

    // Capture pointerdown BEFORE OrbitControls so Shift+LeftClick stays ROTATE (instead of OrbitControls' default Shift->PAN swap)
    renderer.domElement.addEventListener(
      'pointerdown',
      (e) => {
        shiftDragState.active = true;
        shiftDragState.startX = e.clientX;
        shiftDragState.startY = e.clientY;
        shiftDragState.lockedAxis = null;
        if (e.shiftKey) {
          isShiftKeyDown = true;
          if (e.button === 0) {
            try {
              Object.defineProperty(e, 'shiftKey', {
                get: () => false,
                configurable: true
              });
            } catch (err) {}
          }
        }
      },
      { capture: true }
    );

    window.addEventListener('pointerup', () => {
      shiftDragState.active = false;
      shiftDragState.lockedAxis = null;
    });

    const origHandleMouseMoveRotate = orbitControls._handleMouseMoveRotate.bind(orbitControls);
    orbitControls._handleMouseMoveRotate = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMoveRotate({
            clientX: event.clientX,
            clientY: this._rotateStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMoveRotate({
            clientX: this._rotateStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMoveRotate(event);
    };

    const origHandleMouseMovePan = orbitControls._handleMouseMovePan.bind(orbitControls);
    orbitControls._handleMouseMovePan = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMovePan({
            clientX: event.clientX,
            clientY: this._panStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMovePan({
            clientX: this._panStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMovePan(event);
    };

    // Warm Sunlit Gallery & Sanctum Chiaroscuro Lighting
    const hemiLight = new THREE.HemisphereLight(0xefe0c9, 0x362417, 0.70);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffeed4, 2.65);
    keyLight.position.set(3.8, 8.5, 4.2);
    keyLight.castShadow = true;
    const initShadowRes = isSmoothMode ? 1024 : 1536;
    keyLight.shadow.mapSize.width = initShadowRes;
    keyLight.shadow.mapSize.height = initShadowRes;
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 22.0;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    // Subtle directional rim/fill (kept low so opposing directional lights never cancel normal-map mortar shadows)
    const rimLight = new THREE.DirectionalLight(0xedd9be, 0.76);
    rimLight.position.set(-4.5, 6.0, -6.5);
    scene.add(rimLight);

    const southFillLight = new THREE.DirectionalLight(0xffe3bd, 0.62);
    southFillLight.position.set(4.2, 5.8, 7.5);
    scene.add(southFillLight);

    // Twin Flickering Brazier Point Lights (centered at x = +/-3.65, z = 0.00; flanking column bounce is evaluated in shader)
    const brazierCoords = [
      { pos: [-3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 },
      { pos: [3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 }
    ];
    const brazierLights = [];
    for (const cfg of brazierCoords) {
      const pLight = new THREE.PointLight(0xff8e32, cfg.baseIntensity, cfg.dist, 1.40);
      pLight.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      pLight.userData.baseIntensity = cfg.baseIntensity;
      scene.add(pLight);
      brazierLights.push(pLight);
    }

    // Realistic Gaseous GLSL Brazier Flames & Soft Warm Firelight Glow (zero bouncing shapes)
    const brazierFireUniforms = [];
    const brazierGlowSprites = [];

    function createSoftGlowTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
      grad.addColorStop(0.0, 'rgba(255, 226, 155, 0.88)');
      grad.addColorStop(0.18, 'rgba(255, 154, 52, 0.50)');
      grad.addColorStop(0.45, 'rgba(255, 92, 16, 0.18)');
      grad.addColorStop(0.75, 'rgba(210, 48, 4, 0.04)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Strip the 14 tiny static icosphere spark balls baked above Opt8_Brazier_Flame_Mid (y > 1.26, height < 0.10)
    // while preserving 100% of the sculpted flame tongues (which start at y = 0.59..0.61)
    function stripIcosphereSparksFromFlameGeometry(geometry) {
      if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
      const pos = geometry.attributes.position;
      if (geometry.index) {
        const idx = geometry.index.array;
        for (let i = 0; i < idx.length; i += 3) {
          const i0 = idx[i];
          const i1 = idx[i + 1];
          const i2 = idx[i + 2];
          const y0 = pos.getY(i0);
          const y1 = pos.getY(i1);
          const y2 = pos.getY(i2);
          const minY = Math.min(y0, y1, y2);
          if (minY > 1.25) {
            idx[i] = 0;
            idx[i + 1] = 0;
            idx[i + 2] = 0;
          }
        }
        geometry.index.needsUpdate = true;
      } else {
        for (let i = 0; i < pos.count; i += 3) {
          const y0 = pos.getY(i);
          const y1 = pos.getY(i + 1);
          const y2 = pos.getY(i + 2);
          if (Math.min(y0, y1, y2) > 1.25) {
            pos.setXYZ(i, 0, 0, 0);
            pos.setXYZ(i + 1, 0, 0, 0);
            pos.setXYZ(i + 2, 0, 0, 0);
          }
        }
        pos.needsUpdate = true;
      }
    }

    // =========================================================================
    // Cathedral Room Boundary Clamping (Floor, Ceiling, Side & End Walls)
    // & Solid Cylindrical Column Collision / Circumferential Sliding Solver
    // =========================================================================
    const CATHEDRAL_BOUNDS = {
      minX: -6.65,
      maxX: 6.65,
      minY: 0.34,
      maxY: 8.85,
      minZ: -18.10,
      maxZ: 18.10
    };

    // 12 freestanding columns spread wider across the nave; the 4 columns closest to the chessboard (z = +/-2.20)
    // have been removed to create a grand 13.70m open Atrium around the altar and centered fire braziers
    const CATHEDRAL_COLUMN_ROWS = [
      { z: -16.65, xAbs: 4.25 },
      { z: -11.85, xAbs: 4.25 },
      { z: -6.85,  xAbs: 4.65 },
      { z: 6.85,   xAbs: 4.65 },
      { z: 11.85,  xAbs: 4.25 },
      { z: 16.65,  xAbs: 4.25 }
    ];
    const CATHEDRAL_SOLID_PILLARS = [
      ...CATHEDRAL_COLUMN_ROWS.flatMap(({ z, xAbs }) => [
        { x: -xAbs, z, r: 0.86, maxY: 9.65, isColumn: true },
        { x: xAbs,  z, r: 0.86, maxY: 9.65, isColumn: true }
      ]),
      { x: -3.65, z: 0.00, r: 0.68, maxY: 1.95, isColumn: false },
      { x: 3.65,  z: 0.00, r: 0.68, maxY: 1.95, isColumn: false }
    ];

    function clampPointToCathedralRoom(pt, isTarget = false) {
      const margin = isTarget ? 0.15 : 0.0;
      pt.x = Math.max(CATHEDRAL_BOUNDS.minX - margin, Math.min(CATHEDRAL_BOUNDS.maxX + margin, pt.x));
      pt.z = Math.max(CATHEDRAL_BOUNDS.minZ - margin, Math.min(CATHEDRAL_BOUNDS.maxZ + margin, pt.z));
      // Account for the sloped side-aisle ceiling vault outside x = +/-4.15
      const aisleDrop = Math.max(0, Math.abs(pt.x) - 4.15) * 0.55;
      const localMaxY = Math.min(CATHEDRAL_BOUNDS.maxY, 9.05 - aisleDrop);
      const localMinY = isTarget ? 0.20 : CATHEDRAL_BOUNDS.minY;
      pt.y = Math.max(localMinY, Math.min(localMaxY, pt.y));
    }

    function enforceCathedralBoundsAndSolidColumns(prevPos, curPos, targetPos) {
      clampPointToCathedralRoom(targetPos, true);
      clampPointToCathedralRoom(curPos, false);

      if (isAnimatingMove) {
        if (Math.abs(curPos.x) < 2.48 && Math.abs(curPos.z) < 2.38) {
          curPos.y = Math.max(curPos.y, BOARD_SURFACE_Y + 0.30);
        }
        return;
      }

      const x0 = prevPos ? prevPos.x : curPos.x;
      const z0 = prevPos ? prevPos.z : curPos.z;
      let x1 = curPos.x;
      let z1 = curPos.z;
      const moveDx = x1 - x0;
      const moveDz = z1 - z0;
      const moveLenSq = moveDx * moveDx + moveDz * moveDz;
      const moveLen = Math.sqrt(moveLenSq);
      const isContinuousStep = Boolean(prevPos) && moveLen > 1e-5 && moveLen < 8.0;

      for (const p of CATHEDRAL_SOLID_PILLARS) {
        if (curPos.y > p.maxY) continue;

        let tClosest = 1.0;
        if (isContinuousStep) {
          tClosest = ((p.x - x0) * moveDx + (p.z - z0) * moveDz) / moveLenSq;
          tClosest = Math.max(0.0, Math.min(1.0, tClosest));
        }
        const cxSeg = x0 + moveDx * tClosest;
        const czSeg = z0 + moveDz * tClosest;
        const dSeg = isContinuousStep ? Math.hypot(cxSeg - p.x, czSeg - p.z) : Infinity;
        const dEnd = Math.hypot(x1 - p.x, z1 - p.z);

        if (dSeg < p.r || dEnd < p.r) {
          if (typeof window.__wizardChessTelemetry === 'object' && window.__wizardChessTelemetry && p.isColumn) {
            window.__wizardChessTelemetry.columnDeflections = (window.__wizardChessTelemetry.columnDeflections || 0) + 1;
          }

          if (isContinuousStep) {
            // Smooth tangential circumferential slide around the column
            const startAng = Math.atan2(z0 - p.z, x0 - p.x);
            const endAng = Math.atan2(z1 - p.z, x1 - p.x);
            let deltaAng = endAng - startAng;
            while (deltaAng > Math.PI) deltaAng -= Math.PI * 2;
            while (deltaAng < -Math.PI) deltaAng += Math.PI * 2;

            // Project step onto unit tangent at startAng; if pushing dead-on into column center, bias toward center aisle
            const tanX = -Math.sin(startAng);
            const tanZ = Math.cos(startAng);
            let tangMove = moveDx * tanX + moveDz * tanZ;
            if (Math.abs(tangMove) < moveLen * 0.18) {
              const aisleSign = (p.x >= 0 ? -1 : 1) * Math.sign(moveDz || 1);
              tangMove = (tangMove >= 0 ? 1 : aisleSign || 1) * moveLen * 0.65;
            }
            const arcStep = Math.sign(deltaAng || tangMove || 1) * Math.max(Math.abs(deltaAng), Math.min(Math.PI * 0.35, Math.abs(tangMove) / p.r));
            const newAng = startAng + arcStep;
            x1 = p.x + Math.cos(newAng) * p.r;
            z1 = p.z + Math.sin(newAng) * p.r;
          } else {
            const radX = x1 - p.x;
            const radZ = z1 - p.z;
            const radLen = Math.hypot(radX, radZ);
            if (radLen > 1e-4) {
              x1 = p.x + (radX / radLen) * p.r;
              z1 = p.z + (radZ / radLen) * p.r;
            } else {
              x1 = p.x + (p.x >= 0 ? -p.r : p.r);
              z1 = p.z;
            }
          }
        }
      }

      // Solid Black Marble Altar (4.40m x 4.20m slab + pedestal) & Chessboard collision
      // Prevents the camera from passing down through either the chessboard OR the surrounding black marble altar rim
      const ALTAR_TOP_Y = 0.722;
      const ALTAR_HALF_X = 2.48; // 2.22m black marble slab half-width + 0.26m camera frustum near-clip margin
      const ALTAR_HALF_Z = 2.38; // 2.12m black marble slab half-depth + 0.26m camera frustum near-clip margin
      const BOARD_HALF_XZ = 1.66;
      if (Math.abs(targetPos.x) < 2.36 && Math.abs(targetPos.z) < 2.26) {
        const minTargetY =
          Math.abs(targetPos.x) < 1.56 && Math.abs(targetPos.z) < 1.56
            ? BOARD_SURFACE_Y + 0.05
            : ALTAR_TOP_Y + 0.05;
        if (targetPos.y < minTargetY) {
          targetPos.y = minTargetY;
        }
      }
      if (Math.abs(x1) < ALTAR_HALF_X && Math.abs(z1) < ALTAR_HALF_Z) {
        const isOverChessboard = Math.abs(x1) < BOARD_HALF_XZ && Math.abs(z1) < BOARD_HALF_XZ;
        const solidAltarTopY = isOverChessboard ? (BOARD_SURFACE_Y + 0.25) : (ALTAR_TOP_Y + 0.28); // 1.035m on board, 1.002m on black marble altar
        if (curPos.y < solidAltarTopY) {
          const wasInsideAltarFootprint =
            Boolean(prevPos) &&
            Math.abs(x0) < ALTAR_HALF_X - 0.005 &&
            Math.abs(z0) < ALTAR_HALF_Z - 0.005;
          const wasAboveAltarSlab =
            wasInsideAltarFootprint ||
            (Boolean(prevPos) && prevPos.y >= ALTAR_TOP_Y - 0.04) ||
            curPos.y >= ALTAR_TOP_Y - 0.10;
          if (wasAboveAltarSlab) {
            curPos.y = Math.max(curPos.y, solidAltarTopY);
          } else {
            const penX = ALTAR_HALF_X - Math.abs(x1);
            const penZ = ALTAR_HALF_Z - Math.abs(z1);
            if (penX < penZ) {
              x1 = (x1 >= 0 ? 1 : -1) * ALTAR_HALF_X;
            } else {
              z1 = (z1 >= 0 ? 1 : -1) * ALTAR_HALF_Z;
            }
          }
        }
      }

      // Solid Marble & Obsidian Chess Pieces collision during manual camera movement
      // (Bypassed when isAnimatingMove is true so automated duel/attack camera choreography never gets pinned between statues)
      if (
        !isAnimatingMove &&
        curPos.y < BOARD_SURFACE_Y + 0.85 &&
        typeof boardState === 'object' &&
        Array.isArray(boardState)
      ) {
        const pieceRad = 0.185;
        for (let r = 0; r < 8; r++) {
          const row = boardState[r];
          if (!row) continue;
          for (let c = 0; c < 8; c++) {
            const pc = row[c];
            if (!pc || !pc.mesh || !pc.mesh.parent) continue;
            const px = pc.mesh.position.x;
            const pz = pc.mesh.position.z;
            const pieceH = (typeof PIECE_HEIGHTS === 'object' && PIECE_HEIGHTS[pc.type]) ? PIECE_HEIGHTS[pc.type] : 0.42;
            const pieceTopY = pc.mesh.position.y + pieceH + 0.10;
            if (curPos.y >= pieceTopY) continue;

            let tPiece = 1.0;
            if (isContinuousStep) {
              tPiece = ((px - x0) * moveDx + (pz - z0) * moveDz) / moveLenSq;
              tPiece = Math.max(0.0, Math.min(1.0, tPiece));
            }
            const cxP = x0 + moveDx * tPiece;
            const czP = z0 + moveDz * tPiece;
            const dSegP = isContinuousStep ? Math.hypot(cxP - px, czP - pz) : Infinity;
            const dEndP = Math.hypot(x1 - px, z1 - pz);

            if (dSegP < pieceRad || dEndP < pieceRad) {
              if (
                prevPos &&
                prevPos.y >= pieceTopY - 0.08 &&
                Math.hypot(x0 - px, z0 - pz) < pieceRad * 0.85
              ) {
                curPos.y = Math.max(curPos.y, pieceTopY);
              } else {
                const radX = x1 - px;
                const radZ = z1 - pz;
                const radLen = Math.hypot(radX, radZ);
                if (radLen > 1e-4) {
                  x1 = px + (radX / radLen) * pieceRad;
                  z1 = pz + (radZ / radLen) * pieceRad;
                } else {
                  x1 = px + pieceRad;
                }
              }
            }
          }
        }
      }

      curPos.x = x1;
      curPos.z = z1;
      clampPointToCathedralRoom(curPos, false);

      // Update minimum column clearance telemetry across all 12 freestanding columns
      if (typeof window.__wizardChessTelemetry === 'object' && window.__wizardChessTelemetry) {
        let minClear = Infinity;
        for (const p of CATHEDRAL_SOLID_PILLARS) {
          if (!p.isColumn) continue;
          const d = Math.hypot(curPos.x - p.x, curPos.z - p.z);
          if (d < minClear) minClear = d;
        }
        window.__wizardChessTelemetry.lastColumnClearance = Number(minClear.toFixed(3));
        if (
          window.__wizardChessTelemetry.minColumnClearance === undefined ||
          minClear < window.__wizardChessTelemetry.minColumnClearance
        ) {
          window.__wizardChessTelemetry.minColumnClearance = Number(minClear.toFixed(3));
        }
      }
    }

    function createSculptedFlameTongueShader(cfg) {
      const uniforms = {
        uTime: { value: 0 },
        uZMin: { value: cfg.zMin },
        uZMax: { value: cfg.zMax },
        uLayerSeed: { value: cfg.layerSeed },
        uStrength: { value: cfg.strength },
        uOpacity: { value: cfg.opacity },
        uBaseColor: { value: new THREE.Color(...cfg.baseColor) },
        uMidColor: { value: new THREE.Color(...cfg.midColor) },
        uTipColor: { value: new THREE.Color(...cfg.tipColor) }
      };
      brazierFireUniforms.push(uniforms);

      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          uniform float uTime;
          uniform float uZMin;
          uniform float uZMax;
          uniform float uLayerSeed;
          varying vec3 vLocalPos;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vHeightNorm;

          void main() {
            vec3 pos = position;
            float h = clamp((pos.y - uZMin) / max(0.01, uZMax - uZMin), 0.0, 1.0);
            vHeightNorm = h;

            // Each brazier is centered at X = +/- 3.65, Z = 0.65 in local mesh space (world Z = 0.00)
            vec2 bCenter = vec2(sign(pos.x) * 3.65, 0.65);
            vec2 relXZ = vec2(pos.x, pos.z) - bCenter;

            // Distinct phase per sculpted tongue & fire layer so all 27 tongues dance independently
            float tonguePhase = relXZ.x * 14.0 + relXZ.y * 12.0 + uLayerSeed * 1.9;
            float sway = pow(h, 1.05);

            // Multi-frequency upward-propagating lateral flame wave (pinned at h = 0 in the logs)
            float waveX = sin(pos.y * 4.6 - uTime * 6.4 + tonguePhase) * 0.088
                        + cos(pos.y * 8.2 - uTime * 9.8 + tonguePhase * 1.35) * 0.048;
            float waveZ = cos(pos.y * 4.3 - uTime * 5.9 + tonguePhase * 1.15) * 0.088
                        + sin(pos.y * 7.8 - uTime * 9.1 + tonguePhase * 0.85) * 0.048;

            // Swirling thermal vortex twist + radial breathing around each brazier bowl
            float twistAngle = sin(uTime * 4.2 + pos.y * 4.5 + uLayerSeed) * 0.30 * sway;
            float cA = cos(twistAngle);
            float sA = sin(twistAngle);
            vec2 twistedXZ = vec2(relXZ.x * cA - relXZ.y * sA, relXZ.x * sA + relXZ.y * cA);
            float radialPulse = 1.0 + sin(uTime * 5.2 - h * 4.0 + tonguePhase) * 0.14 * sway;

            pos.x = bCenter.x + twistedXZ.x * radialPulse + waveX * sway;
            pos.z = bCenter.y + twistedXZ.y * radialPulse + waveZ * sway;

            // Active vertical flame-tongue licking (base h = 0 stays strictly anchored at uZMin)
            float lickStretch = 1.0 + (
              sin(uTime * 5.8 + tonguePhase * 1.3) * 0.22 +
              cos(uTime * 9.2 - tonguePhase * 0.9) * 0.12
            ) * smoothstep(0.05, 0.85, h);
            pos.y = uZMin + (pos.y - uZMin) * lickStretch;

            vLocalPos = pos;
            vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
            vWorldPos = worldPosition.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uZMin;
          uniform float uZMax;
          uniform float uLayerSeed;
          uniform float uStrength;
          uniform float uOpacity;
          uniform vec3 uBaseColor;
          uniform vec3 uMidColor;
          uniform vec3 uTipColor;
          varying vec3 vLocalPos;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vHeightNorm;

          float hash3(vec3 p) {
            p = fract(p * vec3(443.897, 441.423, 437.195));
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
                f.y
              ),
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
                f.y
              ),
              f.z
            );
          }

          void main() {
            float h = clamp(vHeightNorm, 0.0, 1.0);
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 N = normalize(vWorldNormal);

            // Real-time port of Cycles LayerWeight.Facing^2.4 gaseous feathering
            float facing = clamp(abs(dot(N, V)), 0.0, 1.0);
            float powFacing = pow(facing, 2.25);

            // Fast upward-convecting 3D flame turbulence that actively carves the flame tips
            float n1 = noise3(vec3(vLocalPos.x * 5.4, vLocalPos.y * 4.8 - uTime * 6.8, vLocalPos.z * 5.4 + uLayerSeed));
            float n2 = noise3(vec3(vLocalPos.x * 10.2 + 1.9, vLocalPos.y * 8.5 - uTime * 10.5, vLocalPos.z * 10.2 - uLayerSeed));
            float shimmer = mix(n1, n2, 0.45);

            // Dynamic tip erosion so flame tongues visibly lick up and recede
            float erodedH = clamp(h + (shimmer - 0.48) * 0.42 * smoothstep(0.08, 0.85, h), 0.0, 1.0);

            // Combine eroded height and (1.0 - facing) so grazing edges shift toward fiery orange-crimson
            float heatCoord = clamp(erodedH + (1.0 - facing) * 0.36 + (shimmer - 0.5) * 0.22, 0.0, 1.0);
            vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.45, heatCoord));
            col = mix(col, uTipColor, smoothstep(0.45, 0.90, heatCoord));

            float zAlpha = mix(0.96, 0.72, smoothstep(0.0, 0.68, erodedH)) * (1.0 - smoothstep(0.64, 0.98, erodedH));
            float baseSoft = smoothstep(0.0, 0.06, h);
            float flickerPulse = 0.76 + 0.48 * shimmer;
            float alpha = clamp(zAlpha * baseSoft * powFacing * uOpacity * flickerPulse, 0.0, 1.0);
            if (alpha < 0.004) discard;

            gl_FragColor = vec4(col * uStrength, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
    }

    function createCharredEmberLogsShader() {
      const uniforms = {
        uTime: { value: 0 }
      };
      brazierFireUniforms.push(uniforms);

      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          varying vec3 vLocalPos;
          varying vec3 vWorldNormal;
          void main() {
            vLocalPos = position;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vLocalPos;
          varying vec3 vWorldNormal;

          float hash3(vec3 p) {
            p = fract(p * vec3(443.897, 441.423, 437.195));
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
                f.y
              ),
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
                f.y
              ),
              f.z
            );
          }

          void main() {
            // Dark charred timber bark (#0B0807) fissured with glowing incandescent 2200K orange cracks & glowing coal bed base
            float nCrack = noise3(vLocalPos * 18.0);
            float nFine = noise3(vLocalPos * 38.0 + vec3(0.0, uTime * 0.25, 0.0));
            float pulse = 0.88 + 0.12 * sin(uTime * 2.3 + vLocalPos.x * 4.0 + vLocalPos.z * 4.0);

            // Lower coal cone (y < 0.59) vs upper charred logs (y >= 0.59)
            float isCoalBed = 1.0 - smoothstep(0.56, 0.61, vLocalPos.y);
            float crackMask = smoothstep(0.68, 0.88, nCrack * 0.7 + nFine * 0.3);
            float underGlow = clamp(-vWorldNormal.y * 0.45 + 0.35, 0.0, 1.0) * smoothstep(0.72, 0.56, vLocalPos.y);

            vec3 charBark = vec3(0.035, 0.025, 0.020);
            vec3 emberOrange = vec3(1.0, 0.36, 0.04) * 1.45 * pulse;
            vec3 hotCoal = vec3(1.0, 0.58, 0.12) * 1.65 * pulse;

            float emberWeight = clamp(isCoalBed * (0.45 + 0.55 * nFine) + crackMask * 0.85 + underGlow * 0.45, 0.0, 1.0);
            vec3 col = mix(charBark, emberOrange, emberWeight);
            col = mix(col, hotCoal, smoothstep(0.72, 0.96, emberWeight));

            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
    }

    function createBrazierWarmGlowHalos() {
      const glowTex = createSoftGlowTexture();
      const brazierCenters = [
        { x: -3.65, y: 0.56, z: 0.00, seed: 1.3 },
        { x: 3.65, y: 0.56, z: 0.00, seed: 5.8 }
      ];

      for (const b of brazierCenters) {
        // Layer 1: Inner warm hearth core glow halo centered in the flame body
        const coreGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffb866,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const coreSprite = new THREE.Sprite(coreGlowMat);
        coreSprite.position.set(b.x, b.y + 0.28, b.z);
        coreSprite.scale.set(1.15, 1.25, 1.0);
        coreSprite.userData = { baseOpacity: 0.42, seed: b.seed };
        scene.add(coreSprite);
        brazierGlowSprites.push(coreSprite);

        // Layer 2: Wide, soft atmospheric warm glow halo bathing the surrounding air & ironwork
        const haloGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xff8524,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const haloSprite = new THREE.Sprite(haloGlowMat);
        haloSprite.position.set(b.x, b.y + 0.38, b.z);
        haloSprite.scale.set(2.45, 2.30, 1.0);
        haloSprite.userData = { baseOpacity: 0.28, seed: b.seed + 2.1 };
        scene.add(haloSprite);
        brazierGlowSprites.push(haloSprite);
      }
    }

    createBrazierWarmGlowHalos();

    // Consolidated Window Point Lights (4 side-aisle + 2 end-wall lights instead of 22 separate PointLights;
    // fine local window & column raking relief is evaluated analytically in applyCathedralStoneRealismShader)
    for (const wz of [-8.8, 8.2]) {
      for (const sideSign of [-1, 1]) {
        const winLight = new THREE.PointLight(0x90beff, 4.2, 16.5, 1.35);
        winLight.position.set(sideSign * 5.3, 4.1, wz);
        scene.add(winLight);
      }
    }
    const northWinLight = new THREE.PointLight(0x9bc4ff, 6.4, 20.0, 1.30);
    northWinLight.position.set(0, 5.2, -18.2);
    scene.add(northWinLight);

    const southWinLight = new THREE.PointLight(0xffb85c, 6.4, 20.0, 1.30);
    southWinLight.position.set(0, 5.2, 18.2);
    scene.add(southWinLight);

    // Impact Flash Light (kept visible=true with intensity=0 when idle so Three.js never recompiles shaders mid-attack!)
    const impactFlashLight = new THREE.PointLight(0xffb74d, 0, 6.0, 1.5);
    impactFlashLight.visible = true;
    scene.add(impactFlashLight);

    // =========================================================================
    // Materials for White & Black Sculpted Stone Chess Pieces
    // =========================================================================
    const pieceDesign = createPieceDesignSystem();
    const {
      whitePieceMat,
      blackPieceMat,
      whiteGoldTrimMat,
      blackGoldTrimMat,
      forgedSteelMat,
      whiteArcaneMat,
      blackArcaneMat,
      lightBoardTileMat,
      darkBoardTileMat
    } = pieceDesign.materials;
    const goldTrimMat = whiteGoldTrimMat;

    // =========================================================================
    // Asset Loading (Cathedral GLB + 12 Rigged Piece GLBs)
    // =========================================================================
    const gltfLoader = new GLTFLoader();
    const pieceTemplates = {};
    const activeMixers = [];
    const shatterDebris = [];
    const clock = new THREE.Clock();

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);
    const squareHighlightsGroup = new THREE.Group();
    scene.add(squareHighlightsGroup);
    const boardIndicatorsGroup = new THREE.Group();
    scene.add(boardIndicatorsGroup);
    const boardSquareMeshes = [];

    function buildChessBoardGrid() {
      const tileH = 0.036;
      const sqGeo = new THREE.BoxGeometry(BOARD_SQ_SIZE * 0.985, tileH, BOARD_SQ_SIZE * 0.985);
      const lightSqMat = lightBoardTileMat;
      const darkSqMat = darkBoardTileMat;

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const isLight = (r + c) % 2 === 0;
          const sqMesh = new THREE.Mesh(sqGeo, isLight ? lightSqMat : darkSqMat);
          const pos = boardToWorld(r, c);
          sqMesh.position.set(pos.x, BOARD_SURFACE_Y - tileH * 0.5, pos.z);
          sqMesh.receiveShadow = true;
          sqMesh.userData = { r, c, isSquare: true };
          boardGroup.add(sqMesh);
          boardSquareMeshes.push(sqMesh);
        }
      }

      // Engraved Obsidian & Antique Gold Border with Roman Numerals (I..VIII) and Alphabet (A..H)
      createBoardCoordinateBorder(
        boardGroup,
        BOARD_SQ_SIZE,
        BOARD_SURFACE_Y,
        renderer.capabilities?.getMaxAnisotropy?.() || 4,
        goldTrimMat,
        blackPieceMat
      );
    }

    buildChessBoardGrid();

    // =========================================================================
    // Native Baked Wall/Column Stone (Original Ashlar) & Floor Stone (Abbey Flagstone)
    // =========================================================================
    const WALL_STONE_LOOKS = [
      {
        name: 'Original Ashlar',
        fullName: 'Original Ashlar',
        useOriginalBaked: true,
        roughness: 0.78,
        normalScale: 1.18,
        colNormalScale: 1.06
      }
    ];

    const FLOOR_STONE_LOOKS = [
      {
        name: 'Abbey Flagstone',
        fullName: 'Abbey Flagstone',
        useOriginalBaked: true,
        roughness: 0.80,
        metalness: 0.02,
        normalScale: 1.18
      }
    ];

    let currentWallStoneLookIdx = 0;
    let currentFloorStoneLookIdx = 0;
    const cathedralWallMats = [];
    const cathedralColumnMats = [];
    const cathedralFloorMats = [];

    // Precomputed 128x128 tileable micro-chisel grain DataTexture (replaces 32 per-pixel 3D hashes every frame)
    const stoneMicroGrainTex = (() => {
      const size = 128;
      const data = new Uint8Array(size * size * 4);
      const fract = (v) => v - Math.floor(v);
      const hash2 = (x, y, s) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
      const smoothNoise = (u, v, period, seed) => {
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
          const mG1 = smoothNoise(u, v, 24, 1.7);
          const mG2 = smoothNoise(u, v, 64, 7.3);
          const idx = (y * size + x) * 4;
          data[idx] = Math.max(0, Math.min(255, Math.round(mG1 * 255)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(mG2 * 255)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round((0.5 + (mG1 - mG2) * 0.7) * 255)));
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
    })();

    // =========================================================================
    // Realism Stone Shader Enhancement (inspired by 0beqz/realism-effects HBAO/HBIL
    // & gkjohnson/three-gpu-pathtracer Cavity Micro-Occlusion + Specular Occlusion)
    // =========================================================================
    function applyCathedralStoneRealismShader(mat, isFloor = false) {
      if (!mat || mat.userData.hasRealismStoneShader) return;
      mat.userData.hasRealismStoneShader = true;
      mat.customProgramCacheKey = () => (isFloor ? 'cathedral-floor-realism-v3' : 'cathedral-stone-realism-v3');

      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uCavityStrength = { value: isFloor ? 0.58 : 0.72 };
        shader.uniforms.uMicroDetailStrength = { value: isFloor ? 0.14 : 0.18 };
        shader.uniforms.uFireBounceStrength = { value: isFloor ? 0.16 : 0.24 };
        shader.uniforms.uMicroGrainMap = { value: stoneMicroGrainTex };

        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vStoneWorldPos;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vStoneWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vStoneWorldPos;
          uniform float uCavityStrength;
          uniform float uMicroDetailStrength;
          uniform float uFireBounceStrength;
          uniform sampler2D uMicroGrainMap;`
        );

        // Extract normal-map slope magnitude for Mortar/Crevice Cavity AO & Specular Micro-Occlusion,
        // plus precomputed tileable micro-chisel grain lookup (zero per-pixel 3D hash loops!).
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `float stoneCavityAO = 1.0;
          #include <normal_fragment_maps>
          #ifdef USE_NORMALMAP_TANGENTSPACE
            vec2 rawNrmXY = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0;
            float slopeSq = dot(rawNrmXY, rawNrmXY);
            stoneCavityAO = clamp(1.0 - slopeSq * uCavityStrength, 0.36, 1.0);
          #endif
          vec2 microUv = (vStoneWorldPos.xz + vStoneWorldPos.xy * 0.618) * 0.85;
          vec3 mgSample = texture2D(uMicroGrainMap, microUv).rgb - 0.5;
          float mG1 = mgSample.r;
          float mG2 = mgSample.g;
          vec3 microPerturb = vec3(mG1, mG2, mgSample.b) * uMicroDetailStrength;
          normal = normalize(normal + microPerturb * 0.22);
          diffuseColor.rgb *= mix(0.92, 1.07, clamp(0.5 + (mG1 * 0.65 + mG2 * 0.35), 0.0, 1.0));
          diffuseColor.rgb *= mix(1.0, stoneCavityAO, 0.68);
          roughnessFactor = clamp(roughnessFactor + (1.0 - stoneCavityAO) * 0.34 - mG1 * 0.06, 0.14, 0.99);`
        );

        // Add Horizon-Based Indirect Bounce (HBIL) from the twin fire cauldrons & upper lancet windows,
        // and apply Specular Micro-Occlusion in mortar crevices so grooves never have plastic shine.
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          reflectedLight.directDiffuse *= mix(1.0, stoneCavityAO, 0.45);
          reflectedLight.indirectDiffuse *= stoneCavityAO;
          reflectedLight.directSpecular *= stoneCavityAO * stoneCavityAO;
          reflectedLight.indirectSpecular *= stoneCavityAO * stoneCavityAO;

          // Physical multi-bounce warm firelight GI from the twin atrium braziers & flanking columns
          vec3 toBrazierL = vec3(-3.65, 1.35, 0.0) - vStoneWorldPos;
          vec3 toBrazierR = vec3(3.65, 1.35, 0.0) - vStoneWorldPos;
          float distSqL = dot(toBrazierL, toBrazierL) + 2.6;
          float distSqR = dot(toBrazierR, toBrazierR) + 2.6;
          vec3 wNormal = inverseTransformDirection(normal, viewMatrix);
          float bounceL = max(0.0, dot(wNormal, normalize(toBrazierL)) * 0.65 + 0.35) / distSqL;
          float bounceR = max(0.0, dot(wNormal, normalize(toBrazierR)) * 0.65 + 0.35) / distSqR;
          vec3 fireBounceGI = vec3(1.0, 0.54, 0.20) * (bounceL + bounceR) * 5.2 * uFireBounceStrength * stoneCavityAO;

          // Analytic raking window-sill & end-wall grazing light (replaces 14 static PointLights at zero BRDF cost)
          vec3 toSideWin = vec3(sign(vStoneWorldPos.x) * 6.8, 3.8, vStoneWorldPos.z) - vStoneWorldPos;
          float sideWinDistSq = dot(toSideWin, toSideWin) + 3.2;
          float sideWinGraze = max(0.0, dot(wNormal, normalize(toSideWin)) * 0.75 + 0.25) / sideWinDistSq;
          vec3 windowGrazeGI = vec3(0.84, 0.89, 0.96) * sideWinGraze * 0.95 * stoneCavityAO;
          reflectedLight.indirectDiffuse += (fireBounceGI + windowGrazeGI) * diffuseColor.rgb;`
        );
      };
      mat.needsUpdate = true;
    }

    function setWallStoneLook() {
      currentWallStoneLookIdx = 0;
      const cfg = WALL_STONE_LOOKS[0];

      for (const mat of cathedralWallMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.08;
        mat.roughness = cfg.roughness;
        mat.metalness = 0.02;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.45;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
        mat.needsUpdate = true;
      }

      for (const mat of cathedralColumnMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.08;
        mat.roughness = cfg.roughness;
        mat.metalness = 0.02;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.48;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if (mat.normalScale) mat.normalScale.set(cfg.colNormalScale, cfg.colNormalScale);
        mat.needsUpdate = true;
      }

      return { index: 0, name: cfg.name, fullName: cfg.fullName };
    }

    function setFloorStoneLook() {
      currentFloorStoneLookIdx = 0;
      const cfg = FLOOR_STONE_LOOKS[0];

      for (const mat of cathedralFloorMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.06;
        mat.roughness = cfg.roughness;
        mat.metalness = cfg.metalness;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.36;
        if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
        mat.needsUpdate = true;
      }

      return { index: 0, name: cfg.name, fullName: cfg.fullName };
    }

    function nextWallStoneLook() {
      return setWallStoneLook(0);
    }
    function prevWallStoneLook() {
      return setWallStoneLook(0);
    }
    function nextFloorStoneLook() {
      return setFloorStoneLook(0);
    }
    function prevFloorStoneLook() {
      return setFloorStoneLook(0);
    }

    async function loadAllAssets() {
      const loaderBar = document.getElementById('loader-bar');
      const loaderText = document.getElementById('loader-text');
      const totalItems = PIECE_TYPES.length + 1;

      async function decodeBase64Bytes(b64Text) {
        try {
          const dataRes = await fetch(`data:application/octet-stream;base64,${b64Text}`);
          if (dataRes.ok) {
            return new Uint8Array(await dataRes.arrayBuffer());
          }
        } catch (e) {}
        const binStr = atob(b64Text);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }
        return bytes;
      }

      async function loadGltfModel(baseName) {
        let arrayBuffer = null;
        try {
          const resB64 = await fetch(`./assets/glb/${baseName}.glb.gz.b64`);
          if (resB64.ok) {
            const b64Text = (await resB64.text()).trim();
            if (b64Text.length > 64) {
              const gzBytes = await decodeBase64Bytes(b64Text);
              const ds = new DecompressionStream('gzip');
              const stream = new Blob([gzBytes]).stream().pipeThrough(ds);
              arrayBuffer = await new Response(stream).arrayBuffer();
            }
          }
        } catch (e) {}

        if (!arrayBuffer) {
          const resGlb = await fetch(`./assets/glb/${baseName}.glb`);
          if (!resGlb.ok) throw new Error(`Failed to fetch ${baseName}`);
          arrayBuffer = await resGlb.arrayBuffer();
        }

        return new Promise((resolve, reject) => {
          gltfLoader.parse(arrayBuffer, './assets/glb/', (gltf) => resolve(gltf), (err) => reject(err));
        });
      }
      let loadedCount = 0;

      function bumpProgress(label) {
        loadedCount++;
        const pct = Math.min(95, Math.round((loadedCount / totalItems) * 95));
        if (loaderBar) loaderBar.style.width = `${pct}%`;
        if (loaderText) loaderText.textContent = label;
      }

      // Instantiate custom GLSL shaders for the 3 sculpted brazier flame layers & charred ember logs
      const flameCoreShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.96, 0.72],
        midColor: [1.0, 0.64, 0.12],
        tipColor: [1.0, 0.36, 0.03],
        strength: 1.85,
        opacity: 0.92,
        zMin: 0.60,
        zMax: 1.64,
        layerSeed: 0.0
      });
      const flameMidShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.78, 0.25],
        midColor: [1.0, 0.40, 0.04],
        tipColor: [0.92, 0.16, 0.01],
        strength: 1.35,
        opacity: 0.82,
        zMin: 0.60,
        zMax: 1.52,
        layerSeed: 2.1
      });
      const flameOuterShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.45, 0.06],
        midColor: [0.88, 0.18, 0.015],
        tipColor: [0.45, 0.03, 0.002],
        strength: 0.95,
        opacity: 0.68,
        zMin: 0.60,
        zMax: 1.36,
        layerSeed: 4.4
      });
      const charredEmberLogsShader = createCharredEmberLogsShader();

      // 1 & 2. Load Cathedral and 6 Sculpted Chess Piece Models in parallel
      const maxAniso = Math.min(isSmoothMode ? 2 : 4, renderer.capabilities.getMaxAnisotropy() || 4);
      const cathedralTask = loadGltfModel('option8_cathedral').then(
        (gltf) => {
          const cathedralRoot = gltf.scene;
          cathedralRoot.position.set(0, 0, -0.65);

          cathedralRoot.traverse((child) => {
            if (!child.isMesh) return;
            child.receiveShadow = true;
            const meshName = child.name || '';
            const mNameFirst = (Array.isArray(child.material) ? child.material[0]?.name : child.material?.name) || '';

            if (meshName.includes('Brazier_Flame_Core') || mNameFirst.includes('Flame_Core')) {
              child.material = flameCoreShader;
              child.castShadow = false;
              child.receiveShadow = false;
              child.renderOrder = 12;
              return;
            }
            if (meshName.includes('Brazier_Flame_Mid') || mNameFirst.includes('Flame_Mid')) {
              stripIcosphereSparksFromFlameGeometry(child.geometry);
              child.material = flameMidShader;
              child.castShadow = false;
              child.receiveShadow = false;
              child.renderOrder = 11;
              return;
            }
            if (meshName.includes('Brazier_Flame_Outer') || mNameFirst.includes('Flame_Outer')) {
              child.material = flameOuterShader;
              child.castShadow = false;
              child.receiveShadow = false;
              child.renderOrder = 10;
              return;
            }
            if (meshName.includes('Embers_Logs') || mNameFirst.includes('Ember')) {
              child.material = charredEmberLogsShader;
              child.castShadow = false;
              child.receiveShadow = false;
              return;
            }

            const isShadowCasterProp =
              meshName.includes('Obsidian_Altar') ||
              meshName.includes('Altar_Golden_Runes');

            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const mat of mats) {
              if (!mat) continue;
              const mName = mat.name || '';
              const isAmberGlass =
                mName.includes('Amber') ||
                mName.includes('Narthex_Amber') ||
                meshName.includes('Narthex_Amber');
              const isGlass =
                isAmberGlass ||
                mName.includes('Glass') ||
                mName.includes('Lancet') ||
                mName.includes('Rose') ||
                meshName.includes('Glass') ||
                meshName.includes('Window');
              const isRay = mName.includes('GodRay') || meshName.includes('GodRay');

              for (const texKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
                if (mat[texKey]) {
                  mat[texKey].anisotropy = maxAniso;
                  mat[texKey].needsUpdate = true;
                }
              }

              if (!mat.userData.origCaptured) {
                mat.userData.origCaptured = true;
                mat.userData.origMap = mat.map || null;
                mat.userData.origNormalMap = mat.normalMap || null;
                mat.userData.origRoughnessMap = mat.roughnessMap || null;
                mat.userData.origEmissiveMap = mat.emissiveMap || null;
              }

              if (mat.normalMap && mat.normalScale) {
                const isDoorMat = mName.includes('Oak') || mName.includes('Door') || meshName.includes('Door');
                const nScale = isDoorMat ? 1.05 : 1.15;
                mat.normalScale.set(nScale, nScale);
              }

              if (isAmberGlass) {
                mat.vertexColors = false;
                mat.color = new THREE.Color(0xffe6b8);
                mat.emissive = new THREE.Color(0xffa033);
                mat.emissiveIntensity = 2.45;
                mat.roughness = 0.15;
                mat.metalness = 0.0;
                mat.side = THREE.DoubleSide;
                child.castShadow = false;
              } else if (isGlass) {
                mat.vertexColors = false;
                mat.color = new THREE.Color(0xdbeeff);
                mat.emissive = new THREE.Color(0x68a8ff);
                mat.emissiveIntensity = 2.65;
                mat.roughness = 0.15;
                mat.metalness = 0.0;
                mat.side = THREE.DoubleSide;
                child.castShadow = false;
              } else if (isRay) {
                child.visible = false;
                child.castShadow = false;
                child.receiveShadow = false;
              } else {
                if (mat.map) {
                  mat.vertexColors = true;
                }
                child.castShadow = isShadowCasterProp;

                if (mName.includes('Floor') || mName.includes('Flagstone') || meshName.includes('Floor')) {
                  applyCathedralStoneRealismShader(mat, true);
                  if (!cathedralFloorMats.includes(mat)) cathedralFloorMats.push(mat);
                } else if (
                  mName.includes('Column_Stone') ||
                  mName.includes('Tracery') ||
                  meshName.includes('Plinth') ||
                  meshName.includes('Tracery')
                ) {
                  applyCathedralStoneRealismShader(mat, false);
                  if (!cathedralColumnMats.includes(mat)) cathedralColumnMats.push(mat);
                } else if (
                  mName.includes('Gothic_Ashlar') ||
                  mName.includes('Ashlar') ||
                  mName.includes('Vault') ||
                  meshName.includes('Cathedral_Stone')
                ) {
                  applyCathedralStoneRealismShader(mat, false);
                  if (!cathedralWallMats.includes(mat)) cathedralWallMats.push(mat);
                }
              }
              mat.needsUpdate = true;
            }
          });

          setWallStoneLook(0);
          setFloorStoneLook(0);
          scene.add(cathedralRoot);

          bumpProgress('Cathedral Architecture Loaded...');
        },
        (err) => {
          console.warn('Cathedral GLB load warning:', err);
          bumpProgress('Cathedral Loaded');
        }
      );

      const pieceTasks = PIECE_TYPES.map((type) =>
        loadGltfModel(`${type}_white`).then(
          (gltf) => {
            const toRemove = [];
            gltf.scene.traverse((child) => {
              const nm = child.name || '';
              if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
                child.visible = false;
                toRemove.push(child);
              }
            });
            for (const rem of toRemove) {
              if (rem.parent) rem.parent.remove(rem);
            }

            const tpl = {
              scene: gltf.scene,
              animations: gltf.animations || []
            };
            pieceTemplates[`${type}_w`] = tpl;
            pieceTemplates[`${type}_b`] = tpl;
            bumpProgress(`Summoned ${type.toUpperCase()} Statue...`);
          },
          (err) => {
            console.warn(`Piece load warning (${type}):`, err);
            bumpProgress(`Loaded ${type}`);
          }
        )
      );

      await Promise.all([cathedralTask, ...pieceTasks]);
    }

    // =========================================================================
    // Chess Game State, Complete Move Rules, and AI Engine
    // =========================================================================
    let boardState = Array.from({ length: 8 }, () => Array(8).fill(null));
    let currentTurn = 'w';
    let selectedSquare = null;
    let validMoves = [];
    let isAnimatingMove = false;
    let gameOver = false;
    let capturedByWhite = 0;
    let capturedByBlack = 0;
    let capturedListByWhite = [];
    let capturedListByBlack = [];
    let lastMoveSquares = null; // { fromR, fromC, toR, toC }
    let lastCheckSoundKey = '';

    // Mode & Player Configuration
    let gameMode = 'single'; // 'single' | 'multi'
    let playerColor = 'w';   // 'w' | 'b' | 'spectator'
    let aiAutoPlay = true;
    let aiLevel = (() => {
      try {
        const saved = Number(localStorage.getItem('mk_chess_ai_level'));
        return saved >= 1 && saved <= 4 ? saved : 2;
      } catch (e) {
        return 2;
      }
    })();
    let aiTimer = null;
    let enPassantTarget = null; // { r, c, pawnR, pawnC, pawnColor }
    let pendingPromotionMove = null; // { fromR, fromC, toR, toC }
    let onlineEndReason = null; // null | 'resign' | 'checkmate' | 'draw'
    let onlineWinnerColor = null;
    let onlineDrawDetail = null;

    // 100-Puzzle Mode State
    let puzzleModeActive = false;
    let currentPuzzleIndex = 0;
    let puzzleStepIdx = 0;
    let puzzleWrongMove = false;
    let puzzleHintUsed = false;
    let puzzleFilterDiff = 'all';
    let puzzleReplyTimer = null;
    let puzzleFeedbackMsg = '';
    let puzzleFeedbackType = ''; // '' | 'solved' | 'error'
    const PUZZLE_SOLVED_STORAGE_KEY = 'mk_chess_solved_puzzles';
    const puzzleSolvedSet = new Set(
      (() => {
        try {
          const raw = localStorage.getItem(PUZZLE_SOLVED_STORAGE_KEY);
          const arr = raw ? JSON.parse(raw) : [];
          return Array.isArray(arr) ? arr.filter((x) => Number.isInteger(x)) : [];
        } catch (e) {
          return [];
        }
      })()
    );

    // Multiplayer State (sessionStorage per-tab cryptographic token so multi-tab sessions never collide and F5 preserves seat)
    let roomCode = null;
    let playerToken = '';
    let roomEventSource = null;
    let roomPollTimer = null;
    let appliedMoveSeq = 0;
    let appliedResetCount = 0;
    let remoteSyncRunning = false;
    let pendingRemoteRoom = null;
    let bothPlayersConnected = false;
    let resignConfirmTimer = null;

    // Camera Animation & Telemetry State
    const cameraTelemetry = {
      lastAttackSamples: [],
      attackCount: 0,
      maxStepDelta: 0,
      columnDeflections: 0,
      minColumnClearance: Infinity,
      lastColumnClearance: Infinity
    };
    window.__wizardChessTelemetry = cameraTelemetry;

    let activeCamTransition = null; // { startPos, endPos, startTarget, endTarget, elapsed, duration }

    function flushOrbitControlsDamping() {
      const wasDamping = orbitControls.enableDamping;
      orbitControls.enableDamping = false;
      orbitControls.update();
      enforceCathedralBoundsAndSolidColumns(null, camera.position, orbitControls.target);
      camera.lookAt(orbitControls.target);
      orbitControls.enableDamping = wasDamping;
    }

    function smoothCameraTo(targetPos, targetLookAt, duration = 0.75) {
      flushOrbitControlsDamping();
      const clampedPos = targetPos.clone();
      const clampedLook = targetLookAt.clone();
      enforceCathedralBoundsAndSolidColumns(clampedPos, clampedPos, clampedLook);
      activeCamTransition = {
        startPos: camera.position.clone(),
        endPos: clampedPos,
        startTarget: orbitControls.target.clone(),
        endTarget: clampedLook,
        elapsed: 0,
        duration: Math.max(0.05, duration)
      };
    }

    function setCameraForSide(color, immediate = false) {
      // White sits at +Z looking toward -Z (across the Obsidian Altar down the Cathedral Nave & Rose Window)
      // Black sits at -Z looking toward +Z (across the Obsidian Altar toward the South Narthex Royal Amber Triptych)
      const zSign = color === 'b' ? -1 : 1;
      const desiredPos = new THREE.Vector3(0, 2.22, zSign * 2.72);
      const desiredTarget = new THREE.Vector3(0, 0.85, zSign * -0.15);
      if (immediate) {
        activeCamTransition = null;
        camera.position.copy(desiredPos);
        orbitControls.target.copy(desiredTarget);
        flushOrbitControlsDamping();
      } else {
        smoothCameraTo(desiredPos, desiredTarget, 0.8);
      }
    }

    function instantiatePiece(type, color, r, c) {
      const tpl = pieceTemplates[`${type}_${color}`];
      let root;
      let mixer = null;
      let contactShadowMesh = null;
      const actions = {};

      if (tpl && tpl.scene) {
        root = SkeletonUtils.clone(tpl.scene);
        const primaryMat = color === 'w' ? whitePieceMat : blackPieceMat;
        const goldMat = color === 'w' ? whiteGoldTrimMat : blackGoldTrimMat;
        const arcaneMat = color === 'w' ? whiteArcaneMat : blackArcaneMat;
        root.traverse((child) => {
          const nm = child.name || '';
          if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
            child.visible = false;
            return;
          }
          if (child.isMesh) {
            if (type === 'rook') {
              child.visible = false;
              return;
            }
            const mName = child.material?.name || '';
            if (mName.includes('Glow')) {
              child.material = arcaneMat;
            } else if (mName.includes('Gold') || mName.includes('Trim') || mName.includes('Bronze')) {
              child.material = goldMat;
            } else if (mName.includes('Steel')) {
              child.material = forgedSteelMat;
            } else {
              child.material = primaryMat;
            }
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        contactShadowMesh = pieceDesign.attachIdentityDetails(root, type, color);
        mixer = new THREE.AnimationMixer(root);
        mixer._isIdle = true;
        mixer._idleDelay = 0;
        mixer._accumDt = 0;
        for (const clip of tpl.animations) {
          actions[clip.name] = mixer.clipAction(clip);
        }
        activeMixers.push(mixer);
      } else {
        root = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.14, 0.42, 16),
          color === 'w' ? whitePieceMat : blackPieceMat
        );
      }

      const worldPos = boardToWorld(r, c);
      root.position.copy(worldPos);
      const scale = BOARD_SQ_SIZE * (PIECE_SCALE_MULT[type] || 1.0);
      root.scale.set(scale, scale, scale);
      // White (at +Z, r=6,7) faces -Z (Math.PI); Black (at -Z, r=0,1) faces +Z (0)
      root.rotation.y = color === 'w' ? Math.PI : 0;
      scene.add(root);

      const pieceObj = {
        type,
        color,
        r,
        c,
        mesh: root,
        contactShadowMesh,
        mixer,
        actions,
        currentAction: null,
        hasMoved: false
      };

      root.traverse((child) => {
        child.userData.piece = pieceObj;
      });

      playPieceClip(pieceObj, 'Idle', true, 0);
      return pieceObj;
    }

    // Exact per-piece Attack keyframe synchronization (24 fps Blender clips, zero overhead suspension freeze):
    // - All 6 pieces wind up smoothly through Frame 8..10 (0.29s..0.38s), launch their weapon strike at Frame 9..10 (0.35s..0.38s),
    //   make physical weapon contact at Frame 15 (0.58s..0.60s), and drive through the opponent at Frame 19.5..20 (0.76s..0.79s) before shatter burst!
    const ATTACK_SYNC_PROFILES = {
      pawn:   { timeScale: 1.15, swingStartClip: 0.36, contactClip: 0.60, blowClip: 0.78, maxLunge: 0.095 },
      king:   { timeScale: 1.10, swingStartClip: 0.34, contactClip: 0.56, blowClip: 0.75, maxLunge: 0.080 },
      queen:  { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 },
      rook:   { timeScale: 1.06, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.055 },
      knight: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.060 },
      bishop: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 }
    };

    function playPieceClip(piece, clipKeyword, loop = true, fadeSeconds = 0.18) {
      if (!piece || !piece.actions) return;
      const lowerKw = clipKeyword.toLowerCase();
      const key = Object.keys(piece.actions).find((k) =>
        k.toLowerCase().includes(lowerKw)
      );
      if (!key) return;
      const nextAction = piece.actions[key];
      const isIdle = lowerKw.includes('idle');
      const isAttack = lowerKw.includes('attack');
      if (piece.mixer) {
        piece.mixer._isIdle = isIdle;
        piece.mixer._idleDelay = isIdle ? (fadeSeconds > 0.01 ? fadeSeconds + 0.08 : 0.05) : 0;
        piece.mixer._accumDt = 0;
      }
      if (piece.currentAction && piece.currentAction !== nextAction) {
        piece.currentAction.fadeOut(fadeSeconds);
      }
      nextAction.reset();
      nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      nextAction.clampWhenFinished = !loop;
      if (isAttack) {
        const prof = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
        nextAction.timeScale = prof.timeScale;
      } else {
        // Deliberate, weighty stone stride and idle breathing (another 10% slower than 0.90)
        nextAction.timeScale = 0.81;
      }
      if (isIdle && (!fadeSeconds || fadeSeconds <= 0.01)) {
        // Stagger initial idle phase per board square so the 32 pieces breathe organically out of lockstep
        nextAction.time = ((piece.r * 5 + piece.c * 3) % 16) * 0.11;
      }
      nextAction.fadeIn(fadeSeconds).play();
      piece.currentAction = nextAction;
      if (piece.mixer) {
        piece.mixer.update(0.016);
      }
      if (!isIdle) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    function clearAllPieces() {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c] && boardState[r][c].mesh) {
            scene.remove(boardState[r][c].mesh);
          }
          boardState[r][c] = null;
        }
      }
      activeMixers.length = 0;
    }

    // Scripted Chess Notation & Step-Through Choreography State (Features 3a, 3b, 3c)
    let scriptedGameActive = false;
    let scriptDeviated = false;
    let scriptMoves = [];
    let scriptCursor = 0;
    let moveHistory = [];
    let preMoveHighlightTask = null;
    let activeDuelSavedCam = null;
    let checkmateState = {
      active: false,
      bannerVisible: false,
      defeatedColor: null,
      winnerColor: null,
      kingFallAngleDeg: 0,
      phase: 'none'
    };

    function clearCheckmateSequence() {
      checkmateState.active = false;
      checkmateState.bannerVisible = false;
      checkmateState.defeatedColor = null;
      checkmateState.winnerColor = null;
      checkmateState.kingFallAngleDeg = 0;
      checkmateState.phase = 'none';
      const overlay = document.getElementById('checkmate-overlay');
      if (overlay) {
        overlay.classList.remove('visible');
      }
    }

    function captureBoardSnapshot() {
      return {
        currentTurn,
        gameOver,
        capturedByWhite,
        capturedByBlack,
        capturedListByWhite: [...capturedListByWhite],
        capturedListByBlack: [...capturedListByBlack],
        lastMoveSquares: lastMoveSquares ? { ...lastMoveSquares } : null,
        enPassantTarget: enPassantTarget ? { ...enPassantTarget } : null,
        scriptCursor,
        scriptedGameActive,
        scriptDeviated,
        puzzleModeActive,
        currentPuzzleIndex,
        puzzleStepIdx,
        puzzleWrongMove,
        cells: boardState.map((row) =>
          row.map((p) => (p ? { type: p.type, color: p.color, hasMoved: Boolean(p.hasMoved) } : null))
        )
      };
    }

    function restoreBoardSnapshot(snap) {
      if (!snap) return false;
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      if (puzzleReplyTimer) {
        clearTimeout(puzzleReplyTimer);
        puzzleReplyTimer = null;
      }
      preMoveHighlightTask = null;
      activeMoveTweens.length = 0;
      clearCheckmateSequence();
      for (const d of shatterDebris) {
        if (d.mesh) scene.remove(d.mesh);
      }
      shatterDebris.length = 0;
      impactFlashLight.intensity = 0;
      impactFlashLight.visible = false;
      if (activeDuelSavedCam) {
        camera.position.copy(activeDuelSavedCam.pos);
        orbitControls.target.copy(activeDuelSavedCam.target);
        activeDuelSavedCam = null;
      }
      orbitControls.enabled = true;
      orbitControls.update();

      clearAllPieces();
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
      isAnimatingMove = false;
      currentTurn = snap.currentTurn;
      gameOver = snap.gameOver;
      capturedByWhite = snap.capturedByWhite;
      capturedByBlack = snap.capturedByBlack;
      capturedListByWhite = Array.isArray(snap.capturedListByWhite) ? [...snap.capturedListByWhite] : [];
      capturedListByBlack = Array.isArray(snap.capturedListByBlack) ? [...snap.capturedListByBlack] : [];
      lastMoveSquares = snap.lastMoveSquares ? { ...snap.lastMoveSquares } : null;
      enPassantTarget = snap.enPassantTarget ? { ...snap.enPassantTarget } : null;
      if (typeof snap.scriptCursor === 'number') {
        scriptCursor = snap.scriptCursor;
      }
      if (typeof snap.scriptedGameActive === 'boolean') {
        scriptedGameActive = snap.scriptedGameActive;
      }
      if (typeof snap.scriptDeviated === 'boolean') {
        scriptDeviated = snap.scriptDeviated;
      }
      if (typeof snap.puzzleModeActive === 'boolean') {
        puzzleModeActive = snap.puzzleModeActive;
      }
      if (typeof snap.currentPuzzleIndex === 'number') {
        currentPuzzleIndex = snap.currentPuzzleIndex;
      }
      if (typeof snap.puzzleStepIdx === 'number') {
        puzzleStepIdx = snap.puzzleStepIdx;
      }
      if (typeof snap.puzzleWrongMove === 'boolean') {
        puzzleWrongMove = snap.puzzleWrongMove;
      }

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = snap.cells[r][c];
          if (cell) {
            const inst = instantiatePiece(cell.type, cell.color, r, c);
            inst.hasMoved = Boolean(cell.hasMoved);
            boardState[r][c] = inst;
          }
        }
      }

      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      if (typeof updatePuzzleBarUI === 'function') updatePuzzleBarUI();
      return true;
    }

    function resetChessBoard(orientCamera = true, preserveScript = false, preservePuzzle = false) {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      if (puzzleReplyTimer) {
        clearTimeout(puzzleReplyTimer);
        puzzleReplyTimer = null;
      }
      preMoveHighlightTask = null;
      activeMoveTweens.length = 0;
      clearCheckmateSequence();
      if (typeof closePromotionModal === 'function') closePromotionModal();
      if (activeDuelSavedCam) {
        camera.position.copy(activeDuelSavedCam.pos);
        orbitControls.target.copy(activeDuelSavedCam.target);
        activeDuelSavedCam = null;
      }
      orbitControls.enabled = true;
      clearAllPieces();
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
      currentTurn = 'w';
      isAnimatingMove = false;
      gameOver = false;
      capturedByWhite = 0;
      capturedByBlack = 0;
      capturedListByWhite = [];
      capturedListByBlack = [];
      lastMoveSquares = null;
      lastCheckSoundKey = '';
      enPassantTarget = null;
      onlineEndReason = null;
      onlineWinnerColor = null;
      onlineDrawDetail = null;
      moveHistory = [];
      scriptDeviated = false;
      if (!preserveScript) {
        scriptCursor = 0;
      }
      if (!preservePuzzle) {
        puzzleModeActive = false;
        puzzleWrongMove = false;
        puzzleHintUsed = false;
        puzzleFeedbackMsg = '';
        puzzleFeedbackType = '';
        aiAutoPlay = true;
        if (typeof updatePuzzleBarUI === 'function') updatePuzzleBarUI();
      }

      const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
      for (let c = 0; c < 8; c++) {
        boardState[7][c] = instantiatePiece(backRow[c], 'w', 7, c);
        boardState[6][c] = instantiatePiece('pawn', 'w', 6, c);
        boardState[1][c] = instantiatePiece('pawn', 'b', 1, c);
        boardState[0][c] = instantiatePiece(backRow[c], 'b', 0, c);
      }

      if (orientCamera) {
        const viewSide = playerColor === 'b' ? 'b' : 'w';
        playerCamSide = viewSide;
        setActiveCamButton('btn-cam-player');
        setCameraForSide(viewSide, false);
      }

      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      maybeScheduleAIMove();
    }

    // =========================================================================
    // Legal Chess Move Generation (Including Check Filtering)
    // =========================================================================
    function getPseudoMovesForPiece(r, c, board = boardState, epTarget = enPassantTarget) {
      const piece = board[r][c];
      if (!piece) return [];
      const moves = [];
      const { type, color } = piece;
      const dir = color === 'w' ? -1 : 1;

      const inBounds = (nr, nc) => nr >= 0 && nr < 8 && nc >= 0 && nc < 8;
      const addMove = (nr, nc) => {
        if (!inBounds(nr, nc)) return false;
        const target = board[nr][nc];
        if (!target) {
          moves.push({ r: nr, c: nc, capture: false });
          return true;
        } else if (target.color !== color) {
          moves.push({ r: nr, c: nc, capture: true });
          return false;
        }
        return false;
      };

      if (type === 'pawn') {
        if (inBounds(r + dir, c) && !board[r + dir][c]) {
          moves.push({ r: r + dir, c, capture: false });
          const startRow = color === 'w' ? 6 : 1;
          if (r === startRow && !board[r + dir * 2][c]) {
            moves.push({ r: r + dir * 2, c, capture: false });
          }
        }
        for (const dc of [-1, 1]) {
          if (inBounds(r + dir, c + dc)) {
            const target = board[r + dir][c + dc];
            if (target && target.color !== color) {
              moves.push({ r: r + dir, c: c + dc, capture: true });
            } else if (
              epTarget &&
              r === epTarget.pawnR &&
              c + dc === epTarget.pawnC &&
              r + dir === epTarget.r &&
              !target &&
              board[epTarget.pawnR]?.[epTarget.pawnC]?.color !== color
            ) {
              moves.push({
                r: r + dir,
                c: c + dc,
                capture: true,
                enPassant: true,
                epPawnR: epTarget.pawnR,
                epPawnC: epTarget.pawnC
              });
            }
          }
        }
      } else if (type === 'knight') {
        const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        for (const [dr, dc] of jumps) addMove(r + dr, c + dc);
      } else if (type === 'king') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr !== 0 || dc !== 0) addMove(r + dr, c + dc);
          }
        }
      } else {
        const dirs = [];
        if (type === 'rook' || type === 'queen') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
        if (type === 'bishop' || type === 'queen') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
        for (const [dr, dc] of dirs) {
          for (let step = 1; step < 8; step++) {
            if (!addMove(r + dr * step, c + dc * step)) break;
          }
        }
      }
      return moves;
    }

    function isKingInCheck(color, board = boardState) {
      let kingR = -1;
      let kingC = -1;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p && p.color === color && p.type === 'king') {
            kingR = r;
            kingC = c;
            break;
          }
        }
      }
      if (kingR === -1) return true;
      const oppColor = color === 'w' ? 'b' : 'w';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p && p.color === oppColor) {
            const oppMoves = getPseudoMovesForPiece(r, c, board);
            if (oppMoves.some((m) => m.r === kingR && m.c === kingC)) {
              return true;
            }
          }
        }
      }
      return false;
    }

    function getLegalMovesForPiece(r, c) {
      const piece = boardState[r][c];
      if (!piece) return [];
      const pseudo = getPseudoMovesForPiece(r, c, boardState, enPassantTarget);
      const legal = [];
      for (const m of pseudo) {
        const savedTarget = boardState[m.r][m.c];
        const savedEpPawn = m.enPassant ? boardState[m.epPawnR][m.epPawnC] : null;
        boardState[m.r][m.c] = piece;
        boardState[r][c] = null;
        if (m.enPassant) boardState[m.epPawnR][m.epPawnC] = null;
        const inCheck = isKingInCheck(piece.color, boardState);
        boardState[r][c] = piece;
        boardState[m.r][m.c] = savedTarget;
        if (m.enPassant) boardState[m.epPawnR][m.epPawnC] = savedEpPawn;
        if (!inCheck) legal.push(m);
      }

      // Castling (Kingside O-O to c=6, Queenside O-O-O to c=2)
      const homeRow = piece.color === 'w' ? 7 : 0;
      if (
        piece.type === 'king' &&
        !piece.hasMoved &&
        r === homeRow &&
        c === 4 &&
        !isKingInCheck(piece.color, boardState)
      ) {
        // Kingside (O-O: King e->g [4->6], Rook h->f [7->5])
        const kRook = boardState[homeRow][7];
        if (
          kRook &&
          kRook.type === 'rook' &&
          kRook.color === piece.color &&
          !kRook.hasMoved &&
          !boardState[homeRow][5] &&
          !boardState[homeRow][6]
        ) {
          boardState[homeRow][5] = piece;
          boardState[homeRow][4] = null;
          const checkF = isKingInCheck(piece.color, boardState);
          boardState[homeRow][6] = piece;
          boardState[homeRow][5] = null;
          const checkG = isKingInCheck(piece.color, boardState);
          boardState[homeRow][4] = piece;
          boardState[homeRow][6] = null;
          if (!checkF && !checkG) {
            legal.push({ r: homeRow, c: 6, capture: false, castle: 'k', rookFromC: 7, rookToC: 5 });
          }
        }
        // Queenside (O-O-O: King e->c [4->2], Rook a->d [0->3])
        const qRook = boardState[homeRow][0];
        if (
          qRook &&
          qRook.type === 'rook' &&
          qRook.color === piece.color &&
          !qRook.hasMoved &&
          !boardState[homeRow][1] &&
          !boardState[homeRow][2] &&
          !boardState[homeRow][3]
        ) {
          boardState[homeRow][3] = piece;
          boardState[homeRow][4] = null;
          const checkD = isKingInCheck(piece.color, boardState);
          boardState[homeRow][2] = piece;
          boardState[homeRow][3] = null;
          const checkC = isKingInCheck(piece.color, boardState);
          boardState[homeRow][4] = piece;
          boardState[homeRow][2] = null;
          if (!checkD && !checkC) {
            legal.push({ r: homeRow, c: 2, capture: false, castle: 'q', rookFromC: 0, rookToC: 3 });
          }
        }
      }

      return legal;
    }

    function getAllLegalMoves(color) {
      const all = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (p && p.color === color) {
            const moves = getLegalMovesForPiece(r, c);
            for (const m of moves) {
              all.push({
                fromR: r,
                fromC: c,
                toR: m.r,
                toC: m.c,
                capture: m.capture,
                enPassant: m.enPassant,
                epPawnR: m.epPawnR,
                epPawnC: m.epPawnC
              });
            }
          }
        }
      }
      return all;
    }

    // =========================================================================
    // Square Highlights & Persistent Last-Move / King-In-Check Indicators
    // =========================================================================
    function updateBoardIndicators() {
      while (boardIndicatorsGroup.children.length > 0) {
        boardIndicatorsGroup.remove(boardIndicatorsGroup.children[0]);
      }

      if (lastMoveSquares) {
        const coords = [
          [lastMoveSquares.fromR, lastMoveSquares.fromC, 0.34],
          [lastMoveSquares.toR, lastMoveSquares.toC, 0.56]
        ];
        for (const [r, c, op] of coords) {
          const ringGeo = new THREE.RingGeometry(0.132, 0.152, 32);
          ringGeo.rotateX(-Math.PI / 2);
          const ringMat = new THREE.MeshBasicMaterial({
            color: 0xd4af37,
            transparent: true,
            opacity: op,
            side: THREE.DoubleSide
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          const pos = boardToWorld(r, c);
          ring.position.set(pos.x, BOARD_SURFACE_Y + 0.007, pos.z);
          boardIndicatorsGroup.add(ring);
        }
      }

      if (!gameOver && isKingInCheck(currentTurn, boardState)) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = boardState[r][c];
            if (p && p.type === 'king' && p.color === currentTurn) {
              const chkGeo = new THREE.RingGeometry(0.145, 0.172, 36);
              chkGeo.rotateX(-Math.PI / 2);
              const chkMat = new THREE.MeshBasicMaterial({
                color: 0xe63946,
                transparent: true,
                opacity: 0.9,
                side: THREE.DoubleSide
              });
              const chkMesh = new THREE.Mesh(chkGeo, chkMat);
              const pos = boardToWorld(r, c);
              chkMesh.position.set(pos.x, BOARD_SURFACE_Y + 0.009, pos.z);
              boardIndicatorsGroup.add(chkMesh);
              break;
            }
          }
        }
      }
    }

    function clearSquareHighlights() {
      while (squareHighlightsGroup.children.length > 0) {
        squareHighlightsGroup.remove(squareHighlightsGroup.children[0]);
      }
    }

    function showSquareHighlights(r, c, moves) {
      clearSquareHighlights();
      const selGeo = new THREE.RingGeometry(0.115, 0.155, 32);
      selGeo.rotateX(-Math.PI / 2);
      const selMat = new THREE.MeshBasicMaterial({ color: 0xf5d76e, side: THREE.DoubleSide });
      const selMesh = new THREE.Mesh(selGeo, selMat);
      const selPos = boardToWorld(r, c);
      selMesh.position.set(selPos.x, BOARD_SURFACE_Y + 0.01, selPos.z);
      squareHighlightsGroup.add(selMesh);

      for (const m of moves) {
        const pos = boardToWorld(m.r, m.c);
        if (m.capture) {
          const capGeo = new THREE.RingGeometry(0.12, 0.16, 32);
          capGeo.rotateX(-Math.PI / 2);
          const capMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
          const capMesh = new THREE.Mesh(capGeo, capMat);
          capMesh.position.set(pos.x, BOARD_SURFACE_Y + 0.012, pos.z);
          squareHighlightsGroup.add(capMesh);
        } else {
          const dotGeo = new THREE.CircleGeometry(0.06, 24);
          dotGeo.rotateX(-Math.PI / 2);
          const dotMat = new THREE.MeshBasicMaterial({
            color: 0x4ea8de,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide
          });
          const dotMesh = new THREE.Mesh(dotGeo, dotMat);
          dotMesh.position.set(pos.x, BOARD_SURFACE_Y + 0.01, pos.z);
          squareHighlightsGroup.add(dotMesh);
        }
      }
    }

    // =========================================================================
    // Stone Shatter Debris Physics (Shared VBO to avoid mid-attack GPU buffer allocation)
    // =========================================================================
    const sharedShardGeo = new THREE.DodecahedronGeometry(1, 0);

    function spawnStoneShatter(worldPos, color) {
      const mat = color === 'w' ? whitePieceMat : blackPieceMat;
      for (let i = 0; i < 32; i++) {
        const sz = 0.022 + Math.random() * 0.044;
        const frag = new THREE.Mesh(sharedShardGeo, mat);
        frag.scale.set(
          sz * (0.65 + Math.random() * 0.85),
          sz * (0.55 + Math.random() * 0.90),
          sz * (0.65 + Math.random() * 0.85)
        );
        frag.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.16,
          worldPos.y + 0.10 + Math.random() * 0.28,
          worldPos.z + (Math.random() - 0.5) * 0.16
        );
        frag.castShadow = true;
        scene.add(frag);
        shatterDebris.push({
          mesh: frag,
          baseScale: sz,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            1.2 + Math.random() * 2.0,
            (Math.random() - 0.5) * 2.2
          ),
          rotVel: new THREE.Vector3(
            Math.random() * 9,
            Math.random() * 9,
            Math.random() * 9
          ),
          life: 2.2
        });
      }
      impactFlashLight.position.set(worldPos.x, worldPos.y + 0.4, worldPos.z);
      impactFlashLight.intensity = 7.5;
    }

    // =========================================================================
    // Concrete 3D Piece Dimensions & Anti-Clipping Collision Constants
    // =========================================================================
    const PIECE_HEIGHTS = { ...PIECE_HEIGHTS_ENHANCED };
    const MIN_PIECE_SEP = 0.285; // Slimmed stone pedestal diameter is ~0.25m; 0.285m enforces a clean concrete gap
    const MELEE_STANDOFF = 0.35; // Optimal melee standoff so sword blades visibly bridge the gap before burst

    // =========================================================================
    // Smooth Attack Camera & Move Execution Choreography
    // =========================================================================
    function applyMoveInstant(fromR, fromC, toR, toC, promotion = 'queen') {
      const piece = boardState[fromR]?.[fromC];
      if (!piece) return false;
      const targetOnDest = boardState[toR]?.[toC];
      const isEnPassant = Boolean(
        piece.type === 'pawn' &&
        !targetOnDest &&
        fromC !== toC &&
        enPassantTarget &&
        enPassantTarget.r === toR &&
        enPassantTarget.c === toC
      );
      const epVictimR = isEnPassant ? enPassantTarget.pawnR : -1;
      const epVictimC = isEnPassant ? enPassantTarget.pawnC : -1;
      const captured = isEnPassant ? boardState[epVictimR]?.[epVictimC] : targetOnDest;
      const chosenPromotion = ['queen', 'rook', 'bishop', 'knight'].includes(promotion)
        ? promotion
        : 'queen';
      const isCapture = Boolean(captured);

      moveHistory.push({
        snapshot: captureBoardSnapshot(),
        move: {
          color: piece.color,
          pieceType: piece.type,
          fromR,
          fromC,
          toR,
          toC,
          capture: isCapture,
          promotion: chosenPromotion
        }
      });

      if (piece.type === 'pawn' && Math.abs(toR - fromR) === 2) {
        enPassantTarget = {
          r: (fromR + toR) / 2,
          c: toC,
          pawnR: toR,
          pawnC: toC,
          pawnColor: piece.color
        };
      } else {
        enPassantTarget = null;
      }

      if (captured && captured.mesh) {
        scene.remove(captured.mesh);
      }
      if (isEnPassant && epVictimR >= 0 && epVictimC >= 0) {
        boardState[epVictimR][epVictimC] = null;
      }

      const isCastling = piece.type === 'king' && fromR === toR && Math.abs(toC - fromC) === 2;
      if (isCastling) {
        const rookFromC = toC > fromC ? 7 : 0;
        const rookToC = toC > fromC ? 5 : 3;
        const rook = boardState[fromR][rookFromC];
        if (rook) {
          boardState[fromR][rookFromC] = null;
          boardState[fromR][rookToC] = rook;
          rook.r = fromR;
          rook.c = rookToC;
          rook.hasMoved = true;
          if (rook.mesh) {
            rook.mesh.position.copy(boardToWorld(fromR, rookToC));
            rook.mesh.rotation.y = rook.color === 'w' ? Math.PI : 0;
          }
        }
      }

      boardState[fromR][fromC] = null;
      if (piece.type === 'pawn' && (toR === 0 || toR === 7)) {
        if (piece.mesh) scene.remove(piece.mesh);
        const promoted = instantiatePiece(chosenPromotion, piece.color, toR, toC);
        promoted.hasMoved = true;
        boardState[toR][toC] = promoted;
      } else {
        boardState[toR][toC] = piece;
        piece.r = toR;
        piece.c = toC;
        piece.hasMoved = true;
        if (piece.mesh) {
          piece.mesh.position.copy(boardToWorld(toR, toC));
          piece.mesh.rotation.y = piece.color === 'w' ? Math.PI : 0;
        }
      }

      if (isCapture && captured) {
        if (piece.color === 'w') {
          capturedByWhite += 1;
          capturedListByWhite.push(captured.type);
        } else {
          capturedByBlack += 1;
          capturedListByBlack.push(captured.type);
        }
      }

      lastMoveSquares = { fromR, fromC, toR, toC };
      currentTurn = currentTurn === 'w' ? 'b' : 'w';
      return true;
    }

    function executeChessMove(fromR, fromC, toR, toC, options = {}) {
      const piece = boardState[fromR]?.[fromC];
      if (!piece || isAnimatingMove || gameOver) return false;
      if (piece.color !== currentTurn) return false;
      if (gameMode === 'multi' && !options.fromRemote && piece.color !== playerColor) return false;

      const targetOnDest = boardState[toR]?.[toC];
      // Strictly forbid friendly fire (a piece can never move onto or attack a piece of the same color)
      if (targetOnDest && targetOnDest.color === piece.color) {
        return false;
      }

      if (!options.fromRemote) {
        const legalForPiece = getLegalMovesForPiece(fromR, fromC);
        if (!legalForPiece.some((m) => m.r === toR && m.c === toC)) {
          return false;
        }
      }

      const isEnPassant = Boolean(
        piece.type === 'pawn' &&
        !targetOnDest &&
        fromC !== toC &&
        enPassantTarget &&
        enPassantTarget.r === toR &&
        enPassantTarget.c === toC
      );
      const captured = isEnPassant
        ? boardState[enPassantTarget.pawnR]?.[enPassantTarget.pawnC]
        : targetOnDest;
      const epVictimR = isEnPassant ? enPassantTarget.pawnR : -1;
      const epVictimC = isEnPassant ? enPassantTarget.pawnC : -1;
      const chosenPromotion = ['queen', 'rook', 'bishop', 'knight'].includes(options.promotion)
        ? options.promotion
        : 'queen';
      const isCapture = Boolean(captured);
      const isPawnPromo = piece.type === 'pawn' && (toR === 0 || toR === 7);
      const promoUciSuffix = isPawnPromo ? chosenPromotion[0].replace('k', 'n') : '';
      const moveUci =
        String.fromCharCode(97 + fromC) +
        String(8 - fromR) +
        String.fromCharCode(97 + toC) +
        String(8 - toR) +
        promoUciSuffix;

      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
      }

      // Save board state snapshot (including pre-move scriptCursor & scriptDeviated) so Left Arrow / [ can step backward & re-record
      moveHistory.push({
        snapshot: captureBoardSnapshot(),
        move: {
          color: piece.color,
          pieceType: piece.type,
          fromR,
          fromC,
          toR,
          toC,
          capture: isCapture,
          promotion: chosenPromotion
        }
      });

      // Update En Passant eligibility for opponent's immediate reply
      if (piece.type === 'pawn' && Math.abs(toR - fromR) === 2) {
        enPassantTarget = {
          r: (fromR + toR) / 2,
          c: toC,
          pawnR: toR,
          pawnC: toC,
          pawnColor: piece.color
        };
      } else {
        enPassantTarget = null;
      }

      // Advance scriptCursor if executing a scripted move or a manual move matching the script;
      // otherwise mark scriptDeviated = true and exit scriptedGameActive so the user takes over cleanly
      if (options.fromScript) {
        scriptCursor = Math.min(scriptMoves.length, scriptCursor + 1);
      } else if (!scriptDeviated && scriptCursor < scriptMoves.length) {
        const expected = scriptMoves[scriptCursor];
        if (
          expected &&
          expected.fromR === fromR &&
          expected.fromC === fromC &&
          expected.toR === toR &&
          expected.toC === toC
        ) {
          scriptCursor = Math.min(scriptMoves.length, scriptCursor + 1);
        } else {
          scriptDeviated = true;
          scriptedGameActive = false;
        }
      } else if (scriptMoves.length > 0) {
        scriptDeviated = true;
        scriptedGameActive = false;
      }
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();

      isAnimatingMove = true;
      activeCamTransition = null;
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];

      // Broadcast to authoritative multiplayer server (reserve sequence locally so SSE/response never replays our own move)
      if (gameMode === 'multi' && roomCode && !options.fromRemote) {
        appliedMoveSeq += 1;
        sendMultiplayerMove({
          playerToken,
          color: piece.color,
          from: { r: fromR, c: fromC },
          to: { r: toR, c: toC },
          promotion: chosenPromotion
        });
      }

      const startPos = boardToWorld(fromR, fromC);
      const endPos = boardToWorld(toR, toC);
      const capturePos = isEnPassant && epVictimR >= 0 && epVictimC >= 0 ? boardToWorld(epVictimR, epVictimC) : endPos;
      const dx = endPos.x - startPos.x;
      const dz = endPos.z - startPos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const moveHeading = Math.atan2(dx, dz);
      const pieceStartYaw = piece.mesh.rotation.y;
      const pieceHomeYaw = piece.color === 'w' ? Math.PI : 0;
      playPieceClip(piece, 'Move', true, 0.14);

      // Detect Castling (King moves 2 files horizontally: e1->g1/c1 or e8->g8/c8) and animate the Rook simultaneously
      const isCastling = piece.type === 'king' && fromR === toR && Math.abs(toC - fromC) === 2;
      const castleRookFromC = isCastling ? (toC > fromC ? 7 : 0) : -1;
      const castleRookToC = isCastling ? (toC > fromC ? 5 : 3) : -1;
      const castleRook = isCastling ? boardState[fromR][castleRookFromC] : null;
      const castleRookStartPos = castleRook ? boardToWorld(fromR, castleRookFromC) : null;
      const castleRookEndPos = castleRook ? boardToWorld(fromR, castleRookToC) : null;
      const castleRookStartYaw = castleRook && castleRook.mesh ? castleRook.mesh.rotation.y : 0;
      const castleRookHomeYaw = castleRook ? (castleRook.color === 'w' ? Math.PI : 0) : 0;
      const castleRookHeading =
        castleRook && castleRookStartPos && castleRookEndPos
          ? Math.atan2(castleRookEndPos.x - castleRookStartPos.x, castleRookEndPos.z - castleRookStartPos.z)
          : 0;
      if (castleRook && castleRook.mesh) {
        playPieceClip(castleRook, 'Move', true, 0.14);
      }

      // Capture defender smoothly turns toward the incoming attacker during approach (zero 1-frame snap)
      const defenderStartYaw = isCapture && captured && captured.mesh ? captured.mesh.rotation.y : 0;
      const defenderTargetYaw = Math.atan2(-dx, -dz);

      // Full Concrete Standoff Distance for Melee Strike (0.36m for multi-square captures, scaled to 0.76*dist for 1-square captures so attacker always steps forward)
      const stopOffset = isCapture ? Math.min(MELEE_STANDOFF, dist * 0.76) : 0;
      const strikePos = new THREE.Vector3(
        endPos.x - dirX * stopOffset,
        BOARD_SURFACE_Y,
        endPos.z - dirZ * stopOffset
      );

      // Collect all bystander pieces (both friendly and enemy) on the board for concrete collision avoidance
      const bystanders = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const other = boardState[r][c];
          if (other && other !== piece && other !== captured && other.mesh) {
            bystanders.push({
              piece: other,
              homePos: boardToWorld(r, c),
              height: PIECE_HEIGHTS[other.type] || 0.45
            });
          }
        }
      }

      // Pre-analyze Knight path vs bystanders so Knights cleanly skirt single blockers or vault high over walls
      const segDx = (isCapture ? strikePos.x : endPos.x) - startPos.x;
      const segDz = (isCapture ? strikePos.z : endPos.z) - startPos.z;
      const segLen = Math.hypot(segDx, segDz) || 0.001;
      const segUx = segDx / segLen;
      const segUz = segDz / segLen;
      const segPerpX = -segUz;
      const segPerpZ = segUx;

      let knightLateralSign = 0;
      let knightVaultPeak = 0;
      if (piece.type === 'knight') {
        let blockedPosSide = false;
        let blockedNegSide = false;
        let maxBlockerHeight = 0;
        for (const b of bystanders) {
          const relX = b.homePos.x - startPos.x;
          const relZ = b.homePos.z - startPos.z;
          const proj = relX * segUx + relZ * segUz;
          if (proj > 0.04 && proj < segLen - 0.04) {
            const signedPerp = relX * segPerpX + relZ * segPerpZ;
            if (Math.abs(signedPerp) < MIN_PIECE_SEP) {
              if (signedPerp >= 0) blockedPosSide = true;
              if (signedPerp <= 0) blockedNegSide = true;
              if (b.height > maxBlockerHeight) maxBlockerHeight = b.height;
            }
          }
        }
        if (blockedPosSide && !blockedNegSide) {
          knightLateralSign = -1; // Skirt cleanly around the open -perp channel
        } else if (blockedNegSide && !blockedPosSide) {
          knightLateralSign = 1;  // Skirt cleanly around the open +perp channel
        } else if (blockedPosSide && blockedNegSide) {
          // Solid wall of pieces across both L-channels: vault high above the tallest blocker's crown/helmet
          knightVaultPeak = maxBlockerHeight + 0.09;
        }
      }

      function resetBystandersToHome() {
        for (const b of bystanders) {
          b.piece.mesh.position.copy(b.homePos);
        }
      }

      // Concrete 3D Trajectory Solver: enforces zero mesh intersection against all friendly & enemy bystanders
      const isDiagonalSlide =
        Math.abs(toR - fromR) === Math.abs(toC - fromC) &&
        Math.abs(toR - fromR) >= 1 &&
        piece.type !== 'knight';

      function applyConcreteTrajectory(u, fromVec, toVec) {
        const ease = isCapture ? (0.18 * u + 0.82 * smootherstep(u)) : smootherstep(u);
        let bx = fromVec.x + (toVec.x - fromVec.x) * ease;
        let bz = fromVec.z + (toVec.z - fromVec.z) * ease;
        let by = BOARD_SURFACE_Y;

        const archSin = Math.sin(u * Math.PI);

        if (piece.type === 'knight') {
          if (knightLateralSign !== 0) {
            // Curve horizontally through the open L-corridor
            bx += segPerpX * knightLateralSign * 0.165 * archSin;
            bz += segPerpZ * knightLateralSign * 0.165 * archSin;
            by = BOARD_SURFACE_Y + archSin * 0.065;
          } else if (knightVaultPeak > 0) {
            // Broad, high stone-steed vault that clears the full height of blocking pieces
            by = BOARD_SURFACE_Y + Math.pow(archSin, 0.65) * knightVaultPeak;
          } else {
            by = BOARD_SURFACE_Y + archSin * 0.065;
          }
        } else if (!isCapture) {
          // Subtle cushion lift so sliding pieces softly glide & settle onto marble rather than dragging rigidly
          by = BOARD_SURFACE_Y + archSin * 0.024;
        }

        // Smooth rotation interpolation (turn toward heading early, glide back toward home orientation near arrival)
        if (!isCapture) {
          if (u < 0.72) {
            const turnT = smootherstep(Math.min(1, u / 0.28));
            piece.mesh.rotation.y = lerpAngle(pieceStartYaw, moveHeading, turnT);
          } else {
            const settleT = smootherstep((u - 0.72) / 0.28);
            piece.mesh.rotation.y = lerpAngle(moveHeading, pieceHomeYaw, settleT);
          }
        } else {
          const turnT = smootherstep(Math.min(1, u / 0.30));
          piece.mesh.rotation.y = lerpAngle(pieceStartYaw, moveHeading, turnT);
          if (captured && captured.mesh) {
            const defTurnT = smootherstep(Math.min(1, u / 0.38));
            captured.mesh.rotation.y = lerpAngle(defenderStartYaw, defenderTargetYaw, defTurnT);
          }
        }

        // Check every bystander (friendly or enemy) for concrete 3D non-penetration
        const effectiveMinSep = isDiagonalSlide ? 0.252 : MIN_PIECE_SEP;
        const yieldEnvelope = !isCapture && u > 0.72 ? (1 - smootherstep((u - 0.72) / 0.28)) : 1;
        for (const b of bystanders) {
          const hx = b.homePos.x;
          const hz = b.homePos.z;
          const dHomeX = bx - hx;
          const dHomeZ = bz - hz;
          const dHome = Math.hypot(dHomeX, dHomeZ);

          // If the moving piece is already vertically above this bystander's top + 2.5cm margin, no horizontal push needed
          if (by >= BOARD_SURFACE_Y + b.height + 0.025) {
            b.piece.mesh.position.copy(b.homePos);
            continue;
          }

          // When squeezing diagonally between adjacent pieces, bystanders subtly yield outward and return smoothly
          if (dHome < 0.36 && dHome > 0.001 && knightVaultPeak === 0 && yieldEnvelope > 0.001) {
            const yieldProx = Math.max(0, (0.36 - dHome) / 0.36) * archSin * yieldEnvelope;
            const yieldDist = Math.min(0.064, yieldProx * 0.078);
            b.piece.mesh.position.set(
              hx - (dHomeX / dHome) * yieldDist,
              BOARD_SURFACE_Y,
              hz - (dHomeZ / dHome) * yieldDist
            );
          } else {
            b.piece.mesh.position.copy(b.homePos);
          }

          // Hard concrete cylinder separation against bystander's instantaneous position
          const curBx = b.piece.mesh.position.x;
          const curBz = b.piece.mesh.position.z;
          const sepX = bx - curBx;
          const sepZ = bz - curBz;
          const sepDist = Math.hypot(sepX, sepZ);

          if (sepDist < effectiveMinSep) {
            if (piece.type === 'knight' && knightVaultPeak > 0) {
              // Ensure Knight pedestal bottom clears the blocker's crown/helmet
              by = Math.max(by, BOARD_SURFACE_Y + b.height + 0.03);
            } else if (sepDist > 0.0001) {
              const push = effectiveMinSep - sepDist;
              bx += (sepX / sepDist) * push;
              bz += (sepZ / sepDist) * push;
            } else {
              bx += segPerpX * effectiveMinSep;
              bz += segPerpZ * effectiveMinSep;
            }
          }
        }

        piece.mesh.position.set(bx, by, bz);
      }

      // Save Player Camera State for Smooth Eased Entry & Return
      const savedCamPos = camera.position.clone();
      const savedTarget = orbitControls.target.clone();

      // Calculate Optimal Unobstructed 3/4 Duel Camera Angle
      const midPoint = new THREE.Vector3(
        (strikePos.x + endPos.x) * 0.5,
        BOARD_SURFACE_Y + 0.32,
        (strikePos.z + endPos.z) * 0.5
      );

      // Score both perpendicular sides for foreground bystander occlusion across both mid and close camera poses
      const perpA = new THREE.Vector3(-dirZ, 0, dirX);
      const perpB = new THREE.Vector3(dirZ, 0, -dirX);
      const camFromMid = new THREE.Vector3().subVectors(savedCamPos, midPoint);
      const prefPerp = camFromMid.dot(perpA) >= 0 ? perpA : perpB;
      const altPerp = prefPerp === perpA ? perpB : perpA;

      function scoreDuelPerpOcclusion(perpVec) {
        let penalty = 0;
        const probes = [
          { perpMul: 1.24, dirMul: -0.34 },
          { perpMul: 0.92, dirMul: 0.14 }
        ];
        for (const pr of probes) {
          const camX = midPoint.x + perpVec.x * pr.perpMul + dirX * pr.dirMul;
          const camZ = midPoint.z + perpVec.z * pr.perpMul + dirZ * pr.dirMul;
          const rayX = midPoint.x - camX;
          const rayZ = midPoint.z - camZ;
          const rayLenSq = Math.max(0.0001, rayX * rayX + rayZ * rayZ);
          for (const b of bystanders) {
            const bPos = b.piece && b.piece.mesh ? b.piece.mesh.position : b.homePos;
            if (!bPos) continue;
            const px = bPos.x - camX;
            const pz = bPos.z - camZ;
            const t = (px * rayX + pz * rayZ) / rayLenSq;
            if (t > 0.10 && t < 0.98) {
              const cx = camX + rayX * t;
              const cz = camZ + rayZ * t;
              const distB = Math.hypot(bPos.x - cx, bPos.z - cz);
              if (distB < 0.44) {
                penalty += (0.44 - distB) * 12.0;
              }
            }
          }
        }
        return penalty;
      }

      const chosenPerp =
        scoreDuelPerpOcclusion(prefPerp) > scoreDuelPerpOcclusion(altPerp) + 0.25 ? altPerp : prefPerp;

      // Continuous Quadratic Bezier 3/4 orbit-and-dolly arc (savedCamPos -> duelCamMid -> duelCamClose)
      // so the attack camera glides in a single unbroken C-infinity sweep across approach + strike without ever stalling at tApproach
      const duelCamMid = new THREE.Vector3(
        midPoint.x + chosenPerp.x * 1.34 - dirX * 0.44,
        BOARD_SURFACE_Y + 0.96,
        midPoint.z + chosenPerp.z * 1.34 - dirZ * 0.44
      );
      const duelCamClose = new THREE.Vector3(
        midPoint.x + chosenPerp.x * 0.92 + dirX * 0.18,
        BOARD_SURFACE_Y + 0.74,
        midPoint.z + chosenPerp.z * 0.92 + dirZ * 0.18
      );
      const duelTargetStart = new THREE.Vector3(
        strikePos.x + dirX * 0.10,
        BOARD_SURFACE_Y + 0.34,
        strikePos.z + dirZ * 0.10
      );
      const duelTargetEnd = new THREE.Vector3(
        endPos.x - dirX * 0.05,
        BOARD_SURFACE_Y + 0.30,
        endPos.z - dirZ * 0.05
      );

      function evalQuadraticBezier(outVec, p0, p1, p2, t) {
        const inv = 1 - t;
        const c0 = inv * inv;
        const c1 = 2 * inv * t;
        const c2 = t * t;
        outVec.set(
          c0 * p0.x + c1 * p1.x + c2 * p2.x,
          c0 * p0.y + c1 * p1.y + c2 * p2.y,
          c0 * p0.z + c1 * p1.z + c2 * p2.z
        );
      }

      if (isCapture) {
        activeDuelSavedCam = {
          pos: savedCamPos.clone(),
          target: savedTarget.clone()
        };
        orbitControls.enabled = false;
        cameraTelemetry.lastAttackSamples = [];
        cameraTelemetry.attackCount += 1;
        cameraTelemetry.maxStepDelta = 0;
        cameraTelemetry.minCombatSeparation = Infinity;
      } else {
        cameraTelemetry.lastSpaceMoveSamples = [];
      }

      // Distance-scaled piece movement duration (slowed by ~12-18% + scaled per square so 4-5 space Bishop/Rook/Queen glides feel weighty and unhurried):
      // - 1 square move: 0.64s
      // - 4-5 square move: 1.10s - 1.29s
      const squaresMoved = Math.max(1, Math.hypot(toR - fromR, toC - fromC));
      const stdMoveDuration = Number((0.64 + Math.max(0, squaresMoved - 1) * 0.14).toFixed(3));
      const atkProfile = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
      const SWING_START_CLIP_TIME = atkProfile.swingStartClip;
      const CONTACT_CLIP_TIME = atkProfile.contactClip; // Weapon physically strikes defender, triggering flash & flinch
      const BLOW_CLIP_TIME = atkProfile.blowClip;       // After visible weapon impact, defender explodes into stone shards
      const tApproach = isCapture
        ? Number((0.66 + Math.max(0, squaresMoved - 1) * 0.125).toFixed(3))
        : stdMoveDuration;
      const tContact = isCapture ? (tApproach + CONTACT_CLIP_TIME / atkProfile.timeScale) : stdMoveDuration;
      const tImpact = isCapture ? (tApproach + BLOW_CLIP_TIME / atkProfile.timeScale) : stdMoveDuration;
      const tStrikeDone = isCapture ? (tImpact + 0.48) : stdMoveDuration;
      // Slower, distance-aware post-attack camera return (~1.30s - 1.60s instead of 0.64s)
      const camReturnDist = savedCamPos.distanceTo(duelCamClose);
      const returnDuration = isCapture ? Number((1.18 + Math.min(0.42, camReturnDist * 0.10)).toFixed(3)) : 0;
      const totalDuration = isCapture ? (tStrikeDone + returnDuration) : stdMoveDuration;

      if (!isCapture) {
        cameraTelemetry.lastSpaceMoveDuration = stdMoveDuration;
        cameraTelemetry.lastSquaresMoved = Number(squaresMoved.toFixed(3));
      } else {
        cameraTelemetry.lastCaptureTiming = {
          pieceType: piece.type,
          squaresMoved: Number(squaresMoved.toFixed(3)),
          tApproach: Number(tApproach.toFixed(3)),
          tContact: Number(tContact.toFixed(3)),
          tImpact: Number(tImpact.toFixed(3)),
          tStrikeDone: Number(tStrikeDone.toFixed(3)),
          returnDuration: Number(returnDuration.toFixed(3)),
          totalDuration: Number(totalDuration.toFixed(3))
        };
      }

      let elapsed = 0;
      let attackAnimStarted = false;
      let defenderFlinchTriggered = false;
      let shatterTriggered = false;
      let impactActualTime = tImpact;
      const postShatterPiecePos = strikePos.clone();
      const postStrikePiecePos = strikePos.clone();
      let prevCamPos = camera.position.clone();
      let prevPiecePos = piece.mesh.position.clone();

      if (!isCapture) {
        soundEngine.playMoveSlide(stdMoveDuration);
      }

      function finishMove() {
        resetBystandersToHome();
        if (isEnPassant && epVictimR >= 0 && epVictimC >= 0) {
          boardState[epVictimR][epVictimC] = null;
        }
        boardState[fromR][fromC] = null;
        boardState[toR][toC] = piece;
        piece.r = toR;
        piece.c = toC;
        piece.hasMoved = true;

        if (isCastling && castleRook) {
          boardState[fromR][castleRookFromC] = null;
          boardState[fromR][castleRookToC] = castleRook;
          castleRook.r = fromR;
          castleRook.c = castleRookToC;
          castleRook.hasMoved = true;
          if (castleRook.mesh) {
            castleRook.mesh.position.copy(castleRookEndPos);
            castleRook.mesh.rotation.y = castleRook.color === 'w' ? Math.PI : 0;
          }
          playPieceClip(castleRook, 'Idle', true, 0.18);
        }

        // Pawn Promotion to chosen Royal Champion
        const isPromotion = piece.type === 'pawn' && (toR === 0 || toR === 7);
        if (isPromotion) {
          scene.remove(piece.mesh);
          const promoted = instantiatePiece(chosenPromotion, piece.color, toR, toC);
          promoted.hasMoved = true;
          boardState[toR][toC] = promoted;
          soundEngine.playPromotion();
        } else {
          piece.mesh.position.copy(endPos);
          piece.mesh.rotation.y = pieceHomeYaw;
          playPieceClip(piece, 'Idle', true, 0.22);
          if (!isCapture) {
            soundEngine.playMoveSettle(isCastling);
          }
        }

        if (isCapture) {
          if (piece.color === 'w') {
            capturedByWhite += 1;
            if (captured) capturedListByWhite.push(captured.type);
          } else {
            capturedByBlack += 1;
            if (captured) capturedListByBlack.push(captured.type);
          }
          activeDuelSavedCam = null;
          camera.position.copy(savedCamPos);
          orbitControls.target.copy(savedTarget);
          orbitControls.enabled = true;
          orbitControls.update();
        }

        lastMoveSquares = { fromR, fromC, toR, toC };
        currentTurn = currentTurn === 'w' ? 'b' : 'w';
        isAnimatingMove = false;
        updateTurnUI();
        if (puzzleModeActive && typeof handlePuzzleMoveComplete === 'function') {
          handlePuzzleMoveComplete(moveUci, Boolean(options.fromPuzzleScript));
        } else {
          maybeScheduleAIMove();
        }
      }

      function stepMove(dt) {
        elapsed += dt;

        if (!isCapture) {
          const u = Math.min(1, elapsed / totalDuration);
          applyConcreteTrajectory(u, startPos, endPos);
          if (isCastling && castleRook && castleRook.mesh) {
            const rEase = smootherstep(u);
            castleRook.mesh.position.set(
              castleRookStartPos.x + (castleRookEndPos.x - castleRookStartPos.x) * rEase,
              BOARD_SURFACE_Y + Math.sin(u * Math.PI) * 0.055,
              castleRookStartPos.z + (castleRookEndPos.z - castleRookStartPos.z) * rEase
            );
            if (u < 0.72) {
              castleRook.mesh.rotation.y = lerpAngle(
                castleRookStartYaw,
                castleRookHeading,
                smootherstep(Math.min(1, u / 0.28))
              );
            } else {
              castleRook.mesh.rotation.y = lerpAngle(
                castleRookHeading,
                castleRookHomeYaw,
                smootherstep((u - 0.72) / 0.28)
              );
            }
          }
          const pDelta = piece.mesh.position.distanceTo(prevPiecePos);
          prevPiecePos.copy(piece.mesh.position);
          cameraTelemetry.lastSpaceMoveSamples.push({
            t: Number(elapsed.toFixed(3)),
            u: Number(u.toFixed(3)),
            piecePos: [
              Number(piece.mesh.position.x.toFixed(3)),
              Number(piece.mesh.position.y.toFixed(3)),
              Number(piece.mesh.position.z.toFixed(3))
            ],
            pieceStep: Number(pDelta.toFixed(4))
          });
          if (u >= 1) {
            finishMove();
            return true;
          }
          return false;
        }

        // Capture Sequence with Continuous C-infinity Quadratic Bezier Camera & Zero-Freeze Piece Choreography
        let phaseName = 'approach';
        if (elapsed <= tStrikeDone) {
          // Single unbroken C-infinity camera arc across both approach and strike (never stops at tApproach!)
          const uActive = Math.min(1, elapsed / tStrikeDone);
          const sActive = 0.22 * uActive + 0.78 * smootherstep(uActive);
          evalQuadraticBezier(camera.position, savedCamPos, duelCamMid, duelCamClose, sActive);
          evalQuadraticBezier(orbitControls.target, savedTarget, duelTargetStart, duelTargetEnd, sActive);

          if (elapsed <= tApproach) {
            // Phase 1: Smooth Glide-In to Concrete Standoff Position
            phaseName = 'approach';
            const u = Math.min(1, elapsed / tApproach);
            applyConcreteTrajectory(u, startPos, strikePos);
          } else {
            // Phase 2: Rigged Attack (Continuous Stalk -> Physical Weapon Impact -> Shatter Burst -> Follow-Through Advance)
            phaseName = 'strike';
            if (!attackAnimStarted) {
              attackAnimStarted = true;
              playPieceClip(piece, 'Attack', false, 0.08);
              soundEngine.playCaptureWindup();
            }

            // Keep any bystanders immediately adjacent to strikePos yielded slightly outward during the weapon swing
            for (const b of bystanders) {
              const dxB = strikePos.x - b.homePos.x;
              const dzB = strikePos.z - b.homePos.z;
              const dB = Math.hypot(dxB, dzB);
              if (dB < 0.42 && dB > 0.001) {
                const yieldDist = ((0.42 - dB) / 0.42) * 0.068;
                b.piece.mesh.position.set(
                  b.homePos.x - (dxB / dB) * yieldDist,
                  BOARD_SURFACE_Y,
                  b.homePos.z - (dzB / dB) * yieldDist
                );
              } else {
                b.piece.mesh.position.copy(b.homePos);
              }
            }

            const atkClipTime = (elapsed - tApproach) * atkProfile.timeScale;

            // Keep attacker continuously moving forward during wind-up stalk, downward strike, and post-shatter follow-through
            if (!shatterTriggered && captured && captured.mesh) {
              const stalkLead = 0.028;
              let lungeOffset = 0;
              if (atkClipTime < SWING_START_CLIP_TIME) {
                const windupProgress = Math.min(1, atkClipTime / Math.max(0.05, SWING_START_CLIP_TIME));
                lungeOffset = windupProgress * stalkLead;
              } else {
                const slashPhase = Math.min(
                  1,
                  (atkClipTime - SWING_START_CLIP_TIME) / Math.max(0.05, BLOW_CLIP_TIME - SWING_START_CLIP_TIME)
                );
                lungeOffset =
                  stalkLead + Math.sin(slashPhase * Math.PI * 0.85) * Math.max(0.018, atkProfile.maxLunge - stalkLead);
              }
              piece.mesh.position.set(
                strikePos.x + dirX * lungeOffset,
                BOARD_SURFACE_Y,
                strikePos.z + dirZ * lungeOffset
              );
              if (atkClipTime < CONTACT_CLIP_TIME) {
                captured.mesh.position.copy(capturePos);
              } else {
                // Weapon makes physical impact on defender before defender bursts
                const shoveProgress = Math.min(
                  1,
                  (atkClipTime - CONTACT_CLIP_TIME) / Math.max(0.04, BLOW_CLIP_TIME - CONTACT_CLIP_TIME)
                );
                const shoveDist = shoveProgress * 0.045;
                captured.mesh.position.set(
                  capturePos.x + dirX * shoveDist,
                  BOARD_SURFACE_Y,
                  capturePos.z + dirZ * shoveDist
                );
              }

              const curSep = piece.mesh.position.distanceTo(captured.mesh.position);
              if (curSep < (cameraTelemetry.minCombatSeparation ?? Infinity)) {
                cameraTelemetry.minCombatSeparation = Number(curSep.toFixed(3));
              }
            }

            // Contact: weapon physically strikes defender
            if (
              !defenderFlinchTriggered &&
              (atkClipTime >= CONTACT_CLIP_TIME || elapsed >= tContact + 0.06)
            ) {
              defenderFlinchTriggered = true;
              if (captured) {
                playPieceClip(captured, 'Shatter', false, 0.04);
                impactFlashLight.position.set(
                  capturePos.x - dirX * 0.08,
                  BOARD_SURFACE_Y + 0.28,
                  capturePos.z - dirZ * 0.08
                );
                impactFlashLight.intensity = 4.5;
              }
            }

            // Blow Burst: after visible weapon impact & follow-through, defender explodes into stone shards!
            if (!shatterTriggered && (atkClipTime >= BLOW_CLIP_TIME || elapsed >= tImpact + 0.06)) {
              shatterTriggered = true;
              impactActualTime = elapsed;
              postShatterPiecePos.copy(piece.mesh.position);
              soundEngine.playCaptureImpact();
              if (captured && captured.mesh) {
                const shatterOrigin = captured.mesh.position.clone();
                scene.remove(captured.mesh);
                if (captured.mixer) {
                  captured.mixer.stopAllAction();
                  const mIdx = activeMixers.indexOf(captured.mixer);
                  if (mIdx !== -1) activeMixers.splice(mIdx, 1);
                }
                spawnStoneShatter(shatterOrigin, captured.color);
              }
            }

            // Immediately after shattering defender, attacker smoothly begins advancing toward endPos (no post-impact freeze!)
            if (shatterTriggered) {
              const postStrikeSpan = Math.max(0.08, tStrikeDone - impactActualTime);
              const uFollow = Math.min(1, Math.max(0, (elapsed - impactActualTime) / postStrikeSpan));
              piece.mesh.position.lerpVectors(postShatterPiecePos, endPos, smootherstep(uFollow) * 0.38);
              postStrikePiecePos.copy(piece.mesh.position);
            }

            // Subtle damped perpendicular impact vibration right when the blow shatters the defender
            if (shatterTriggered && elapsed >= impactActualTime && elapsed <= impactActualTime + 0.26) {
              const shakeProgress = (elapsed - impactActualTime) / 0.26;
              const decay = (1 - shakeProgress) * (1 - shakeProgress);
              const amp = 0.024 * decay;
              camera.position.y += Math.sin(shakeProgress * Math.PI * 8) * amp;
            }
          }
        } else {
          // Phase 3: Complete Advance onto Captured Square & Smooth Unhurried Camera Ease-Back
          phaseName = 'return';
          const uReturn = Math.min(1, (elapsed - tStrikeDone) / Math.max(0.1, totalDuration - tStrikeDone));
          const easeRet = smootherstep(uReturn);
          const pieceAdvanceBlend = 0.20 * uReturn + 0.80 * easeRet;

          piece.mesh.position.lerpVectors(postStrikePiecePos, endPos, pieceAdvanceBlend);
          piece.mesh.rotation.y = lerpAngle(moveHeading, pieceHomeYaw, easeRet);
          camera.position.lerpVectors(duelCamClose, savedCamPos, easeRet);
          orbitControls.target.lerpVectors(duelTargetEnd, savedTarget, easeRet);
        }

        camera.lookAt(orbitControls.target);

        const stepDelta = camera.position.distanceTo(prevCamPos);
        const pieceStepDelta = piece.mesh.position.distanceTo(prevPiecePos);
        if (stepDelta > cameraTelemetry.maxStepDelta) {
          cameraTelemetry.maxStepDelta = stepDelta;
        }
        prevCamPos.copy(camera.position);
        prevPiecePos.copy(piece.mesh.position);

        cameraTelemetry.lastAttackSamples.push({
          t: Number(elapsed.toFixed(3)),
          phase: phaseName,
          camStep: Number(stepDelta.toFixed(4)),
          pieceStep: Number(pieceStepDelta.toFixed(4)),
          pos: [
            Number(camera.position.x.toFixed(3)),
            Number(camera.position.y.toFixed(3)),
            Number(camera.position.z.toFixed(3))
          ],
          target: [
            Number(orbitControls.target.x.toFixed(3)),
            Number(orbitControls.target.y.toFixed(3)),
            Number(orbitControls.target.z.toFixed(3))
          ],
          piecePos: [
            Number(piece.mesh.position.x.toFixed(3)),
            Number(piece.mesh.position.y.toFixed(3)),
            Number(piece.mesh.position.z.toFixed(3))
          ]
        });

        if (elapsed >= totalDuration) {
          finishMove();
          return true;
        }
        return false;
      }

      activeMoveTweens.push(stepMove);
      return true;
    }

    const activeMoveTweens = [];

    // =========================================================================
    // Single-Player Multi-Level AI Bot (Lv.1 Novice .. Lv.4 Master) + Undo
    // =========================================================================
    const AI_LEVEL_LABELS = { 1: 'Novice', 2: 'Club', 3: 'Tactical', 4: 'Master' };
    const SIM_PVAL = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 20000 };

    const PST_PAWN = [
      [0,  0,  0,  0,  0,  0,  0,  0],
      [50, 50, 50, 50, 50, 50, 50, 50],
      [10, 10, 20, 30, 30, 20, 10, 10],
      [5,  5, 10, 25, 25, 10,  5,  5],
      [0,  0,  0, 22, 22,  0,  0,  0],
      [5, -5,-10,  0,  0,-10, -5,  5],
      [5, 10, 10,-20,-20, 10, 10,  5],
      [0,  0,  0,  0,  0,  0,  0,  0]
    ];
    const PST_KNIGHT = [
      [-50,-40,-30,-30,-30,-30,-40,-50],
      [-40,-20,  0,  0,  0,  0,-20,-40],
      [-30,  0, 10, 15, 15, 10,  0,-30],
      [-30,  5, 15, 20, 20, 15,  5,-30],
      [-30,  0, 15, 20, 20, 15,  0,-30],
      [-30,  5, 10, 15, 15, 10,  5,-30],
      [-40,-20,  0,  5,  5,  0,-20,-40],
      [-50,-40,-30,-30,-30,-30,-40,-50]
    ];
    const PST_BISHOP = [
      [-20,-10,-10,-10,-10,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5, 10, 10,  5,  0,-10],
      [-10,  5,  5, 10, 10,  5,  5,-10],
      [-10,  0, 10, 10, 10, 10,  0,-10],
      [-10, 10, 10, 10, 10, 10, 10,-10],
      [-10,  5,  0,  0,  0,  0,  5,-10],
      [-20,-10,-10,-10,-10,-10,-10,-20]
    ];
    const PST_KING = [
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-20,-30,-30,-40,-40,-30,-30,-20],
      [-10,-20,-20,-20,-20,-20,-20,-10],
      [20,  20,  0,  0,  0,  0, 20, 20],
      [20,  30, 10,  0,  0, 10, 30, 20]
    ];

    function cloneSimBoard(src) {
      const b = Array.from({ length: 8 }, () => Array(8).fill(null));
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = src[r][c];
          if (p) b[r][c] = { type: p.type, color: p.color, hasMoved: Boolean(p.hasMoved) };
        }
      }
      return b;
    }

    function simGetLegalMoves(color, simBoard, epTarget) {
      const all = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = simBoard[r][c];
          if (!p || p.color !== color) continue;
          const pseudo = getPseudoMovesForPiece(r, c, simBoard, epTarget);
          for (const m of pseudo) {
            const savedTarget = simBoard[m.r][m.c];
            const savedEp = m.enPassant ? simBoard[m.epPawnR][m.epPawnC] : null;
            simBoard[m.r][m.c] = p;
            simBoard[r][c] = null;
            if (m.enPassant) simBoard[m.epPawnR][m.epPawnC] = null;
            const inChk = isKingInCheck(color, simBoard);
            simBoard[r][c] = p;
            simBoard[m.r][m.c] = savedTarget;
            if (m.enPassant) simBoard[m.epPawnR][m.epPawnC] = savedEp;
            if (!inChk) {
              if (p.type === 'pawn' && (m.r === 0 || m.r === 7)) {
                all.push({ fromR: r, fromC: c, toR: m.r, toC: m.c, capture: m.capture, promotion: 'queen' });
              } else {
                all.push({ fromR: r, fromC: c, toR: m.r, toC: m.c, ...m });
              }
            }
          }
          const homeRow = color === 'w' ? 7 : 0;
          if (p.type === 'king' && !p.hasMoved && r === homeRow && c === 4 && !isKingInCheck(color, simBoard)) {
            const kr = simBoard[homeRow][7];
            if (kr && kr.type === 'rook' && kr.color === color && !kr.hasMoved && !simBoard[homeRow][5] && !simBoard[homeRow][6]) {
              simBoard[homeRow][5] = p; simBoard[homeRow][4] = null;
              const cf = isKingInCheck(color, simBoard);
              simBoard[homeRow][6] = p; simBoard[homeRow][5] = null;
              const cg = isKingInCheck(color, simBoard);
              simBoard[homeRow][4] = p; simBoard[homeRow][6] = null;
              if (!cf && !cg) all.push({ fromR: r, fromC: 4, toR: homeRow, toC: 6, castle: 'k' });
            }
            const qr = simBoard[homeRow][0];
            if (qr && qr.type === 'rook' && qr.color === color && !qr.hasMoved && !simBoard[homeRow][1] && !simBoard[homeRow][2] && !simBoard[homeRow][3]) {
              simBoard[homeRow][3] = p; simBoard[homeRow][4] = null;
              const cd = isKingInCheck(color, simBoard);
              simBoard[homeRow][2] = p; simBoard[homeRow][3] = null;
              const cc = isKingInCheck(color, simBoard);
              simBoard[homeRow][4] = p; simBoard[homeRow][2] = null;
              if (!cd && !cc) all.push({ fromR: r, fromC: 4, toR: homeRow, toC: 2, castle: 'q' });
            }
          }
        }
      }
      return all;
    }

    function simEvaluate(simBoard, perspectiveColor, usePST) {
      let score = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = simBoard[r][c];
          if (!p) continue;
          let val = SIM_PVAL[p.type] || 0;
          if (usePST) {
            const pr = p.color === 'w' ? r : 7 - r;
            if (p.type === 'pawn') val += PST_PAWN[pr][c];
            else if (p.type === 'knight') val += PST_KNIGHT[pr][c];
            else if (p.type === 'bishop') val += PST_BISHOP[pr][c];
            else if (p.type === 'king') val += PST_KING[pr][c];
            else if (p.type === 'rook') val += (pr === 1 ? 18 : 0) + (c >= 2 && c <= 5 ? 6 : 0);
            else if (p.type === 'queen') val += (3.5 - Math.abs(3.5 - r)) * 4 + (3.5 - Math.abs(3.5 - c)) * 4;
          }
          score += p.color === perspectiveColor ? val : -val;
        }
      }
      return score;
    }

    function simApplyMove(simBoard, m) {
      const piece = simBoard[m.fromR][m.fromC];
      const captured = m.enPassant ? simBoard[m.epPawnR][m.epPawnC] : simBoard[m.toR][m.toC];
      const prevPieceState = { ...piece };
      let rookSnap = null;
      if (m.castle) {
        const rf = m.toC > m.fromC ? 7 : 0;
        const rt = m.toC > m.fromC ? 5 : 3;
        const rk = simBoard[m.fromR][rf];
        if (rk) {
          rookSnap = { rf, rt, row: m.fromR, rook: rk, hadMoved: rk.hasMoved };
          simBoard[m.fromR][rf] = null;
          simBoard[m.fromR][rt] = rk;
          rk.hasMoved = true;
        }
      }
      if (m.enPassant) simBoard[m.epPawnR][m.epPawnC] = null;
      simBoard[m.fromR][m.fromC] = null;
      if (m.promotion) {
        simBoard[m.toR][m.toC] = { type: m.promotion, color: piece.color, hasMoved: true };
      } else {
        piece.hasMoved = true;
        simBoard[m.toR][m.toC] = piece;
      }
      const nextEp =
        piece.type === 'pawn' && Math.abs(m.toR - m.fromR) === 2
          ? { r: (m.fromR + m.toR) / 2, c: m.toC, pawnR: m.toR, pawnC: m.toC, pawnColor: piece.color }
          : null;
      return { piece, captured, prevPieceState, rookSnap, m, nextEp };
    }

    function simUndoMove(simBoard, undo) {
      const { piece, captured, prevPieceState, rookSnap, m } = undo;
      piece.hasMoved = prevPieceState.hasMoved;
      simBoard[m.fromR][m.fromC] = piece;
      simBoard[m.toR][m.toC] = m.enPassant ? null : captured;
      if (m.enPassant && captured) {
        simBoard[m.epPawnR][m.epPawnC] = captured;
      }
      if (rookSnap) {
        rookSnap.rook.hasMoved = rookSnap.hadMoved;
        simBoard[rookSnap.row][rookSnap.rf] = rookSnap.rook;
        simBoard[rookSnap.row][rookSnap.rt] = null;
      }
    }

    function chooseSmartAIMove(color) {
      const legalMoves = getAllLegalMoves(color);
      if (legalMoves.length === 0) return null;
      if (legalMoves.length === 1) return legalMoves[0];

      const simBoard = cloneSimBoard(boardState);
      const simEp = enPassantTarget ? { ...enPassantTarget } : null;
      const lvl = Math.max(1, Math.min(4, aiLevel || 2));
      const maxDepth = lvl; // Lv.1 => 1, Lv.2 => 2, Lv.3 => 3, Lv.4 => 4
      const usePST = lvl >= 2;
      const deadlineMs = performance.now() + (lvl <= 2 ? 95 : lvl === 3 ? 185 : 290);
      let timeExceeded = false;
      let nodeCounter = 0;

      function orderMoves(moves, b) {
        moves.sort((a, bMove) => {
          const capA = b[a.toR][a.toC];
          const capB = b[bMove.toR][bMove.toC];
          const atkA = b[a.fromR][a.fromC];
          const atkB = b[bMove.fromR][bMove.fromC];
          const sA = (capA ? 10 * SIM_PVAL[capA.type] - SIM_PVAL[atkA.type] : 0) + (a.promotion ? 850 : 0) + (a.castle ? 45 : 0);
          const sB = (capB ? 10 * SIM_PVAL[capB.type] - SIM_PVAL[atkB.type] : 0) + (bMove.promotion ? 850 : 0) + (bMove.castle ? 45 : 0);
          return sB - sA;
        });
      }

      function quiesceCaptures(b, turn, alpha, beta, qDepth) {
        const standPat = simEvaluate(b, color, true);
        const maximizing = turn === color;
        if (qDepth <= 0) return standPat;
        if (maximizing) {
          if (standPat >= beta) return beta;
          if (standPat > alpha) alpha = standPat;
          const caps = simGetLegalMoves(turn, b, null).filter((m) => m.capture || m.promotion);
          orderMoves(caps, b);
          for (const m of caps) {
            const undo = simApplyMove(b, m);
            const val = quiesceCaptures(b, turn === 'w' ? 'b' : 'w', alpha, beta, qDepth - 1);
            simUndoMove(b, undo);
            if (val >= beta) return beta;
            if (val > alpha) alpha = val;
          }
          return alpha;
        } else {
          if (standPat <= alpha) return alpha;
          if (standPat < beta) beta = standPat;
          const caps = simGetLegalMoves(turn, b, null).filter((m) => m.capture || m.promotion);
          orderMoves(caps, b);
          for (const m of caps) {
            const undo = simApplyMove(b, m);
            const val = quiesceCaptures(b, turn === 'w' ? 'b' : 'w', alpha, beta, qDepth - 1);
            simUndoMove(b, undo);
            if (val <= alpha) return alpha;
            if (val < beta) beta = val;
          }
          return beta;
        }
      }

      function alphaBeta(b, turn, ep, depth, alpha, beta) {
        if ((++nodeCounter & 255) === 0 && performance.now() > deadlineMs) {
          timeExceeded = true;
        }
        if (timeExceeded) return simEvaluate(b, color, usePST);

        const moves = simGetLegalMoves(turn, b, ep);
        const maximizing = turn === color;
        if (moves.length === 0) {
          if (isKingInCheck(turn, b)) {
            return maximizing ? (-90000 - depth * 120) : (90000 + depth * 120);
          }
          return 0;
        }
        if (depth <= 0) {
          if (lvl === 4) {
            return quiesceCaptures(b, turn, alpha, beta, 2);
          }
          return simEvaluate(b, color, usePST);
        }

        orderMoves(moves, b);
        const nextTurn = turn === 'w' ? 'b' : 'w';
        if (maximizing) {
          let best = -Infinity;
          for (const m of moves) {
            const undo = simApplyMove(b, m);
            const val = alphaBeta(b, nextTurn, undo.nextEp, depth - 1, alpha, beta);
            simUndoMove(b, undo);
            if (val > best) best = val;
            if (best > alpha) alpha = best;
            if (alpha >= beta || timeExceeded) break;
          }
          return best;
        } else {
          let best = Infinity;
          for (const m of moves) {
            const undo = simApplyMove(b, m);
            const val = alphaBeta(b, nextTurn, undo.nextEp, depth - 1, alpha, beta);
            simUndoMove(b, undo);
            if (val < best) best = val;
            if (best < beta) beta = best;
            if (alpha >= beta || timeExceeded) break;
          }
          return best;
        }
      }

      const rootMoves = simGetLegalMoves(color, simBoard, simEp);
      orderMoves(rootMoves, simBoard);
      const nextTurn = color === 'w' ? 'b' : 'w';
      const scored = [];
      let alpha = -Infinity;
      const beta = Infinity;

      for (const m of rootMoves) {
        const undo = simApplyMove(simBoard, m);
        const val = alphaBeta(simBoard, nextTurn, undo.nextEp, maxDepth - 1, alpha, beta);
        simUndoMove(simBoard, undo);
        const jitter = lvl === 1 ? (Math.random() - 0.5) * 45 : lvl === 2 ? (Math.random() - 0.5) * 10 : 0;
        scored.push({ move: m, score: val + jitter });
        if (val > alpha) alpha = val;
        if (timeExceeded && scored.length >= 1) break;
      }

      scored.sort((a, b) => b.score - a.score);
      if (lvl === 1 && scored.length > 1) {
        const topPool = scored.slice(0, Math.min(3, scored.length)).filter((x) => x.score >= scored[0].score - 110);
        const pick = topPool[Math.floor(Math.random() * topPool.length)] || scored[0];
        return pick.move;
      }
      return scored[0]?.move || legalMoves[0];
    }

    function triggerAIMoveNow() {
      if (isAnimatingMove || gameOver || puzzleModeActive) return false;
      const chosen = chooseSmartAIMove(currentTurn);
      if (!chosen) return false;
      return executeChessMove(chosen.fromR, chosen.fromC, chosen.toR, chosen.toC, {
        promotion: chosen.promotion || 'queen'
      });
    }

    function maybeScheduleAIMove() {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      if (gameOver || isAnimatingMove || preMoveHighlightTask) return;
      if (scriptedGameActive || puzzleModeActive) return;
      if (gameMode !== 'single' || !aiAutoPlay) return;

      const aiColor = playerColor === 'w' ? 'b' : 'w';
      if (currentTurn === aiColor) {
        aiTimer = setTimeout(() => {
          aiTimer = null;
          if (
            !scriptedGameActive &&
            !puzzleModeActive &&
            gameMode === 'single' &&
            currentTurn === aiColor &&
            !isAnimatingMove &&
            !gameOver
          ) {
            triggerAIMoveNow();
          }
        }, 540);
      }
    }

    function undoLastMove() {
      if (gameMode === 'multi' || isAnimatingMove) return false;
      if (moveHistory.length === 0) return false;
      if (typeof closePromotionModal === 'function') closePromotionModal();

      if (puzzleModeActive) {
        let pliesToUndo = 1;
        if (!puzzleWrongMove && moveHistory.length >= 2 && moveHistory[moveHistory.length - 1].move.color !== playerColor) {
          pliesToUndo = 2;
        }
        const targetIdx = Math.max(0, moveHistory.length - pliesToUndo);
        const targetSnap = moveHistory[targetIdx]?.snapshot;
        if (!targetSnap) return false;
        moveHistory.length = targetIdx;
        restoreBoardSnapshot(targetSnap);
        puzzleWrongMove = false;
        puzzleFeedbackMsg = `${playerColor === 'w' ? 'White' : 'Black'} to move — find the best move!`;
        puzzleFeedbackType = '';
        updatePuzzleBarUI();
        soundEngine.playSelect();
        return true;
      }

      // In Solo vs AI, undo player's + AI's reply together so it's immediately player's turn again
      let pliesToUndo = 1;
      if (
        moveHistory.length >= 2 &&
        moveHistory[moveHistory.length - 1]?.move?.color !== playerColor
      ) {
        pliesToUndo = 2;
      }
      const targetIdx = Math.max(0, moveHistory.length - pliesToUndo);
      const targetSnap = moveHistory[targetIdx]?.snapshot;
      if (!targetSnap) return false;
      moveHistory.length = targetIdx;
      restoreBoardSnapshot(targetSnap);
      soundEngine.playSelect();
      return true;
    }

    // =========================================================================
    // Feature 3 (3a, 3b, 3c): Chess Notation Parser & Step-Through Choreography
    // =========================================================================
    function createInitialVirtualBoard() {
      const b = Array.from({ length: 8 }, () => Array(8).fill(null));
      const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
      for (let c = 0; c < 8; c++) {
        b[7][c] = { type: backRow[c], color: 'w', hasMoved: false };
        b[6][c] = { type: 'pawn', color: 'w', hasMoved: false };
        b[1][c] = { type: 'pawn', color: 'b', hasMoved: false };
        b[0][c] = { type: backRow[c], color: 'b', hasMoved: false };
      }
      return b;
    }

    function getVirtualLegalMovesForSquare(r, c, vBoard) {
      const piece = vBoard[r][c];
      if (!piece) return [];
      const pseudo = getPseudoMovesForPiece(r, c, vBoard);
      const legal = [];
      for (const m of pseudo) {
        const savedTarget = vBoard[m.r][m.c];
        vBoard[m.r][m.c] = piece;
        vBoard[r][c] = null;
        const inCheck = isKingInCheck(piece.color, vBoard);
        vBoard[r][c] = piece;
        vBoard[m.r][m.c] = savedTarget;
        if (!inCheck) legal.push(m);
      }
      return legal;
    }

    function parseNotationToMoves(notationText) {
      const cleaned = String(notationText || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/;[^\n]*/g, ' ')
        .replace(/\([^)]*\)/g, ' ');

      const rawTokens = cleaned
        .split(/\s+/)
        .map((t) => t.replace(/^\d+\.+/g, '').trim())
        .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*|\d+\.?)$/.test(t));

      const vBoard = createInitialVirtualBoard();
      let turn = 'w';
      const parsedMoves = [];
      const promoMap = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
      const sanPieceMap = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king', P: 'pawn' };

      for (const rawTok of rawTokens) {
        let tok = rawTok.replace(/[+#!?]+$/g, '');
        if (!tok) continue;

        let matched = null;

        // 1. Castling (O-O / 0-0 / O-O-O / 0-0-0)
        if (/^(O-O-O|0-0-0|O-O|0-0)$/i.test(tok)) {
          const isQueenside = tok.length >= 5;
          const kr = turn === 'w' ? 7 : 0;
          const fromC = 4;
          const toC = isQueenside ? 2 : 6;
          if (vBoard[kr][fromC] && vBoard[kr][fromC].type === 'king') {
            matched = {
              fromR: kr,
              fromC,
              toR: kr,
              toC,
              pieceType: 'king',
              capture: false,
              promotion: null,
              castling: isQueenside ? 'q' : 'k'
            };
          }
        }

        // 2. Coordinate / UCI notation (e.g. e2e4, e2-e4, e4xd5, g1f3, e7e8q)
        if (!matched) {
          const uciMatch = tok.match(/^([a-h])([1-8])[-x]?([a-h])([1-8])(?:=?([qrbnQRBN]))?$/);
          if (uciMatch) {
            const fromC = uciMatch[1].charCodeAt(0) - 97;
            const fromR = 8 - parseInt(uciMatch[2], 10);
            const toC = uciMatch[3].charCodeAt(0) - 97;
            const toR = 8 - parseInt(uciMatch[4], 10);
            const promoChar = uciMatch[5] ? uciMatch[5].toLowerCase() : null;
            const p = vBoard[fromR]?.[fromC];
            if (p && p.color === turn) {
              matched = {
                fromR,
                fromC,
                toR,
                toC,
                pieceType: p.type,
                capture: Boolean(vBoard[toR]?.[toC]),
                promotion: promoChar ? promoMap[promoChar] : null
              };
            }
          }
        }

        // 3. Standard Algebraic Notation (SAN: e4, exd5, Nf3, Nc6, Bc4, Qxd5, Nbd7, R1e2, e8=Q)
        if (!matched) {
          let promotion = null;
          const promoEq = tok.match(/=([QRBNqrbn])$/);
          if (promoEq) {
            promotion = promoMap[promoEq[1].toLowerCase()] || 'queen';
            tok = tok.slice(0, -2);
          }

          let pieceType = 'pawn';
          let rest = tok;
          if (/^[NBRQK]/.test(rest)) {
            pieceType = sanPieceMap[rest[0]];
            rest = rest.slice(1);
          } else if (/^P/.test(rest)) {
            pieceType = 'pawn';
            rest = rest.slice(1);
          }

          const destMatch = rest.match(/([a-h])([1-8])$/);
          if (destMatch) {
            const toC = destMatch[1].charCodeAt(0) - 97;
            const toR = 8 - parseInt(destMatch[2], 10);
            const prefix = rest.slice(0, rest.length - 2).replace(/x/g, '');

            let disambigC = null;
            let disambigR = null;
            for (const ch of prefix) {
              if (ch >= 'a' && ch <= 'h') disambigC = ch.charCodeAt(0) - 97;
              else if (ch >= '1' && ch <= '8') disambigR = 8 - parseInt(ch, 10);
            }

            const candidates = [];
            for (let r = 0; r < 8; r++) {
              for (let c = 0; c < 8; c++) {
                const p = vBoard[r][c];
                if (!p || p.color !== turn || p.type !== pieceType) continue;
                if (disambigC !== null && c !== disambigC) continue;
                if (disambigR !== null && r !== disambigR) continue;
                const legals = getVirtualLegalMovesForSquare(r, c, vBoard);
                const hit = legals.find((m) => m.r === toR && m.c === toC);
                if (hit) {
                  candidates.push({
                    fromR: r,
                    fromC: c,
                    toR,
                    toC,
                    pieceType,
                    capture: Boolean(hit.capture || vBoard[toR][toC]),
                    promotion
                  });
                }
              }
            }
            if (candidates.length > 0) {
              matched = candidates[0];
            }
          }
        }

        if (!matched) {
          console.warn('Could not parse notation token:', rawTok);
          break;
        }

        const movingPiece = vBoard[matched.fromR][matched.fromC];
        vBoard[matched.fromR][matched.fromC] = null;
        if (matched.castling) {
          const kr = matched.fromR;
          if (matched.castling === 'k') {
            vBoard[kr][5] = vBoard[kr][7];
            vBoard[kr][7] = null;
          } else {
            vBoard[kr][3] = vBoard[kr][0];
            vBoard[kr][0] = null;
          }
        }
        const finalType =
          matched.promotion ||
          (movingPiece.type === 'pawn' && (matched.toR === 0 || matched.toR === 7)
            ? 'queen'
            : movingPiece.type);
        vBoard[matched.toR][matched.toC] = {
          type: finalType,
          color: turn,
          hasMoved: true
        };

        parsedMoves.push({
          index: parsedMoves.length,
          ply: parsedMoves.length + 1,
          moveNumber: Math.floor(parsedMoves.length / 2) + 1,
          color: turn,
          san: rawTok,
          fromR: matched.fromR,
          fromC: matched.fromC,
          toR: matched.toR,
          toC: matched.toC,
          pieceType: matched.pieceType,
          capture: matched.capture,
          promotion: matched.promotion || 'queen'
        });

        turn = turn === 'w' ? 'b' : 'w';
      }

      return parsedMoves;
    }

    function updateScriptBarUI() {
      const label = document.getElementById('script-step-label');
      const statusMsg = document.getElementById('script-status-msg');
      const prevBtn = document.getElementById('btn-script-prev');
      const nextBtn = document.getElementById('btn-script-next');

      const total = scriptMoves.length;
      if (label) {
        if (total === 0) {
          label.textContent = `Move ${moveHistory.length}`;
        } else if (scriptDeviated) {
          label.textContent = `Move ${moveHistory.length} • Custom Takeover`;
        } else if (scriptCursor < total) {
          const nextSan = scriptMoves[scriptCursor].san;
          label.textContent = `Step ${scriptCursor}/${total} • Next: ${nextSan}`;
        } else {
          label.textContent = `Step ${total}/${total} (Done)`;
        }
      }
      if (prevBtn) {
        prevBtn.disabled = moveHistory.length === 0 && !preMoveHighlightTask && !isAnimatingMove;
      }
      if (nextBtn) {
        nextBtn.disabled = gameOver || (!scriptDeviated && total > 0 && scriptCursor >= total && !preMoveHighlightTask);
      }
      if (statusMsg && total > 0) {
        if (scriptDeviated) {
          statusMsg.textContent = `Custom takeover active at Move ${moveHistory.length} (Use [ to step back or ] for AI move).`;
        } else {
          statusMsg.textContent = `Loaded ${total} half-moves. Step ${scriptCursor}/${total} ready (Use [ and ] to step, Arrow keys to rotate cam).`;
        }
      }
    }

    const DEFAULT_DIRECTOR_NOTATION =
      '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qd8 4. d4 c6 5. Bc4 h6 6. Nf3 Bg4 7. Bxf7+ Kxf7 8. Ne5+ Ke8 9. Qxg4 Nf6 10. Qg6#';

    function loadNotationScript(notationStr, options = {}) {
      const parsed = parseNotationToMoves(notationStr);
      scriptMoves = parsed;
      scriptCursor = 0;
      scriptDeviated = false;
      scriptedGameActive = parsed.length > 0;
      const inputEl = document.getElementById('input-notation');
      if (inputEl && notationStr) {
        inputEl.value = notationStr;
      }
      resetChessBoard(Boolean(options.orientCamera), true);
      updateScriptBarUI();
      return {
        ok: parsed.length > 0,
        count: parsed.length,
        moves: parsed
      };
    }

    function completeCurrentMoveImmediately() {
      if (preMoveHighlightTask) {
        const mv = preMoveHighlightTask.move;
        const fromScriptFlag = Boolean(preMoveHighlightTask.fromScript);
        preMoveHighlightTask = null;
        executeChessMove(mv.fromR, mv.fromC, mv.toR, mv.toC, { fromScript: fromScriptFlag });
      }
      let safety = 0;
      while (activeMoveTweens.length > 0 && safety < 200) {
        safety++;
        for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
          const done = activeMoveTweens[i](0.05);
          if (done) activeMoveTweens.splice(i, 1);
        }
      }
    }

    function isScriptMoveLegalOnCurrentBoard(mv) {
      if (!mv) return false;
      const piece = boardState[mv.fromR]?.[mv.fromC];
      if (!piece || piece.color !== currentTurn) return false;
      const destPiece = boardState[mv.toR]?.[mv.toC];
      if (destPiece && destPiece.color === piece.color) return false;
      const legals = getLegalMovesForPiece(mv.fromR, mv.fromC);
      return legals.some((m) => m.r === mv.toR && m.c === mv.toC);
    }

    function stepScriptForward() {
      if (gameOver) return false;

      // If a move animation or pre-move highlight is currently running, finish it cleanly before advancing
      if (isAnimatingMove || preMoveHighlightTask) {
        completeCurrentMoveImmediately();
        if (gameOver) return false;
        if (!scriptDeviated && scriptMoves.length > 0 && scriptCursor >= scriptMoves.length) return false;
      }

      // If no notation script has been loaded yet and no moves have been played, parse the default script in #input-notation
      if (scriptMoves.length === 0 && moveHistory.length === 0) {
        const defaultPgn =
          document.getElementById('input-notation')?.value || DEFAULT_DIRECTOR_NOTATION;
        loadNotationScript(defaultPgn, { orientCamera: false });
      }

      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }

      // Determine whether the next scripted move is still valid on the current board
      let nextMove = null;
      let isFromScript = false;
      if (!scriptDeviated && scriptCursor < scriptMoves.length) {
        const candidate = scriptMoves[scriptCursor];
        if (isScriptMoveLegalOnCurrentBoard(candidate)) {
          nextMove = candidate;
          isFromScript = true;
          scriptedGameActive = true;
        } else {
          scriptDeviated = true;
          scriptedGameActive = false;
        }
      }

      // If the user took over and deviated from the script, Next ] cleanly executes a smart legal move for currentTurn
      if (!nextMove) {
        if (!scriptDeviated && scriptMoves.length > 0 && scriptCursor >= scriptMoves.length) {
          return false;
        }
        const aiFallback = chooseSmartAIMove(currentTurn);
        if (!aiFallback) return false;
        nextMove = {
          fromR: aiFallback.fromR,
          fromC: aiFallback.fromC,
          toR: aiFallback.toR,
          toC: aiFallback.toC,
          color: currentTurn
        };
        isFromScript = false;
      }

      const chkHighlight = document.getElementById('chk-premove-highlight');
      const chkBoth = document.getElementById('chk-premove-both');
      const showPreHighlight = chkHighlight ? chkHighlight.checked : true;
      const highlightBothSides = chkBoth ? chkBoth.checked : false;

      // Feature 3c: When triggering moves for the player's side (or both sides if toggled),
      // first show selecting the piece and its legal destination squares before executing the move!
      if (showPreHighlight && (nextMove.color === playerColor || highlightBothSides)) {
        selectedSquare = { r: nextMove.fromR, c: nextMove.fromC };
        validMoves = getLegalMovesForPiece(nextMove.fromR, nextMove.fromC);
        showSquareHighlights(nextMove.fromR, nextMove.fromC, validMoves);
        preMoveHighlightTask = {
          move: nextMove,
          fromScript: isFromScript,
          elapsedSim: 0,
          startWallMs: performance.now(),
          duration: 0.62
        };
        updateScriptBarUI();
        return true;
      }

      return executeChessMove(nextMove.fromR, nextMove.fromC, nextMove.toR, nextMove.toC, {
        fromScript: isFromScript
      });
    }

    function stepScriptBackward() {
      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        updateScriptBarUI();
        return true;
      }

      if (moveHistory.length === 0) {
        return false;
      }

      const lastEntry = moveHistory.pop();
      restoreBoardSnapshot(lastEntry.snapshot);
      return true;
    }

    // =========================================================================
    // Feature 1: Toggle All On-Screen UI Off/On for Clean Cinematic Recording
    // =========================================================================
    function toggleUI(forceHidden) {
      const shouldHide =
        typeof forceHidden === 'boolean'
          ? forceHidden
          : !document.body.classList.contains('cinematic-ui-hidden');
      document.body.classList.toggle('cinematic-ui-hidden', shouldHide);
      const btnHide = document.getElementById('btn-hide-ui');
      if (btnHide) {
        btnHide.textContent = shouldHide ? 'Show UI [H]' : 'Hide UI [H]';
      }
      return shouldHide;
    }

    // =========================================================================
    // Feature 4: Video-Game Style WASD + R/F Translation & Arrow-Key Rotation
    // with Configurable Speed (Default 10%) & Smooth Ease-In / Ease-Out
    // =========================================================================
    const heldCameraKeys = new Set();
    const CAM_MOVE_KEY_CODES = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyR',
      'KeyF',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight'
    ]);
    let cameraKeySpeedPct = 35;
    let cameraRotSpeedPct = 35;
    const keyMoveVelocity = new THREE.Vector3(0, 0, 0);
    const keyRotVelocity = { yaw: 0, pitch: 0 };

    function setCameraKeySpeedPercent(pct) {
      const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
      cameraKeySpeedPct = clamped;
      const sliderEl = document.getElementById('input-cam-speed');
      const valEl = document.getElementById('cam-speed-val');
      if (sliderEl && Number(sliderEl.value) !== clamped) {
        sliderEl.value = String(clamped);
      }
      if (valEl) {
        valEl.textContent = `${clamped}%`;
      }
      return cameraKeySpeedPct;
    }

    function setCameraRotSpeedPercent(pct) {
      const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
      cameraRotSpeedPct = clamped;
      const sliderEl = document.getElementById('input-rot-speed');
      const valEl = document.getElementById('rot-speed-val');
      if (sliderEl && Number(sliderEl.value) !== clamped) {
        sliderEl.value = String(clamped);
      }
      if (valEl) {
        valEl.textContent = `${clamped}%`;
      }
      return cameraRotSpeedPct;
    }

    const camSpeedSliderEl = document.getElementById('input-cam-speed');
    if (camSpeedSliderEl) {
      camSpeedSliderEl.addEventListener('input', (e) => {
        setCameraKeySpeedPercent(e.target.value);
      });
      camSpeedSliderEl.addEventListener('change', (e) => {
        setCameraKeySpeedPercent(e.target.value);
      });
    }

    const rotSpeedSliderEl = document.getElementById('input-rot-speed');
    if (rotSpeedSliderEl) {
      rotSpeedSliderEl.addEventListener('input', (e) => {
        setCameraRotSpeedPercent(e.target.value);
      });
      rotSpeedSliderEl.addEventListener('change', (e) => {
        setCameraRotSpeedPercent(e.target.value);
      });
    }

    function isTypingInInput(el) {
      if (!el) return false;
      const tag = (el.tagName || '').toUpperCase();
      if (tag === 'TEXTAREA' || el.isContentEditable) return true;
      if (tag === 'INPUT') {
        const type = (el.type || '').toLowerCase();
        return type !== 'range' && type !== 'checkbox' && type !== 'button';
      }
      return false;
    }

    window.addEventListener('keydown', (e) => {
      if (isTypingInInput(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (CAM_MOVE_KEY_CODES.has(e.code)) {
        e.preventDefault();
        heldCameraKeys.add(e.code);
        return;
      }

      if (e.code === 'KeyH' || e.code === 'KeyU') {
        e.preventDefault();
        toggleUI();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        soundEngine.unlock();
        soundEngine.toggleMute();
        if (typeof updateSoundButtonUI === 'function') updateSoundButtonUI();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (CAM_MOVE_KEY_CODES.has(e.code)) {
        heldCameraKeys.delete(e.code);
      }
    });

    window.addEventListener('blur', () => {
      heldCameraKeys.clear();
    });

    // =========================================================================
    // Feature 7: Checkmate Rigged King Fall-Over Animation & Cathedral Overlay
    // =========================================================================
    function spawnKingFallImpact(worldPos, color) {
      const mat = color === 'w' ? whitePieceMat : blackPieceMat;
      for (let i = 0; i < 18; i++) {
        const sz = 0.015 + Math.random() * 0.028;
        const geo = new THREE.DodecahedronGeometry(sz, 0);
        const frag = new THREE.Mesh(geo, mat);
        frag.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.14,
          BOARD_SURFACE_Y + 0.04 + Math.random() * 0.10,
          worldPos.z + (Math.random() - 0.5) * 0.14
        );
        frag.castShadow = true;
        scene.add(frag);
        shatterDebris.push({
          mesh: frag,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 1.45,
            0.65 + Math.random() * 1.25,
            (Math.random() - 0.5) * 1.45
          ),
          rotVel: new THREE.Vector3(
            Math.random() * 8,
            Math.random() * 8,
            Math.random() * 8
          ),
          life: 1.65
        });
      }
      impactFlashLight.position.set(worldPos.x, BOARD_SURFACE_Y + 0.35, worldPos.z);
      impactFlashLight.intensity = 6.2;
    }

    function showCheckmateBanner(winnerColor, defeatedColor, reason = 'checkmate', customSubtitle = null) {
      const overlay = document.getElementById('checkmate-overlay');
      const crownEl = document.getElementById('checkmate-crown');
      const titleEl = document.getElementById('checkmate-title');
      const subEl = document.getElementById('checkmate-subtitle');
      const replayBtn = document.getElementById('btn-checkmate-replay');

      const winnerName = winnerColor === 'w' ? 'White' : 'Black';
      const defeatedName = defeatedColor === 'w' ? 'White' : 'Black';

      if (reason === 'draw') {
        if (crownEl) crownEl.textContent = '⚖';
        if (titleEl) titleEl.textContent = 'Draw';
        if (subEl) subEl.textContent = customSubtitle || 'Honor Satisfied • The Sanctum Declares a Draw';
        if (replayBtn) replayBtn.style.display = 'none';
      } else if (reason === 'resign') {
        if (crownEl) crownEl.textContent = winnerColor === 'w' ? '♔' : '♚';
        if (titleEl) titleEl.textContent = 'Victory';
        if (subEl) subEl.textContent = customSubtitle || `${winnerName} Triumphs • ${defeatedName} Resigned`;
        if (replayBtn) replayBtn.style.display = 'inline-block';
      } else {
        if (crownEl) crownEl.textContent = winnerColor === 'w' ? '♔' : '♚';
        if (titleEl) titleEl.textContent = 'Checkmate';
        if (subEl) {
          subEl.textContent = customSubtitle || `${winnerName} Triumphs • The ${defeatedName} King Has Fallen`;
        }
        if (replayBtn) replayBtn.style.display = 'inline-block';
      }
      if (!checkmateState.bannerVisible) {
        soundEngine.playGameOver(reason);
      }
      if (overlay) {
        overlay.classList.add('visible');
      }
      checkmateState.bannerVisible = true;
    }

    function triggerCheckmateSequence(defeatedColor = currentTurn, winnerColor = null, reason = 'checkmate') {
      const actualWinner = winnerColor || (defeatedColor === 'w' ? 'b' : 'w');

      let kingPiece = null;
      let kingR = -1;
      let kingC = -1;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (p && p.type === 'king' && p.color === defeatedColor) {
            kingPiece = p;
            kingR = r;
            kingC = c;
            break;
          }
        }
      }

      checkmateState.active = true;
      checkmateState.defeatedColor = defeatedColor;
      checkmateState.winnerColor = actualWinner;
      checkmateState.kingFallAngleDeg = 0;
      checkmateState.phase = 'stagger';

      if (!kingPiece || !kingPiece.mesh) {
        showCheckmateBanner(actualWinner, defeatedColor, reason);
        return false;
      }

      let attackerPos = null;
      if (moveHistory.length > 0) {
        const lastMv = moveHistory[moveHistory.length - 1].move;
        if (lastMv) {
          attackerPos = boardToWorld(lastMv.toR, lastMv.toC);
        }
      }
      if (!attackerPos) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = boardState[r][c];
            if (p && p.color === actualWinner) {
              const moves = getPseudoMovesForPiece(r, c, boardState);
              if (moves.some((m) => m.r === kingR && m.c === kingC)) {
                attackerPos = boardToWorld(r, c);
                break;
              }
            }
          }
        }
      }

      const homePos = boardToWorld(kingR, kingC);
      const forwardDirZ = defeatedColor === 'b' ? 1 : -1;

      let bestDirX = 0.24;
      let bestDirZ = forwardDirZ * 0.97;
      let bestScore = -Infinity;

      const awayFromAttacker = attackerPos
        ? new THREE.Vector2(homePos.x - attackerPos.x, homePos.z - attackerPos.z).normalize()
        : new THREE.Vector2(0.25, forwardDirZ).normalize();

      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        const tipWorldX = homePos.x + dx * 0.44;
        const tipWorldZ = homePos.z + dz * 0.44;
        const tipC = Math.round(tipWorldX / BOARD_SQ_SIZE + 3.5);
        const tipR = Math.round(tipWorldZ / BOARD_SQ_SIZE + 3.5);

        let score = 0;
        if (tipR >= 0 && tipR < 8 && tipC >= 0 && tipC < 8) {
          score += 40;
          const occ = boardState[tipR]?.[tipC];
          if (!occ) {
            score += 65;
          } else if (occ !== kingPiece) {
            score -= 50;
          }
        } else {
          score -= 35;
        }

        score += (dx * awayFromAttacker.x + dz * awayFromAttacker.y) * 18;
        score += dz * forwardDirZ * 14;

        if (score > bestScore) {
          bestScore = score;
          bestDirX = dx;
          bestDirZ = dz;
        }
      }

      const fallLen = Math.hypot(bestDirX, bestDirZ) || 1;
      const fallDirX = bestDirX / fallLen;
      const fallDirZ = bestDirZ / fallLen;

      clearSquareHighlights();
      const outerRingGeo = new THREE.RingGeometry(0.135, 0.175, 36);
      outerRingGeo.rotateX(-Math.PI / 2);
      const outerRingMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
      const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
      outerRing.position.set(homePos.x, BOARD_SURFACE_Y + 0.012, homePos.z);
      squareHighlightsGroup.add(outerRing);

      const innerRingGeo = new THREE.RingGeometry(0.10, 0.125, 36);
      innerRingGeo.rotateX(-Math.PI / 2);
      const innerRingMat = new THREE.MeshBasicMaterial({ color: 0xf5d76e, side: THREE.DoubleSide });
      const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRing.position.set(homePos.x, BOARD_SURFACE_Y + 0.014, homePos.z);
      squareHighlightsGroup.add(innerRing);

      if (kingPiece.currentAction) {
        kingPiece.currentAction.paused = true;
      }
      if (kingPiece.contactShadowMesh) {
        kingPiece.contactShadowMesh.visible = false;
      }

      const baseYaw = attackerPos
        ? Math.atan2(attackerPos.x - homePos.x, attackerPos.z - homePos.z)
        : (defeatedColor === 'w' ? Math.PI : 0);
      const qBaseFacing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), baseYaw);
      const tiltAxis = new THREE.Vector3(fallDirZ, 0, -fallDirX).normalize();
      const qTilt = new THREE.Quaternion();

      if (heldCameraKeys.size === 0) {
        const camSideX = homePos.x >= 0 ? -1.35 : 1.35;
        const camSideZ = homePos.z + forwardDirZ * 1.45;
        smoothCameraTo(
          new THREE.Vector3(homePos.x + camSideX, BOARD_SURFACE_Y + 1.15, camSideZ),
          new THREE.Vector3(
            homePos.x + fallDirX * 0.22,
            BOARD_SURFACE_Y + 0.18,
            homePos.z + fallDirZ * 0.22
          ),
          0.95
        );
      }

      const RIM_RADIUS = 0.135;
      const MAX_FALL_RAD = 1.50;
      const tStagger = 0.36;
      const tImpact = 1.12;
      const tTotal = 1.82;

      let elapsed = 0;
      let impactTriggered = false;
      let bannerShown = false;

      function applyKingTopplePose(thetaRad, shudderRoll = 0) {
        const clampedTheta = Math.max(-0.15, Math.min(1.55, thetaRad));
        checkmateState.kingFallAngleDeg = Number(((clampedTheta * 180) / Math.PI).toFixed(1));

        const px = homePos.x + fallDirX * RIM_RADIUS * (1 - Math.cos(clampedTheta));
        const py = BOARD_SURFACE_Y + RIM_RADIUS * Math.sin(Math.max(0, clampedTheta));
        const pz = homePos.z + fallDirZ * RIM_RADIUS * (1 - Math.cos(clampedTheta));
        kingPiece.mesh.position.set(px, py, pz);

        qTilt.setFromAxisAngle(tiltAxis, clampedTheta);
        if (Math.abs(shudderRoll) > 1e-4) {
          const qShudder = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(fallDirX, 0, fallDirZ),
            shudderRoll
          );
          qTilt.multiply(qShudder);
        }
        kingPiece.mesh.quaternion.copy(qTilt).multiply(qBaseFacing);
      }

      function stepKingFall(dt) {
        if (!checkmateState.active || !kingPiece.mesh) return true;
        elapsed += dt;

        if (!bannerShown && elapsed >= 0.48) {
          bannerShown = true;
          showCheckmateBanner(actualWinner, defeatedColor, reason);
        }

        if (elapsed <= tStagger) {
          checkmateState.phase = 'stagger';
          const u = elapsed / tStagger;
          const shudder = Math.sin(u * Math.PI * 6) * 0.065 * (1 - u * 0.3);
          const initialLean = u * u * 0.12;
          applyKingTopplePose(initialLean, shudder);
        } else if (elapsed <= tImpact) {
          checkmateState.phase = 'topple';
          const u = Math.min(1, (elapsed - tStagger) / (tImpact - tStagger));
          const gravCurve = Math.pow(u, 2.25);
          const theta = 0.12 + (MAX_FALL_RAD - 0.12) * gravCurve;
          applyKingTopplePose(theta, 0);
        } else {
          checkmateState.phase = 'impact';
          if (!impactTriggered) {
            impactTriggered = true;
            const crownImpactPos = new THREE.Vector3(
              homePos.x + fallDirX * 0.45,
              BOARD_SURFACE_Y,
              homePos.z + fallDirZ * 0.45
            );
            spawnKingFallImpact(crownImpactPos, defeatedColor);
          }

          const uBounce = Math.min(1, (elapsed - tImpact) / (tTotal - tImpact));
          const bounceAmp = 0.13 * Math.pow(1 - uBounce, 1.85);
          const theta = MAX_FALL_RAD - Math.abs(Math.sin(uBounce * Math.PI * 2.0)) * bounceAmp;
          applyKingTopplePose(theta, 0);

          if (elapsed <= tImpact + 0.28) {
            const sProg = (elapsed - tImpact) / 0.28;
            const decay = (1 - sProg) * (1 - sProg);
            camera.position.y += Math.cos(sProg * Math.PI * 8) * 0.022 * decay;
          }
        }

        if (elapsed >= tTotal) {
          applyKingTopplePose(MAX_FALL_RAD, 0);
          checkmateState.phase = 'fallen';
          if (!bannerShown) {
            showCheckmateBanner(actualWinner, defeatedColor, reason);
          }
          return true;
        }
        return false;
      }

      activeMoveTweens.push(stepKingFall);
      return true;
    }

    function isInsufficientMaterial(board = boardState) {
      const whiteMinors = [];
      const blackMinors = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (!p || p.type === 'king') continue;
          if (p.type === 'pawn' || p.type === 'rook' || p.type === 'queen') return false;
          const entry = { type: p.type, sqColor: (r + c) % 2 };
          if (p.color === 'w') whiteMinors.push(entry);
          else blackMinors.push(entry);
        }
      }
      const total = whiteMinors.length + blackMinors.length;
      if (total === 0) return true; // K vs K
      if (total === 1) return true; // K+B vs K or K+N vs K
      if (
        whiteMinors.length === 1 &&
        blackMinors.length === 1 &&
        whiteMinors[0].type === 'bishop' &&
        blackMinors[0].type === 'bishop' &&
        whiteMinors[0].sqColor === blackMinors[0].sqColor
      ) {
        return true; // K+B vs K+B on same square color
      }
      return false;
    }

    // =========================================================================
    // UI & Turn Status Updates
    // =========================================================================
    const CAPTURED_GLYPH_WHITE = { queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟' };
    const CAPTURED_GLYPH_BLACK = { queen: '♕', rook: '♖', bishop: '♗', knight: '♘', pawn: '♙' };
    const CAPTURED_SORT_ORDER = { queen: 0, rook: 1, bishop: 2, knight: 3, pawn: 4 };

    function formatCapturedTrayText() {
      const parts = [];
      if (capturedListByWhite.length > 0) {
        const glyphs = [...capturedListByWhite]
          .sort((a, b) => (CAPTURED_SORT_ORDER[a] ?? 9) - (CAPTURED_SORT_ORDER[b] ?? 9))
          .map((t) => CAPTURED_GLYPH_WHITE[t] || t)
          .join('');
        parts.push(`White: ${glyphs}`);
      } else if (capturedByWhite > 0) {
        parts.push(`White: ${capturedByWhite}`);
      }
      if (capturedListByBlack.length > 0) {
        const glyphs = [...capturedListByBlack]
          .sort((a, b) => (CAPTURED_SORT_ORDER[a] ?? 9) - (CAPTURED_SORT_ORDER[b] ?? 9))
          .map((t) => CAPTURED_GLYPH_BLACK[t] || t)
          .join('');
        parts.push(`Black: ${glyphs}`);
      } else if (capturedByBlack > 0) {
        parts.push(`Black: ${capturedByBlack}`);
      }
      return parts.length > 0 ? `Captured — ${parts.join('  •  ')}` : '';
    }

    function updateTurnUI() {
      const turnDot = document.getElementById('turn-dot');
      const turnText = document.getElementById('turn-text');
      const modeBadge = document.getElementById('mode-badge');
      const btnAiMove = document.getElementById('btn-ai-move');
      const btnSideToggle = document.getElementById('btn-side-toggle');
      const btnResign = document.getElementById('btn-resign');
      const btnLobby = document.getElementById('btn-lobby');
      const roomPill = document.getElementById('room-pill');
      const roomCodeHud = document.getElementById('hud-room-code');
      const capturedTray = document.getElementById('captured-tray');

      turnDot.className = 'turn-dot' + (currentTurn === 'b' ? ' black' : '');

      const legalMoves = getAllLegalMoves(currentTurn);
      const inCheck = isKingInCheck(currentTurn, boardState);
      const insufficient = isInsufficientMaterial(boardState);

      if (onlineEndReason === 'resign' && onlineWinnerColor) {
        gameOver = true;
        closePromotionModal();
        const winner = onlineWinnerColor === 'w' ? 'White' : 'Black';
        const loser = onlineWinnerColor === 'w' ? 'b' : 'w';
        turnText.textContent = `${winner} Wins (Resignation)`;
        if (!checkmateState.active) {
          triggerCheckmateSequence(loser, onlineWinnerColor, 'resign');
        }
      } else if (onlineEndReason === 'draw') {
        gameOver = true;
        closePromotionModal();
        turnText.textContent = onlineDrawDetail || 'Draw';
        if (!checkmateState.bannerVisible) {
          showCheckmateBanner(currentTurn, currentTurn, 'draw', onlineDrawDetail || 'Draw');
        }
      } else if (legalMoves.length === 0) {
        gameOver = true;
        closePromotionModal();
        if (inCheck) {
          const winner = currentTurn === 'w' ? 'Black' : 'White';
          turnText.textContent = `Checkmate — ${winner} Wins`;
          if (!checkmateState.active) {
            triggerCheckmateSequence(currentTurn, currentTurn === 'w' ? 'b' : 'w', 'checkmate');
          }
        } else {
          turnText.textContent = 'Stalemate — Draw';
          if (!checkmateState.bannerVisible) {
            showCheckmateBanner(currentTurn, currentTurn, 'draw', 'Stalemate — No Legal Moves');
          }
        }
      } else if (insufficient) {
        gameOver = true;
        closePromotionModal();
        turnText.textContent = 'Draw — Insufficient Material';
        if (!checkmateState.bannerVisible) {
          showCheckmateBanner(currentTurn, currentTurn, 'draw', 'Draw — Insufficient Material');
        }
      } else {
        const turnLabel = currentTurn === 'w' ? 'White to Move' : 'Black to Move';
        const aiColor = playerColor === 'w' ? 'b' : 'w';
        const isAiTurn = !scriptedGameActive && !puzzleModeActive && gameMode === 'single' && currentTurn === aiColor;
        if (inCheck) {
          turnText.textContent = `${turnLabel} (Check!)`;
          if (moveHistory.length > 0) {
            const checkKey = `${currentTurn}:${moveHistory.length}`;
            if (checkKey !== lastCheckSoundKey) {
              lastCheckSoundKey = checkKey;
              soundEngine.playCheckWarning();
            }
          }
        } else if (isAiTurn) {
          turnText.textContent = `${turnLabel} (AI)...`;
        } else if (gameMode === 'multi' && playerColor === 'spectator') {
          turnText.textContent = `${turnLabel} (Spectating)`;
        } else if (gameMode === 'multi' && currentTurn === playerColor) {
          turnText.textContent = `${turnLabel} (Your Turn)`;
        } else if (gameMode === 'multi') {
          turnText.textContent = `${turnLabel} (Opponent)`;
        } else {
          turnText.textContent = turnLabel;
        }
      }

      if (modeBadge) {
        modeBadge.textContent = formatModeBadgeText(null);
      }
      const isMulti = gameMode === 'multi';
      const btnUndo = document.getElementById('btn-undo');
      const btnBotLevel = document.getElementById('btn-bot-level');
      if (btnUndo) {
        btnUndo.style.display = isMulti ? 'none' : 'inline-flex';
        btnUndo.disabled = isMulti || isAnimatingMove || moveHistory.length === 0;
      }
      if (btnBotLevel) {
        btnBotLevel.style.display = (isMulti || puzzleModeActive) ? 'none' : 'inline-flex';
        btnBotLevel.textContent = `Bot: Lv.${aiLevel}`;
      }
      if (btnAiMove) {
        btnAiMove.style.display = (isMulti || puzzleModeActive) ? 'none' : 'inline-flex';
      }
      if (btnSideToggle) {
        btnSideToggle.style.display = (isMulti || puzzleModeActive) ? 'none' : 'inline-flex';
        btnSideToggle.textContent = playerColor === 'w' ? 'Play as Black' : 'Play as White';
      }
      if (btnResign) {
        const canResign =
          isMulti &&
          !gameOver &&
          (playerColor === 'w' || playerColor === 'b') &&
          (bothPlayersConnected || moveHistory.length > 0);
        btnResign.style.display = canResign ? 'inline-flex' : 'none';
        if (!canResign) {
          btnResign.classList.remove('confirming');
          btnResign.textContent = 'Resign';
        }
      }
      if (btnLobby) {
        btnLobby.textContent = isMulti && roomCode ? `Room ${roomCode}` : 'Online';
      }
      if (roomPill) {
        roomPill.style.display = isMulti && roomCode ? 'inline-flex' : 'none';
        if (roomCodeHud && roomCode) roomCodeHud.textContent = roomCode;
      }

      capturedTray.textContent = formatCapturedTrayText();
      updateBoardIndicators();
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      if (typeof updatePuzzleBarUI === 'function') updatePuzzleBarUI();
    }

    // =========================================================================
    // Raycasting & Board Interaction (with Piece Identity Readout)
    // =========================================================================
    const PIECE_DISPLAY_NAMES = {
      pawn: 'Pawn',
      rook: 'Rook',
      knight: 'Knight',
      bishop: 'Bishop',
      queen: 'Queen',
      king: 'King'
    };

    function formatPieceLabel(piece) {
      if (!piece) return '';
      const side = piece.color === 'w' ? 'White' : 'Black';
      const name = PIECE_DISPLAY_NAMES[piece.type] || piece.type;
      const sq = `${String.fromCharCode(97 + piece.c)}${8 - piece.r}`;
      return `${side} ${name} (${sq})`;
    }

    function formatModeBadgeText(hoveredPiece) {
      const selPiece = selectedSquare ? boardState[selectedSquare.r]?.[selectedSquare.c] : null;
      if (hoveredPiece) {
        return formatPieceLabel(hoveredPiece);
      }
      if (selPiece) {
        return `Selected: ${formatPieceLabel(selPiece)}`;
      }
      if (gameMode === 'multi') {
        if (playerColor === 'spectator') return 'Spectating Online';
        return `Online • ${playerColor === 'w' ? 'White' : 'Black'}`;
      }
      if (puzzleModeActive) {
        return `Puzzle #${CHESS_PUZZLES[currentPuzzleIndex]?.id || 1} • ${playerColor === 'w' ? 'White' : 'Black'}`;
      }
      return `Playing as ${playerColor === 'w' ? 'White' : 'Black'}`;
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheckMs = 0;

    renderer.domElement.addEventListener('pointermove', (e) => {
      const now = performance.now();
      if (now - lastHoverCheckMs < 90) return;
      lastHoverCheckMs = now;
      if (isAnimatingMove) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const pieceMeshes = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c]?.mesh) pieceMeshes.push(boardState[r][c].mesh);
        }
      }
      const hits = raycaster.intersectObjects(pieceMeshes, true);
      let hoveredPiece = null;
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj) {
          if (obj.userData && obj.userData.piece) {
            hoveredPiece = obj.userData.piece;
            break;
          }
          obj = obj.parent;
        }
      }
      renderer.domElement.style.cursor = hoveredPiece ? 'pointer' : 'default';
      const modeBadge = document.getElementById('mode-badge');
      if (modeBadge) {
        modeBadge.textContent = formatModeBadgeText(hoveredPiece);
      }
    });

    renderer.domElement.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 6) return;
      if (isAnimatingMove || gameOver) return;

      // Enforce turn ownership in Multiplayer, and in Puzzle/Single Player block opponent interaction
      if (gameMode === 'multi' && currentTurn !== playerColor) return;
      if (puzzleModeActive && (puzzleWrongMove || currentTurn !== playerColor)) return;
      if (!scriptedGameActive && !puzzleModeActive && gameMode === 'single' && currentTurn !== playerColor && aiTimer !== null) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);

      const pieceMeshes = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c] && boardState[r][c].mesh) {
            pieceMeshes.push(boardState[r][c].mesh);
          }
        }
      }

      const hits = raycaster.intersectObjects([...pieceMeshes, ...boardSquareMeshes], true);
      if (hits.length === 0) {
        if (preMoveHighlightTask) preMoveHighlightTask = null;
        if (selectedSquare) soundEngine.playDeselect();
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        return;
      }

      let clickedR = -1;
      let clickedC = -1;
      let obj = hits[0].object;
      while (obj) {
        if (obj.userData && obj.userData.piece) {
          clickedR = obj.userData.piece.r;
          clickedC = obj.userData.piece.c;
          break;
        }
        if (obj.userData && obj.userData.isSquare) {
          clickedR = obj.userData.r;
          clickedC = obj.userData.c;
          break;
        }
        obj = obj.parent;
      }

      if (clickedR === -1) return;

      // Cancel any pending scripted pre-move highlight timer when the user manually interacts with the board
      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
      }

      if (selectedSquare) {
        const move = validMoves.find(
          (m) =>
            (m.r === clickedR && m.c === clickedC) ||
            (m.castle && m.r === clickedR && m.rookFromC === clickedC)
        );
        if (move) {
          const movingPiece = boardState[selectedSquare.r]?.[selectedSquare.c];
          if (movingPiece && movingPiece.type === 'pawn' && (move.r === 0 || move.r === 7)) {
            openPromotionModal(selectedSquare.r, selectedSquare.c, move.r, move.c);
            return;
          }
          executeChessMove(selectedSquare.r, selectedSquare.c, move.r, move.c);
          return;
        }
      }

      const clickedPiece = boardState[clickedR][clickedC];
      if (clickedPiece && clickedPiece.color === currentTurn && (gameMode !== 'multi' || clickedPiece.color === playerColor)) {
        const isSameSquare = selectedSquare && selectedSquare.r === clickedR && selectedSquare.c === clickedC;
        if (isSameSquare) {
          clearSquareHighlights();
          selectedSquare = null;
          validMoves = [];
          soundEngine.playDeselect();
        } else {
          selectedSquare = { r: clickedR, c: clickedC };
          validMoves = getLegalMovesForPiece(clickedR, clickedC);
          showSquareHighlights(clickedR, clickedC, validMoves);
          soundEngine.playSelect();
        }
      } else {
        if (selectedSquare) soundEngine.playDeselect();
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
      }
      const modeBadge = document.getElementById('mode-badge');
      if (modeBadge) {
        modeBadge.textContent = formatModeBadgeText(null);
      }
    });

    // =========================================================================
    // Pawn Promotion Selector Modal
    // =========================================================================
    const promoModal = document.getElementById('promotion-modal');

    function openPromotionModal(fromR, fromC, toR, toC) {
      pendingPromotionMove = { fromR, fromC, toR, toC };
      const movingPiece = boardState[fromR]?.[fromC];
      const isBlack = movingPiece?.color === 'b';
      const glyphMap = isBlack
        ? { queen: '♛', rook: '♜', bishop: '♝', knight: '♞' }
        : { queen: '♕', rook: '♖', bishop: '♗', knight: '♘' };
      for (const pType of ['queen', 'rook', 'bishop', 'knight']) {
        const btn = document.getElementById(`btn-promo-${pType}`);
        const glyphEl = btn?.querySelector('.promo-glyph');
        if (glyphEl) glyphEl.textContent = glyphMap[pType];
      }
      promoModal?.classList.add('open');
    }

    function closePromotionModal() {
      pendingPromotionMove = null;
      promoModal?.classList.remove('open');
    }

    for (const pType of ['queen', 'rook', 'bishop', 'knight']) {
      document.getElementById(`btn-promo-${pType}`)?.addEventListener('click', () => {
        if (!pendingPromotionMove) return;
        const { fromR, fromC, toR, toC } = pendingPromotionMove;
        closePromotionModal();
        executeChessMove(fromR, fromC, toR, toC, { promotion: pType });
      });
    }

    document.getElementById('btn-promo-cancel')?.addEventListener('click', () => {
      closePromotionModal();
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
    });

    // =========================================================================
    // Authoritative Server-Backed Multiplayer Room Synchronization (SSE + REST)
    // =========================================================================
    const SESSION_TOKEN_KEY = 'mkChess_sessionToken';

    function generateSessionToken() {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `tok_${crypto.randomUUID().replace(/-/g, '')}`;
      }
      return `tok_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    }

    function ensurePlayerToken() {
      if (!playerToken) {
        try {
          const saved = window.sessionStorage?.getItem(SESSION_TOKEN_KEY);
          if (saved && /^[a-zA-Z0-9_-]{8,96}$/.test(saved)) {
            playerToken = saved;
            return playerToken;
          }
        } catch (e) {}
        playerToken = generateSessionToken();
        try {
          window.sessionStorage?.setItem(SESSION_TOKEN_KEY, playerToken);
        } catch (e) {}
      }
      return playerToken;
    }

    function saveSessionToken(tok) {
      playerToken = tok;
      try {
        window.sessionStorage?.setItem(SESSION_TOKEN_KEY, tok);
      } catch (e) {}
    }

    function setMpStatus(msg, isError = false) {
      const mpMsg = document.getElementById('mp-status-msg');
      if (!mpMsg) return;
      mpMsg.textContent = msg;
      mpMsg.classList.toggle('error', Boolean(isError));
    }

    function updateLobbyPresenceUI(room) {
      const modalCodeEl = document.getElementById('modal-room-code');
      const createdPanel = document.getElementById('room-created-panel');
      const leaveBtn = document.getElementById('btn-leave-room');
      const whiteBadge = document.getElementById('presence-white');
      const blackBadge = document.getElementById('presence-black');
      const seatLabel = document.getElementById('modal-seat-label');
      const swapBtn = document.getElementById('btn-swap-rematch');

      const activeMulti = gameMode === 'multi' && Boolean(roomCode);
      if (createdPanel) {
        createdPanel.style.display = activeMulti ? 'block' : 'none';
      }
      if (leaveBtn) {
        leaveBtn.style.display = activeMulti ? 'block' : 'none';
      }
      if (!activeMulti || !room) return;

      if (modalCodeEl) modalCodeEl.textContent = room.code || roomCode;

      if (whiteBadge) {
        whiteBadge.classList.remove('online', 'joined');
        if (room.whiteOnline) {
          whiteBadge.textContent = '♔ White: Online';
          whiteBadge.classList.add('online');
        } else if (room.whiteJoined) {
          whiteBadge.textContent = '♔ White: Joined';
          whiteBadge.classList.add('joined');
        } else {
          whiteBadge.textContent = '♔ White: Waiting';
        }
      }

      if (blackBadge) {
        blackBadge.classList.remove('online', 'joined');
        if (room.blackOnline) {
          blackBadge.textContent = '♚ Black: Online';
          blackBadge.classList.add('online');
        } else if (room.blackJoined) {
          blackBadge.textContent = '♚ Black: Joined';
          blackBadge.classList.add('joined');
        } else {
          blackBadge.textContent = '♚ Black: Waiting';
        }
      }

      if (seatLabel) {
        const seatName =
          playerColor === 'w' ? 'White (♔)' : playerColor === 'b' ? 'Black (♚)' : 'Spectator';
        const specSuffix = room.spectatorCount > 0 ? ` • Spectators: ${room.spectatorCount}` : '';
        seatLabel.textContent = `Your Seat: ${seatName}${specSuffix}`;
      }

      if (swapBtn) {
        const showSwap =
          (playerColor === 'w' || playerColor === 'b') &&
          Boolean(room.whiteJoined && room.blackJoined) &&
          (room.status === 'finished' || (Array.isArray(room.moves) && room.moves.length > 0));
        swapBtn.style.display = showSwap ? 'inline-block' : 'none';
      }
    }

    async function mpApiRequest(apiPath, options = {}) {
      try {
        const res = await fetch(apiPath, options);
        const ct = res.headers.get('content-type') || '';
        const payload = ct.includes('application/json') ? await res.json() : null;
        if (!res.ok) {
          return {
            ok: false,
            status: res.status,
            error: payload?.error || 'REQUEST_FAILED',
            message: payload?.message || `Server error (${res.status})`
          };
        }
        return payload || { ok: true };
      } catch (err) {
        return {
          ok: false,
          status: 0,
          error: 'NETWORK_ERROR',
          message: 'Unable to reach multiplayer server.'
        };
      }
    }

    async function reconcileFromServer(reasonMsg = null) {
      if (gameMode !== 'multi' || !roomCode) return;
      const data = await mpApiRequest(
        `/api/rooms/${roomCode}/state?playerToken=${encodeURIComponent(playerToken)}`
      );
      if (!data || !data.ok || !data.room) {
        if (data?.status === 404) {
          handleRoomClosed();
        }
        return;
      }
      if (data.yourColor && data.yourColor !== playerColor) {
        playerColor = data.yourColor;
      }
      appliedResetCount = data.room.resetCount || 0;
      appliedMoveSeq = 0;
      resetChessBoard(false);
      await applyRemoteRoomState(data.room, { fastForward: true });
      if (reasonMsg) {
        setMpStatus(reasonMsg, true);
      }
    }

    async function sendMultiplayerMove(movePayload) {
      if (!roomCode) return;
      const res = await mpApiRequest(`/api/rooms/${roomCode}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(movePayload)
      });
      if (res && res.ok && res.room) {
        applyRemoteRoomState(res.room);
      } else {
        await reconcileFromServer(res?.message || 'Move was rejected by server — board resynced.');
      }
    }

    function stopMultiplayerSync() {
      if (roomEventSource) {
        roomEventSource.close();
        roomEventSource = null;
      }
      if (roomPollTimer) {
        clearInterval(roomPollTimer);
        roomPollTimer = null;
      }
      remoteSyncRunning = false;
      pendingRemoteRoom = null;
    }

    function handleRoomClosed() {
      stopMultiplayerSync();
      bothPlayersConnected = false;
      const statusEl = document.getElementById('hud-room-status');
      if (statusEl) statusEl.textContent = 'Expired';
      setMpStatus('This online room no longer exists on the server.', true);
    }

    function finalizeRemoteEndState(room) {
      if (!room) return;
      if (room.endReason === 'resign' && room.winner && onlineEndReason !== 'resign') {
        onlineEndReason = 'resign';
        onlineWinnerColor = room.winner;
        onlineDrawDetail = null;
        gameOver = true;
        updateTurnUI();
      } else if (room.endReason === 'draw' && onlineEndReason !== 'draw') {
        onlineEndReason = 'draw';
        onlineWinnerColor = 'draw';
        onlineDrawDetail = room.drawDetail || 'Draw';
        gameOver = true;
        updateTurnUI();
      } else if (room.endReason === 'checkmate' && room.winner && !gameOver) {
        onlineEndReason = 'checkmate';
        onlineWinnerColor = room.winner;
        gameOver = true;
        updateTurnUI();
      }
    }

    async function drainRemoteQueue(fastForwardAll = false) {
      if (remoteSyncRunning) return;
      remoteSyncRunning = true;
      try {
        while (pendingRemoteRoom) {
          const room = pendingRemoteRoom;
          pendingRemoteRoom = null;

          if (room.resetCount > appliedResetCount) {
            appliedResetCount = room.resetCount;
            appliedMoveSeq = 0;
            if (roomCode && playerToken) {
              const seatCheck = await mpApiRequest(
                `/api/rooms/${roomCode}/state?playerToken=${encodeURIComponent(playerToken)}`
              );
              if (seatCheck && seatCheck.ok && seatCheck.yourColor) {
                playerColor = seatCheck.yourColor;
              }
            }
            resetChessBoard(playerColor === 'b' || playerColor === 'w', false);
            updateLobbyPresenceUI(room);
          }

          const moves = Array.isArray(room.moves) ? room.moves : [];
          if (moves.length > appliedMoveSeq) {
            const pendingCount = moves.length - appliedMoveSeq;
            const useInstant = fastForwardAll || pendingCount > 1;
            if (useInstant) {
              while (isAnimatingMove) {
                await new Promise((r) => setTimeout(r, 60));
              }
              for (let idx = appliedMoveSeq; idx < moves.length; idx++) {
                const mv = moves[idx];
                appliedMoveSeq = mv.seq || (idx + 1);
                applyMoveInstant(mv.from.r, mv.from.c, mv.to.r, mv.to.c, mv.promotion || 'queen');
              }
              updateTurnUI();
            } else {
              const nextMove = moves[appliedMoveSeq];
              appliedMoveSeq = nextMove.seq || (appliedMoveSeq + 1);
              while (isAnimatingMove) {
                await new Promise((r) => setTimeout(r, 80));
              }
              const pieceAtFrom = boardState[nextMove.from.r]?.[nextMove.from.c];
              if (pieceAtFrom) {
                executeChessMove(
                  nextMove.from.r,
                  nextMove.from.c,
                  nextMove.to.r,
                  nextMove.to.c,
                  { fromRemote: true, promotion: nextMove.promotion || 'queen' }
                );
              }
            }
          }

          if (room.status === 'finished') {
            while (isAnimatingMove) {
              await new Promise((r) => setTimeout(r, 70));
            }
            finalizeRemoteEndState(room);
          }
        }
      } finally {
        remoteSyncRunning = false;
      }
    }

    async function applyRemoteRoomState(room, options = {}) {
      if (!room) return;
      const statusEl = document.getElementById('hud-room-status');
      const bothReady = Boolean(room.whiteJoined && room.blackJoined);
      const prevConnected = bothPlayersConnected;
      bothPlayersConnected = bothReady;

      if (statusEl) {
        if (room.status === 'finished') {
          statusEl.textContent = 'Finished';
        } else if (bothReady) {
          statusEl.textContent = room.whiteOnline && room.blackOnline ? '2/2 Live' : '2/2 Joined';
        } else {
          statusEl.textContent = 'Waiting (1/2)';
        }
      }

      if (roomCode) {
        if (room.endReason === 'resign' && room.winner) {
          const winnerName = room.winner === 'w' ? 'White' : 'Black';
          setMpStatus(`${winnerName} won by resignation.`, false);
        } else if (room.endReason === 'draw') {
          setMpStatus(room.drawDetail || 'Match ended in a draw.', false);
        } else if (room.endReason === 'checkmate' && room.winner) {
          const winnerName = room.winner === 'w' ? 'White' : 'Black';
          setMpStatus(`Checkmate — ${winnerName} wins!`, false);
        } else {
          setMpStatus(
            bothReady
              ? `Both players connected to Room ${room.code}!`
              : `Room ${room.code} ready — share code or invite link with Player 2.`,
            false
          );
        }
      }

      updateLobbyPresenceUI(room);
      if (prevConnected !== bothReady) {
        if (bothReady && !options.fastForward) {
          soundEngine.playOnlineNotify();
        }
        updateTurnUI();
      }

      pendingRemoteRoom = room;
      await drainRemoteQueue(Boolean(options.fastForward));
    }

    function startMultiplayerSync(code) {
      stopMultiplayerSync();
      roomCode = code;

      try {
        roomEventSource = new EventSource(
          `/api/rooms/${code}/events?playerToken=${encodeURIComponent(playerToken)}`
        );
        roomEventSource.onmessage = (ev) => {
          try {
            const data = JSON.parse(ev.data);
            if (data.room) applyRemoteRoomState(data.room);
          } catch (e) {}
        };
      } catch (e) {}

      roomPollTimer = setInterval(async () => {
        if (gameMode !== 'multi' || !roomCode) return;
        const data = await mpApiRequest(
          `/api/rooms/${roomCode}/state?playerToken=${encodeURIComponent(playerToken)}`
        );
        if (data && data.status === 404) {
          handleRoomClosed();
          return;
        }
        if (data && data.ok && data.room) {
          const seatChanged = data.yourColor && data.yourColor !== playerColor;
          if (seatChanged) {
            playerColor = data.yourColor;
          }
          await applyRemoteRoomState(data.room);
          if (seatChanged) {
            updateTurnUI();
          }
        }
      }, 3000);
    }

    async function createMultiplayerRoom(preferredColor) {
      setMpStatus('Creating online room...');
      ensurePlayerToken();

      const data = await mpApiRequest('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferredColor, playerToken })
      });

      if (!data || !data.ok) {
        setMpStatus(data?.message || 'Could not create online room.', true);
        return false;
      }

      saveSessionToken(data.playerToken);
      scriptedGameActive = false;
      puzzleModeActive = false;
      gameMode = 'multi';
      playerColor = data.color;
      roomCode = data.code;
      appliedMoveSeq = 0;
      appliedResetCount = data.room.resetCount || 0;
      bothPlayersConnected = Boolean(data.room.whiteJoined && data.room.blackJoined);

      resetChessBoard(true);
      startMultiplayerSync(roomCode);
      await applyRemoteRoomState(data.room, { fastForward: true });
      window.history.replaceState({}, '', `?room=${roomCode}`);
      return true;
    }

    async function joinMultiplayerRoom(codeInput) {
      const code = String(codeInput || '').trim().toUpperCase();
      if (!code) {
        setMpStatus('Please enter a Room Code.', true);
        return false;
      }
      setMpStatus(`Joining room ${code}...`);
      ensurePlayerToken();

      const data = await mpApiRequest('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, playerToken })
      });

      if (!data || !data.ok) {
        setMpStatus(data?.message || `Room ${code} was not found.`, true);
        return false;
      }

      saveSessionToken(data.playerToken);
      scriptedGameActive = false;
      puzzleModeActive = false;
      gameMode = 'multi';
      playerColor = data.color;
      roomCode = data.code;
      appliedMoveSeq = 0;
      appliedResetCount = data.room.resetCount || 0;
      bothPlayersConnected = Boolean(data.room.whiteJoined && data.room.blackJoined);

      resetChessBoard(true);
      startMultiplayerSync(roomCode);
      await applyRemoteRoomState(data.room, { fastForward: true });
      window.history.replaceState({}, '', `?room=${roomCode}`);
      closeLobbyModal();
      return true;
    }

    async function leaveMultiplayerRoom() {
      const departingRoom = roomCode;
      const departingToken = playerToken;
      stopMultiplayerSync();
      bothPlayersConnected = false;
      scriptedGameActive = false;
      gameMode = 'single';
      roomCode = null;
      playerColor = 'w';
      appliedMoveSeq = 0;
      appliedResetCount = 0;
      updateLobbyPresenceUI(null);
      setMpStatus('Left online room. Playing Solo vs AI.');
      window.history.replaceState({}, '', window.location.pathname);
      closeLobbyModal();
      resetChessBoard(true);
      if (departingRoom && departingToken) {
        mpApiRequest(`/api/rooms/${departingRoom}/leave`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ playerToken: departingToken })
        });
      }
    }

    // =========================================================================
    // Camera Presets & HUD Controls
    // =========================================================================
    const camButtons = [
      'btn-cam-player',
      'btn-cam-top',
      'btn-cam-side',
      'btn-cam-wide'
    ];

    function setActiveCamButton(activeId) {
      for (const id of camButtons) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('active', id === activeId);
      }
    }

    let playerCamSide = 'w';     // toggles 'w' (White) <-> 'b' (Black) on repeat click of Player Cam
    let overheadCamSide = 'w';   // toggles 'w' (White) <-> 'b' (Black) on repeat click of Overhead
    let sideCamSide = 'east';    // toggles 'east' (+X) <-> 'west' (-X) on repeat click of Side
    let cathedralWideSide = 'north'; // toggles 'north' (Rose Window) <-> 'south' (Narthex Triptych) on repeat click of Cathedral

    function setCameraPose(posArr, targetArr) {
      activeCamTransition = null;
      if (Array.isArray(posArr) && posArr.length === 3) {
        camera.position.set(posArr[0], posArr[1], posArr[2]);
      }
      if (Array.isArray(targetArr) && targetArr.length === 3) {
        orbitControls.target.set(targetArr[0], targetArr[1], targetArr[2]);
      }
      enforceCathedralBoundsAndSolidColumns(null, camera.position, orbitControls.target);
      flushOrbitControlsDamping();
    }

    function setCameraPreset(preset) {
      if (preset === 'player') {
        const wasPlayerActive = document.getElementById('btn-cam-player')?.classList.contains('active');
        if (wasPlayerActive) {
          playerCamSide = playerCamSide === 'w' ? 'b' : 'w';
        } else {
          playerCamSide = playerColor === 'b' ? 'b' : 'w';
        }
        setActiveCamButton('btn-cam-player');
        setCameraForSide(playerCamSide, false);
      } else if (preset === 'top') {
        const wasTopActive = document.getElementById('btn-cam-top')?.classList.contains('active');
        if (wasTopActive) {
          overheadCamSide = overheadCamSide === 'w' ? 'b' : 'w';
        } else {
          overheadCamSide = playerColor === 'b' ? 'b' : 'w';
        }
        setActiveCamButton('btn-cam-top');
        const zSign = overheadCamSide === 'b' ? -1 : 1;
        smoothCameraTo(new THREE.Vector3(0, 6.85, zSign * 3.65), new THREE.Vector3(0, 0.78, 0), 0.75);
      } else if (preset === 'side') {
        const wasSideActive = document.getElementById('btn-cam-side')?.classList.contains('active');
        if (wasSideActive) {
          sideCamSide = sideCamSide === 'east' ? 'west' : 'east';
        } else {
          sideCamSide = 'east';
        }
        setActiveCamButton('btn-cam-side');
        const xSign = sideCamSide === 'west' ? -1 : 1;
        smoothCameraTo(new THREE.Vector3(xSign * 2.85, 1.85, 0), new THREE.Vector3(0, 0.84, 0), 0.75);
      } else if (preset === 'wide') {
        const wasWideActive = document.getElementById('btn-cam-wide')?.classList.contains('active');
        if (wasWideActive) {
          cathedralWideSide = cathedralWideSide === 'north' ? 'south' : 'north';
        } else {
          cathedralWideSide = playerColor === 'b' ? 'south' : 'north';
        }
        setActiveCamButton('btn-cam-wide');
        if (cathedralWideSide === 'south') {
          // Black's wide Cathedral perspective looking South toward the Narthex Triptych (chessboard centered in frame)
          smoothCameraTo(new THREE.Vector3(0, 2.55, -6.65), new THREE.Vector3(0, 1.95, 2.50), 0.85);
        } else {
          // White's wide Cathedral perspective looking North toward the Rose Window (chessboard centered in frame)
          smoothCameraTo(new THREE.Vector3(0, 2.55, 6.65), new THREE.Vector3(0, 1.95, -2.50), 0.85);
        }
      } else if (preset === 'white_backdrop') {
        smoothCameraTo(new THREE.Vector3(0, 2.35, -3.10), new THREE.Vector3(0, 2.20, 8.50), 0.85);
      } else if (preset === 'vaults') {
        smoothCameraTo(new THREE.Vector3(-1.60, 2.65, 3.20), new THREE.Vector3(2.20, 7.60, -9.50), 0.85);
      } else if (preset === 'side_windows') {
        smoothCameraTo(new THREE.Vector3(-1.40, 2.30, 0.60), new THREE.Vector3(5.20, 4.10, -5.80), 0.85);
      } else if (preset === 'back_windows') {
        smoothCameraTo(new THREE.Vector3(0, 3.40, -7.80), new THREE.Vector3(0, 4.60, -18.10), 0.85);
      } else if (preset === 'rear_windows') {
        smoothCameraTo(new THREE.Vector3(0, 3.40, 7.80), new THREE.Vector3(0, 4.60, 18.10), 0.85);
      }
    }

    function updateSoundButtonUI() {
      const btn = document.getElementById('btn-sound');
      if (!btn) return;
      const muted = soundEngine.isMuted();
      btn.textContent = muted ? 'Sound Off' : 'Sound On';
      btn.classList.toggle('active', !muted);
    }
    updateSoundButtonUI();

    function applyGraphicsQuality(nextMode = gfxMode, persist = true) {
      if (nextMode === 'auto' || nextMode === 'smooth' || nextMode === 'high') {
        gfxMode = nextMode;
      }
      if (persist) {
        try {
          localStorage.setItem('mk_chess_gfx_mode', gfxMode);
        } catch (e) {}
      }
      if (gfxMode !== 'auto') autoDowngradedToSmooth = false;
      isSmoothMode =
        gfxMode === 'smooth' ||
        (gfxMode === 'auto' && (isLowEndHardware || autoDowngradedToSmooth));

      renderer.setPixelRatio(getTargetPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight, false);

      const targetShadowType = isSmoothMode ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      if (renderer.shadowMap.type !== targetShadowType) {
        renderer.shadowMap.type = targetShadowType;
      }

      const targetShadowRes = isSmoothMode ? 1024 : 1536;
      if (keyLight.shadow.mapSize.width !== targetShadowRes) {
        keyLight.shadow.mapSize.width = targetShadowRes;
        keyLight.shadow.mapSize.height = targetShadowRes;
        if (keyLight.shadow.map) {
          keyLight.shadow.map.dispose();
          keyLight.shadow.map = null;
        }
      }
      renderer.shadowMap.needsUpdate = true;

      if (typeof pieceDesign.setLowEndQuality === 'function') {
        pieceDesign.setLowEndQuality(isSmoothMode);
      }

      const btnQuality = document.getElementById('btn-quality');
      if (btnQuality) {
        if (gfxMode === 'smooth') {
          btnQuality.textContent = 'GFX: Smooth';
          btnQuality.classList.add('active');
        } else if (gfxMode === 'high') {
          btnQuality.textContent = 'GFX: High';
          btnQuality.classList.remove('active');
        } else {
          btnQuality.textContent = isSmoothMode ? 'GFX: Auto (Smooth)' : 'GFX: Auto';
          btnQuality.classList.toggle('active', isSmoothMode);
        }
      }
    }

    function cycleGraphicsQuality() {
      const order = ['auto', 'smooth', 'high'];
      const next = order[(order.indexOf(gfxMode) + 1) % order.length];
      applyGraphicsQuality(next, true);
    }

    applyGraphicsQuality(gfxMode, false);

    document.getElementById('btn-cam-player')?.addEventListener('click', () => setCameraPreset('player'));
    document.getElementById('btn-cam-top')?.addEventListener('click', () => setCameraPreset('top'));
    document.getElementById('btn-cam-side')?.addEventListener('click', () => setCameraPreset('side'));
    document.getElementById('btn-cam-wide')?.addEventListener('click', () => setCameraPreset('wide'));
    document.getElementById('btn-sound')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.toggleMute();
      updateSoundButtonUI();
    });
    document.getElementById('btn-quality')?.addEventListener('click', () => {
      cycleGraphicsQuality();
    });
    document.getElementById('btn-hide-ui')?.addEventListener('click', () => toggleUI());

    document.getElementById('btn-script-modal')?.addEventListener('click', () => openLobbyModal('script'));
    document.getElementById('btn-script-prev')?.addEventListener('click', () => stepScriptBackward());
    document.getElementById('btn-script-next')?.addEventListener('click', () => stepScriptForward());

    document.getElementById('btn-ai-move')?.addEventListener('click', () => {
      triggerAIMoveNow();
    });

    document.getElementById('btn-side-toggle')?.addEventListener('click', () => {
      if (gameMode !== 'single') return;
      playerColor = playerColor === 'w' ? 'b' : 'w';
      resetChessBoard(true, scriptedGameActive);
    });

    document.getElementById('btn-resign')?.addEventListener('click', async () => {
      if (gameMode !== 'multi' || !roomCode || gameOver) return;
      const btnResign = document.getElementById('btn-resign');
      if (btnResign && !btnResign.classList.contains('confirming')) {
        btnResign.classList.add('confirming');
        btnResign.textContent = 'Confirm Resign?';
        if (resignConfirmTimer) clearTimeout(resignConfirmTimer);
        resignConfirmTimer = setTimeout(() => {
          btnResign.classList.remove('confirming');
          btnResign.textContent = 'Resign';
        }, 3500);
        return;
      }
      if (resignConfirmTimer) {
        clearTimeout(resignConfirmTimer);
        resignConfirmTimer = null;
      }
      if (btnResign) {
        btnResign.classList.remove('confirming');
        btnResign.textContent = 'Resign';
      }
      const res = await mpApiRequest(`/api/rooms/${roomCode}/resign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerToken })
      });
      if (res && res.ok && res.room) {
        applyRemoteRoomState(res.room);
      } else if (res && !res.ok) {
        setMpStatus(res.message || 'Could not resign right now.', true);
      }
    });

    async function requestMultiplayerReset(swapSides = false) {
      if (gameMode !== 'multi' || !roomCode) return;
      const res = await mpApiRequest(`/api/rooms/${roomCode}/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerToken, swapSides })
      });
      if (res && res.ok && res.room) {
        if (res.yourColor && res.yourColor !== playerColor) {
          playerColor = res.yourColor;
        }
        await applyRemoteRoomState(res.room);
      } else if (res && !res.ok) {
        setMpStatus(res.message || 'Could not reset online match.', true);
      }
    }

    document.getElementById('btn-reset')?.addEventListener('click', async () => {
      if (gameMode === 'multi' && roomCode) {
        await requestMultiplayerReset(false);
      } else {
        resetChessBoard(true, false);
      }
    });

    // =========================================================================
    // AI Level Selector, Undo Button, and 100-Puzzle Interactive Mode
    // =========================================================================
    function setAILevel(lvl, persist = true) {
      const parsed = Math.max(1, Math.min(4, Number(lvl) || 2));
      aiLevel = parsed;
      if (persist) {
        try {
          localStorage.setItem('mk_chess_ai_level', String(aiLevel));
        } catch (e) {}
      }
      const btnBot = document.getElementById('btn-bot-level');
      if (btnBot) {
        btnBot.textContent = `Bot: Lv.${aiLevel}`;
        btnBot.title = `AI Difficulty: Lv.${aiLevel} (${AI_LEVEL_LABELS[aiLevel]}) — click to cycle`;
      }
      for (let i = 1; i <= 4; i++) {
        document.getElementById(`pick-ai-lvl-${i}`)?.classList.toggle('selected', i === aiLevel);
      }
    }
    setAILevel(aiLevel, false);

    document.getElementById('btn-bot-level')?.addEventListener('click', () => {
      const next = (aiLevel % 4) + 1;
      setAILevel(next, true);
      soundEngine.playSelect();
    });

    for (let i = 1; i <= 4; i++) {
      document.getElementById(`pick-ai-lvl-${i}`)?.addEventListener('click', () => {
        setAILevel(i, true);
        soundEngine.playSelect();
      });
    }

    document.getElementById('btn-undo')?.addEventListener('click', () => {
      undoLastMove();
    });

    function saveSolvedPuzzles() {
      try {
        localStorage.setItem(PUZZLE_SOLVED_STORAGE_KEY, JSON.stringify([...puzzleSolvedSet]));
      } catch (e) {}
    }

    function updatePuzzleBarUI() {
      const bar = document.getElementById('puzzle-bar');
      if (!bar) return;
      if (!puzzleModeActive) {
        bar.style.display = 'none';
        bar.classList.remove('solved', 'error');
        return;
      }
      const puz = CHESS_PUZZLES[currentPuzzleIndex];
      if (!puz) return;
      bar.style.display = 'flex';
      bar.classList.toggle('solved', puzzleFeedbackType === 'solved');
      bar.classList.toggle('error', puzzleFeedbackType === 'error');
      const badge = document.getElementById('puzzle-badge');
      const titleEl = document.getElementById('puzzle-title');
      const msgEl = document.getElementById('puzzle-msg');
      const solvedTag = puzzleSolvedSet.has(puz.id) ? ' ✓' : '';
      const tierLabel = puz.difficulty.charAt(0).toUpperCase() + puz.difficulty.slice(1);
      if (badge) badge.textContent = `Puzzle #${puz.id}/${CHESS_PUZZLES.length} • ${tierLabel}${solvedTag}`;
      if (titleEl) titleEl.textContent = `${puz.title} (${puz.theme})`;
      if (msgEl) {
        msgEl.textContent =
          puzzleFeedbackMsg ||
          `${playerColor === 'w' ? 'White' : 'Black'} to move — find the best move!`;
      }
    }

    function renderPuzzleListUI() {
      const summaryEl = document.getElementById('puzzle-progress-summary');
      const listEl = document.getElementById('puzzle-list');
      if (summaryEl) {
        summaryEl.textContent = `Solved: ${puzzleSolvedSet.size} / ${CHESS_PUZZLES.length}`;
      }
      for (const diff of ['all', 'easy', 'medium', 'hard']) {
        document.getElementById(`filter-puzzle-${diff}`)?.classList.toggle('active', puzzleFilterDiff === diff);
      }
      if (!listEl) return;
      const filtered = CHESS_PUZZLES.filter(
        (p) => puzzleFilterDiff === 'all' || p.difficulty === puzzleFilterDiff
      );
      listEl.innerHTML = '';
      const frag = document.createDocumentFragment();
      for (const p of filtered) {
        const idx = p.id - 1;
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSolved = puzzleSolvedSet.has(p.id);
        const isActive = puzzleModeActive && currentPuzzleIndex === idx;
        btn.className = `puzzle-card${isSolved ? ' solved' : ''}${isActive ? ' active' : ''}`;
        btn.dataset.puzzleId = String(p.id);
        btn.innerHTML =
          `<div class="puzzle-card-top">` +
            `<span class="puzzle-card-id">#${p.id}${isSolved ? ' ✓' : ''}</span>` +
            `<span class="puzzle-card-tier ${p.difficulty}">${p.difficulty}</span>` +
          `</div>` +
          `<div class="puzzle-card-title"></div>` +
          `<div class="puzzle-card-theme"></div>`;
        btn.querySelector('.puzzle-card-title').textContent = p.title;
        btn.querySelector('.puzzle-card-theme').textContent = p.theme;
        btn.addEventListener('click', () => {
          loadPuzzleByIndex(idx);
          closeLobbyModal();
        });
        frag.appendChild(btn);
      }
      listEl.appendChild(frag);
    }

    function loadPuzzleByIndex(indexOrId, byId = false) {
      let idx = byId
        ? CHESS_PUZZLES.findIndex((p) => p.id === indexOrId)
        : Number(indexOrId);
      if (idx < 0 || idx >= CHESS_PUZZLES.length) idx = 0;
      const puz = CHESS_PUZZLES[idx];
      if (!puz) return false;

      if (gameMode === 'multi') {
        stopMultiplayerSync();
        roomCode = null;
        window.history.replaceState({}, '', window.location.pathname);
        updateLobbyPresenceUI(null);
      }

      scriptedGameActive = false;
      gameMode = 'single';
      aiAutoPlay = false;
      puzzleModeActive = true;
      currentPuzzleIndex = idx;
      puzzleStepIdx = 0;
      puzzleWrongMove = false;
      puzzleHintUsed = false;

      resetChessBoard(false, false, true);

      // Parse FEN onto empty 3D boardState
      clearAllPieces();
      const parts = puz.fen.trim().split(/\s+/);
      const rows = parts[0].split('/');
      const turn = parts[1] === 'b' ? 'b' : 'w';
      const castling = parts[2] || '-';
      const epStr = parts[3] || '-';
      const fenTypeMap = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

      for (let r = 0; r < 8; r++) {
        let c = 0;
        for (const ch of rows[r]) {
          if (ch >= '1' && ch <= '8') {
            c += Number(ch);
          } else {
            const pType = fenTypeMap[ch.toLowerCase()];
            const pCol = ch === ch.toUpperCase() ? 'w' : 'b';
            if (pType) {
              const inst = instantiatePiece(pType, pCol, r, c);
              let hasMoved = true;
              if (pType === 'king') {
                if (pCol === 'w' && r === 7 && c === 4 && (castling.includes('K') || castling.includes('Q'))) hasMoved = false;
                if (pCol === 'b' && r === 0 && c === 4 && (castling.includes('k') || castling.includes('q'))) hasMoved = false;
              } else if (pType === 'rook') {
                if (pCol === 'w' && r === 7 && c === 7 && castling.includes('K')) hasMoved = false;
                if (pCol === 'w' && r === 7 && c === 0 && castling.includes('Q')) hasMoved = false;
                if (pCol === 'b' && r === 0 && c === 7 && castling.includes('k')) hasMoved = false;
                if (pCol === 'b' && r === 0 && c === 0 && castling.includes('q')) hasMoved = false;
              } else if (pType === 'pawn') {
                if ((pCol === 'w' && r === 6) || (pCol === 'b' && r === 1)) hasMoved = false;
              }
              inst.hasMoved = hasMoved;
              boardState[r][c] = inst;
            }
            c++;
          }
        }
      }

      if (epStr !== '-' && epStr.length >= 2) {
        const ec = epStr.charCodeAt(0) - 97;
        const er = 8 - Number(epStr[1]);
        enPassantTarget = {
          r: er,
          c: ec,
          pawnR: turn === 'w' ? er + 1 : er - 1,
          pawnC: ec,
          pawnColor: turn === 'w' ? 'b' : 'w'
        };
      } else {
        enPassantTarget = null;
      }

      currentTurn = turn;
      playerColor = turn;
      playerCamSide = turn;
      setActiveCamButton('btn-cam-player');
      setCameraForSide(turn, false);
      puzzleFeedbackMsg = `${turn === 'w' ? 'White' : 'Black'} to move — find the best move!`;
      puzzleFeedbackType = '';

      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      renderPuzzleListUI();
      return true;
    }

    function exitPuzzleMode() {
      if (!puzzleModeActive) return;
      puzzleModeActive = false;
      puzzleWrongMove = false;
      puzzleFeedbackMsg = '';
      puzzleFeedbackType = '';
      aiAutoPlay = true;
      resetChessBoard(true, false, false);
    }

    function parseUciCoords(uci) {
      if (!uci || uci.length < 4) return null;
      const fromC = uci.charCodeAt(0) - 97;
      const fromR = 8 - Number(uci[1]);
      const toC = uci.charCodeAt(2) - 97;
      const toR = 8 - Number(uci[3]);
      const promoMap = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
      const promo = uci[4] ? promoMap[uci[4].toLowerCase()] || 'queen' : undefined;
      return { fromR, fromC, toR, toC, promo };
    }

    function handlePuzzleMoveComplete(moveUci, fromScriptedReply) {
      if (!puzzleModeActive) return;
      const puz = CHESS_PUZZLES[currentPuzzleIndex];
      if (!puz) return;

      if (fromScriptedReply) {
        puzzleStepIdx += 1;
        puzzleFeedbackMsg = 'Your turn — find the finishing blow!';
        puzzleFeedbackType = '';
        updatePuzzleBarUI();
        return;
      }

      const expected = puz.moves[puzzleStepIdx];
      const deliveredImmediateMate =
        gameOver && checkmateState.active && checkmateState.defeatedColor !== playerColor;
      const isExpectedMatch =
        expected &&
        (moveUci === expected ||
          (expected.length === 4 && moveUci.slice(0, 4) === expected));

      if (isExpectedMatch || (deliveredImmediateMate && puz.theme.toLowerCase().includes('mate'))) {
        puzzleStepIdx += 1;
        if (puzzleStepIdx >= puz.moves.length || deliveredImmediateMate) {
          puzzleSolvedSet.add(puz.id);
          saveSolvedPuzzles();
          puzzleFeedbackMsg = 'Puzzle Solved! ✓ Try the next challenge.';
          puzzleFeedbackType = 'solved';
          updatePuzzleBarUI();
          renderPuzzleListUI();
          if (!deliveredImmediateMate) {
            soundEngine.playPromotion();
          }
        } else {
          puzzleFeedbackMsg = 'Correct! Opponent responding...';
          puzzleFeedbackType = '';
          updatePuzzleBarUI();
          const replyUci = puz.moves[puzzleStepIdx];
          const coords = parseUciCoords(replyUci);
          if (coords) {
            puzzleReplyTimer = setTimeout(() => {
              puzzleReplyTimer = null;
              if (puzzleModeActive && !isAnimatingMove && !gameOver) {
                executeChessMove(coords.fromR, coords.fromC, coords.toR, coords.toC, {
                  fromPuzzleScript: true,
                  promotion: coords.promo
                });
              }
            }, 420);
          }
        }
      } else {
        puzzleWrongMove = true;
        puzzleFeedbackMsg = 'Not quite! Press Undo (Z) or Retry.';
        puzzleFeedbackType = 'error';
        updatePuzzleBarUI();
        soundEngine.playCheckWarning();
      }
    }

    function showPuzzleHint() {
      if (!puzzleModeActive) return;
      const puz = CHESS_PUZZLES[currentPuzzleIndex];
      if (!puz) return;
      puzzleHintUsed = true;
      const nextUci = puz.moves[puzzleStepIdx];
      if (nextUci && nextUci.length >= 4) {
        const fc = nextUci.charCodeAt(0) - 97;
        const fr = 8 - Number(nextUci[1]);
        const tc = nextUci.charCodeAt(2) - 97;
        const tr = 8 - Number(nextUci[3]);
        showSquareHighlights(fr, fc, [{ r: tr, c: tc, capture: Boolean(boardState[tr]?.[tc]) }]);
      }
      puzzleFeedbackMsg = `Hint: ${puz.hint}`;
      puzzleFeedbackType = '';
      updatePuzzleBarUI();
    }

    document.getElementById('btn-puzzles')?.addEventListener('click', () => {
      renderPuzzleListUI();
      openLobbyModal('puzzles');
    });

    for (const diff of ['all', 'easy', 'medium', 'hard']) {
      document.getElementById(`filter-puzzle-${diff}`)?.addEventListener('click', () => {
        puzzleFilterDiff = diff;
        renderPuzzleListUI();
      });
    }

    document.getElementById('btn-puzzle-hint')?.addEventListener('click', showPuzzleHint);
    document.getElementById('btn-puzzle-retry')?.addEventListener('click', () => {
      loadPuzzleByIndex(currentPuzzleIndex);
    });
    document.getElementById('btn-puzzle-prev')?.addEventListener('click', () => {
      const prev = (currentPuzzleIndex - 1 + CHESS_PUZZLES.length) % CHESS_PUZZLES.length;
      loadPuzzleByIndex(prev);
    });
    document.getElementById('btn-puzzle-next')?.addEventListener('click', () => {
      const next = (currentPuzzleIndex + 1) % CHESS_PUZZLES.length;
      loadPuzzleByIndex(next);
    });
    document.getElementById('btn-puzzle-exit')?.addEventListener('click', exitPuzzleMode);

    // =========================================================================
    // Lobby Modal Interactions
    // =========================================================================
    const lobbyModal = document.getElementById('lobby-modal');
    let selectedSpColor = 'w';
    let selectedMpColor = 'w';

    function openLobbyModal(tab = null) {
      lobbyModal?.classList.add('open');
      if (tab === 'multi' || tab === 'single' || tab === 'puzzles') {
        switchLobbyTab(tab);
      }
    }

    function closeLobbyModal() {
      lobbyModal?.classList.remove('open');
    }

    function switchLobbyTab(tab) {
      const isSingle = tab === 'single';
      const isPuzzles = tab === 'puzzles';
      const isMulti = !isSingle && !isPuzzles;
      document.getElementById('tab-single')?.classList.toggle('active', isSingle);
      document.getElementById('tab-multi')?.classList.toggle('active', isMulti);
      document.getElementById('tab-puzzles')?.classList.toggle('active', isPuzzles);
      const panelSingle = document.getElementById('panel-single');
      const panelMulti = document.getElementById('panel-multi');
      const panelPuzzles = document.getElementById('panel-puzzles');
      if (panelSingle) panelSingle.style.display = isSingle ? 'block' : 'none';
      if (panelMulti) panelMulti.style.display = isMulti ? 'block' : 'none';
      if (panelPuzzles) panelPuzzles.style.display = isPuzzles ? 'block' : 'none';
      if (isPuzzles) renderPuzzleListUI();
    }

    document.getElementById('btn-lobby')?.addEventListener('click', () => openLobbyModal('multi'));
    document.getElementById('btn-close-lobby')?.addEventListener('click', closeLobbyModal);
    lobbyModal?.addEventListener('click', (e) => {
      if (e.target === lobbyModal) closeLobbyModal();
    });
    document.getElementById('tab-single')?.addEventListener('click', () => switchLobbyTab('single'));
    document.getElementById('tab-multi')?.addEventListener('click', () => switchLobbyTab('multi'));
    document.getElementById('tab-puzzles')?.addEventListener('click', () => switchLobbyTab('puzzles'));

    document.getElementById('pick-sp-white')?.addEventListener('click', () => {
      selectedSpColor = 'w';
      document.getElementById('pick-sp-white')?.classList.add('selected');
      document.getElementById('pick-sp-black')?.classList.remove('selected');
    });
    document.getElementById('pick-sp-black')?.addEventListener('click', () => {
      selectedSpColor = 'b';
      document.getElementById('pick-sp-black')?.classList.add('selected');
      document.getElementById('pick-sp-white')?.classList.remove('selected');
    });

    document.getElementById('btn-start-single')?.addEventListener('click', () => {
      const departingRoom = roomCode;
      const departingToken = playerToken;
      stopMultiplayerSync();
      bothPlayersConnected = false;
      scriptedGameActive = false;
      puzzleModeActive = false;
      aiAutoPlay = true;
      gameMode = 'single';
      roomCode = null;
      playerColor = selectedSpColor;
      appliedMoveSeq = 0;
      appliedResetCount = 0;
      updateLobbyPresenceUI(null);
      window.history.replaceState({}, '', window.location.pathname);
      closeLobbyModal();
      resetChessBoard(true);
      if (departingRoom && departingToken) {
        mpApiRequest(`/api/rooms/${departingRoom}/leave`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ playerToken: departingToken })
        });
      }
    });

    function selectMpColor(choice) {
      selectedMpColor = choice;
      document.getElementById('pick-mp-white')?.classList.toggle('selected', choice === 'w');
      document.getElementById('pick-mp-black')?.classList.toggle('selected', choice === 'b');
      document.getElementById('pick-mp-random')?.classList.toggle('selected', choice === 'random');
    }

    document.getElementById('pick-mp-white')?.addEventListener('click', () => selectMpColor('w'));
    document.getElementById('pick-mp-black')?.addEventListener('click', () => selectMpColor('b'));
    document.getElementById('pick-mp-random')?.addEventListener('click', () => selectMpColor('random'));

    document.getElementById('btn-create-room')?.addEventListener('click', () => {
      createMultiplayerRoom(selectedMpColor);
    });

    document.getElementById('btn-swap-rematch')?.addEventListener('click', async () => {
      await requestMultiplayerReset(true);
      closeLobbyModal();
    });

    document.getElementById('btn-enter-created-room')?.addEventListener('click', () => {
      closeLobbyModal();
    });

    document.getElementById('btn-leave-room')?.addEventListener('click', () => {
      leaveMultiplayerRoom();
    });

    document.getElementById('btn-copy-code')?.addEventListener('click', () => {
      if (!roomCode) return;
      navigator.clipboard?.writeText(roomCode);
      setMpStatus(`Copied room code ${roomCode}!`);
    });

    document.getElementById('btn-copy-link')?.addEventListener('click', () => {
      if (!roomCode) return;
      const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      navigator.clipboard?.writeText(inviteUrl);
      setMpStatus('Copied invite link to clipboard!');
    });

    document.getElementById('room-pill')?.addEventListener('click', () => {
      openLobbyModal('multi');
    });

    document.getElementById('btn-join-room')?.addEventListener('click', () => {
      const val = document.getElementById('input-room-code')?.value;
      joinMultiplayerRoom(val);
    });

    document.getElementById('input-room-code')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        joinMultiplayerRoom(e.target.value);
      }
    });

    window.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;
      if (e.key === 'Escape') {
        closeLobbyModal();
        if (pendingPromotionMove) {
          closePromotionModal();
          clearSquareHighlights();
          selectedSquare = null;
          validMoves = [];
        }
      } else if (!inInput && (e.key === 'z' || e.key === 'Z') && !e.shiftKey && !e.altKey) {
        if (undoLastMove()) {
          e.preventDefault();
        }
      }
    });

    document.getElementById('btn-checkmate-stepback')?.addEventListener('click', () => {
      stepScriptBackward();
    });
    document.getElementById('btn-checkmate-replay')?.addEventListener('click', () => {
      const defCol = checkmateState.defeatedColor || currentTurn;
      const winCol = checkmateState.winnerColor || (defCol === 'w' ? 'b' : 'w');
      triggerCheckmateSequence(defCol, winCol);
    });
    document.getElementById('btn-checkmate-newgame')?.addEventListener('click', async () => {
      if (gameMode === 'multi' && roomCode) {
        await requestMultiplayerReset(false);
      } else {
        resetChessBoard(true, false);
      }
    });
    document.getElementById('btn-checkmate-dismiss')?.addEventListener('click', () => {
      const overlay = document.getElementById('checkmate-overlay');
      if (overlay) overlay.classList.remove('visible');
      checkmateState.bannerVisible = false;
    });

    // =========================================================================
    // Programmatic API for Automated Verification & Camera Inspection
    // =========================================================================
    window.wizardChess = {
      setCameraPreset,
      setCameraPose,
      setCameraLook: setCameraPose,
      setCameraKeySpeedPercent,
      setCameraRotSpeedPercent,
      setWallStoneLook,
      nextWallStoneLook,
      prevWallStoneLook,
      setFloorStoneLook,
      nextFloorStoneLook,
      prevFloorStoneLook,
      WALL_STONE_LOOKS,
      FLOOR_STONE_LOOKS,
      holdCameraKey: (code, down = true) => {
        if (down) heldCameraKeys.add(code);
        else heldCameraKeys.delete(code);
      },
      executeChessMove,
      triggerAIMoveNow,
      undoLastMove,
      setAILevel: (lvl) => setAILevel(lvl, true),
      loadPuzzle: (idOrIdx, byId = true) => loadPuzzleByIndex(idOrIdx, byId),
      exitPuzzleMode,
      resetChessBoard,
      openLobbyModal,
      closeLobbyModal,
      toggleUI,
      loadNotation: (pgn, opts) => loadNotationScript(pgn, opts),
      stepScriptForward,
      stepScriptBackward,
      triggerCheckmateSequence,
      testColumnCollisionSlide: (startArr, endArr, steps = 20) => {
        activeCamTransition = null;
        camera.position.set(startArr[0], startArr[1], startArr[2]);
        const path = [];
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          const prev = camera.position.clone();
          camera.position.set(
            startArr[0] + (endArr[0] - startArr[0]) * u,
            startArr[1] + (endArr[1] - startArr[1]) * u,
            startArr[2] + (endArr[2] - startArr[2]) * u
          );
          enforceCathedralBoundsAndSolidColumns(prev, camera.position, orbitControls.target);
          path.push(camera.position.toArray().map((v) => Number(v.toFixed(3))));
        }
        renderer.render(scene, camera);
        return path;
      },
      setSinglePlayerSide: (color) => {
        stopMultiplayerSync();
        scriptedGameActive = false;
        puzzleModeActive = false;
        gameMode = 'single';
        playerColor = color === 'b' ? 'b' : 'w';
        resetChessBoard(true);
      },
      setupCustomScenario: (pieces, turn = 'w') => {
        stopMultiplayerSync();
        if (aiTimer) {
          clearTimeout(aiTimer);
          aiTimer = null;
        }
        activeMoveTweens.length = 0;
        isAnimatingMove = false;
        gameOver = false;
        scriptedGameActive = false;
        scriptDeviated = false;
        preMoveHighlightTask = null;
        clearCheckmateSequence();
        clearSquareHighlights();
        clearAllPieces();
        for (const p of pieces) {
          const inst = instantiatePiece(p.type, p.color, p.r, p.c);
          inst.hasMoved = Boolean(p.hasMoved);
          boardState[p.r][p.c] = inst;
        }
        currentTurn = turn;
        updateTurnUI();
        renderer.render(scene, camera);
      },
      triggerDemoCapture: () => {
        // Set up an immediate pawn capture (e4 x d5) and execute it
        resetChessBoard(true);
        // Move White e2->e4 and Black d7->d5 immediately on boardState, then animate White e4xd5
        const wp = boardState[6][4];
        boardState[6][4] = null;
        boardState[4][4] = wp;
        wp.r = 4; wp.c = 4;
        wp.mesh.position.copy(boardToWorld(4, 4));

        const bp = boardState[1][3];
        boardState[1][3] = null;
        boardState[3][3] = bp;
        bp.r = 3; bp.c = 3;
        bp.mesh.position.copy(boardToWorld(3, 3));

        currentTurn = 'w';
        return executeChessMove(4, 4, 3, 3);
      },
      getState: () => ({
        gameMode,
        scriptedGameActive,
        scriptDeviated,
        scriptMovesCount: scriptMoves.length,
        scriptCursor,
        moveHistoryCount: moveHistory.length,
        preMoveHighlightActive: Boolean(preMoveHighlightTask),
        selectedSquare,
        validMovesCount: validMoves.length,
        highlightMeshCount: squareHighlightsGroup.children.length,
        uiHidden: document.body.classList.contains('cinematic-ui-hidden'),
        playerColor,
        currentTurn,
        roomCode,
        isAnimatingMove,
        gameOver,
        checkmateState: { ...checkmateState },
        capturedByWhite,
        capturedByBlack,
        cameraPos: camera.position.toArray(),
        cameraTarget: orbitControls.target.toArray(),
        playerCamSide,
        overheadCamSide,
        sideCamSide,
        cathedralWideSide,
        cameraKeySpeedPct,
        cameraRotSpeedPct,
        wallStoneLookIndex: currentWallStoneLookIdx,
        wallStoneLookName: WALL_STONE_LOOKS[currentWallStoneLookIdx]?.name || '',
        floorStoneLookIndex: currentFloorStoneLookIdx,
        floorStoneLookName: FLOOR_STONE_LOOKS[currentFloorStoneLookIdx]?.name || '',
        floorMaterialRoughness: cathedralFloorMats[0]?.roughness ?? null,
        floorMaterialMetalness: cathedralFloorMats[0]?.metalness ?? null,
        keyMoveVelocity: keyMoveVelocity.toArray().map((v) => Number(v.toFixed(4))),
        keyRotVelocity: {
          yaw: Number(keyRotVelocity.yaw.toFixed(4)),
          pitch: Number(keyRotVelocity.pitch.toFixed(4))
        },
        cathedralBounds: CATHEDRAL_BOUNDS,
        solidColumnsCount: CATHEDRAL_SOLID_PILLARS.filter((p) => p.isColumn).length,
        brazierPillars: CATHEDRAL_SOLID_PILLARS.filter((p) => !p.isColumn),
        telemetry: cameraTelemetry
      }),
      captureScreenshot: async (filename) => {
        renderer.render(scene, camera);
        const outCanvas = document.createElement('canvas');
        outCanvas.width = renderer.domElement.width;
        outCanvas.height = renderer.domElement.height;
        const ctx = outCanvas.getContext('2d');
        ctx.drawImage(renderer.domElement, 0, 0);

        const scale = outCanvas.width / window.innerWidth;

        // Draw Gothic Cathedral Checkmate Banner if active
        if (checkmateState.bannerVisible) {
          ctx.save();
          ctx.scale(scale, scale);
          const bw = 560;
          const bh = 168;
          const bx = (window.innerWidth - bw) / 2;
          const by = 84;

          ctx.fillStyle = 'rgba(10, 12, 20, 0.94)';
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.88)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 6);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.38)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx + 6, by + 6, bw - 12, bh - 12, 4);
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(212, 175, 55, 0.88)';
          ctx.font = '600 12px Georgia, serif';
          ctx.fillText('✦   SANCTUM JUDGMENT   ✦', window.innerWidth / 2, by + 28);

          ctx.fillStyle = '#f5d76e';
          ctx.font = '26px serif';
          const crownChar = checkmateState.winnerColor === 'b' ? '♚' : '♔';
          ctx.fillText(crownChar, window.innerWidth / 2, by + 56);

          ctx.fillStyle = '#f7e299';
          ctx.font = 'bold 40px Georgia, serif';
          ctx.fillText('C H E C K M A T E', window.innerWidth / 2, by + 102);

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
          ctx.beginPath();
          ctx.moveTo(bx + 90, by + 116);
          ctx.lineTo(bx + bw - 90, by + 116);
          ctx.stroke();

          const subTxt =
            document.getElementById('checkmate-subtitle')?.textContent ||
            'WHITE TRIUMPHS • THE BLACK KING HAS FALLEN';
          ctx.fillStyle = '#f0ece1';
          ctx.font = 'bold 14px Georgia, serif';
          ctx.fillText(subTxt.toUpperCase(), window.innerWidth / 2, by + 142);
          ctx.restore();
        }

        // Only draw HUD summary bar if UI is NOT hidden by cinematic mode
        if (!document.body.classList.contains('cinematic-ui-hidden')) {
          ctx.save();
          ctx.scale(scale, scale);
          ctx.fillStyle = 'rgba(12, 15, 22, 0.82)';
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(16, 16, 520, 42, 10);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#d4af37';
          ctx.font = 'bold 13px Inter, sans-serif';
          ctx.fillText('MK CHESS', 30, 42);

          const turnStr = document.getElementById('turn-text')?.textContent || '';
          const modeStr = document.getElementById('mode-badge')?.textContent || '';
          ctx.fillStyle = '#f0ece1';
          ctx.font = '600 13px Inter, sans-serif';
          ctx.fillText(`${turnStr}   |   ${modeStr}`, 155, 42);

          if (lobbyModal?.classList.contains('open')) {
            ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
            ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
            const cw = 440;
            const ch = 290;
            const cx = (window.innerWidth - cw) / 2;
            const cy = (window.innerHeight - ch) / 2;
            ctx.fillStyle = 'rgba(14, 17, 26, 0.96)';
            ctx.strokeStyle = '#d4af37';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(cx, cy, cw, ch, 16);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#d4af37';
            ctx.font = 'bold 18px Inter, sans-serif';
            ctx.fillText('MULTIPLAYER LOBBY • ROOM CODE', cx + 28, cy + 42);

            ctx.fillStyle = '#9aa0a6';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText('Share this 4-character Room Code with Player 2:', cx + 28, cy + 82);

            ctx.fillStyle = '#f5d76e';
            ctx.font = 'bold 38px monospace';
            ctx.fillText(roomCode || '----', cx + 150, cy + 138);

            ctx.fillStyle = '#4ea8de';
            ctx.font = '600 14px Inter, sans-serif';
            ctx.fillText('Create Room  •  Join Room by Code  •  Live Move Sync', cx + 42, cy + 195);

            ctx.fillStyle = '#f0ece1';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText(`Host Assigned: ${playerColor === 'w' ? 'White' : 'Black'}  |  Status: Waiting for Opponent`, cx + 48, cy + 240);
          }
          ctx.restore();
        }

        const dataUrl = outCanvas.toDataURL('image/png');
        const res = await fetch('/api/upload-screenshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: dataUrl, filename })
        });
        return res.json();
      }
    };

    window.wizardChess.stepBy = (seconds, steps = 24) => {
      const subDt = seconds / steps;
      for (let i = 0; i < steps; i++) {
        stepScene(subDt, false);
      }
      renderer.render(scene, camera);
    };

    // =========================================================================
    // Main Animation Loop
    // =========================================================================
    let elapsedTotal = 0;
    let idleMixerFrameCounter = 0;
    let perfSampleCount = 0;
    let perfSampleAccum = 0;
    let perfWatchdogDone = isAutomatedTest || isSmoothMode;

    function stepScene(dt, doRender = true) {
      elapsedTotal += dt;
      idleMixerFrameCounter = (idleMixerFrameCounter + 1) & 1023;
      const prevCamPos = camera.position.clone();

      // Update active/transitioning skeletal mixers at full FPS;
      // throttle resting idle mixers in High mode (4x lighter) and pause idle breathing in Smooth mode
      const batchMod = idleMixerFrameCounter & 3;
      for (let i = 0; i < activeMixers.length; i++) {
        const mixer = activeMixers[i];
        const isRestingIdle = mixer._isIdle && (mixer._idleDelay || 0) <= 0;
        if (!isRestingIdle) {
          if (mixer._idleDelay > 0) mixer._idleDelay -= dt;
          mixer.update(dt);
        } else if (!isSmoothMode) {
          mixer._accumDt = (mixer._accumDt || 0) + dt;
          if ((i & 3) === batchMod) {
            mixer.update(mixer._accumDt);
            mixer._accumDt = 0;
          }
        }
      }

      // Feature 3c: Advance pre-move piece selection & valid-squares highlight beat before executing scripted move
      if (preMoveHighlightTask && !isAnimatingMove) {
        preMoveHighlightTask.elapsedSim += dt;
        const wallElapsed = (performance.now() - preMoveHighlightTask.startWallMs) / 1000;
        if (
          preMoveHighlightTask.elapsedSim >= preMoveHighlightTask.duration ||
          wallElapsed >= preMoveHighlightTask.duration
        ) {
          const mv = preMoveHighlightTask.move;
          const fromScriptFlag = Boolean(preMoveHighlightTask.fromScript);
          preMoveHighlightTask = null;
          executeChessMove(mv.fromR, mv.fromC, mv.toR, mv.toC, { fromScript: fromScriptFlag });
        }
      }

      for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
        const done = activeMoveTweens[i](dt);
        if (done) activeMoveTweens.splice(i, 1);
      }

      // Feature 4: Video-game style WASD + R/F camera translation AND Arrow-key camera rotation
      // with separate UI-configurable Move Speed & Rot Speed (both default 10%) and smooth ease-in / ease-out velocity damping
      if (!isAnimatingMove) {
        const moveSpeedScale = cameraKeySpeedPct / 100;
        const rotSpeedScale = cameraRotSpeedPct / 100;
        const maxMoveSpeed = 3.2 * moveSpeedScale; // 0.32 m/s at default 10%
        const maxVertSpeed = 2.6 * moveSpeedScale; // 0.26 m/s at default 10%
        const maxRotSpeed = 1.2 * rotSpeedScale;   // 0.12 rad/s at default 10%

        const forward = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
        forward.y = 0;
        if (forward.lengthSq() < 1e-6) {
          camera.getWorldDirection(forward);
          forward.y = 0;
        }
        forward.normalize();
        const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();

        const horizDir = new THREE.Vector3(0, 0, 0);
        if (heldCameraKeys.has('KeyW')) horizDir.add(forward);
        if (heldCameraKeys.has('KeyS')) horizDir.sub(forward);
        if (heldCameraKeys.has('KeyD')) horizDir.add(right);
        if (heldCameraKeys.has('KeyA')) horizDir.sub(right);
        if (horizDir.lengthSq() > 1e-6) horizDir.normalize();

        const desiredMoveVel = horizDir.multiplyScalar(maxMoveSpeed);
        if (heldCameraKeys.has('KeyR')) desiredMoveVel.y += maxVertSpeed;
        if (heldCameraKeys.has('KeyF')) desiredMoveVel.y -= maxVertSpeed;

        let desiredYawVel = 0;
        let desiredPitchVel = 0;
        if (heldCameraKeys.has('ArrowLeft')) desiredYawVel += maxRotSpeed;
        if (heldCameraKeys.has('ArrowRight')) desiredYawVel -= maxRotSpeed;
        if (heldCameraKeys.has('ArrowUp')) desiredPitchVel += maxRotSpeed;
        if (heldCameraKeys.has('ArrowDown')) desiredPitchVel -= maxRotSpeed;

        // Smooth ease-in when keys are pressed and smooth ease-out when keys are released
        const easeAlpha = 1 - Math.exp(-Math.max(0.001, dt) * 7.5);
        keyMoveVelocity.lerp(desiredMoveVel, easeAlpha);
        keyRotVelocity.yaw += (desiredYawVel - keyRotVelocity.yaw) * easeAlpha;
        keyRotVelocity.pitch += (desiredPitchVel - keyRotVelocity.pitch) * easeAlpha;

        if (keyMoveVelocity.lengthSq() < 1e-8 && desiredMoveVel.lengthSq() === 0) {
          keyMoveVelocity.set(0, 0, 0);
        }
        if (Math.abs(keyRotVelocity.yaw) < 1e-5 && desiredYawVel === 0) keyRotVelocity.yaw = 0;
        if (Math.abs(keyRotVelocity.pitch) < 1e-5 && desiredPitchVel === 0) keyRotVelocity.pitch = 0;

        const hasActiveMove = keyMoveVelocity.lengthSq() > 0;
        const hasActiveRot = keyRotVelocity.yaw !== 0 || keyRotVelocity.pitch !== 0;

        if (hasActiveMove || hasActiveRot) {
          activeCamTransition = null;

          if (hasActiveMove) {
            const moveDelta = keyMoveVelocity.clone().multiplyScalar(dt);
            const beforeMovePos = camera.position.clone();
            camera.position.add(moveDelta);
            enforceCathedralBoundsAndSolidColumns(beforeMovePos, camera.position, orbitControls.target);
            const actualMoveDelta = camera.position.clone().sub(beforeMovePos);
            orbitControls.target.add(actualMoveDelta);
          }

          if (hasActiveRot) {
            const lookOffset = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
            const dist = Math.max(0.5, lookOffset.length());
            const dir = lookOffset.normalize();
            let yaw = Math.atan2(dir.x, dir.z);
            let pitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));

            yaw += keyRotVelocity.yaw * dt;
            pitch = Math.max(-1.35, Math.min(1.35, pitch + keyRotVelocity.pitch * dt));

            const cosP = Math.cos(pitch);
            const newOffset = new THREE.Vector3(
              Math.sin(yaw) * cosP * dist,
              Math.sin(pitch) * dist,
              Math.cos(yaw) * cosP * dist
            );
            orbitControls.target.copy(camera.position).add(newOffset);
          }

          if (heldCameraKeys.size > 0) {
            document
              .querySelectorAll('#btn-cam-player, #btn-cam-wide, #btn-cam-top, #btn-cam-side')
              .forEach((b) => b.classList.remove('active'));
          }
        }
      }

      if (activeCamTransition && !isAnimatingMove) {
        activeCamTransition.elapsed += dt;
        const u = Math.min(1, activeCamTransition.elapsed / activeCamTransition.duration);
        const ease = smootherstep(u);
        camera.position.lerpVectors(activeCamTransition.startPos, activeCamTransition.endPos, ease);
        orbitControls.target.lerpVectors(activeCamTransition.startTarget, activeCamTransition.endTarget, ease);
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
        if (u >= 1) {
          activeCamTransition = null;
          flushOrbitControlsDamping();
        }
      } else if (orbitControls.enabled && !isAnimatingMove) {
        orbitControls.update();
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
      } else if (isAnimatingMove) {
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
      }

      if (impactFlashLight.intensity > 0) {
        impactFlashLight.intensity = Math.max(0, impactFlashLight.intensity - dt * 28);
      }

      for (let i = shatterDebris.length - 1; i >= 0; i--) {
        const d = shatterDebris[i];
        d.life -= dt;
        if (d.life <= 0) {
          scene.remove(d.mesh);
          shatterDebris.splice(i, 1);
          continue;
        }
        d.vel.y -= 9.8 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        if (d.mesh.position.y < BOARD_SURFACE_Y + 0.03) {
          d.mesh.position.y = BOARD_SURFACE_Y + 0.03;
          d.vel.y *= -0.35;
          d.vel.x *= 0.72;
          d.vel.z *= 0.72;
        }
        // Bounce flying stone shards off intact pieces on the board so all statues feel solid
        if (d.mesh.position.y < BOARD_SURFACE_Y + 0.48) {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const p = boardState[r][c];
              if (p && p.mesh) {
                const rx = d.mesh.position.x - p.mesh.position.x;
                const rz = d.mesh.position.z - p.mesh.position.z;
                const rDist = Math.hypot(rx, rz);
                if (rDist < 0.165 && rDist > 0.0001) {
                  const nx = rx / rDist;
                  const nz = rz / rDist;
                  d.mesh.position.x = p.mesh.position.x + nx * 0.165;
                  d.mesh.position.z = p.mesh.position.z + nz * 0.165;
                  const vn = d.vel.x * nx + d.vel.z * nz;
                  if (vn < 0) {
                    d.vel.x -= 1.55 * vn * nx;
                    d.vel.z -= 1.55 * vn * nz;
                  }
                }
              }
            }
          }
        }
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        if (d.life < 0.5) {
          const s = Math.max(0.01, d.life * 2);
          d.mesh.scale.setScalar((d.baseScale || 0.036) * s);
        }
      }

      // Advance volumetric GLSL brazier flames & active warm firelight flicker
      for (let i = 0; i < brazierFireUniforms.length; i++) {
        brazierFireUniforms[i].uTime.value = elapsedTotal;
      }
      for (let i = 0; i < brazierGlowSprites.length; i++) {
        const sp = brazierGlowSprites[i];
        const baseOp = sp.userData.baseOpacity || 0.4;
        const seed = sp.userData.seed || 0;
        sp.material.opacity =
          baseOp +
          Math.sin(elapsedTotal * 5.2 + seed) * 0.045 +
          Math.cos(elapsedTotal * 8.4 + seed * 1.3) * 0.025;
      }
      for (let i = 0; i < brazierLights.length; i++) {
        const baseInt = brazierLights[i].userData.baseIntensity || 3.2;
        brazierLights[i].intensity =
          baseInt +
          Math.sin(elapsedTotal * 5.6 + i * 1.7) * 0.28 +
          Math.cos(elapsedTotal * 9.1 + i) * 0.16;
      }

      if (isAnimatingMove || activeMoveTweens.length > 0 || shatterDebris.length > 0 || checkmateState.active) {
        if (!isSmoothMode || (idleMixerFrameCounter & 1) === 0) {
          renderer.shadowMap.needsUpdate = true;
        }
      }

      if (doRender) {
        renderer.render(scene, camera);
      }
    }

    let manualStepMode = false;
    window.wizardChess.setManualStepMode = (v) => {
      manualStepMode = Boolean(v);
    };
    window.wizardChess.setGraphicsQuality = (mode) => applyGraphicsQuality(mode, true);

    function animate() {
      if (!navigator.webdriver && !manualStepMode) {
        requestAnimationFrame(animate);
      }
      if (manualStepMode) return;
      const rawDt = clock.getDelta();
      if (!perfWatchdogDone && gfxMode === 'auto' && !isSmoothMode && rawDt > 0 && rawDt < 0.25 && document.visibilityState !== 'hidden') {
        perfSampleCount++;
        perfSampleAccum += rawDt;
        if (perfSampleCount >= 75) {
          const avgDt = perfSampleAccum / perfSampleCount;
          perfWatchdogDone = true;
          if (avgDt > 0.036) {
            autoDowngradedToSmooth = true;
            applyGraphicsQuality('auto', false);
          }
        }
      }
      const dt = Math.min(rawDt, 0.1);
      stepScene(dt || 0.016, true);
    }

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getTargetPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
    });


    // Startup sequence (Solo AI or Direct ?room=CODE Invite Link Join)
    (async () => {
      await loadAllAssets();
      const params = new URLSearchParams(window.location.search);
      const urlRoom = params.get('room');
      const urlSide = params.get('side');
      if (urlRoom) {
        const joined = await joinMultiplayerRoom(urlRoom);
        if (!joined) {
          resetChessBoard(true, true);
          openLobbyModal('multi');
        }
      } else {
        if (urlSide === 'b' || urlSide === 'black') {
          playerColor = 'b';
        }
        resetChessBoard(true, true);
      }
      // Pre-compile WebGL shaders & render 1 warm-up frame before dismissing loader to avoid first-frame freeze
      try {
        const loaderBar = document.getElementById('loader-bar');
        const loaderText = document.getElementById('loader-text');
        if (loaderBar) loaderBar.style.width = '100%';
        if (loaderText) loaderText.textContent = 'Preparing Royal Sanctum...';
        renderer.shadowMap.needsUpdate = true;
        renderer.compile(scene, camera);
        renderer.render(scene, camera);
      } catch (e) {}
      document.getElementById('loading-overlay')?.classList.add('hidden');

      if (navigator.webdriver) {
        window.wizardChess.stepBy(0.9, 15);
      } else {
        animate();
      }
    })();
}
