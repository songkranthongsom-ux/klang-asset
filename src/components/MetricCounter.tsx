import { useEffect, useRef } from 'react';
import { useInView, useMotionValue, useSpring } from 'motion/react';

interface MetricCounterProps {
  value: number;
  suffix?: string;
}

export function MetricCounter({ value, suffix = '' }: MetricCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const mv = useMotionValue(value);
  const spring = useSpring(mv, { duration: 1400, bounce: 0 });
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      mv.set(0);
      initializedRef.current = true;
    }
    if (inView) {
      mv.set(value);
    }
  }, [inView, value, mv]);

  useEffect(() => {
    return spring.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = `${Math.round(latest).toLocaleString('th-TH')}${suffix}`;
      }
    });
  }, [spring, suffix]);

  return (
    <span ref={ref} className="tabular-nums font-bold">
      {value.toLocaleString('th-TH')}
      {suffix}
    </span>
  );
}
