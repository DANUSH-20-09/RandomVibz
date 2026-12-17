import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RV_COLORS, cn } from './tokens';

export interface AmbientGlassSceneProps {
  variant?: 'hero' | 'matching';
  className?: string;
}

function canUseWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Minimal Three.js glass geometry backdrop designed exclusively for Landing & Matching screens.
 * Never mounted during active WebRTC video calls; degrades gracefully to CSS orbs when WebGL is unavailable.
 */
export function AmbientGlassScene({ variant = 'hero', className }: AmbientGlassSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !canUseWebGL()) return;

    let frameId = 0;
    let disposed = false;

    try {
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || 520;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(0, 0, variant === 'matching' ? 6.2 : 7.2);

      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 0);

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const ambientLight = new THREE.AmbientLight(0xffffff, 1.15);
      scene.add(ambientLight);

      const keyLight = new THREE.DirectionalLight(0xf4f1eb, 1.7);
      keyLight.position.set(5, 6, 7);
      scene.add(keyLight);

      const accentLight = new THREE.PointLight(RV_COLORS.accent, 2.8, 18);
      accentLight.position.set(-4, -2, 4);
      scene.add(accentLight);

      const group = new THREE.Group();
      scene.add(group);

      const glassMaterial = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#FFFFFF'),
        roughness: 0.16,
        metalness: 0.04,
        transmission: 0.65,
        transparent: true,
        opacity: 0.78,
        ior: 1.45,
        thickness: 0.9,
      });

      const creamMaterial = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(RV_COLORS.cream),
        roughness: 0.24,
        metalness: 0.02,
        transparent: true,
        opacity: 0.85,
      });

      const accentMaterial = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(RV_COLORS.accent),
        roughness: 0.2,
        metalness: 0.08,
        transparent: true,
        opacity: 0.42,
      });

      const torusGeo = new THREE.TorusGeometry(variant === 'matching' ? 1.35 : 1.55, 0.24, 24, 72);
      const torus = new THREE.Mesh(torusGeo, glassMaterial);
      torus.position.set(variant === 'matching' ? 0 : 1.85, variant === 'matching' ? 0.1 : 0.2, -0.4);
      torus.rotation.set(0.45, -0.3, 0);
      group.add(torus);

      const prismGeo = new THREE.IcosahedronGeometry(variant === 'matching' ? 0.65 : 0.8, 0);
      const prism = new THREE.Mesh(prismGeo, accentMaterial);
      prism.position.set(variant === 'matching' ? -1.45 : -2.1, -0.55, 0.35);
      group.add(prism);

      const pearlGeo = new THREE.SphereGeometry(0.55, 32, 32);
      const pearl = new THREE.Mesh(pearlGeo, creamMaterial);
      pearl.position.set(variant === 'matching' ? 1.6 : 0.3, variant === 'matching' ? -0.6 : 1.35, -0.8);
      group.add(pearl);

      let pointerX = 0;
      let pointerY = 0;

      const handlePointerMove = (e: MouseEvent) => {
        pointerX = (e.clientX / window.innerWidth - 0.5) * 0.35;
        pointerY = (e.clientY / window.innerHeight - 0.5) * 0.35;
      };

      const handleResize = () => {
        if (!container || disposed) return;
        const nextW = container.clientWidth || window.innerWidth;
        const nextH = container.clientHeight || 520;
        camera.aspect = nextW / nextH;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, nextH);
      };

      window.addEventListener('mousemove', handlePointerMove, { passive: true });
      window.addEventListener('resize', handleResize);

      let lastTick = performance.now();
      const animate = (now: number) => {
        if (disposed) return;
        frameId = requestAnimationFrame(animate);
        const dt = Math.min((now - lastTick) / 1000, 0.05);
        lastTick = now;

        torus.rotation.x += dt * 0.16;
        torus.rotation.y += dt * 0.24;
        prism.rotation.y -= dt * 0.28;
        prism.rotation.z += dt * 0.14;
        pearl.position.y += Math.sin(now * 0.0012) * 0.0015;

        group.rotation.y += (pointerX - group.rotation.y) * 0.04;
        group.rotation.x += (-pointerY - group.rotation.x) * 0.04;

        renderer.render(scene, camera);
      };

      frameId = requestAnimationFrame(animate);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.removeEventListener('mousemove', handlePointerMove);
        window.removeEventListener('resize', handleResize);

        torusGeo.dispose();
        prismGeo.dispose();
        pearlGeo.dispose();
        glassMaterial.dispose();
        creamMaterial.dispose();
        accentMaterial.dispose();
        renderer.dispose();

        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    } catch {
      // Fall back silently to the CSS glass orb layer below
    }
  }, [variant]);

  return (
    <div
      aria-hidden="true"
      data-testid="ambient-glass-scene"
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
    >
      {/* Always render subtle CSS light glass orbs beneath or as reduced-motion fallback */}
      <div className="absolute -top-24 -left-20 h-72 w-72 rounded-full bg-cream/90 blur-3xl animate-float-slow" />
      <div className="absolute top-1/4 -right-16 h-80 w-80 rounded-full bg-accent-200/45 blur-3xl animate-float" />
      <div className="absolute bottom-4 left-1/3 h-64 w-64 rounded-full bg-white/70 blur-3xl" />

      <div ref={containerRef} className="absolute inset-0" />
    </div>
  );
}

export default AmbientGlassScene;
