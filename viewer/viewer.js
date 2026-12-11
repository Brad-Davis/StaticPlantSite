import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

/** Official Draco WASM/JS decoders (must match KHR_draco_mesh_compression). */
const DRACO_DECODER_PATH =
  "https://www.gstatic.com/draco/versioned/decoders/1.5.7/";

const DEFAULT_EXPOSURE = 1.05;

const MODELS = {
  // scale: uniform size (1 = authored). rotationY: degrees around vertical axis.
  odora: {
    id: "odora",
    label: "Odora",
    url: "./models/OdoraProject.glb",
    scale: 0.65,
    rotationY: 220,
    exposure: 0.85,
    noShadows: true,
    tightBounds: true,
    focus: { x: 0.505, y: 0.5, z: 0.5 },
    hotspots: {
      overview: {
        target: { x: 0.505, y: 0.48, z: 0.5 },
        offset: { x: 0.85, y: 0.22, z: 1.15 },
        distance: 1.82,
      },
      spathe: {
        target: { x: 0.525, y: 0.72, z: 0.5 },
        offset: { x: 0.55, y: 0.14, z: 0.75 },
        distance: 0.85,
      },
      spadix: {
        target: { x: 0.52, y: 0.87, z: 0.5 },
        offset: { x: 0.45, y: 0.28, z: 0.65 },
        distance: 0.65,
      },
      base: {
        target: { x: 0.52, y: 0.47, z: 0.5 },
        offset: { x: 0.55, y: 0.55, z: 0.95 },
        distance: 0.72,
      },
      interior: {
        target: { x: 0.52, y: 0.78, z: 0.5 },
        offset: { x: 0.25, y: 1.35, z: 0.55 },
        distance: 0.62,
      },
    },
  },
  odorysseus: {
    id: "odorysseus",
    label: "Odorysseus",
    url: "./models/OdorysseusProject.glb",
    scale: 0.65,
    quaternion: [0.608564, 0, -0.055651, 0.791551],
    rotationY: 66,
    exposure: 0.85,
    tightBounds: true,
    focus: { x: 0.5, y: 0.5, z: 0.5 },
    hotspots: {
      overview: {
        target: { x: 0.5, y: 0.5, z: 0.5 },
        offset: { x: 0.85, y: 0.25, z: 1.15 },
        distance: 1.88,
      },
      base: {
        target: { x: 0.5, y: 0.34, z: 0.5 },
        offset: { x: 0.45, y: 0.48, z: 0.95 },
        distance: 0.55,
      },
    },
  },
};

/**
 * Orbit / scene origin inside the model’s bounding box (0–1).
 * The GLBs are authored with the pivot at the base — we shift the mesh so
 * this point lands at world (0,0,0) and becomes the orbit center.
 *
 *   x: 0 = left edge,  1 = right edge
 *   y: 0 = base,       1 = top of plant
 *   z: 0 = back,       1 = front
 *
 * Raise y toward the spathe/spadix if orbit still feels too low.
 */
const MODEL_FOCUS = { x: 0.5, y: 0.58, z: 0.5 };

/**
 * Guided camera views. Edit these numbers, then refresh.
 *
 * target   — look-at point as 0–1 within the (re-centered) bounding box
 * offset   — camera direction from that target (does not need to be unit length)
 * distance — how far the camera sits, as a multiple of the model radius
 *
 * Tips:
 *   - Higher target.y = look higher up the plant
 *   - Larger distance = pull back
 *   - Open with ?debug=1 to see colored markers at each target
 *   - In debug mode, orbit to a nice framing and press H to log a
 *     hotspot snippet you can paste into this list
 */
const HOTSPOTS = [
  {
    id: "overview",
    label: "Overview",
    target: { x: 0.5, y: 0.5, z: 0.5 },
    offset: { x: 0.85, y: 0.28, z: 1.15 },
    distance: 1.45,
  },
  {
    id: "spathe",
    label: "Spathe",
    target: { x: 0.5, y: 0.52, z: 0.48 },
    offset: { x: 0.55, y: 0.12, z: 0.75 },
    distance: 0.78,
    info: "A spathe is a pleated, modified leaf (aka bract) that sheathes and protects the cluster of tiny male and female flowers (also known as an inflorescence) at the base of the spadix. The Titan Arum’s spathe is a blood red on the inside, mimicking the color of meat in order to attract flies for pollination. The spathe opens for approximately 24-36 hrs before closing up again.",
  },
  {
    id: "spadix",
    label: "Spadix",
    target: { x: 0.5, y: 0.78, z: 0.5 },
    offset: { x: 0.35, y: 0.18, z: 0.55 },
    distance: 0.58,
    info: "A spadix is the tall tubular structure that bears the male and female flowers at its base, protected inside the bell-shaped spathe. The Titan Arum’s spadix heats up to 98-100°F through a process called thermogenesis, to spread the odor of rotting meat (aka putrescine), luring flies for pollination. After the spathe closes, the spadix collapses soon after.",
  },
  {
    id: "base",
    label: "Base",
    target: { x: 0.5, y: 0.42, z: 0.5 },
    offset: { x: -1.22, y: 3.129, z: 6.349 },
    distance: 0.329,
    info: "Both the inflorescence and the leaf of the Titan Arum grow out of an underground tuber known as the corm. Similar to a bulb, the corm can weigh over 160 pounds, storing energy collected during the leaf stage, which it expends during the reproductive “flower” stage. It can weigh about 30% less after flowering.",
  },
  {
    id: "interior",
    label: "Interior",
    target: { x: 0.5, y: 0.48, z: 0.4 },
    offset: { x: -2.094, y: 11.892, z: 4.424 },
    distance: 0.589,
    info: "The main compounds behind the Titan Arum’s “corpse flower” odor are dimethyl disulfide & dimethyl trisulfide, with the added molecules of methyl thioacetate (cheesy garlicky odor), trimethylamine (rotten fish smell), and isovaleric acid (also found in the smell of sweaty feet).",
  },
];

const HOTSPOT_DEBUG_COLORS = {
  overview: 0xadde38,
  spathe: 0x007d22,
  spadix: 0x9cd830,
  base: 0x4a9a5c,
  interior: 0xb8ed8a,
};

const TWEEN_MS = 1000;

function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  if (navigator.userAgentData?.mobile) return true;
  const coarse =
    typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const small =
    typeof matchMedia === "function" && matchMedia("(max-width: 900px)").matches;
  return Boolean(ua || (coarse && small));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function resolveModelKey(value) {
  if (!value) return "odora";
  const key = String(value).toLowerCase().trim();
  if (key in MODELS) return key;
  if (key === "odora.glb") return "odora";
  if (key === "odorysseus.glb") return "odorysseus";
  return "odora";
}

function createChrome(container) {
  const chrome = document.createElement("div");
  chrome.className = "cf-chrome";
  chrome.innerHTML = `
    <div class="cf-top">
      <div class="cf-toggle" role="group" aria-label="Plant model">
        <button type="button" data-model="odorysseus">Odorysseus</button>
        <button type="button" data-model="odora">Odora</button>
      </div>
    </div>
    <div class="cf-callout" hidden aria-live="polite">
      <svg class="cf-callout__svg" aria-hidden="true">
        <line class="cf-callout__line" x1="0" y1="0" x2="0" y2="0" />
        <circle class="cf-callout__dot" cx="0" cy="0" r="4.5" />
      </svg>
      <div class="cf-callout__card">
        <p class="cf-callout__text"></p>
      </div>
    </div>
    <div class="cf-bottom">
      <div class="cf-hotspots" role="group" aria-label="Camera views"></div>
      <div class="cf-status" aria-live="polite"></div>
    </div>
    <div class="cf-progress" aria-hidden="true">
      <div class="cf-progress__bar"></div>
    </div>
  `;

  const hotspotRow = chrome.querySelector(".cf-hotspots");
  for (const hotspot of HOTSPOTS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.hotspot = hotspot.id;
    btn.textContent = hotspot.label;
    btn.disabled = true;
    hotspotRow.appendChild(btn);
  }

  container.appendChild(chrome);
  const callout = chrome.querySelector(".cf-callout");
  return {
    root: chrome,
    toggleButtons: [...chrome.querySelectorAll(".cf-toggle button")],
    hotspotButtons: [...chrome.querySelectorAll(".cf-hotspots button")],
    status: chrome.querySelector(".cf-status"),
    progress: chrome.querySelector(".cf-progress"),
    progressBar: chrome.querySelector(".cf-progress__bar"),
    callout,
    calloutCard: callout.querySelector(".cf-callout__card"),
    calloutText: callout.querySelector(".cf-callout__text"),
    calloutLine: callout.querySelector(".cf-callout__line"),
    calloutDot: callout.querySelector(".cf-callout__dot"),
  };
}

export class CorpseFlowerViewer {
  /**
   * @param {HTMLElement} container
   * @param {{ model?: string }} [options]
   */
  constructor(container, options = {}) {
    this.container = container;
    this.isMobile = options.mobile ?? isMobileDevice();
    this.currentModelKey = resolveModelKey(options.model);
    this.debug =
      options.debug === true ||
      new URLSearchParams(window.location.search).get("debug") === "1";
    this.modelRoot = null;
    this.bounds = null;
    this.modelScale = 1;
    this.debugGroup = null;
    this.activeHotspotId = null;
    this.calloutHotspotId = null;
    this._calloutAnchor = new THREE.Vector3();
    this._calloutNdc = new THREE.Vector3();
    this.tween = null;
    this.loadToken = 0;
    this.disposed = false;

    this.ui = createChrome(container);
    this.ui.callout.addEventListener("transitionend", this._onCalloutFadeEnd);
    this._bindUI();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xffffff);

    const { clientWidth: w, clientHeight: h } = container;
    this.camera = new THREE.PerspectiveCamera(40, w / Math.max(h, 1), 0.01, 500);
    this.camera.position.set(2, 1.5, 3);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isMobile,
        alpha: false,
        powerPreference: this.isMobile ? "default" : "high-performance",
      });
    } catch (err) {
      this._setStatus("WebGL is required to view this plant.", true);
      throw err;
    }
    // iOS Safari often OOMs at high DPR with big meshes
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2)
    );
    this.renderer.setSize(Math.max(w, 1), Math.max(h, 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = DEFAULT_EXPOSURE;
    this.renderer.shadowMap.enabled = !this.isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.insertBefore(this.renderer.domElement, this.ui.root);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.screenSpacePanning = true;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = Math.PI * 0.92;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.addEventListener("start", () => {
      this._clearActiveHotspot();
      this._hideCallout();
    });
    if (this.debug) {
      this.controls.addEventListener("end", () => this._logCameraFraming());
    }

    this._setupLights();

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.dracoLoader);
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);
    window.visualViewport?.addEventListener("resize", this._onResize);
    // Layout can be 0×0 on first paint on iOS — resize after paint
    requestAnimationFrame(() => this.resize());

    this._setToggleState(this.currentModelKey);
    this._setStatus(this.isMobile ? "Loading (mobile)…" : "Loading…");
    this._animate = this._animate.bind(this);
    this._onKeyDown = (event) => this._handleDebugKey(event);
    if (this.debug) {
      window.addEventListener("keydown", this._onKeyDown);
      console.info(
        "[CorpseFlower] Debug on. Orbit to a framing — values log when you release. Press H for a pasteable HOTSPOTS snippet."
      );
    }
    this.raf = requestAnimationFrame(this._animate);
    this.loadModel(this.currentModelKey);
  }

  static mount(selectorOrElement, options = {}) {
    const el =
      typeof selectorOrElement === "string"
        ? document.querySelector(selectorOrElement)
        : selectorOrElement;
    if (!el) {
      throw new Error(`CorpseFlowerViewer.mount: element not found (${selectorOrElement})`);
    }
    return new CorpseFlowerViewer(el, options);
  }

  _bindUI() {
    for (const btn of this.ui.toggleButtons) {
      btn.addEventListener("click", () => {
        const key = btn.dataset.model;
        if (key && key !== this.currentModelKey) {
          this.loadModel(key);
        }
      });
    }
    for (const btn of this.ui.hotspotButtons) {
      btn.addEventListener("click", () => {
        const id = btn.dataset.hotspot;
        if (id) this.goToHotspot(id);
      });
    }
  }

  _setupLights() {
    // Soft daylight over Huntington deep green ground bounce
    const hemi = new THREE.HemisphereLight(
      0xeef5e8,
      0x1a3d24,
      this.isMobile ? 1.05 : 0.9
    );
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff8ec, this.isMobile ? 1.15 : 1.3);
    key.position.set(4, 8, 3);
    key.castShadow = !this.isMobile;
    if (!this.isMobile) {
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 40;
      // Photogrammetry meshes self-shadow harshly; bias reduces acne/banding
      key.shadow.bias = -0.00015;
      key.shadow.normalBias = 0.035;
    }
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xc5dcc8, this.isMobile ? 0.55 : 0.5);
    fill.position.set(-5, 2, -3);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xd8e8c8, 0.32);
    rim.position.set(0, 3, -6);
    this.scene.add(rim);

    // Odorysseus-only front fill — subtle lift toward the default camera
    this.odorysseusFrontLight = new THREE.DirectionalLight(0xfff6e8, 0.35);
    this.odorysseusFrontLight.position.set(0.5, 2.5, 7);
    this.odorysseusFrontLight.visible = false;
    this.scene.add(this.odorysseusFrontLight);

    // Odorysseus-only overhead — gentle fill for the spadix / top of the plant
    this.odorysseusTopLight = new THREE.DirectionalLight(0xfffaf0, 0.6);
    this.odorysseusTopLight.position.set(0.2, 10, 1.5);
    this.odorysseusTopLight.visible = false;
    this.scene.add(this.odorysseusTopLight);

    // Odora-only soft fill — lifts deep shadows inside the spathe and around the box
    this.odoraAmbient = new THREE.AmbientLight(0xf6f8f2, 1.05);
    this.odoraAmbient.visible = false;
    this.scene.add(this.odoraAmbient);

    this.odoraFrontLight = new THREE.DirectionalLight(0xfffaf2, 0.65);
    this.odoraFrontLight.position.set(2.5, 4, 5);
    this.odoraFrontLight.visible = false;
    this.scene.add(this.odoraFrontLight);
  }

  _syncModelLights(modelKey) {
    const isOdorysseus = modelKey === "odorysseus";
    const isOdora = modelKey === "odora";
    if (this.odorysseusFrontLight) {
      this.odorysseusFrontLight.visible = isOdorysseus;
    }
    if (this.odorysseusTopLight) {
      this.odorysseusTopLight.visible = isOdorysseus;
    }
    if (this.odoraAmbient) {
      this.odoraAmbient.visible = isOdora;
    }
    if (this.odoraFrontLight) {
      this.odoraFrontLight.visible = isOdora;
    }
    const entry = MODELS[modelKey];
    if (this.renderer) {
      this.renderer.toneMappingExposure = entry?.exposure ?? DEFAULT_EXPOSURE;
    }
  }

  _getHotspot(id) {
    const base = HOTSPOTS.find((h) => h.id === id);
    if (!base) return null;
    const override = MODELS[this.currentModelKey]?.hotspots?.[id];
    return override ? { ...base, ...override } : base;
  }

  _getHotspots() {
    return HOTSPOTS.map((h) => this._getHotspot(h.id));
  }

  _setToggleState(modelKey) {
    for (const btn of this.ui.toggleButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.model === modelKey));
    }
  }

  _setHotspotsEnabled(enabled) {
    for (const btn of this.ui.hotspotButtons) {
      btn.disabled = !enabled;
    }
  }

  _setActiveHotspot(id) {
    this.activeHotspotId = id;
    for (const btn of this.ui.hotspotButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.hotspot === id));
    }
  }

  _clearActiveHotspot() {
    if (!this.activeHotspotId) return;
    this.activeHotspotId = null;
    for (const btn of this.ui.hotspotButtons) {
      btn.setAttribute("aria-pressed", "false");
    }
  }

  _showCallout(hotspot) {
    if (!hotspot?.info) {
      this._hideCallout();
      return;
    }
    this.calloutHotspotId = hotspot.id;
    this.ui.calloutText.textContent = hotspot.info;
    this.ui.callout.hidden = false;
    // Force reflow so the fade-in transition runs after content swap
    void this.ui.callout.offsetWidth;
    this.ui.callout.classList.add("is-visible");
    this._updateCalloutLayout();
  }

  _hideCallout() {
    if (!this.calloutHotspotId && !this.ui.callout.classList.contains("is-visible")) {
      this.ui.callout.hidden = true;
      return;
    }
    this.calloutHotspotId = null;
    this.ui.callout.classList.remove("is-visible");
  }

  _onCalloutFadeEnd = (event) => {
    if (event.propertyName !== "opacity") return;
    if (!this.ui.callout.classList.contains("is-visible")) {
      this.ui.callout.hidden = true;
    }
  };

  _projectToClient(worldPoint) {
    const rect = this.container.getBoundingClientRect();
    this._calloutNdc.copy(worldPoint).project(this.camera);
    return {
      x: (this._calloutNdc.x * 0.5 + 0.5) * rect.width,
      y: (-this._calloutNdc.y * 0.5 + 0.5) * rect.height,
      behind: this._calloutNdc.z > 1,
    };
  }

  _updateCalloutLayout() {
    if (!this.calloutHotspotId || !this.bounds) return;
    const hotspot = this._getHotspot(this.calloutHotspotId);
    if (!hotspot?.info) return;

    const anchorFrac = hotspot.pointer ?? hotspot.target;
    this._calloutAnchor.copy(this._pointInBounds(anchorFrac));
    const { x: ax, y: ay, behind } = this._projectToClient(this._calloutAnchor);

    const rect = this.container.getBoundingClientRect();
    const pad = 16;
    const card = this.ui.calloutCard;
    const cardW = Math.min(320, rect.width * 0.42);
    card.style.width = `${cardW}px`;

    // Prefer placing the card to the right of the anchor (mockup layout)
    let left = ax + 28;
    let top = ay - 40;
    if (left + cardW > rect.width - pad) left = ax - cardW - 28;
    if (left < pad) left = pad;

    const cardH = card.offsetHeight || 160;
    if (top + cardH > rect.height - pad) top = rect.height - cardH - pad;
    if (top < pad) top = pad;

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;

    // Attach leader line to the card edge nearest the anchor
    const cardCx = left + cardW / 2;
    const attachX = ax >= cardCx ? left + cardW : left;
    const attachY = Math.min(Math.max(ay, top + 12), top + cardH - 12);

    this.ui.calloutLine.setAttribute("x1", String(attachX));
    this.ui.calloutLine.setAttribute("y1", String(attachY));
    this.ui.calloutLine.setAttribute("x2", String(ax));
    this.ui.calloutLine.setAttribute("y2", String(ay));
    this.ui.calloutDot.setAttribute("cx", String(ax));
    this.ui.calloutDot.setAttribute("cy", String(ay));

    const visible = !behind && ax >= -20 && ax <= rect.width + 20 && ay >= -20 && ay <= rect.height + 20;
    this.ui.calloutLine.style.opacity = visible ? "1" : "0";
    this.ui.calloutDot.style.opacity = visible ? "1" : "0";
  }

  _setStatus(message, isError = false) {
    this.ui.status.textContent = message || "";
    this.ui.status.dataset.error = String(isError);
  }

  _setProgress(visible, ratio = 0) {
    this.ui.progress.classList.toggle("is-visible", visible);
    this.ui.progressBar.style.width = `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
  }

  resize() {
    const w = this.container.clientWidth;
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  async loadModel(modelKey) {
    const key = resolveModelKey(modelKey);
    const entry = MODELS[key];
    const token = ++this.loadToken;

    this.currentModelKey = key;
    this._setToggleState(key);
    this._syncModelLights(key);
    this._setHotspotsEnabled(false);
    this._clearActiveHotspot();
    this._hideCallout();
    this.tween = null;
    this._setStatus(`Loading ${entry.label}…`);
    this._setProgress(true, 0);

    if (this.modelRoot) {
      this.scene.remove(this.modelRoot);
      this._disposeObject(this.modelRoot);
      this.modelRoot = null;
      this.bounds = null;
      this.modelScale = 1;
    }
    if (this.debugGroup) {
      this.scene.remove(this.debugGroup);
      this._disposeObject(this.debugGroup);
      this.debugGroup = null;
    }

    try {
      const gltf = await new Promise((resolve, reject) => {
        this.loader.load(
          entry.url,
          resolve,
          (event) => {
            if (token !== this.loadToken) return;
            if (event.total > 0) {
              this._setProgress(true, event.loaded / event.total);
            }
          },
          reject
        );
      });

      if (token !== this.loadToken || this.disposed) {
        this._disposeObject(gltf.scene);
        return;
      }

      let root = gltf.scene;
      if (entry.quaternion) {
        const wrapper = new THREE.Group();
        root.quaternion.set(...entry.quaternion);
        wrapper.add(root);
        root = wrapper;
      }
      const scale = entry.scale ?? 1;
      const rotationY = entry.rotationY ?? 0;
      this.modelScale = scale;
      root.scale.setScalar(scale);
      root.rotation.y = THREE.MathUtils.degToRad(rotationY);
      const enableShadows = !this.isMobile && !entry.noShadows;
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = enableShadows;
          obj.receiveShadow = enableShadows;
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (!mat) continue;
              if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
              // Photogrammetry GLBs include COLOR_0; Three multiplies it with the
              // albedo map under realtime lights → blotchy / double-lit look.
              if (mat.vertexColors) {
                mat.vertexColors = false;
                mat.needsUpdate = true;
              }
            }
          }
        }
      });

      this.scene.add(root);
      this.modelRoot = root;
      this._recenterToFlower(root, entry);
      this.bounds = this._computeBounds(root, entry);
      this._updateShadowCamera();
      this._rebuildDebugMarkers();
      this._applyHotspotPose("overview", false);
      this._setHotspotsEnabled(true);
      this._setActiveHotspot("overview");
      this._setProgress(false, 1);
      this._setStatus(this.debug ? "Debug: press H to copy camera as hotspot" : "");
    } catch (err) {
      if (token !== this.loadToken) return;
      console.error(err);
      this._setProgress(false, 0);
      this._setStatus(`Failed to load ${entry.label}`, true);
    }
  }

  _computeBox(root, tight = false) {
    if (!tight) return new THREE.Box3().setFromObject(root);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
      const pos = obj.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
        box.expandByPoint(v);
      }
    });
    return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box;
  }

  /**
   * Shift the model so MODEL_FOCUS (flower) sits at world origin.
   * Orbit then rotates around the bloom instead of the authored base pivot.
   */
  _recenterToFlower(root, entry = null) {
    root.updateMatrixWorld(true);
    const box = this._computeBox(root, Boolean(entry?.tightBounds));
    const size = box.getSize(new THREE.Vector3());
    if (size.lengthSq() === 0) return;

    const focusFrac = entry?.focus ?? MODEL_FOCUS;
    const focus = new THREE.Vector3(
      box.min.x + size.x * focusFrac.x,
      box.min.y + size.y * focusFrac.y,
      box.min.z + size.z * focusFrac.z
    );
    root.position.sub(focus);
    root.updateMatrixWorld(true);
  }

  _computeBounds(root, entry = null) {
    const box = this._computeBox(root, Boolean(entry?.tightBounds));
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    return { box, size, center, radius: sphere.radius || 1 };
  }

  _pointInBounds(fraction) {
    const { box, size } = this.bounds;
    return new THREE.Vector3(
      box.min.x + size.x * fraction.x,
      box.min.y + size.y * fraction.y,
      box.min.z + size.z * fraction.z
    );
  }

  _rebuildDebugMarkers() {
    if (this.debugGroup) {
      this.scene.remove(this.debugGroup);
      this._disposeObject(this.debugGroup);
      this.debugGroup = null;
    }
    if (!this.debug || !this.bounds) return;

    const group = new THREE.Group();
    group.name = "cf-debug";

    const axes = new THREE.AxesHelper(this.bounds.radius * 0.25);
    group.add(axes);

    const focusMarker = new THREE.Mesh(
      new THREE.SphereGeometry(this.bounds.radius * 0.025, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    focusMarker.position.set(0, 0, 0);
    group.add(focusMarker);

    for (const hotspot of this._getHotspots()) {
      const color = HOTSPOT_DEBUG_COLORS[hotspot.id] ?? 0xffffff;
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(this.bounds.radius * 0.02, 12, 12),
        new THREE.MeshBasicMaterial({ color, depthTest: false })
      );
      marker.position.copy(this._pointInBounds(hotspot.target));
      marker.renderOrder = 10;
      marker.userData.hotspotId = hotspot.id;
      group.add(marker);
    }

    this.debugGroup = group;
    this.scene.add(group);
  }

  _getCameraFraming() {
    if (!this.bounds) return null;
    const { box, size } = this.bounds;
    const radius = this._frameRadius();
    const target = this.controls.target.clone();
    const cam = this.camera.position.clone();
    const offset = cam.clone().sub(target);
    const distance = offset.length() / radius;
    const frac = {
      x: size.x ? (target.x - box.min.x) / size.x : 0.5,
      y: size.y ? (target.y - box.min.y) / size.y : 0.5,
      z: size.z ? (target.z - box.min.z) / size.z : 0.5,
    };
    return { target: frac, offset, distance };
  }

  _logCameraFraming() {
    const framing = this._getCameraFraming();
    if (!framing) return;
    const { target, offset, distance } = framing;
    console.log("[CorpseFlower] camera framing", {
      target: {
        x: Number(target.x.toFixed(3)),
        y: Number(target.y.toFixed(3)),
        z: Number(target.z.toFixed(3)),
      },
      offset: {
        x: Number(offset.x.toFixed(3)),
        y: Number(offset.y.toFixed(3)),
        z: Number(offset.z.toFixed(3)),
      },
      distance: Number(distance.toFixed(3)),
    });
  }

  _handleDebugKey(event) {
    if (!this.debug || !this.bounds) return;
    if (event.key !== "h" && event.key !== "H") return;
    if (event.target && /input|textarea/i.test(event.target.tagName)) return;

    const framing = this._getCameraFraming();
    if (!framing) return;
    const { target, offset, distance } = framing;

    const snippet = `{
  id: "base",
  label: "Base",
  target: { x: ${target.x.toFixed(3)}, y: ${target.y.toFixed(3)}, z: ${target.z.toFixed(3)} },
  offset: { x: ${offset.x.toFixed(3)}, y: ${offset.y.toFixed(3)}, z: ${offset.z.toFixed(3)} },
  distance: ${distance.toFixed(3)},
},`;
    this._logCameraFraming();
    console.info("[CorpseFlower] Paste into HOTSPOTS in viewer.js:\n" + snippet);
    this._setStatus("Hotspot snippet logged to console (H)");
  }

  _updateShadowCamera() {
    if (!this.bounds) return;
    const key = this.scene.children.find(
      (c) => c.isDirectionalLight && c.castShadow
    );
    if (!key) return;
    const r = this.bounds.radius * 1.5;
    const cam = key.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 0.1;
    cam.far = this.bounds.radius * 8;
    key.position.copy(this.bounds.center).add(new THREE.Vector3(r * 0.8, r * 1.4, r * 0.6));
    // Flower sits at world origin after recenter
    key.target.position.set(0, 0, 0);
    key.target.updateMatrixWorld();
    cam.updateProjectionMatrix();
  }

  /** Camera framing radius — ignores model scale so scale changes are visible on screen. */
  _frameRadius() {
    const scale = this.modelScale || 1;
    return this.bounds.radius / scale;
  }

  _hotspotWorldPose(hotspot) {
    const radius = this._frameRadius();
    const target = this._pointInBounds(hotspot.target);
    const offset = new THREE.Vector3(
      hotspot.offset.x,
      hotspot.offset.y,
      hotspot.offset.z
    );
    if (offset.lengthSq() === 0) offset.set(0, 0.2, 1);
    offset.normalize();

    const distanceScale =
      this.isMobile && hotspot.id === "overview" ? 1.22 : 1;
    const distance = Math.max(radius * hotspot.distance * distanceScale, 0.05);
    const position = target.clone().add(offset.multiplyScalar(distance));
    return { position, target };
  }

  goToHotspot(id) {
    if (!this.bounds) return;
    const hotspot = this._getHotspot(id);
    if (!hotspot) return;
    // Hide previous callout while traveling; show on arrival if this view has copy
    this._hideCallout();
    this._applyHotspotPose(id, true);
    this._setActiveHotspot(id);
  }

  _applyHotspotPose(id, animate) {
    const hotspot = this._getHotspot(id);
    if (!hotspot || !this.bounds) return;

    const { position, target } = this._hotspotWorldPose(hotspot);
    const radius = this._frameRadius();
    this.controls.minDistance = Math.max(radius * 0.15, 0.05);
    this.controls.maxDistance = radius * 4.5;

    if (!animate) {
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      if (hotspot.info) this._showCallout(hotspot);
      else this._hideCallout();
      return;
    }

    const fromPos = this.camera.position.clone();
    const fromTarget = this.controls.target.clone();
    const start = performance.now();

    this.tween = {
      start,
      duration: TWEEN_MS,
      fromPos,
      fromTarget,
      toPos: position,
      toTarget: target,
      hotspotId: id,
    };
  }

  _updateTween(now) {
    if (!this.tween) return;
    const t = Math.min(1, (now - this.tween.start) / this.tween.duration);
    const e = easeInOutCubic(t);
    this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
    this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
    this.controls.update();
    if (t >= 1) {
      const arrivedId = this.tween.hotspotId;
      this.tween = null;
      const hotspot = this._getHotspot(arrivedId);
      if (hotspot?.info) this._showCallout(hotspot);
      else this._hideCallout();
    }
  }

  _animate(now) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this._animate);
    this._updateTween(now);
    if (!this.tween) this.controls.update();
    if (this.calloutHotspotId) this._updateCalloutLayout();
    this.renderer.render(this.scene, this.camera);
  }

  _disposeObject(object) {
    object.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          for (const key of Object.keys(mat)) {
            const value = mat[key];
            if (value && value.isTexture) value.dispose();
          }
          mat.dispose();
        }
      }
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this._onResize);
    window.visualViewport?.removeEventListener("resize", this._onResize);
    if (this.debug) window.removeEventListener("keydown", this._onKeyDown);
    this.ui.callout.removeEventListener("transitionend", this._onCalloutFadeEnd);
    this.controls.dispose();
    this.dracoLoader?.dispose();
    if (this.debugGroup) this._disposeObject(this.debugGroup);
    if (this.modelRoot) this._disposeObject(this.modelRoot);
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.ui.root.remove();
  }
}

if (typeof window !== "undefined") {
  window.CorpseFlowerViewer = CorpseFlowerViewer;
  // Handy while tuning: tweak numbers live, then call viewer.goToHotspot('spathe')
  window.CorpseFlowerViewer.MODEL_FOCUS = MODEL_FOCUS;
  window.CorpseFlowerViewer.HOTSPOTS = HOTSPOTS;
}
