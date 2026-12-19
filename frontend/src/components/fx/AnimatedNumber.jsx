import { useEffect, useRef } from 'react'
import { animate } from 'framer-motion'

export default function AnimatedNumber({ value = 0, format = (v) => Math.round(v).toLocaleString() }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = animate(0, value, {
      duration: 1.4, ease: 'easeOut',
      onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v) },
    })
    return () => c.stop()
  }, [value])
  return <span ref={ref}>{format(0)}</span>
}