import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Html, Edges } from '@react-three/drei'
import * as THREE from 'three'
import { COLORS, STATUS_TEXT, statusOf, fillOf } from './warehouseData'

const PER_RACK = 12, COLS = 4, LEVEL_H = 0.95, SLOT_W = 0.75, RACK_X = 3.7, RACK_Z = 3.4
const SHELF = (l) => 0.08 + l * LEVEL_H

function layout(items) {
  const list = items.slice(0, 96)
  const racks = Math.max(1, Math.ceil(list.length / PER_RACK))
  const perRow = Math.min(4, racks)
  const rows = Math.ceil(racks / perRow)
  const ox = -((perRow - 1) * RACK_X) / 2
  const oz = -((rows - 1) * RACK_Z) / 2
  const rackPos = Array.from({ length: racks }, (_, i) => [ox + (i % perRow) * RACK_X, 0, oz + Math.floor(i / perRow) * RACK_Z])
  const slots = list.map((item, j) => {
    const r = Math.floor(j / PER_RACK)
    const k = j % PER_RACK
    const col = k % COLS
    const lvl = Math.floor(k / COLS)
    const rp = rackPos[r]
    return { item, pos: [rp[0] + (col - (COLS - 1) / 2) * SLOT_W, SHELF(lvl) + 0.03, rp[2]] }
  })
  return { rackPos, slots, size: Math.max(perRow * RACK_X, rows * RACK_Z) + 8 }
}

function Rack({ pos }) {
  const w = COLS * SLOT_W + 0.1
  const H = 3 * LEVEL_H + 0.12
  const posts = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
  return (
    <group position={pos}>
      {posts.map(([sx, sz], i) => (
        <mesh key={i} position={[(sx * w) / 2, H / 2, sz * 0.4]}>
          <boxGeometry args={[0.05, H, 0.05]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
      {[0, 1, 2, 3].map((l) => (
        <mesh key={l} position={[0, SHELF(l), 0]}>
          <boxGeometry args={[w, 0.05, 0.85]} />
          <meshStandardMaterial color="#0f1f4a" emissive="#1d4ed8" emissiveIntensity={0.25} metalness={0.6} roughness={0.4} />
          <Edges color="#22d3ee" threshold={15} />
        </mesh>
      ))}
    </group>
  )
}

function Slot({ item, pos, selected, onSelect }) {
  const grp = useRef()
  const mat = useRef()
  const [hover, setHover] = useState(false)
  const st = statusOf(item)
  const h = 0.12 + 0.62 * fillOf(item)
  const color = COLORS[st]
  const active = hover || selected

  useFrame((state, d) => {
    if (grp.current) {
      const target = active ? 1.07 : 1
      grp.current.scale.y = THREE.MathUtils.lerp(grp.current.scale.y, target, Math.min(1, d * 6))
    }
    if (mat.current) {
      if (st === 'critical' && !active) mat.current.emissiveIntensity = 0.55 + 0.35 * Math.sin(state.clock.elapsedTime * 4)
      else mat.current.emissiveIntensity = THREE.MathUtils.lerp(mat.current.emissiveIntensity, active ? 1.1 : 0.4, Math.min(1, d * 8))
    }
  })

  return (
    <group position={pos}>
      <group ref={grp} scale={[1, 0.001, 1]}>
        <mesh
          position={[0, h / 2, 0]}
          onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer' }}
          onPointerOut={() => { setHover(false); document.body.style.cursor = 'auto' }}
          onClick={(e) => { e.stopPropagation(); onSelect(item.id) }}
        >
          <boxGeometry args={[0.6, h, 0.62]} />
          <meshStandardMaterial ref={mat} color={color} emissive={color} emissiveIntensity={0.4} metalness={0.5} roughness={0.35} />
          {selected && <Edges color="#ffffff" threshold={15} />}
        </mesh>
      </group>
      {hover && (
        <Html position={[0, h + 0.3, 0]} center distanceFactor={9} style={{ pointerEvents: 'none' }}>
          <div className="w3-tip">
            <b>{item.name}</b>
            <span>{item.qty.toLocaleString()} {item.unit} · {STATUS_TEXT[st]}</span>
          </div>
        </Html>
      )}
    </group>
  )
}

export default function WarehouseScene({ items, selectedId, onSelect }) {
  const { rackPos, slots, size } = useMemo(() => layout(items), [items])
  return (
    <Canvas camera={{ position: [9, 7.5, 11], fov: 45 }} dpr={[1, 1.5]} onPointerMissed={() => onSelect(null)}>
      <ambientLight intensity={0.65} />
      <directionalLight position={[6, 10, 6]} intensity={1.1} />
      <pointLight position={[-6, 4, -4]} intensity={40} color="#22d3ee" />
      <pointLight position={[6, 3, 6]} intensity={30} color="#8b5cf6" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color="#070d24" metalness={0.3} roughness={0.8} transparent opacity={0.92} />
      </mesh>
      <gridHelper args={[size, Math.round(size), '#1e3a8a', '#0f1f4a']} position={[0, 0, 0]} />

      {rackPos.map((p, i) => <Rack key={i} pos={p} />)}
      {slots.map((s) => (
        <Slot key={s.item.id} item={s.item} pos={s.pos} selected={selectedId === s.item.id} onSelect={onSelect} />
      ))}

      <OrbitControls enablePan={false} minDistance={4} maxDistance={26} maxPolarAngle={Math.PI / 2.05}
        autoRotate={!selectedId} autoRotateSpeed={0.5} target={[0, 1.2, 0]} />
    </Canvas>
  )
}