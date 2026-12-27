import { motion } from 'motion/react';
import './soap.css';

// The MUGO bar image: public/renders/mugo.jpg
export default function SoapShowcase() {
  return (
    <motion.figure className="lx-render" initial={{ opacity: 0, scale: 0.96 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
      <img src="/renders/mugo.jpg" alt="MUGO soap" loading="lazy" />
    </motion.figure>
  );
}
