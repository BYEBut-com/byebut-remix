'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import styles from './OrbitaExperience.module.css';

interface OrbitaGlobeProps {
  latitude: number;
  longitude: number;
  windSpeed?: number | null;
  windDirectionDeg?: number | null;
  cloudCover?: number | null;
  layers?: { relieve?: boolean; clouds?: boolean; wind?: boolean; night?: boolean };
  onPick: (latitude: number, longitude: number) => void;
}

const RADIUS = 1.72;

// Capitales y ciudades principales — labels proyectados sobre el globo
const LABEL_CITIES: Array<{ name: string; lat: number; lon: number }> = [
  { name: 'Montevideo', lat: -34.9, lon: -56.16 },
  { name: 'Buenos Aires', lat: -34.6, lon: -58.38 },
  { name: 'São Paulo', lat: -23.55, lon: -46.63 },
  { name: 'Santiago', lat: -33.45, lon: -70.67 },
  { name: 'Lima', lat: -12.05, lon: -77.04 },
  { name: 'Bogotá', lat: 4.71, lon: -74.07 },
  { name: 'Ciudad de México', lat: 19.43, lon: -99.13 },
  { name: 'Nueva York', lat: 40.71, lon: -74.0 },
  { name: 'Toronto', lat: 43.65, lon: -79.38 },
  { name: 'Londres', lat: 51.5, lon: -0.12 },
  { name: 'Madrid', lat: 40.42, lon: -3.7 },
  { name: 'París', lat: 48.85, lon: 2.35 },
  { name: 'Berlín', lat: 52.52, lon: 13.4 },
  { name: 'Roma', lat: 41.9, lon: 12.5 },
  { name: 'Estambul', lat: 41.01, lon: 28.98 },
  { name: 'El Cairo', lat: 30.04, lon: 31.24 },
  { name: 'Lagos', lat: 6.52, lon: 3.37 },
  { name: 'Ciudad del Cabo', lat: -33.92, lon: 18.42 },
  { name: 'Nairobi', lat: -1.29, lon: 36.82 },
  { name: 'Moscú', lat: 55.76, lon: 37.62 },
  { name: 'Dubái', lat: 25.2, lon: 55.27 },
  { name: 'Mumbai', lat: 19.08, lon: 72.88 },
  { name: 'Delhi', lat: 28.61, lon: 77.21 },
  { name: 'Bangkok', lat: 13.76, lon: 100.5 },
  { name: 'Singapur', lat: 1.35, lon: 103.82 },
  { name: 'Hong Kong', lat: 22.32, lon: 114.17 },
  { name: 'Shanghái', lat: 31.23, lon: 121.47 },
  { name: 'Pekín', lat: 39.9, lon: 116.4 },
  { name: 'Seúl', lat: 37.57, lon: 126.98 },
  { name: 'Tokio', lat: 35.68, lon: 139.69 },
  { name: 'Sídney', lat: -33.87, lon: 151.21 },
];

function createEarthTextures() {
  const loader = new THREE.TextureLoader();
  const load = (url: string) => {
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };
  return {
    map: load('/textures/2k_earth_daymap.webp'),
    bumpMap: loader.load('/textures/earth_bump.webp'),
    specularMap: loader.load('/textures/earth_spec.webp'),
    clouds: load('/textures/2k_earth_clouds.webp'),
    night: load('/textures/2k_earth_nightmap.webp'),
  };
}

// Convención que coincide con el UV mapping de SphereGeometry + textura equirectangular:
// u=0 → lon -180, u=0.5 → lon 0, u=1 → lon 180. Verificado contra THREE.SphereGeometry.
function coordinateVector(latitude: number, longitude: number, radius = RADIUS) {
  const lat = THREE.MathUtils.degToRad(latitude);
  const lon = THREE.MathUtils.degToRad(longitude);
  return new THREE.Vector3(
    radius * Math.cos(lat) * Math.cos(lon),
    radius * Math.sin(lat),
    -radius * Math.cos(lat) * Math.sin(lon)
  );
}

// Load land mask texture for accurate ocean/land detection
let landMaskCanvas: HTMLCanvasElement | null = null;

function loadLandMask() {
  if (landMaskCanvas) return Promise.resolve(landMaskCanvas);
  return new Promise<HTMLCanvasElement>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 2048;
      canvas.height = 1024;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(canvas);
      ctx.drawImage(img, 0, 0);
      landMaskCanvas = canvas;
      resolve(canvas);
    };
    img.onerror = () => {
      // Fallback: create simple mask
      const canvas = document.createElement('canvas');
      canvas.width = 2048;
      canvas.height = 1024;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, 2048, 1024);
      }
      landMaskCanvas = canvas;
      resolve(canvas);
    };
    img.src = '/textures/earth-blue-marble.jpg';
  });
}

async function checkIfLand(lat: number, lon: number): Promise<boolean> {
  if (!landMaskCanvas) await loadLandMask();
  if (!landMaskCanvas) return true; // fallback: allow all

  const canvas = landMaskCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;

  // Convert lat/lon to texture coordinates
  const x = ((lon + 180) / 360) * canvas.width;
  const y = ((90 - lat) / 180) * canvas.height;

  // Sample pixel - land is greenish/brownish, ocean is blue
  const pixel = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
  const [r, g, b] = pixel;

  // If green/earth tone dominates, it's land
  return g > r * 0.8 && g > b * 0.8;
}

export default function OrbitaGlobe({
  latitude,
  longitude,
  windSpeed,
  windDirectionDeg,
  cloudCover,
  layers,
  onPick,
}: OrbitaGlobeProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef(onPick);
  const windRef = useRef({ speed: windSpeed ?? 0, dir: windDirectionDeg ?? 0 });
  const cloudRef = useRef(cloudCover ?? 0);
  const layersRef = useRef(layers ?? {});
  const selectedRef = useRef({ latitude, longitude });
  const globeRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    windRef.current = { speed: windSpeed ?? 0, dir: windDirectionDeg ?? 0 };
    cloudRef.current = cloudCover ?? 0;
    layersRef.current = layers ?? {};
  }, [windSpeed, windDirectionDeg, cloudCover, layers]);

  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

  // fly-to: guardamos el objetivo y el loop lo interpola suave
  const targetRotYRef = useRef<number | null>(null);

  useEffect(() => {
    selectedRef.current = { latitude, longitude };
    targetRotYRef.current = THREE.MathUtils.degToRad(-90 - longitude);
  }, [latitude, longitude]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      host.dataset.webgl = 'unavailable';
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    // Capa de labels de ciudades (HTML overlay, proyectado cada frame)
    const labelLayer = document.createElement('div');
    labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;';
    host.appendChild(labelLayer);
    const labelEls = LABEL_CITIES.map((city) => {
      const el = document.createElement('div');
      el.textContent = city.name;
      el.style.cssText =
        'position:absolute;top:0;left:0;font-size:10px;font-weight:500;letter-spacing:0.05em;' +
        'color:rgba(226,232,240,0.8);text-shadow:0 1px 4px rgba(0,0,0,0.9);white-space:nowrap;' +
        'opacity:0;transition:opacity 0.25s;will-change:transform;';
      labelLayer.appendChild(el);
      return { el, lat: city.lat, lon: city.lon };
    });
    const labelVec = new THREE.Vector3();
    const camDir = new THREE.Vector3();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 8.6);
    const globe = new THREE.Group();
    globeRef.current = globe;
    scene.add(globe);

    const earthTextures = createEarthTextures();
    const earthMat = new THREE.MeshPhongMaterial({
      map: earthTextures.map,
      bumpMap: earthTextures.bumpMap,
      bumpScale: 0.02,
      specularMap: earthTextures.specularMap,
      specular: new THREE.Color('#334455'),
      shininess: 8,
    });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 96, 64), earthMat);
    globe.add(earth);

    // Clouds layer - static relative to globe (no fake drift animation)
    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS * 1.008, 64, 48),
      new THREE.MeshPhongMaterial({
        map: earthTextures.clouds,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      })
    );
    globe.add(clouds);
    const cloudsMesh = clouds;

    // Wind particles — streamlines flowing across the surface
    const WIND_PARTICLES = 260;
    const windPositions = new Float32Array(WIND_PARTICLES * 3);
    const windVelocities: THREE.Vector3[] = [];
    const windGeometry = new THREE.BufferGeometry();
    windGeometry.setAttribute('position', new THREE.BufferAttribute(windPositions, 3));
    const windPoints = new THREE.Points(
      windGeometry,
      new THREE.PointsMaterial({
        color: '#9fd8ff',
        size: 0.014,
        transparent: true,
        opacity: 0.0, // se activa cuando hay datos de viento
        depthWrite: false,
      })
    );
    globe.add(windPoints);
    const windState = { speed: 0, dirRad: 0, last: 0 };

    function seedWindParticles() {
      const golden = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < WIND_PARTICLES; i++) {
        const y = 1 - (i / (WIND_PARTICLES - 1)) * 2;
        const rad = Math.sqrt(1 - y * y);
        const theta = golden * i;
        const p = new THREE.Vector3(Math.cos(theta) * rad, y, Math.sin(theta) * rad).multiplyScalar(
          RADIUS + 0.015
        );
        windPositions[i * 3] = p.x;
        windPositions[i * 3 + 1] = p.y;
        windPositions[i * 3 + 2] = p.z;
        windVelocities[i] = new THREE.Vector3();
      }
      windGeometry.attributes.position.needsUpdate = true;
    }
    seedWindParticles();

    function updateWindParticles(dt: number, speedKmh: number, dirDeg: number) {
      if (!(speedKmh > 0)) {
        (windPoints.material as THREE.PointsMaterial).opacity = 0;
        return;
      }
      (windPoints.material as THREE.PointsMaterial).opacity = Math.min(0.85, 0.25 + speedKmh / 60);
      const dirRad = THREE.MathUtils.degToRad(dirDeg);
      const speed = Math.min(1.6, speedKmh / 40); // escala visual
      for (let i = 0; i < WIND_PARTICLES; i++) {
        const idx = i * 3;
        let px = windPositions[idx];
        let py = windPositions[idx + 1];
        let pz = windPositions[idx + 2];
        // posición normalizada en esfera
        const n = new THREE.Vector3(px, py, pz).normalize();
        // dirección tangente: viento meteorológico (de dónde viene) → invertimos para "hacia dónde va"
        // dirRad: 0=N, 90=E. Vector local: east = (-sin? ) usamos base tangente
        const east = new THREE.Vector3(-n.z, 0, n.x).normalize(); // tangente este
        const north = new THREE.Vector3().crossVectors(n, east).normalize();
        const flow = new THREE.Vector3()
          .addScaledVector(east, Math.sin(dirRad))
          .addScaledVector(north, Math.cos(dirRad));
        const step = flow.multiplyScalar(speed * dt * (RADIUS + 0.015));
        const next = new THREE.Vector3(px + step.x, py + step.y, pz + step.z);
        // si sale de la superficie, re-sembrar en posición aleatoria determinista-ish
        if (Math.abs(next.length() - (RADIUS + 0.015)) > 0.08) {
          const g = Math.PI * (3 - Math.sqrt(5));
          const y =
            (((i * 37 + Math.floor(performance.now() / 4000)) % WIND_PARTICLES) / WIND_PARTICLES) *
              2 -
            1;
          const rad = Math.sqrt(1 - y * y);
          const th = g * i;
          next.set(
            Math.cos(th) * rad * (RADIUS + 0.015),
            y * (RADIUS + 0.015),
            Math.sin(th) * rad * (RADIUS + 0.015)
          );
        } else {
          next.setLength(RADIUS + 0.015);
        }
        windPositions[idx] = next.x;
        windPositions[idx + 1] = next.y;
        windPositions[idx + 2] = next.z;
      }
      windGeometry.attributes.position.needsUpdate = true;
    }

    const gridMaterial = new THREE.LineBasicMaterial({
      color: '#4c8496',
      transparent: true,
      opacity: 0.27,
    });
    for (let latitudeLine = -60; latitudeLine <= 60; latitudeLine += 30) {
      const points: THREE.Vector3[] = [];
      for (let longitudeLine = 0; longitudeLine <= 360; longitudeLine += 3) {
        points.push(coordinateVector(latitudeLine, longitudeLine, RADIUS + 0.008));
      }
      globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMaterial));
    }
    for (let longitudeLine = 0; longitudeLine < 180; longitudeLine += 30) {
      const points: THREE.Vector3[] = [];
      for (let latitudeLine = -90; latitudeLine <= 90; latitudeLine += 3) {
        points.push(coordinateVector(latitudeLine, longitudeLine, RADIUS + 0.008));
      }
      globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMaterial));
    }

    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(RADIUS + 0.09, 64, 48),
        new THREE.ShaderMaterial({
          transparent: true,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          vertexShader:
            'varying vec3 vNormal; void main(){vNormal=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
          fragmentShader:
            'varying vec3 vNormal; void main(){float intensity=pow(0.72-dot(vNormal,vec3(0.0,0.0,1.0)),2.2); gl_FragColor=vec4(0.15,0.35,0.55,1.0)*intensity*0.45;}',
        })
      )
    );

    scene.add(new THREE.AmbientLight('#a4c4d4', 1.45));
    const keyLight = new THREE.DirectionalLight('#f7d8aa', 3.2);
    keyLight.position.set(-3, 4, 5);
    scene.add(keyLight);

    const starPositions = new Float32Array(900 * 3);
    for (let index = 0; index < starPositions.length; index += 3) {
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      starPositions[index] = (Math.random() - 0.5) * 18;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      starPositions[index + 1] = (Math.random() - 0.5) * 10;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      starPositions[index + 2] = -2 - Math.random() * 8;
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    scene.add(
      new THREE.Points(
        starGeometry,
        new THREE.PointsMaterial({
          color: '#a8c7d4',
          size: 0.012,
          transparent: true,
          opacity: 0.68,
        })
      )
    );

    const resize = () => {
      const width = host.clientWidth || 1;
      const height = host.clientHeight || 1;
      camera.aspect = width / height;
      camera.position.z = width < 500 ? 9.5 : 8.6;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    globe.rotation.y = THREE.MathUtils.degToRad(-90 - selectedRef.current.longitude);

    // Interacción / idle-rotate / fly-to
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastInteract = performance.now();
    const markInteract = () => {
      lastInteract = performance.now();
    };
    const onDoubleClick = () => {
      markInteract();
      globe.rotation.x = 0;
      applyZoom(MAX_DIST / cameraDist); // zoom out suave
      cameraDist = MAX_DIST;
      targetRotYRef.current = THREE.MathUtils.degToRad(-90 - selectedRef.current.longitude);
    };
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    let dragging = false;
    let moved = false;
    let previousX = 0;
    let previousY = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    // Zoom state
    let cameraDist = camera.position.z;
    const MIN_DIST = 4.1; // no acercar tanto que la textura 2k se pixele
    const MAX_DIST = 9.8;
    const applyZoom = (factor: number) => {
      cameraDist = THREE.MathUtils.clamp(cameraDist * factor, MIN_DIST, MAX_DIST);
      camera.position.z = cameraDist;
      camera.updateProjectionMatrix();
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      markInteract();
      applyZoom(Math.exp(event.deltaY * 0.0012));
    };

    // Pinch-to-zoom: track active pointers
    const activePointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    const onPointerDownMulti = (event: PointerEvent) => {
      onPointerDown(event);
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activePointers.size === 2) {
        const [a, b] = [...activePointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        dragging = false; // pinch no rota
      }
    };
    const onPointerMoveMulti = (event: PointerEvent) => {
      if (activePointers.has(event.pointerId)) {
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
      if (activePointers.size === 2 && pinchDist > 0) {
        markInteract();
        const [a, b] = [...activePointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 0 && pinchDist > 0) applyZoom(pinchDist / d);
        pinchDist = d;
        return; // no rotar durante pinch
      }
      onPointerMove(event);
    };
    const onPointerUpMulti = (event: PointerEvent) => {
      activePointers.delete(event.pointerId);
      if (activePointers.size < 2) pinchDist = 0;
      if (activePointers.size === 0) onPointerUp(event);
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (event: PointerEvent) => {
      markInteract();
      targetRotYRef.current = null; // el usuario toma el control — cancela fly-to pendiente
      dragging = true;
      moved = false;
      previousX = pointerDownX = event.clientX;
      previousY = pointerDownY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (dragging) markInteract();
      if (!dragging) return;
      const dx = event.clientX - previousX;
      const dy = event.clientY - previousY;
      if (Math.hypot(event.clientX - pointerDownX, event.clientY - pointerDownY) > 4) moved = true;
      globe.rotation.y += dx * 0.005;
      globe.rotation.x = THREE.MathUtils.clamp(globe.rotation.x + dy * 0.004, -1.15, 1.15);
      previousX = event.clientX;
      previousY = event.clientY;
    };
    const onPointerUp = async (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (moved) return;
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(earth)[0];
      if (!hit) return;
      const point = globe.worldToLocal(hit.point.clone()).normalize();
      const nextLatitude = THREE.MathUtils.radToDeg(
        Math.asin(THREE.MathUtils.clamp(point.y, -1, 1))
      );
      // inversa de coordinateVector: x=coslat·coslon, z=-coslat·sinlon
      const nextLongitude = THREE.MathUtils.radToDeg(Math.atan2(-point.z, point.x));

      // Cualquier punto del planeta es válido — tierra u océano
      pickRef.current(nextLatitude, nextLongitude);
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDownMulti);
    renderer.domElement.addEventListener('pointermove', onPointerMoveMulti);
    renderer.domElement.addEventListener('pointerup', onPointerUpMulti);
    renderer.domElement.addEventListener('pointercancel', onPointerUpMulti);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    let frame = 0;
    let lastT = performance.now();
    const animate = () => {
      frame = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;

      // Fly-to: interpola la rotación hacia el objetivo con easing
      const targetRot = targetRotYRef.current;
      if (targetRot !== null && globe) {
        let delta = targetRot - globe.rotation.y;
        // camino más corto
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        globe.rotation.y += delta * Math.min(1, dt * 3.2);
        if (Math.abs(delta) < 0.002) targetRotYRef.current = null;
      } else if (!dragging && !reducedMotion && now - lastInteract > 7000) {
        // idle auto-rotate lento — como Windy
        globe.rotation.y += dt * 0.03;
      }

      // Capas estilo Google Earth
      const L = layersRef.current;
      earthMat.bumpScale +=
        ((L.relieve === false ? 0 : 0.02) - earthMat.bumpScale) * Math.min(1, dt * 6);
      earthMat.map = L.night ? earthTextures.night : earthTextures.map;
      cloudsMesh.visible = L.clouds !== false;
      windPoints.visible = L.wind !== false;

      // Nubes: opacidad ligada a nubosidad real (0-100%)
      const cover = THREE.MathUtils.clamp((cloudRef.current ?? 0) / 100, 0, 1);
      const cloudMat = clouds.material as THREE.MeshPhongMaterial;
      const targetOpacity = cloudsMesh.visible ? 0.12 + cover * 0.55 : 0;
      cloudMat.opacity += (targetOpacity - cloudMat.opacity) * Math.min(1, dt * 2);

      // Labels de ciudades: proyectar lat/lon → pantalla, ocultar las del lado oculto
      camDir.copy(camera.position).normalize();
      const vw = host.clientWidth || 1;
      const vh = host.clientHeight || 1;
      for (const { el, lat, lon } of labelEls) {
        labelVec.copy(coordinateVector(lat, lon, RADIUS + 0.02));
        globe.localToWorld(labelVec);
        const facing = labelVec.clone().normalize().dot(camDir);
        const ndc = labelVec.clone().project(camera);
        const behind =
          facing < 0.12 || ndc.z > 1 || Math.abs(ndc.x) > 1.15 || Math.abs(ndc.y) > 1.15;
        if (behind) {
          el.style.opacity = '0';
          continue;
        }
        const x = (ndc.x * 0.5 + 0.5) * vw;
        const y = (-ndc.y * 0.5 + 0.5) * vh;
        const fade = THREE.MathUtils.clamp((facing - 0.12) * 3, 0, 1);
        const zoomBoost = THREE.MathUtils.clamp((9 - cameraDist) / 5, 0.55, 1);
        el.style.opacity = String(fade * 0.85);
        el.style.fontSize = `${10 * zoomBoost}px`;
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%,-140%)`;
      }

      updateWindParticles(dt, windRef.current.speed, windRef.current.dir);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDownMulti);
      renderer.domElement.removeEventListener('pointermove', onPointerMoveMulti);
      renderer.domElement.removeEventListener('pointerup', onPointerUpMulti);
      renderer.domElement.removeEventListener('pointercancel', onPointerUpMulti);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      globe.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.Line ||
          object instanceof THREE.Points
        ) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach((item) => item.dispose());
          else object.material.dispose();
        }
      });
      renderer.dispose();
      Object.values(earthTextures).forEach((t) => t.dispose());
      renderer.domElement.remove();
      labelLayer.remove();
      globeRef.current = null;
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={styles.globeCanvasHost}
      role="img"
      aria-label={
        'Globo interactivo. Coordenadas seleccionadas: ' +
        latitude.toFixed(2) +
        ', ' +
        longitude.toFixed(2) +
        '. Arrastrá para girar y tocá el globo para consultar otro punto.'
      }
    />
  );
}
