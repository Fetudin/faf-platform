import { motion } from 'motion/react';
import './soap.css';

// A 3D render of the MUGO bar. Replace public/renders/soap.jpg with a real photo when you have one.
export default function SoapShowcase() {
  return (
    <motion.figure className="lx-render" initial={{ opacity: 0, scale: 0.96 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
      <img src="/renders/soap.jpg" alt="MUGO soap" loading="lazy" />
    </motion.figure>
  );
}
