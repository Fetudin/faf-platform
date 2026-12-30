import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Intro from '../public/Intro';
import { useTx } from '../../i18n/phrases';
import { Skeleton } from '../public/Async';
import { motion, MotionConfig, useReducedMotion } from 'motion/react';
import { prefetch } from '../../routes/publicPages';
import { FiMenu, FiX, FiMoon, FiSun } from 'react-icons/fi';
import { FaWhatsapp, FaTelegramPlane } from 'react-icons/fa';
import { SiteProvider, useSite } from '../../context/SiteContext';
import { safeUrl } from '../../lib/tr';

const NAV = [['/', 'home', true], ['/about', 'about'], ['/products', 'products'], ['/projects', 'projects'], ['/news', 'news'], ['/careers', 'careers'], ['/distributors', 'distributors'], ['/contact', 'contact']];

function Shell() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const tx = useTx();
  const site = useSite();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const still = useReducedMotion();
  const shared = !!(loc.state && loc.state.card); // the product image animates by itself

  useLayoutEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    const warm = (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) prefetch(a.href); };
    const events = ['pointerover', 'focusin', 'touchstart'];
    events.forEach((n) => document.addEventListener(n, warm, { passive: true }));
    return () => events.forEach((n) => document.removeEventListener(n, warm));
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const [theme, setTheme] = useState(localStorage.getItem('faf_theme') || 'light');
  const [cookie, setCookie] = useState(!!localStorage.getItem('faf_cookie'));

  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('faf_theme', theme); }, [theme]);

  const wa = (site['site.whatsapp'] || '').replace(/\D/g, '');
  const tg = (site['site.telegram'] || '').replace(/[^A-Za-z0-9_]/g, '');
  const company = site['company.name'] || 'FAF Sanitary Manufacturing PLC';
  const socials = [['Facebook', safeUrl(site['site.facebook'])], ['LinkedIn', safeUrl(site['site.linkedin'])], ['Instagram', safeUrl(site['site.instagram'])]].filter((s) => s[1]);

  return (
    <div className="pub">
      <Intro />
      <header className={`pub-header ${loc.pathname === '/' && !scrolled && !open ? 'over' : ''}`}>
        <div className="pub-container">
          <Link to="/" className="pub-logo">FAF <span>Sanitary</span></Link>
          <nav className={`pub-nav ${open ? 'open' : ''}`} aria-label="Main">
            {NAV.map(([to, key, end]) => <NavLink key={to} to={to} end={end}>{t(`nav.${key}`)}</NavLink>)}
            <NavLink to="/become-a-distributor" className="pub-nav-become">{t('nav.become')}</NavLink>
            <button type="button" className="pub-nav-theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <FiSun /> : <FiMoon />}</button>
          </nav>
          <div className="pub-actions">
            <Link to="/become-a-distributor" className="btn btn-primary btn-sm pub-cta">{t('nav.become')}</Link>
            <button className="btn btn-sm" onClick={() => i18n.changeLanguage(lang === 'am' ? 'en' : 'am')} aria-label="Change language">{lang === 'am' ? 'EN' : 'አማ'}</button>
            <button className="btn btn-sm btn-icon pub-theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">{theme === 'dark' ? <FiSun /> : <FiMoon />}</button>
            <Link to="/login" className="btn btn-sm pub-login">{tx('Log in')}</Link>
            <button className="btn btn-sm btn-icon pub-burger" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>{open ? <FiX /> : <FiMenu />}</button>
          </div>
        </div>
      </header>

      <main style={{ flex: 1 }}>
        <motion.div key={loc.pathname} initial={still || shared ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: 'easeOut' }}>
          <Suspense fallback={<div className="pub-container lx-body"><Skeleton /></div>}><Outlet /></Suspense>
        </motion.div>
      </main>

      <footer className="pub-footer">
        <div className="pub-container pub-footer-grid">
          <div><div className="pub-logo" style={{ color: '#fff' }}>FAF <span>Sanitary</span></div>
            <p>{site[`site.tagline_${lang}`] || site['site.tagline_en']}</p>
            {site['company.address'] && <p>{site['company.address']}</p>}
            {site['company.phone'] && <p><a href={`tel:${site['company.phone']}`}>{site['company.phone']}</a></p>}
            {site['company.email'] && <p><a href={`mailto:${site['company.email']}`}>{site['company.email']}</a></p>}</div>
          <div><h3>{t('footer.links')}</h3>
            {NAV.slice(1).map(([to, key]) => <Link key={to} to={to}>{t(`nav.${key}`)}</Link>)}
            <Link to="/faq">{t('nav.faq')}</Link></div>
          <div><h3>{t('footer.legal')}</h3>
            <Link to="/privacy">{t('footer.privacy')}</Link><Link to="/terms">{t('footer.terms')}</Link>
            {socials.map(([n, u]) => <a key={n} href={u} target="_blank" rel="noreferrer">{n}</a>)}</div>
        </div>
        <div className="pub-container pub-copy">&copy; {new Date().getFullYear()} {company}. {t('footer.rights')}</div>
      </footer>

      <div className="pub-float">
        {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="pub-fab wa" aria-label="WhatsApp"><FaWhatsapp size={26} /></a>}
        {tg && <a href={`https://t.me/${tg}`} target="_blank" rel="noreferrer" className="pub-fab tg" aria-label="Telegram"><FaTelegramPlane size={24} /></a>}
      </div>

      {!cookie && (
        <div className="pub-cookie" role="dialog" aria-label="Cookies">
          <span>{t('cookie.text')}</span>
          <button className="btn btn-primary btn-sm" onClick={() => { localStorage.setItem('faf_cookie', '1'); setCookie(true); }}>{t('cookie.ok')}</button>
        </div>
      )}
    </div>
  );
}

export default function PublicLayout() {
  return <MotionConfig reducedMotion="user"><SiteProvider><Shell /></SiteProvider></MotionConfig>;
}