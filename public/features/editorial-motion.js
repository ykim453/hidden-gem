const revealSelector = [
  '.night-cover h1 > span', '.editorial-rule', '.visit-guide-intro', '.visit-questions',
  '.collage-stage .collage-picture', '.collage-stage .collage-caption', '.collage-stage .collage-detail',
  '.journal-feature > img', '.journal-feature h2', '.journal-invitation', '.journal-contact-sheet > figure'
].join(', ');

// The default stylesheet is fully visible. Only elements registered by this
// hook become pending, and every observer/frame is released when inactive.
function useEditorialMotion(rootRef, { active = true, paused = false, forceMotion = false } = {}) {
  const seenRef = React.useRef(new WeakSet());

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const seen = seenRef.current;
    const originalMode = root.getAttribute('data-editorial-motion');
    const originalForce = root.getAttribute('data-editorial-force');
    const tracked = new Set();
    const queued = new Set();
    const frames = new Set();
    let observer = null, mutations = null, scanFrame = 0, revealFrame = 0;
    let enabled = false, disposed = false;

    function frame(callback) {
      const id = requestAnimationFrame(() => {
        frames.delete(id);
        if (!disposed) callback();
      });
      frames.add(id);
      return id;
    }
    function resetNode(node) {
      node.classList.remove('editorial-reveal');
      node.removeAttribute('data-editorial-reveal');
      node.style.removeProperty('--editorial-delay');
    }
    function reveal(node, immediately = false) {
      if (!enabled || !tracked.has(node) || !root.contains(node)) return;
      node.setAttribute('data-editorial-reveal', immediately ? 'instant' : 'shown');
      seen.add(node);
      observer?.unobserve(node);
      queued.delete(node);
    }
    function queueReveal(node) {
      if (!enabled || !tracked.has(node)) return;
      queued.add(node);
      if (revealFrame) return;
      // Keep a painted starting state, including on a fast first render.
      revealFrame = frame(() => {
        revealFrame = frame(() => {
          revealFrame = 0;
          [...queued].forEach(target => reveal(target));
          queued.clear();
        });
      });
    }
    function register(node) {
      if (tracked.has(node) || seen.has(node) || node.closest('form, .access-record')) return;
      if (node.contains(document.activeElement)) { seen.add(node); return; }
      const peers = [...node.parentElement.children].filter(sibling => sibling.matches(revealSelector));
      const position = Math.max(0, peers.indexOf(node));
      const mobile = window.matchMedia('(max-width: 720px)').matches;
      let delay = Math.min(position, 2) * (mobile ? 55 : 100);
      if (node.matches('.journal-contact-sheet > figure')) delay = position * (mobile ? 70 : 110);
      node.style.setProperty('--editorial-delay', delay + 'ms');
      node.classList.add('editorial-reveal');
      node.setAttribute('data-editorial-reveal', 'pending');
      tracked.add(node);
      observer.observe(node);
    }
    function scan() {
      scanFrame = 0;
      if (!enabled) return;
      for (const node of tracked) {
        if (!root.contains(node)) {
          observer.unobserve(node);
          queued.delete(node);
          resetNode(node);
          tracked.delete(node);
        }
      }
      root.querySelectorAll(revealSelector).forEach(register);
    }
    function stop() {
      enabled = false;
      observer?.disconnect();
      mutations?.disconnect();
      observer = mutations = null;
      frames.forEach(id => cancelAnimationFrame(id));
      frames.clear();
      scanFrame = revealFrame = 0;
      queued.clear();
      tracked.forEach(resetNode);
      tracked.clear();
      root.setAttribute('data-editorial-motion', 'off');
    }
    function configure() {
      stop();
      root.setAttribute('data-editorial-force', forceMotion ? 'true' : 'false');
      if (!active || paused || (preference.matches && !forceMotion) || !('IntersectionObserver' in window)) return;
      enabled = true;
      root.setAttribute('data-editorial-motion', 'on');
      observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) queueReveal(entry.target);
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -28px 0px' });
      scan();
      mutations = new MutationObserver(records => {
        if (records.some(record => record.addedNodes.length || record.removedNodes.length) && !scanFrame) {
          scanFrame = frame(scan);
        }
      });
      // Attribute changes from the hook itself never trigger another scan.
      mutations.observe(root, { childList: true, subtree: true });
    }
    function onFocus(event) {
      let node = event.target instanceof Element ? event.target : null;
      node?.closest('.collage-photo')?.querySelectorAll('.editorial-reveal').forEach(part => reveal(part, true));
      while (node && node !== root) {
        if (tracked.has(node)) reveal(node, true);
        node = node.parentElement;
      }
    }
    root.addEventListener('focusin', onFocus);
    preference.addEventListener('change', configure);
    configure();

    return () => {
      disposed = true;
      stop();
      root.removeEventListener('focusin', onFocus);
      preference.removeEventListener('change', configure);
      if (originalMode === null) root.removeAttribute('data-editorial-motion');
      else root.setAttribute('data-editorial-motion', originalMode);
      if (originalForce === null) root.removeAttribute('data-editorial-force');
      else root.setAttribute('data-editorial-force', originalForce);
    };
  }, [rootRef, active, paused, forceMotion]);
}

export { useEditorialMotion };
