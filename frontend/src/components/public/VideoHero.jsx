import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';

export default function VideoHero() {
  const still = useReducedMotion();
  const video = useRef(null);
  const [paused, setPaused] = useState(false);
  const toggle = () => {
    const v = video.current;
    if (v.paused) v.play(); else v.pause();
  };
  return (
    <section className="vh">
      {still ? <img className="vh-media" src="/renders/faf-reveal.jpg" alt="FAF Sanitary Manufacturing PLC" /> : (
        <video ref={video} className="vh-media" src="/renders/faf-reveal.mp4" poster="/renders/faf-reveal.jpg"
          autoPlay muted loop playsInline aria-hidden="true" onPlay={() => setPaused(false)} onPause={() => setPaused(true)} />
      )}
      <div className="vh-shade" />
      <div className="pub-container vh-copy">
        <h1>FAF Sanitary Manufacturing</h1>
        <Link to="/products" className="lx-btn gold">Browse products</Link>
      </div>
      {!still && <button type="button" className="vh-pause" onClick={toggle} aria-label={paused ? 'Play video' : 'Pause video'}>{paused ? '\u25B6' : '\u275A\u275A'}</button>}
    </section>
  );
}
