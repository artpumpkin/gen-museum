import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function ribbonGeometry() {
  const segments = 640;
  const positions: number[] = [];
  const indices: number[] = [];
  const center = (t: number) => {
    const radius = 1.46 + 0.48 * Math.cos(3 * t);
    return new THREE.Vector3(radius * Math.cos(2 * t), radius * Math.sin(2 * t), 0.84 * Math.sin(3 * t));
  };
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const p = center(t);
    const tangent = center(t + 0.0001).sub(center(t - 0.0001)).normalize();
    const normal = p.clone().normalize().cross(tangent).normalize();
    const binormal = tangent.clone().cross(normal).normalize();
    const twist = t * 1.5 + Math.sin(t * 3) * 0.3;
    const edge = normal.multiplyScalar(Math.cos(twist)).add(binormal.multiplyScalar(Math.sin(twist)));
    for (let j = 0; j <= 8; j++) {
      const v = j / 8 - 0.5;
      const point = p.clone().addScaledVector(edge, v * 0.68);
      // A slightly cupped paper ribbon catches the light along its edges.
      point.addScaledVector(tangent.clone().cross(edge), Math.pow(v * 2, 2) * 0.055);
      positions.push(point.x, point.y, point.z);
    }
    if (i < segments) {
      for (let j = 0; j < 8; j++) {
        const a = i * 9 + j;
        indices.push(a, a + 9, a + 1, a + 1, a + 9, a + 10);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export default function HeroScene() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 100);
    camera.position.set(0, 0, 8.8);
    const sculpture = new THREE.Group();
    sculpture.rotation.set(0.5, -0.3, -0.1);
    scene.add(sculpture);
    const paper = new THREE.MeshStandardMaterial({ color: '#bc3f22', side: THREE.DoubleSide, roughness: 0.58, metalness: 0.08 });
    const ribbon = new THREE.Mesh(ribbonGeometry(), paper);
    sculpture.add(ribbon);

    // Hairline contours make the mathematical surface legible, like an etching.
    const contourMaterial = new THREE.LineBasicMaterial({ color: '#7f291a', transparent: true, opacity: 0.22 });
    const surface = ribbon.geometry.getAttribute('position');
    for (let j = 0; j <= 8; j += 2) {
      const points: THREE.Vector3[] = [];
      for (let i = 0; i <= 640; i++) points.push(new THREE.Vector3().fromBufferAttribute(surface, i * 9 + j));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), contourMaterial);
      sculpture.add(line);
    }
    const orbitMaterial = new THREE.MeshStandardMaterial({ color: '#d2724e', roughness: 0.65 });
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.005, 5, 200), orbitMaterial);
    orbit.rotation.set(1.15, 0.55, 0.28);
    sculpture.add(orbit);
    scene.add(new THREE.AmbientLight('#eee3cd', 2.3));
    const light = new THREE.DirectionalLight('#fff8e7', 5.3);
    light.position.set(-3, 5, 5);
    scene.add(light);
    const fill = new THREE.DirectionalLight('#e4aa75', 2);
    fill.position.set(3, -3, 1);
    scene.add(fill);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = true;
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let previousTime = performance.now();
    let elapsed = 0;
    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.position.z = width < 450 ? 10.5 : 8.8;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const move = (event: PointerEvent) => {
      if (reducedMotion.matches) return;
      const box = host.getBoundingClientRect();
      pointerX = ((event.clientX - box.left) / box.width - 0.5) * 0.45;
      pointerY = ((event.clientY - box.top) / box.height - 0.5) * 0.2;
    };
    const leave = () => { pointerX = 0; pointerY = 0; };
    const draw = (time: number) => {
      frame = window.requestAnimationFrame(draw);
      const delta = Math.min((time - previousTime) / 1000, 0.05);
      previousTime = time;
      if (!active || document.hidden || reducedMotion.matches) return;
      if (!reducedMotion.matches) {
        elapsed += delta;
        sculpture.rotation.y += (elapsed * 0.075 + pointerX - sculpture.rotation.y) * 0.035;
        sculpture.rotation.x += (0.5 + pointerY - sculpture.rotation.x) * 0.04;
        sculpture.rotation.z = -0.1 + Math.sin(elapsed * 0.14) * 0.09;
      }
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const visibility = new IntersectionObserver(([entry]) => { active = entry.isIntersecting; });
    visibility.observe(host);
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);
    resize();
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', leave);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) object.geometry.dispose();
      });
      paper.dispose();
      contourMaterial.dispose();
      orbitMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div className="hero-scene" ref={hostRef} aria-hidden="true">
    {fallback && <div className="sculpture-fallback"><i /><i /><i /><i /><i /><i /><i /></div>}
  </div>;
}
