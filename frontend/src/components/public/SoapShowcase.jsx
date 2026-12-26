import { Component, lazy, Suspense, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

const SoapScene = lazy(() => import('./SoapScene'));
const ANGLES = { front: { x: 0.75, y: -0.35 }, top: { x: 1.5708, y: 0 }, side: { x: 0.25, y: 1.25 }, close: { x: 1.1, y: 0.3 } };
const Flat = () => <div className="lx-soapflat" role="img" aria-label="MUGO soap"><span>MUGO</span></div>;

class Guard extends Component {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <Flat /> : this.props.children; }
}

export default function SoapShowcase() {
  const { t } = useTranslation();
  const ref = useRef(null);
  const still = useReducedMotion();
  const visible = useInView(ref, { margin: '150px' });
  const [view, setView] = useState('front');
  return (
    <div className="lx-soap" ref={ref}>
      <div className={`lx-soap-stage ${view === 'close' ? 'zoom' : ''}`}>
        <Guard>
          <Suspense fallback={<Flat />}>{visible ? <SoapScene angle={ANGLES[view]} spin={!still && view === 'front'} /> : null}</Suspense>
        </Guard>
      </div>
      <div className="lx-angles">
        {Object.keys(ANGLES).map((k) => <button type="button" key={k} className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => setView(k)}>{t(`lux.views.${k}`)}</button>)}
      </div>
      <small>{t('lux.preview3d')}</small>
    </div>
  );
}
