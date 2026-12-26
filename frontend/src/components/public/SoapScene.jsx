// Real-time 3D stand-in for MUGO soap photography. Brand is pressed into the bar with a bump map.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function useStamp() {
  const tex = useMemo(() => {
    const draw = (bg, ink) => {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 640;
      const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, 1024, 640);
      g.strokeStyle = ink; g.lineWidth = 12;
      g.beginPath(); g.ellipse(512, 320, 400, 210, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = ink; g.font = '700 190px Georgia, serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('MUGO', 512, 330);
      return new THREE.CanvasTexture(c);
    };
    const color = draw('#e9dcbc', '#c4ab74');
    color.colorSpace = THREE.SRGBColorSpace;
    return { color, bump: draw('#ffffff', '#000000') };
  }, []);
  useEffect(() => () => { tex.color.dispose(); tex.bump.dispose(); }, [tex]);
  return tex;
}

// Box with rounded corners and a slightly domed top, like a moulded bar.
function useBarGeometry() {
  const geo = useMemo(() => {
    const w = 3.2; const h = 0.95; const d = 2; const r = 0.42;
    const g = new THREE.BoxGeometry(w, h, d, 64, 24, 48);
    const pos = g.attributes.position;
    const v = new THREE.Vector3(); const core = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i);
      core.set(
        THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r),
        THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r),
        THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r),
      );
      v.sub(core).normalize().multiplyScalar(r).add(core);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

function Bar({ angle, spin }) {
  const ref = useRef(null);
  const geo = useBarGeometry();
  const stamp = useStamp();
  useFrame((state, dt) => {
    const m = ref.current;
    const sway = spin ? Math.sin(state.clock.elapsedTime * 0.5) * 0.25 : 0;
    const k = 1 - Math.exp(-dt * 4);
    m.rotation.x += (angle.x - m.rotation.x) * k;
    m.rotation.y += (angle.y + sway - m.rotation.y) * k;
  });
  const soap = { color: '#e9dcbc', roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: '#fff3d6' };
  return (
    <group ref={ref}>
      <mesh geometry={geo}><meshPhysicalMaterial {...soap} /></mesh>
      {/* stamped face, sits on the flat part of the top */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.4765, 0]}>
        <planeGeometry args={[2.34, 1.16]} />
        <meshPhysicalMaterial {...soap} color="#ffffff" map={stamp.color} bumpMap={stamp.bump} bumpScale={6} />
      </mesh>
    </group>
  );
}

export default function SoapScene({ angle, spin }) {
  return (
    <Canvas camera={{ position: [0, 0.4, 5.2], fov: 38 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 5, 4]} intensity={1.7} />
      <directionalLight position={[-5, 1, -2]} intensity={0.8} color="#ffe2b8" />
      <Bar angle={angle} spin={spin} />
    </Canvas>
  );
}
