'use client';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';

export function AnimatedCard({ children }: { children: ReactNode }) {
  return (
    <motion.div
      className='card-enter rounded-lg border p-4'
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
