import { motion } from 'framer-motion';

/**
 * Pure-DOM golden “2027” shown when WebGL is unavailable or the 3D context is
 * lost — keeps the centrepiece glamorous without a single GPU call.
 */
export function Gold2027Fallback() {
  return (
    <motion.span
      className="metal-gold glow-gold inline-block select-none whitespace-nowrap font-display font-black leading-none"
      style={{ fontSize: 'clamp(4.2rem, 17.5vw, 15rem)', letterSpacing: '0.045em' }}
      initial={{ opacity: 0, scale: 0.42, rotateX: 46, y: 20, filter: 'blur(14px)' }}
      animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.3 } }}
      transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
    >
      2027
    </motion.span>
  );
}
