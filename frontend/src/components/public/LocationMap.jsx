import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// points: [{ lat, lng, title, text }]
export default function LocationMap({ points, zoom = 6, height = 380 }) {
  const el = useRef(null);
  useEffect(() => {
    const map = L.map(el.current).setView(points.length ? [points[0].lat, points[0].lng] : [9.03, 38.74], zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    const group = L.featureGroup().addTo(map);
    points.forEach((p) => {
      const box = document.createElement('div'); // textContent only, so no HTML injection
      const b = document.createElement('strong'); b.textContent = p.title;
      box.appendChild(b);
      if (p.text) { box.appendChild(document.createElement('br')); box.appendChild(document.createTextNode(p.text)); }
      L.circleMarker([p.lat, p.lng], { radius: 9, color: '#0B5ED7', fillColor: '#0B5ED7', fillOpacity: 0.85 }).bindPopup(box).addTo(group);
    });
    if (points.length > 1) map.fitBounds(group.getBounds().pad(0.2), { maxZoom: 12 });
    return () => map.remove();
  }, [points, zoom]);
  return <div ref={el} style={{ height, borderRadius: 10, border: '1px solid var(--border)', zIndex: 0 }} role="region" aria-label="Map" />;
}