import { Component, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bounds, Center, OrbitControls, useGLTF } from '@react-three/drei';

function Model({ url }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} />;
}

class Guard extends Component {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <div style={{ padding: 20, opacity: 0.7 }}>The 3D model could not be loaded.</div> : this.props.children; }
}

// url must point to a .glb file
export default function ProductViewer3D({ url, height = 420 }) {
  return (
    <div style={{ position: 'relative', height, borderRadius: 16, overflow: 'hidden', background: 'radial-gradient(circle at 50% 40%, rgba(95,212,228,.18), rgba(8,34,42,.85))' }}>
      <Guard>
        <Canvas camera={{ position: [2.6, 1.6, 3.2], fov: 40 }} dpr={[1, 1.5]}>
          <ambientLight intensity={0.9} />
          <hemisphereLight intensity={0.6} groundColor="#08222a" />
          <directionalLight position={[4, 6, 5]} intensity={1.6} />
          <directionalLight position={[-4, 2, -3]} intensity={0.7} />
          <Suspense fallback={null}>
            <Bounds fit clip observe margin={1.3}><Center><Model url={url} /></Center></Bounds>
          </Suspense>
          <OrbitControls makeDefault enablePan={false} autoRotate autoRotateSpeed={1.2} />
        </Canvas>
      </Guard>
      <span style={{ position: 'absolute', left: 14, bottom: 10, fontSize: 12, color: '#a9c3ca', pointerEvents: 'none' }}>Drag to rotate, scroll to zoom</span>
    </div>
  );
}