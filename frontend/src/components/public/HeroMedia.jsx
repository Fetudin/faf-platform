import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FiPause, FiPlay } from 'react-icons/fi';
import { HERO_SCENES } from '../../config/media';
import { tr } from '../../lib/tr';
import SmartLink from './SmartLink';

// Priority: videos/posters from config/media.js, then CMS banners, then a designed still.
export default function HeroMedia({ banners }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const still = useReducedMotion();
  const ref = useRef(null);
  const video = useRef(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', still ? '0%' : '18%']);

  const own = HERO_SCENES.filter((s) => s.video || s.poster);
  const scenes = own.length ? own : banners.length ? banners.map((b) => ({ key: b.id, poster: b.imageUrl, banner: b })) : HERO_SCENES;
  const n = i % scenes.length;
  const scene = scenes[n];
  const banner = scene.banner || (banners.length ? banners[n % banners.length] : null);
  const play = !paused && !still;

  useEffect(() => {
    if (!play || scenes.length < 2) return undefined;
    const id = setTimeout(() => setI((x) => x + 1), 7000);
    return () => clearTimeout(id);
  }, [i, play, scenes.length]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (play) v.play().catch(() => {}); else v.pause();
  }, [play, n]);

  return (
    <section ref={ref} className="lx-hero">
      <motion.div className="lx-hero-media" style={{ y }}>
        <AnimatePresence initial={false}>
          <motion.div key={scene.key} className={`lx-scene s${n % 3}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: still ? 0 : 1.4 }}>
            {scene.video && !still ? (
              <video ref={video} src={scene.video} poster={scene.poster || undefined} muted loop playsInline autoPlay={play} preload="metadata" />
            ) : scene.poster ? (
              <motion.img src={scene.poster} alt="" initial={{ scale: 1 }} animate={{ scale: play ? 1.09 : 1 }} transition={{ duration: 8, ease: 'linear' }} />
            ) : null}
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <div className="lx-hero-shade" />

      <div className="pub-container lx-hero-copy">
        <motion.div key={`${scene.key}-${lang}`} initial={still ? false : { opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }}>
          <span className="lx-eyebrow">{t('lux.heroEyebrow')}</span>
          <h1>{banner ? tr(banner.title, lang) : t('lux.heroTitle')}</h1>
          <p>{(banner && tr(banner.subtitle, lang)) || t('home.heroSub')}</p>
        </motion.div>
        <div className="lx-actions">
          <SmartLink to={(banner && banner.linkUrl) || '/products'} className="lx-btn gold">{t('home.browse')}</SmartLink>
          <SmartLink to="/become-a-distributor" className="lx-btn ghost">{t('nav.become')}</SmartLink>
        </div>
        {scenes.length > 1 && (
          <div className="lx-dots">
            {scenes.map((s, k) => <button type="button" key={s.key} className={k === n ? 'on' : ''} onClick={() => setI(k)} aria-label={`${t('lux.scene')} ${k + 1}`} />)}
            {!still && <button type="button" className="lx-pause" onClick={() => setPaused(!paused)} aria-label={paused ? t('lux.play') : t('lux.pause')}>{paused ? <FiPlay /> : <FiPause />}</button>}
          </div>
        )}
      </div>
    </section>
  );
}
