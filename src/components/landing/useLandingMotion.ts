import { useEffect, useRef } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

const SECTION_META: Record<string, { index: string; accent: string }> = {
  top: { index: '01 / 03', accent: '#a91d58' },
  training: { index: '01 / 03', accent: '#d9723c' },
  nutrition: { index: '02 / 03', accent: '#1a3a3a' },
  data: { index: '03 / 03', accent: '#7c62cc' },
  close: { index: '03 / 03', accent: '#c99322' },
};

const TARGET_KCAL = 1640;
const ODOMETER_DURATION_MS = 860;
const MAGNET_RADIUS_PX = 44;
const MAGNET_MAX_PULL_PX = 10;
const TILT_MAX_DEG = 6.5;

function formatKcal(value: number): string {
  const rounded = Math.round(value);
  if (rounded >= 1000) {
    const thousands = Math.floor(rounded / 1000);
    const rest = String(rounded % 1000).padStart(3, '0');
    return `${thousands}\u00a0${rest}`;
  }
  return String(rounded);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

type TiltItem = {
  el: HTMLElement;
  rx: number;
  ry: number;
  trx: number;
  try_: number;
  gx: number;
  gy: number;
  tgx: number;
  tgy: number;
  go: number;
  tgo: number;
  lastRx: string;
  lastRy: string;
  lastGx: string;
  lastGy: string;
  lastGo: string;
};

type OdometerItem = {
  el: HTMLElement;
  started: boolean;
  done: boolean;
  startTime: number;
  lastText: string;
};

export function useLandingMotion() {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined') return;

    const reducedMq = window.matchMedia(REDUCED_MOTION_QUERY);
    const fineMq = window.matchMedia(FINE_POINTER_QUERY);

    const revealEls = Array.from(root.querySelectorAll<HTMLElement>('[data-lp-reveal]'));
    const kcalEls = Array.from(root.querySelectorAll<HTMLElement>('[data-lp-kcal]'));
    const progressBar = root.querySelector<HTMLElement>('[data-lp-progress]');
    const counterValue = root.querySelector<HTMLElement>('[data-lp-counter-value]');
    const counterWrap = root.querySelector<HTMLElement>('[data-lp-counter]');
    const heroEl = root.querySelector<HTMLElement>('.landing-hero');
    const heroEdgeCount = root.querySelector<HTMLElement>('[data-lp-hero-count]');
    const trainingArt = root.querySelector<HTMLElement>('.landing-section--training .landing-section__art');
    const nutritionArt = root.querySelector<HTMLElement>('.landing-section--nutrition .landing-section__art');
    const closeEl = root.querySelector<HTMLElement>('.landing-close');
    const magnetBtn = root.querySelector<HTMLElement>('[data-lp-magnet]');
    const sectionEls = Array.from(root.querySelectorAll<HTMLElement>('[data-lp-section]'));
    const ringEls = Array.from(root.querySelectorAll<SVGCircleElement>('[data-lp-ring-fill]'));
    const allTiltEls = Array.from(root.querySelectorAll<HTMLElement>('[data-lp-tilt]'));

    const applyStaticFinalState = () => {
      for (let i = 0; i < revealEls.length; i++) {
        revealEls[i].classList.add('is-visible');
      }
      for (let i = 0; i < kcalEls.length; i++) {
        kcalEls[i].textContent = formatKcal(TARGET_KCAL);
      }
      for (let i = 0; i < ringEls.length; i++) {
        ringEls[i].classList.add('is-drawn');
      }
      for (let i = 0; i < allTiltEls.length; i++) {
        const el = allTiltEls[i];
        el.style.setProperty('--lp-tilt-rx', '0deg');
        el.style.setProperty('--lp-tilt-ry', '0deg');
        el.style.setProperty('--lp-glare-o', '0');
      }
      if (progressBar) {
        progressBar.style.transform = 'scaleX(0)';
      }
      root.style.setProperty('--lp-hero-p', '0');
      root.style.setProperty('--lp-chip-y', '0px');
      root.style.setProperty('--lp-recipe-y', '0px');
      root.style.setProperty('--lp-plus-rot', '0deg');
      root.style.setProperty('--lp-mag-x', '0px');
      root.style.setProperty('--lp-mag-y', '0px');
      root.style.setProperty('--lp-progress-accent', SECTION_META.top.accent);
      if (counterValue) counterValue.textContent = SECTION_META.top.index;
      if (heroEdgeCount) heroEdgeCount.textContent = '01 / 03';
    };

    // Smooth anchor navigation (always respects current reduced-motion state)
    const onAnchorClick = (e: Event) => {
      const target = e.currentTarget as HTMLAnchorElement;
      const href = target.getAttribute('href');
      if (!href || !href.startsWith('#')) return;
      const id = href.slice(1);
      const dest = id === 'top' ? root : document.getElementById(id);
      if (!dest) return;
      e.preventDefault();
      dest.scrollIntoView({
        behavior: reducedMq.matches ? 'auto' : 'smooth',
        block: 'start',
      });
    };
    const anchors = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
    for (let i = 0; i < anchors.length; i++) {
      anchors[i].addEventListener('click', onAnchorClick);
    }

    if (reducedMq.matches) {
      applyStaticFinalState();
      return () => {
        for (let i = 0; i < anchors.length; i++) {
          anchors[i].removeEventListener('click', onAnchorClick);
        }
      };
    }

    const canHover = fineMq.matches;
    const isMobileViewport = () => window.innerWidth < 701;

    // Immediately show hero above-the-fold reveals on next frame for smooth entrance
    const heroReveals = heroEl ? Array.from(heroEl.querySelectorAll<HTMLElement>('[data-lp-reveal]')) : [];
    const heroEnterRaf = window.requestAnimationFrame(() => {
      for (let i = 0; i < heroReveals.length; i++) {
        heroReveals[i].classList.add('is-visible');
      }
    });

    // Independent per-element odometer state (no React state updates, no cross-reset)
    const odoItems: OdometerItem[] = kcalEls.map((el) => ({
      el,
      started: false,
      done: false,
      startTime: 0,
      lastText: el.textContent ?? '',
    }));

    const startOdometerFor = (container: Element | null) => {
      if (!container) return;
      for (let i = 0; i < odoItems.length; i++) {
        const item = odoItems[i];
        if (!item.started && container.contains(item.el)) {
          item.started = true;
          item.startTime = 0; // initialized from rAF timestamp
          ensureLoop();
        }
      }
    };

    // Start hero nutrition ring & kcal softly after entrance
    let initialRingTimeout = 0;
    if (heroEl) {
      const heroRing = heroEl.querySelector<SVGCircleElement>('[data-lp-ring-fill]');
      initialRingTimeout = window.setTimeout(() => {
        if (heroRing) heroRing.classList.add('is-drawn');
        startOdometerFor(heroEl);
      }, 420);
    }

    // IntersectionObserver for reveals & ring draw-in
    const revealIo = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLElement;
          target.classList.add('is-visible');
          if (target.dataset.lpReveal === 'nutrition-art') {
            const innerRing = target.querySelector<SVGCircleElement>('[data-lp-ring-fill]');
            if (innerRing) innerRing.classList.add('is-drawn');
            startOdometerFor(target);
          }
          revealIo.unobserve(target);
        }
      },
      { threshold: 0.16, rootMargin: '0px 0px -8% 0px' }
    );

    for (let i = 0; i < revealEls.length; i++) {
      const el = revealEls[i];
      if (!heroEl || !heroEl.contains(el)) {
        revealIo.observe(el);
      }
    }

    // Active section tracking for progress counter & accent color
    let activeSectionKey = 'top';
    const sectionIo = new IntersectionObserver(
      (entries) => {
        let bestKey = activeSectionKey;
        let bestRatio = 0;
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            const key = (entry.target as HTMLElement).dataset.lpSection;
            if (key && SECTION_META[key]) bestKey = key;
          }
        }
        if (bestKey !== activeSectionKey) {
          activeSectionKey = bestKey;
          const meta = SECTION_META[bestKey];
          root.style.setProperty('--lp-progress-accent', meta.accent);
          if (counterValue) counterValue.textContent = meta.index;
          if (counterWrap) counterWrap.dataset.active = bestKey;
        }
      },
      { threshold: [0.22, 0.45, 0.7], rootMargin: '-12% 0px -25% 0px' }
    );

    for (let i = 0; i < sectionEls.length; i++) {
      sectionIo.observe(sectionEls[i]);
    }

    // Scroll targets & last written strings (dirty-check)
    let scrollP = 0;
    let tScrollP = 0;
    let lastScrollP = '';
    let heroP = 0;
    let tHeroP = 0;
    let lastHeroP = '';
    let chipY = 0;
    let tChipY = 0;
    let lastChipY = '';
    let recipeY = 0;
    let tRecipeY = 0;
    let lastRecipeY = '';
    let plusRot = 0;
    let tPlusRot = 0;
    let lastPlusRot = '';

    // Magnetic button state
    let magX = 0;
    let magY = 0;
    let tMagX = 0;
    let tMagY = 0;
    let lastMagX = '';
    let lastMagY = '';

    // Tilt items (desktop fine pointer only)
    const tiltItems: TiltItem[] = canHover
      ? allTiltEls.map((el) => ({
          el,
          rx: 0,
          ry: 0,
          trx: 0,
          try_: 0,
          gx: 50,
          gy: 50,
          tgx: 50,
          tgy: 50,
          go: 0,
          tgo: 0,
          lastRx: '',
          lastRy: '',
          lastGx: '',
          lastGy: '',
          lastGo: '',
        }))
      : [];

    const computeScrollTargets = () => {
      const sy = window.scrollY || 0;
      const vh = window.innerHeight || 1;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      tScrollP = clamp(sy / maxScroll, 0, 1);

      if (heroEl) {
        const heroH = Math.max(360, heroEl.offsetHeight);
        tHeroP = clamp(sy / (heroH * 0.92), 0, 1);
      }

      if (trainingArt) {
        const rect = trainingArt.getBoundingClientRect();
        const centerDelta = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        const amp = isMobileViewport() ? 18 : 34;
        tChipY = clamp(centerDelta * -amp, -amp, amp);
      }

      if (nutritionArt) {
        const rect = nutritionArt.getBoundingClientRect();
        const centerDelta = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        const amp = isMobileViewport() ? 14 : 26;
        tRecipeY = clamp(centerDelta * amp, -amp, amp);
      }

      if (closeEl) {
        const rect = closeEl.getBoundingClientRect();
        const p = clamp((vh - rect.top) / (vh + rect.height), 0, 1);
        tPlusRot = (p - 0.5) * 34;
      }
    };

    let rafId = 0;
    let lastTime = 0;
    let running = false;
    let tornDown = false;

    const tick = (now: number) => {
      if (tornDown) return;
      const rawDt = lastTime === 0 ? 1 / 60 : (now - lastTime) / 1000;
      lastTime = now;
      const dt = rawDt > 0.05 ? 0.05 : rawDt;

      // Smooth scroll-linked values with dirty-check
      scrollP = damp(scrollP, tScrollP, 11, dt);
      heroP = damp(heroP, tHeroP, 9.5, dt);
      chipY = damp(chipY, tChipY, 8.5, dt);
      recipeY = damp(recipeY, tRecipeY, 7.2, dt);
      plusRot = damp(plusRot, tPlusRot, 8, dt);

      const sScrollP = scrollP.toFixed(4);
      if (progressBar && sScrollP !== lastScrollP) {
        lastScrollP = sScrollP;
        progressBar.style.transform = `scaleX(${sScrollP})`;
      }
      const sHeroP = heroP.toFixed(4);
      if (sHeroP !== lastHeroP) {
        lastHeroP = sHeroP;
        root.style.setProperty('--lp-hero-p', sHeroP);
      }
      const sChipY = `${chipY.toFixed(2)}px`;
      if (sChipY !== lastChipY) {
        lastChipY = sChipY;
        root.style.setProperty('--lp-chip-y', sChipY);
      }
      const sRecipeY = `${recipeY.toFixed(2)}px`;
      if (sRecipeY !== lastRecipeY) {
        lastRecipeY = sRecipeY;
        root.style.setProperty('--lp-recipe-y', sRecipeY);
      }
      const sPlusRot = `${plusRot.toFixed(2)}deg`;
      if (sPlusRot !== lastPlusRot) {
        lastPlusRot = sPlusRot;
        root.style.setProperty('--lp-plus-rot', sPlusRot);
      }

      let needsMore =
        Math.abs(scrollP - tScrollP) > 0.0008 ||
        Math.abs(heroP - tHeroP) > 0.0008 ||
        Math.abs(chipY - tChipY) > 0.08 ||
        Math.abs(recipeY - tRecipeY) > 0.08 ||
        Math.abs(plusRot - tPlusRot) > 0.06;

      // Magnetic button with dirty-check
      if (magnetBtn) {
        magX = damp(magX, tMagX, 13, dt);
        magY = damp(magY, tMagY, 13, dt);
        const sMagX = `${magX.toFixed(2)}px`;
        const sMagY = `${magY.toFixed(2)}px`;
        if (sMagX !== lastMagX) {
          lastMagX = sMagX;
          root.style.setProperty('--lp-mag-x', sMagX);
        }
        if (sMagY !== lastMagY) {
          lastMagY = sMagY;
          root.style.setProperty('--lp-mag-y', sMagY);
        }
        if (Math.abs(magX - tMagX) > 0.05 || Math.abs(magY - tMagY) > 0.05) {
          needsMore = true;
        }
      }

      // 3D Tilt + Specular Glare with dirty-check
      for (let i = 0; i < tiltItems.length; i++) {
        const item = tiltItems[i];
        item.rx = damp(item.rx, item.trx, 10.5, dt);
        item.ry = damp(item.ry, item.try_, 10.5, dt);
        item.gx = damp(item.gx, item.tgx, 10.5, dt);
        item.gy = damp(item.gy, item.tgy, 10.5, dt);
        item.go = damp(item.go, item.tgo, 9, dt);

        const sRx = `${item.rx.toFixed(2)}deg`;
        const sRy = `${item.ry.toFixed(2)}deg`;
        const sGx = `${item.gx.toFixed(1)}%`;
        const sGy = `${item.gy.toFixed(1)}%`;
        const sGo = item.go.toFixed(3);

        if (sRx !== item.lastRx) {
          item.lastRx = sRx;
          item.el.style.setProperty('--lp-tilt-rx', sRx);
        }
        if (sRy !== item.lastRy) {
          item.lastRy = sRy;
          item.el.style.setProperty('--lp-tilt-ry', sRy);
        }
        if (sGx !== item.lastGx) {
          item.lastGx = sGx;
          item.el.style.setProperty('--lp-glare-x', sGx);
        }
        if (sGy !== item.lastGy) {
          item.lastGy = sGy;
          item.el.style.setProperty('--lp-glare-y', sGy);
        }
        if (sGo !== item.lastGo) {
          item.lastGo = sGo;
          item.el.style.setProperty('--lp-glare-o', sGo);
        }

        if (
          Math.abs(item.rx - item.trx) > 0.02 ||
          Math.abs(item.ry - item.try_) > 0.02 ||
          Math.abs(item.go - item.tgo) > 0.005
        ) {
          needsMore = true;
        }
      }

      // Independent odometer ticks
      for (let i = 0; i < odoItems.length; i++) {
        const item = odoItems[i];
        if (!item.started || item.done) continue;
        if (item.startTime === 0) item.startTime = now;
        const p = clamp((now - item.startTime) / ODOMETER_DURATION_MS, 0, 1);
        const text = formatKcal(easeOutExpo(p) * TARGET_KCAL);
        if (item.lastText !== text) {
          item.lastText = text;
          item.el.textContent = text;
        }
        if (p >= 1) {
          item.done = true;
        } else {
          needsMore = true;
        }
      }

      if (needsMore) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        running = false;
        lastTime = 0;
      }
    };

    const ensureLoop = () => {
      if (tornDown || running) return;
      running = true;
      rafId = window.requestAnimationFrame(tick);
    };

    const onScrollOrResize = () => {
      computeScrollTargets();
      ensureLoop();
    };

    // Bind pointer listeners for 3D tilt zones (desktop only)
    const cleanups: Array<() => void> = [];
    if (canHover) {
      for (let i = 0; i < tiltItems.length; i++) {
        const item = tiltItems[i];
        const onMove = (e: PointerEvent) => {
          const rect = item.el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
          const ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);
          item.try_ = (nx - 0.5) * 2 * TILT_MAX_DEG;
          item.trx = (0.5 - ny) * 2 * TILT_MAX_DEG;
          item.tgx = nx * 100;
          item.tgy = ny * 100;
          item.tgo = 0.22;
          ensureLoop();
        };
        const onLeave = () => {
          item.trx = 0;
          item.try_ = 0;
          item.tgo = 0;
          ensureLoop();
        };
        item.el.addEventListener('pointermove', onMove, { passive: true });
        item.el.addEventListener('pointerleave', onLeave, { passive: true });
        cleanups.push(() => {
          item.el.removeEventListener('pointermove', onMove);
          item.el.removeEventListener('pointerleave', onLeave);
        });
      }

      // Magnetic listener scoped to CTA banner instead of window
      if (closeEl && magnetBtn) {
        const onMagMove = (e: PointerEvent) => {
          const rect = magnetBtn.getBoundingClientRect();
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          const dx = e.clientX - cx;
          const dy = e.clientY - cy;
          const maxDistX = rect.width * 0.5 + MAGNET_RADIUS_PX;
          const maxDistY = rect.height * 0.5 + MAGNET_RADIUS_PX;
          const nextX =
            Math.abs(dx) <= maxDistX && Math.abs(dy) <= maxDistY
              ? clamp((dx / maxDistX) * MAGNET_MAX_PULL_PX, -MAGNET_MAX_PULL_PX, MAGNET_MAX_PULL_PX)
              : 0;
          const nextY =
            Math.abs(dx) <= maxDistX && Math.abs(dy) <= maxDistY
              ? clamp((dy / maxDistY) * MAGNET_MAX_PULL_PX, -MAGNET_MAX_PULL_PX, MAGNET_MAX_PULL_PX)
              : 0;
          if (nextX !== tMagX || nextY !== tMagY) {
            tMagX = nextX;
            tMagY = nextY;
            ensureLoop();
          }
        };
        const onMagLeave = () => {
          if (tMagX !== 0 || tMagY !== 0) {
            tMagX = 0;
            tMagY = 0;
            ensureLoop();
          }
        };
        closeEl.addEventListener('pointermove', onMagMove, { passive: true });
        closeEl.addEventListener('pointerleave', onMagLeave, { passive: true });
        cleanups.push(() => {
          closeEl.removeEventListener('pointermove', onMagMove);
          closeEl.removeEventListener('pointerleave', onMagLeave);
        });
      }
    }

    const teardownMotion = () => {
      if (tornDown) return;
      tornDown = true;
      window.cancelAnimationFrame(heroEnterRaf);
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(initialRingTimeout);
      revealIo.disconnect();
      sectionIo.disconnect();
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      for (let i = 0; i < cleanups.length; i++) {
        cleanups[i]();
      }
    };

    computeScrollTargets();
    ensureLoop();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    const onReducedChange = () => {
      if (reducedMq.matches) {
        teardownMotion();
        applyStaticFinalState();
      }
    };
    reducedMq.addEventListener?.('change', onReducedChange);

    return () => {
      teardownMotion();
      reducedMq.removeEventListener?.('change', onReducedChange);
      for (let i = 0; i < anchors.length; i++) {
        anchors[i].removeEventListener('click', onAnchorClick);
      }
    };
  }, []);

  return rootRef;
}
