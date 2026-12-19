import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Float, Stars, MeshDistortMaterial, OrbitControls } from '@react-three/drei'

function Core() {
  const ref = useRef()
  useFrame((_, d) => { ref.current.rotation.y += d * 0.25; ref.current.rotation.x += d * 0.08 })
  return (
    <Float speed={2} floatIntensity={1.2}>
      <mesh ref={ref}>
        <icosahedronGeometry args={[1.2, 4]} />
        <MeshDistortMaterial color="#1d4ed8" emissive="#0b3b9e" emissiveIntensity={0.7}
          roughness={0.2} metalness={0.8} distort={0.35} speed={2} />
      </mesh>
    </Float>
  )
}

function Rings() {
  const a = useRef(), b = useRef()
  useFrame((_, d) => { a.current.rotation.z += d * 0.3; b.current.rotation.z -= d * 0.2 })
  return (
    <>
      <mesh ref={a} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[2.1, 0.012, 16, 220]} /><meshBasicMaterial color="#22d3ee" />
      </mesh>
      <mesh ref={b} rotation={[Math.PI / 1.8, 0.4, 0]}>
        <torusGeometry args={[2.6, 0.01, 16, 220]} /><meshBasicMaterial color="#8b5cf6" />
      </mesh>
    </>
  )
}

function Crates({ count = 16 }) {
  const group = useRef()
  const items = useMemo(() => Array.from({ length: count }, (_, i) => {
    const ang = (i / count) * Math.PI * 2
    const r = 3 + (i % 3) * 0.35
    return { pos: [Math.cos(ang) * r, (Math.random() - 0.5) * 1.6, Math.sin(ang) * r], s: 0.14 + Math.random() * 0.14 }
  }), [count])
  useFrame((_, d) => { group.current.rotation.y += d * 0.15 })
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <mesh key={i} position={it.pos}>
          <boxGeometry args={[it.s, it.s, it.s]} />
          <meshStandardMaterial color="#60a5fa" emissive="#2563eb" emissiveIntensity={0.9} metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

export default function HeroScene() {
  return (
    <Canvas camera={{ position: [0, 0, 6.2], fov: 50 }} dpr={[1, 1.5]}>
      <ambientLight intensity={0.5} />
      <pointLight position={[5, 4, 5]} intensity={60} color="#22d3ee" />
      <pointLight position={[-5, -3, 3]} intensity={50} color="#8b5cf6" />
      <Stars radius={40} depth={30} count={1200} factor={3} fade speed={1} />
      <Core /><Rings /><Crates />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.6} />
    </Canvas>
  )
}