'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import styles from './OrbitaExperience.module.css';

interface OrbitaGlobeProps {
  latitude: number;
  longitude: number;
  onPick: (latitude: number, longitude: number) => void;
}

const RADIUS = 1.72;

function createEarthTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) return new THREE.CanvasTexture(canvas);

  const ocean = context.createLinearGradient(0, 0, 0, canvas.height);
  ocean.addColorStop(0, '#102c43');
  ocean.addColorStop(0.48, '#071b2d');
  ocean.addColorStop(1, '#0e3045');
  context.fillStyle = ocean;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const landShapes = [
    [
      [-168, 71],
      [-145, 72],
      [-126, 55],
      [-124, 40],
      [-112, 30],
      [-100, 20],
      [-84, 10],
      [-78, 25],
      [-82, 35],
      [-68, 48],
      [-58, 53],
      [-80, 61],
      [-98, 72],
      [-125, 75],
    ],
    [
      [-81, 12],
      [-70, 8],
      [-60, -3],
      [-51, -12],
      [-45, -23],
      [-52, -35],
      [-67, -55],
      [-74, -42],
      [-78, -20],
    ],
    [
      [-11, 71],
      [8, 70],
      [27, 60],
      [43, 56],
      [51, 45],
      [38, 37],
      [30, 31],
      [34, 19],
      [22, 9],
      [14, -2],
      [4, 4],
      [-8, 16],
      [-16, 34],
      [-10, 49],
    ],
    [
      [-17, 36],
      [3, 37],
      [29, 30],
      [40, 12],
      [34, -5],
      [24, -19],
      [17, -34],
      [2, -35],
      [-10, -12],
      [-16, 10],
    ],
    [
      [39, 70],
      [68, 73],
      [99, 63],
      [128, 59],
      [151, 49],
      [164, 59],
      [151, 70],
      [117, 75],
      [83, 73],
    ],
    [
      [40, 56],
      [60, 52],
      [82, 43],
      [100, 34],
      [116, 23],
      [126, 9],
      [112, -1],
      [101, 8],
      [85, 7],
      [73, 19],
      [58, 22],
      [48, 34],
    ],
    [
      [68, 24],
      [88, 22],
      [92, 8],
      [80, 6],
      [72, 14],
    ],
    [
      [112, -11],
      [132, -10],
      [153, -26],
      [146, -40],
      [126, -43],
      [114, -27],
    ],
    [
      [-9, 59],
      [-5, 58],
      [-4, 51],
      [-8, 50],
    ],
    [
      [47, -13],
      [51, -13],
      [50, -25],
      [46, -25],
    ],
    [
      [130, 33],
      [142, 42],
      [146, 36],
      [137, 31],
    ],
  ];

  const project = (longitude: number, latitude: number) => ({
    x: ((longitude + 180) / 360) * canvas.width,
    y: ((90 - latitude) / 180) * canvas.height,
  });

  context.fillStyle = '#28725f';
  context.strokeStyle = 'rgba(120, 221, 184, 0.28)';
  context.lineWidth = 1.2;
  landShapes.forEach((shape) => {
    context.beginPath();
    shape.forEach(([longitude, latitude], index) => {
      const point = project(longitude, latitude);
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.closePath();
    context.fill();
    context.stroke();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function coordinateVector(latitude: number, longitude: number, radius = RADIUS) {
  const lat = THREE.MathUtils.degToRad(latitude);
  const lon = THREE.MathUtils.degToRad(longitude);
  return new THREE.Vector3(
    -radius * Math.cos(lat) * Math.sin(lon),
    radius * Math.sin(lat),
    radius * Math.cos(lat) * Math.cos(lon)
  );
}

export default function OrbitaGlobe({ latitude, longitude, onPick }: OrbitaGlobeProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef(onPick);
  const selectedRef = useRef({ latitude, longitude });
  const globeRef = useRef<THREE.Group | null>(null);
  const markerRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    selectedRef.current = { latitude, longitude };
    const point = coordinateVector(latitude, longitude, RADIUS + 0.045);
    markerRef.current?.position.copy(point);
    markerRef.current?.lookAt(point.clone().multiplyScalar(2));
    if (globeRef.current) globeRef.current.rotation.y = THREE.MathUtils.degToRad(longitude);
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

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 8.6);
    const globe = new THREE.Group();
    globeRef.current = globe;
    scene.add(globe);

    const earthTexture = createEarthTexture();
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 96, 64),
      new THREE.MeshPhongMaterial({
        map: earthTexture,
        shininess: 14,
        specular: new THREE.Color('#58b8c9'),
      })
    );
    globe.add(earth);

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

    const marker = new THREE.Group();
    markerRef.current = marker;
    marker.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.047, 16, 16),
        new THREE.MeshBasicMaterial({ color: '#f7c77b' })
      ),
      new THREE.Mesh(
        new THREE.RingGeometry(0.07, 0.1, 40),
        new THREE.MeshBasicMaterial({
          color: '#f7c77b',
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        })
      )
    );
    globe.add(marker);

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
            'varying vec3 vNormal; void main(){float intensity=pow(0.72-dot(vNormal,vec3(0.0,0.0,1.0)),2.2); gl_FragColor=vec4(0.18,0.68,0.78,1.0)*intensity*0.72;}',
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

    const initialPoint = coordinateVector(
      selectedRef.current.latitude,
      selectedRef.current.longitude,
      RADIUS + 0.045
    );
    marker.position.copy(initialPoint);
    marker.lookAt(initialPoint.clone().multiplyScalar(2));
    globe.rotation.y = THREE.MathUtils.degToRad(selectedRef.current.longitude);

    let dragging = false;
    let moved = false;
    let previousX = 0;
    let previousY = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      moved = false;
      previousX = pointerDownX = event.clientX;
      previousY = pointerDownY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - previousX;
      const dy = event.clientY - previousY;
      if (Math.hypot(event.clientX - pointerDownX, event.clientY - pointerDownY) > 4) moved = true;
      globe.rotation.y += dx * 0.005;
      globe.rotation.x = THREE.MathUtils.clamp(globe.rotation.x + dy * 0.004, -1.15, 1.15);
      previousX = event.clientX;
      previousY = event.clientY;
    };
    const onPointerUp = (event: PointerEvent) => {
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
      const nextLongitude = THREE.MathUtils.radToDeg(Math.atan2(-point.x, point.z));
      pickRef.current(nextLatitude, nextLongitude);
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      marker.children[1].rotation.z += 0.006;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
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
      earthTexture.dispose();
      renderer.domElement.remove();
      globeRef.current = null;
      markerRef.current = null;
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
