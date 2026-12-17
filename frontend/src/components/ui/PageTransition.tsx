import { ReactNode } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { RV_EASE, cn } from './tokens';

export interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Lightweight page entrance motion wrapper respecting system reduced-motion preferences.
 */
export function PageTransition({ children, className }: PageTransitionProps) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: RV_EASE }}
        className={cn(className)}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
