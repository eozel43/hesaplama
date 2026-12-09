import { useEffect, useRef, useState, type ReactNode } from 'react';

// Sayfa kaydırılınca üstte sabit kalan şerit. Yapıştığı anda `is-stuck` alır (alt çizgi, sıkı düzen).
// top: -1px olduğu için yapışınca 1px görünüm dışına taşar; gözlemci bunu yakalar.
export default function StickyBar({ className, children }: { className: string; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const [stuck, setStuck] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(
            ([entry]) => setStuck(entry.intersectionRatio < 1 && entry.boundingClientRect.top <= 0),
            { threshold: [1] },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return <div ref={ref} className={`${className}${stuck ? ' is-stuck' : ''}`}>{children}</div>;
}
