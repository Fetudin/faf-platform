import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

// Shimmer while the file loads, then a soft wipe and zoom-out.
export default function ImageReveal({ src, alt = '', className = '', eager }) {
  const still = useReducedMotion();
  const [ready, setReady] = useState(false);
  return (
    <span className={`lx-reveal ${ready ? 'ready' : ''} ${className}`}>
      <motion.img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} onLoad={() => setReady(true)} onError={() => setReady(true)}
        ref={(el) => { if (el && el.complete && !ready) setReady(true); }}
        initial={still ? false : { opacity: 0, scale: 1.12, clipPath: 'inset(12% 0% 0% 0%)' }}
        animate={ready ? { opacity: 1, scale: 1, clipPath: 'inset(0% 0% 0% 0%)' } : undefined}
        transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }} />
    </span>
  );
}
