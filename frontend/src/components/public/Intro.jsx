import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import './intro.css';

// Opening animation: once per visit, click to skip. The page loads underneath, so nothing waits for it.
const seen = () => { try { return !!sessionStorage.getItem('faf-intro'); } catch { return false; } };

export default function Intro() {
  const still = useReducedMotion();
  const [show, setShow] = useState(() => !seen());
  const close = () => { try { sessionStorage.setItem('faf-intro', '1'); } catch { /* private mode */ } setShow(false); };
  useEffect(() => {
    if (!show) return undefined;
    const id = setTimeout(close, 1900);
    return () => clearTimeout(id);
  }, [show]);
  if (still) return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="intro" onClick={close} aria-hidden="true"
          exit={{ clipPath: 'inset(0% 0% 100% 0%)' }} initial={{ clipPath: 'inset(0% 0% 0% 0%)' }} transition={{ duration: 0.7, ease: [0.76, 0, 0.24, 1] }}>
          <motion.i className="intro-ring" initial={{ scale: 0.2, opacity: 0.9 }} animate={{ scale: 2.6, opacity: 0 }} transition={{ duration: 1.6, ease: 'easeOut' }} />
          <div className="intro-word">
            {['F', 'A', 'F'].map((c, i) => (
              <motion.span key={i} initial={{ y: '110%', rotate: 12 }} animate={{ y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 140, damping: 14, delay: 0.1 + i * 0.12 }}>{c}</motion.span>
            ))}
          </div>
          <motion.b initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.55, duration: 0.6 }} />
          <motion.p initial={{ opacity: 0, letterSpacing: '0.8em' }} animate={{ opacity: 1, letterSpacing: '0.35em' }} transition={{ delay: 0.75, duration: 0.7 }}>SANITARY MANUFACTURING PLC</motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
