import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import './intro.css';

// Opening animation: once per visit, click to skip. The page loads underneath, so nothing waits for it.
const seen = () => { try { return !!sessionStorage.getItem('faf-intro'); } catch { return false; } };

export default function Intro() {
  const still = useReducedMotion();
  const [show, setShow] = useState(() => !seen());
  const word = useRef(null);
  const [end, setEnd] = useState(null); // where the name sits in the header
  const close = () => {
    if (end) return;
    try { sessionStorage.setItem('faf-intro', '1'); } catch { /* private mode */ }
    const logo = document.querySelector('.pub-logo');
    const to = logo ? logo.getBoundingClientRect() : { left: 24, top: 20, width: 120, height: 30 };
    const from = word.current.getBoundingClientRect();
    const x = to.left + to.width / 2; const y = to.top + to.height / 2;
    setEnd({ x, y, dx: x - (from.left + from.width / 2), dy: y - (from.top + from.height / 2), scale: to.width / from.width });
  };
  // start the exit one render after the target is known, then pop the header name as the circle lands
  useEffect(() => {
    if (!end) return;
    setShow(false);
    const logo = document.querySelector('.pub-logo');
    if (logo && logo.animate) logo.animate([{ scale: 1 }, { scale: 1.35 }, { scale: 1 }], { duration: 500, delay: 700, easing: 'ease-out' });
  }, [end]);
  useEffect(() => {
    if (!show) return undefined;
    const id = setTimeout(close, 4500);
    return () => clearTimeout(id);
  }, [show]);
  if (still) return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="intro" onClick={close} aria-hidden="true"
          exit={end ? { clipPath: [`circle(150% at ${end.x}px ${end.y}px)`, `circle(0% at ${end.x}px ${end.y}px)`] } : undefined}
          transition={{ duration: 0.8, ease: [0.7, 0, 0.2, 1] }}>
          <motion.i className="intro-ring" initial={{ scale: 0.2, opacity: 0.9 }} animate={{ scale: 2.6, opacity: 0 }} transition={{ duration: 2, ease: 'easeOut', repeat: 1 }} />
          <motion.div className="intro-word" ref={word}
            exit={end ? { x: end.dx, y: end.dy, scale: end.scale } : undefined} transition={{ duration: 0.75, ease: [0.7, 0, 0.2, 1] }}>
            {['F', 'A', 'F'].map((c, i) => (
              <motion.span key={i} initial={{ y: '110%', rotate: 12 }} animate={{ y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 140, damping: 14, delay: 0.3 + i * 0.3 }}>{c}</motion.span>
            ))}
          </motion.div>
          <motion.b initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 1.4, duration: 1 }} />
          <motion.p initial={{ opacity: 0, letterSpacing: '0.8em' }} animate={{ opacity: 1, letterSpacing: '0.35em' }} transition={{ delay: 2, duration: 1.2 }}>SANITARY MANUFACTURING PLC</motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
