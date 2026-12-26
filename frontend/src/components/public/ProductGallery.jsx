import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FiPlay } from 'react-icons/fi';

export const isVideoUrl = (u) => /^https?:\/\/.+\.(mp4|webm)(\?|$)/i.test(u || '');

export default function ProductGallery({ images, videos, name, fallback }) {
  const { t } = useTranslation();
  const items = [...images.map((i) => ({ url: i.url })), ...videos.map((v) => ({ url: v, video: true }))];
  const [idx, setIdx] = useState(0);
  const [zoom, setZoom] = useState(null);
  const cur = items[Math.min(idx, items.length - 1)];
  if (!cur) return <div className="lx-stage">{fallback}</div>;
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };
  return (
    <div>
      <div className="lx-stage">
        <AnimatePresence initial={false}>
          <motion.div key={cur.url} className="lx-stage-item" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
            {cur.video ? <video src={cur.url} controls playsInline preload="metadata" /> : (
              <img src={cur.url} alt={name} onMouseMove={move} onMouseLeave={() => setZoom(null)} style={zoom ? { transform: 'scale(1.8)', transformOrigin: zoom } : undefined} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      {items.length > 1 && (
        <div className="lx-thumbs">
          {items.map((it, i) => (
            <button type="button" key={it.url} className={i === idx ? 'on' : ''} onClick={() => { setIdx(i); setZoom(null); }} aria-label={`${it.video ? t('lux.video') : t('lux.image')} ${i + 1}`}>
              {it.video ? <FiPlay /> : <img src={it.url} alt="" loading="lazy" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
