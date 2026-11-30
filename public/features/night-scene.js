import { h } from '../shared/ui.js';

// Original procedural artwork: cached fine grain, an evolving curved surface,
// and a small live particle field. No external assets or animation libraries.
function NightScene({ paused = false, active = true, forceMotion = false }) {
  const canvasRef = React.useRef(null);
  const controllerRef = React.useRef(null);
  const settingsRef = React.useRef({ paused, active, forceMotion });
  settingsRef.current = { paused, active, forceMotion };

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: false });
    if (!context) return;

    const background = document.createElement('canvas');
    const surface = document.createElement('canvas');
    const glint = document.createElement('canvas');
    glint.width = glint.height = 20;
    const glintContext = glint.getContext('2d');
    const halo = glintContext.createRadialGradient(10, 10, 0, 10, 10, 10);
    halo.addColorStop(0, 'rgba(223, 240, 230, .9)');
    halo.addColorStop(.18, 'rgba(181, 216, 206, .45)');
    halo.addColorStop(1, 'rgba(132, 181, 183, 0)');
    glintContext.fillStyle = halo;
    glintContext.fillRect(0, 0, 20, 20);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0, height = 0, pixelRatio = 1;
    let frame = 0, resizeFrame = 0, previousTime = 0, lastPaint = 0, elapsed = 0;
    let paintCount = 0, particles = [];
    let visible = true, disposed = false;
    const overscan = 96;

    function warpAt(x, seconds) {
      const horizontal = x / Math.max(width, 1);
      const scale = Math.min(1, Math.max(.7, width / 900));
      return scale * (Math.sin(horizontal * 5.2 + seconds * .62) * 32 +
        Math.sin(horizontal * 2.3 - seconds * .43) * 18 + Math.sin(seconds * .36) * 12);
    }

    function upperArc(horizontal, seconds) {
      const radius = (horizontal - .60) / .77;
      return height * (.075 + .64 * Math.sqrt(Math.max(0, 1 - radius * radius))) +
        warpAt(horizontal * width, seconds);
    }

    function motionState() {
      if (disposed || !width || !height || !visible || document.hidden || !settingsRef.current.active) return 'offscreen';
      if (settingsRef.current.paused) return 'paused';
      if (reducedMotion.matches && !settingsRef.current.forceMotion) return 'reduced';
      return 'running';
    }

    function paint() {
      if (!width || !height || disposed) return;
      const seconds = elapsed / 1000;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.drawImage(background, 0, 0, width, height);

      // Shear adjacent strips to make the dune bend, rather than merely pan.
      // Adjacent endpoints share displacement, so the textured surface joins.
      const strips = width < 640 ? 44 : 76;
      const stripWidth = width / strips;
      const driftX = Math.sin(seconds * .36) * 24;
      for (let strip = 0; strip < strips; strip++) {
        const x = strip * stripWidth;
        const displacement = warpAt(x, seconds);
        const shear = (warpAt(x + stripWidth, seconds) - displacement) / stripWidth;
        context.setTransform(pixelRatio, shear * pixelRatio, 0, pixelRatio,
          x * pixelRatio, (-overscan + displacement) * pixelRatio);
        context.drawImage(surface,
          (x + overscan - driftX) * pixelRatio, 0, (stripWidth + .15) * pixelRatio, surface.height,
          0, 0, stripWidth + .15, height + overscan * 2);
      }
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      // A quiet pair of flowing contours and individual grains make movement
      // visible within a few seconds, even while the large typography is read.
      context.lineWidth = .8;
      context.strokeStyle = 'rgba(169, 205, 199, .12)';
      for (const offset of [-.045, .065]) {
        context.beginPath();
        for (let step = 0; step <= 56; step++) {
          const horizontal = step / 56;
          const x = horizontal * width;
          const y = upperArc(horizontal, seconds) + height * offset;
          if (step === 0) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.stroke();
      }
      for (const particle of particles) {
        const horizontal = (particle.phase + seconds * particle.speed) % 1;
        const x = horizontal * width;
        const baseY = particle.lower
          ? height * (.91 + Math.sin(horizontal * 5.4 + 1.2 + seconds * .22) * .12)
          : upperArc(horizontal, seconds);
        const y = baseY + particle.band * height + Math.sin(seconds * .7 + particle.angle) * 9;
        const edgeFade = Math.pow(Math.sin(horizontal * Math.PI), .65);
        const pulse = .64 + Math.sin(seconds * 1.3 + particle.angle) * .36;
        context.globalAlpha = edgeFade * (.19 + pulse * .48);
        context.fillStyle = particle.lower ? '#94b3c1' : '#b4d0c8';
        context.fillRect(x, y, particle.size, particle.size);
        if (particle.glint) {
          context.globalAlpha *= .70;
          context.drawImage(glint, x - 5, y - 5, 11, 11);
        }
      }
      context.globalAlpha = 1;
      canvas.dataset.motionState = motionState();
      canvas.dataset.frame = String(++paintCount);
    }

    function buildSurface() {
      resizeFrame = 0;
      if (disposed) return;
      const bounds = canvas.getBoundingClientRect();
      if (bounds.width < 1 || bounds.height < 1) {
        width = height = 0;
        synchronize();
        return;
      }
      width = Math.round(bounds.width);
      height = Math.round(bounds.height);
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = background.width = Math.round(width * pixelRatio);
      canvas.height = background.height = Math.round(height * pixelRatio);
      const backdrop = background.getContext('2d');
      backdrop.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      backdrop.fillStyle = '#151c29';
      backdrop.fillRect(0, 0, width, height);
      const glow = backdrop.createRadialGradient(width * .64, height * .31, 0,
        width * .64, height * .31, Math.max(width * .67, height * .76));
      glow.addColorStop(0, 'rgba(65, 99, 101, .40)');
      glow.addColorStop(.44, 'rgba(40, 66, 79, .23)');
      glow.addColorStop(1, 'rgba(21, 28, 41, 0)');
      backdrop.fillStyle = glow;
      backdrop.fillRect(0, 0, width, height);

      const surfaceWidth = width + overscan * 2;
      const surfaceHeight = height + overscan * 2;
      surface.width = Math.round(surfaceWidth * pixelRatio);
      surface.height = Math.round(surfaceHeight * pixelRatio);
      const grain = surface.getContext('2d');
      grain.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      // A soft, elliptical light bed makes the dunes legible before the fine
      // stipple is added. It remains part of the pre-rendered moving surface.
      function ellipticalLight(cx, cy, rx, ry, stops) {
        grain.save();
        grain.translate(cx * surfaceWidth, cy * surfaceHeight);
        grain.scale(rx * surfaceWidth, ry * surfaceHeight);
        const light = grain.createRadialGradient(0, 0, 0, 0, 0, 1.25);
        stops.forEach(([position, color]) => light.addColorStop(position, color));
        grain.fillStyle = light;
        grain.fillRect(-1.3, -1.3, 2.6, 2.6);
        grain.restore();
      }
      ellipticalLight(.60, .075, .77, .64, [
        [0, 'rgba(76, 113, 126, 0)'],
        [.35, 'rgba(66, 104, 117, .10)'],
        [.58, 'rgba(73, 122, 129, .23)'],
        [.73, 'rgba(87, 139, 143, .40)'],
        [.81, 'rgba(119, 159, 161, .32)'],
        [.91, 'rgba(61, 96, 117, .08)'],
        [1, 'rgba(44, 72, 94, 0)']
      ]);
      ellipticalLight(.31, 1.30, .95, .48, [
        [0, 'rgba(86, 124, 138, 0)'],
        [.57, 'rgba(74, 109, 127, .04)'],
        [.77, 'rgba(91, 131, 142, .17)'],
        [.86, 'rgba(102, 139, 148, .11)'],
        [1, 'rgba(65, 97, 121, 0)']
      ]);
      // A fixed seed keeps the visual steady across resize and motion changes.
      let seed = 73521;
      const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const pointCount = Math.min(60000, Math.max(22000, Math.round(width * height / 17)));
      const buckets = Array.from({ length: 12 }, () => []);
      for (let index = 0; index < pointCount; index++) {
        const x = random(), y = random();
        const radius = Math.hypot((x - .60) / .77, (y - .075) / .64);
        const upperDune = Math.exp(-Math.pow((radius - 1) * 5.5, 2));
        const upperMist = Math.exp(-Math.pow((radius - .73) * 3.1, 2)) * .22;
        const lowerEdge = .91 + Math.sin(x * 5.4 + 1.2) * .12;
        const lowerDune = Math.exp(-Math.pow((y - lowerEdge) * 13, 2)) * .68;
        const texture = Math.min(1, .07 + upperDune * .70 + upperMist + lowerDune);
        const intensity = Math.min(11, Math.floor(texture * (5 + random() * 7)));
        buckets[intensity].push([x * surfaceWidth, y * surfaceHeight, .40 + random() * .72]);
      }
      buckets.forEach((points, intensity) => {
        grain.fillStyle = intensity > 6 ? '#b1cdc6' : '#98aebe';
        grain.globalAlpha = .075 + intensity * .042;
        for (const [x, y, size] of points) grain.fillRect(x, y, size, size);
      });
      grain.globalAlpha = 1;
      const liveCount = width < 640 ? 350 : 600;
      particles = Array.from({ length: liveCount }, (_, index) => ({
        phase: random(), speed: .004 + random() * .006,
        angle: random() * Math.PI * 2,
        band: (random() - .5) * .14,
        size: .55 + random() * 1.05,
        lower: index % 4 === 0,
        glint: index % 31 === 0
      }));
      paint();
      synchronize();
    }

    function canAnimate() {
      return motionState() === 'running';
    }
    function tick(time) {
      frame = 0;
      if (!canAnimate()) { previousTime = 0; return; }
      if (previousTime) elapsed += Math.min(time - previousTime, 100);
      previousTime = time;
      if (time - lastPaint >= 1000 / 30) {
        paint();
        lastPaint = time;
      }
      frame = requestAnimationFrame(tick);
    }
    function synchronize() {
      canvas.dataset.motionState = motionState();
      if (canAnimate()) {
        if (!frame) { previousTime = 0; frame = requestAnimationFrame(tick); }
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        previousTime = 0;
      }
    }
    function scheduleResize() {
      if (!resizeFrame) resizeFrame = requestAnimationFrame(buildSurface);
    }

    const resizeObserver = new ResizeObserver(scheduleResize);
    const intersectionObserver = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      synchronize();
    });
    resizeObserver.observe(canvas);
    intersectionObserver.observe(canvas);
    document.addEventListener('visibilitychange', synchronize);
    reducedMotion.addEventListener('change', synchronize);
    controllerRef.current = { synchronize };
    buildSurface();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', synchronize);
      reducedMotion.removeEventListener('change', synchronize);
      controllerRef.current = null;
      background.width = background.height = surface.width = surface.height = 0;
      glint.width = glint.height = 0;
      particles = [];
    };
  }, []);

  React.useEffect(() => { controllerRef.current?.synchronize(); }, [paused, active, forceMotion]);
  return h('canvas', { ref: canvasRef, className: 'night-scene', 'aria-hidden': true });
}

export { NightScene };
