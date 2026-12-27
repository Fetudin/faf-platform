import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { FiArrowLeft, FiArrowRight } from 'react-icons/fi';

export function Reveal({ children, delay = 0, className }) {
  const still = useReducedMotion();
  return (
    <motion.div className={className} initial={still ? false : { opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }} transition={{ duration: 0.7, delay, ease: [0.2, 0.7, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}

export function SectionHead({ eyebrow, title, text }) {
  return (
    <Reveal className="lx-head">
      {eyebrow && <span className="lx-eyebrow">{eyebrow}</span>}
      <h2>{title}</h2>
      {text && <p>{text}</p>}
    </Reveal>
  );
}

export function PageHero({ eyebrow, title, text, image, tone, children }) {
  const ref = useRef(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', still ? '0%' : '22%']);
  return (
    <section ref={ref} className={`lx-pagehero ${tone === 'mugo' ? 'mugo' : ''}`}>
      {image && <motion.div className="lx-pagehero-img" style={{ y, backgroundImage: `url("${image}")` }} />}
      <div className="pub-container">
        <Reveal>
          {eyebrow && <span className="lx-eyebrow">{eyebrow}</span>}
          <h1>{title}</h1>
          {text && <p>{text}</p>}
          {children}
        </Reveal>
      </div>
    </section>
  );
}

// Native scroll-snap carousel: swipe on touch, arrows on desktop.
export function Carousel({ children }) {
  const el = useRef(null);
  const still = useReducedMotion();
  const { t } = useTranslation();
  const { scrollXProgress } = useScroll({ container: el });
  const move = (dir) => el.current.scrollBy({ left: dir * el.current.clientWidth * 0.8, behavior: still ? 'auto' : 'smooth' });
  return (
    <div className="lx-carousel">
      <div className="lx-track" ref={el}>{children}</div>
      <div className="lx-progress"><motion.i style={{ scaleX: scrollXProgress }} /></div>
      <div className="lx-arrows">
        <button type="button" onClick={() => move(-1)} aria-label={t('lux.prev')}><FiArrowLeft /></button>
        <button type="button" onClick={() => move(1)} aria-label={t('lux.next')}><FiArrowRight /></button>
      </div>
    </div>
  );
}
