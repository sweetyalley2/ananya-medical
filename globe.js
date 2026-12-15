(function () {
  'use strict';

  var DARK_PALETTE = [
    [34, 211, 238],  // cyan
    [56, 189, 248],  // sky blue
    [59, 130, 246],  // electric blue
    [139, 92, 246],  // violet
    [192, 132, 252]  // soft purple
  ];

  var LIGHT_PALETTE = [
    [37, 99, 235],   // sapphire blue
    [8, 145, 178],   // ocean cyan
    [99, 102, 241],  // indigo
    [124, 58, 237],  // violet
    [147, 51, 234]   // purple
  ];

  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  function easeInOutCubic(t) {
    return t < 0.5
      ? 4 * t * t * t
      : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function initParticleGlobe(canvas) {
    if (!canvas) {
      return null;
    }

    var ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    var CORE_COUNT = 210;
    var ORBIT_COUNT = 68;
    var GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

    var coreNodes = [];
    var edges = [];
    var orbitNodes = [];

    // Build Fibonacci lattice targets and scattered initial coordinates
    for (var i = 0; i < CORE_COUNT; i++) {
      var ty = 1 - (i / (CORE_COUNT - 1)) * 2;
      var radiusAtY = Math.sqrt(Math.max(0, 1 - ty * ty));
      var theta = GOLDEN_ANGLE * i;
      var tx = Math.cos(theta) * radiusAtY;
      var tz = Math.sin(theta) * radiusAtY;

      // Dispersed starting coordinates in unit-radius multiples
      var scatterDist = 1.7 + Math.random() * 1.35;
      var sPhi = Math.acos(2 * Math.random() - 1);
      var sTheta = Math.random() * Math.PI * 2;
      var sx = Math.sin(sPhi) * Math.cos(sTheta) * scatterDist;
      var sy = Math.cos(sPhi) * scatterDist;
      var sz = Math.sin(sPhi) * Math.sin(sTheta) * scatterDist;

      coreNodes.push({
        tx: tx,
        ty: ty,
        tz: tz,
        sx: sx,
        sy: sy,
        sz: sz,
        driftPhase: Math.random() * Math.PI * 2,
        driftSpeed: 0.7 + Math.random() * 0.9,
        delay: (i % 14) * 0.032,
        size: 1.55 + Math.random() * 1.45,
        colorIdx: i % DARK_PALETTE.length,
        pulsePhase: Math.random() * Math.PI * 2,
        // Reusable per-frame workspace
        px: 0,
        py: 0,
        pz: 0,
        sx2d: 0,
        sy2d: 0,
        depthAlpha: 0,
        scale: 1
      });
    }

    // Precompute neighbor constellation edges on the unit sphere (avoids O(N^2) work per frame)
    var MAX_CHORD_SQ = 0.365 * 0.365;
    for (var a = 0; a < CORE_COUNT; a++) {
      var na = coreNodes[a];
      var connections = 0;
      for (var b = a + 1; b < CORE_COUNT; b++) {
        var nb = coreNodes[b];
        var dx = na.tx - nb.tx;
        var dy = na.ty - nb.ty;
        var dz = na.tz - nb.tz;
        var distSq = dx * dx + dy * dy + dz * dz;
        if (distSq <= MAX_CHORD_SQ) {
          edges.push({
            a: a,
            b: b,
            colorIdx: (a + b) % DARK_PALETTE.length
          });
          connections++;
          if (connections >= 4) {
            break;
          }
        }
      }
    }

    // Orbiting particles around the assembled globe
    for (var o = 0; o < ORBIT_COUNT; o++) {
      orbitNodes.push({
        radiusFactor: 1.14 + Math.random() * 0.34,
        angle: Math.random() * Math.PI * 2,
        speed: (0.14 + Math.random() * 0.22) * (o % 3 === 0 ? -1 : 1),
        tiltX: (Math.random() - 0.5) * 1.45,
        tiltZ: (Math.random() - 0.5) * 1.1,
        size: 1.0 + Math.random() * 1.35,
        colorIdx: (o * 2) % DARK_PALETTE.length,
        pulseOffset: Math.random() * Math.PI * 2,
        px: 0,
        py: 0,
        pz: 0,
        sx2d: 0,
        sy2d: 0,
        scale: 1
      });
    }

    var state = {
      width: 360,
      height: 360,
      dpr: 1,
      startTime: null,
      lastTime: null,
      elapsed: 0,
      rotY: 0.4,
      pointerX: 0,
      pointerY: 0,
      smoothTiltX: 0.24,
      smoothTiltY: 0,
      rafId: 0,
      isVisible: true,
      reducedMotion: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    };

    function isDarkTheme() {
      return document.documentElement.dataset.theme !== 'light';
    }

    function resizeCanvas() {
      var parent = canvas.parentElement;
      if (!parent) {
        return;
      }
      var rect = parent.getBoundingClientRect();
      var size = Math.max(220, Math.round(Math.min(rect.width || 360, rect.height || rect.width || 360)));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);

      state.width = size;
      state.height = size;
      state.dpr = dpr;

      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      canvas.style.width = size + 'px';
      canvas.style.height = size + 'px';

      if (state.reducedMotion) {
        renderFrame(5.0);
      }
    }

    function projectPoint(x, y, z, radius, fov, cx, cy, cosY, sinY, cosX, sinX) {
      // Rotate around Y axis
      var x1 = x * cosY - z * sinY;
      var z1 = x * sinY + z * cosY;
      // Rotate around X axis
      var y2 = y * cosX - z1 * sinX;
      var z2 = y * sinX + z1 * cosX;

      var worldX = x1 * radius;
      var worldY = y2 * radius;
      var worldZ = z2 * radius;

      var perspective = fov / (fov + worldZ);
      return {
        sx: cx + worldX * perspective,
        sy: cy + worldY * perspective,
        zNorm: z2,
        scale: perspective
      };
    }

    function drawAtmosphericGlow(cx, cy, radius, dark, formation) {
      var glowRadius = radius * (1.42 + 0.12 * formation);
      var grad = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, glowRadius);

      if (dark) {
        grad.addColorStop(0, 'rgba(34, 211, 238, ' + (0.16 * formation + 0.05) + ')');
        grad.addColorStop(0.42, 'rgba(59, 130, 246, ' + (0.12 * formation + 0.04) + ')');
        grad.addColorStop(0.74, 'rgba(139, 92, 246, ' + (0.07 * formation + 0.02) + ')');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      } else {
        grad.addColorStop(0, 'rgba(59, 130, 246, ' + (0.13 * formation + 0.04) + ')');
        grad.addColorStop(0.45, 'rgba(16, 185, 129, ' + (0.08 * formation + 0.03) + ')');
        grad.addColorStop(0.75, 'rgba(139, 92, 246, ' + (0.06 * formation + 0.02) + ')');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawOrbitalGuideRing(cx, cy, radius, fov, cosY, sinY, cosX, sinX, dark, ringTilt, alpha) {
      if (alpha <= 0.01) {
        return;
      }
      var SEGMENTS = 64;
      var sinTilt = Math.sin(ringTilt);
      var cosTilt = Math.cos(ringTilt);

      ctx.beginPath();
      for (var s = 0; s <= SEGMENTS; s++) {
        var a = (s / SEGMENTS) * Math.PI * 2;
        var rx = Math.cos(a) * 1.24;
        var rz = Math.sin(a) * 1.24;
        var ry = rz * sinTilt;
        var rzTilted = rz * cosTilt;
        var pt = projectPoint(rx, ry, rzTilted, radius, fov, cx, cy, cosY, sinY, cosX, sinX);
        if (s === 0) {
          ctx.moveTo(pt.sx, pt.sy);
        } else {
          ctx.lineTo(pt.sx, pt.sy);
        }
      }
      ctx.strokeStyle = dark
        ? 'rgba(56, 189, 248, ' + (0.12 * alpha) + ')'
        : 'rgba(37, 99, 235, ' + (0.10 * alpha) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    function renderFrame(elapsedSeconds) {
      var w = state.width;
      var h = state.height;
      var dpr = state.dpr;
      var dark = isDarkTheme();
      var palette = dark ? DARK_PALETTE : LIGHT_PALETTE;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var cx = w * 0.5;
      var cy = h * 0.5;
      var radius = Math.min(w, h) * 0.335;
      var fov = radius * 3.1;

      // Global timeline: 0..0.85s dispersed float -> 0.85..3.35s coalesce -> 3.35s+ steady globe
      var globalFormation = state.reducedMotion
        ? 1
        : smoothstep(0.75, 3.3, elapsedSeconds);

      var targetTiltX = 0.24 + state.pointerY * 0.22;
      var targetTiltY = state.pointerX * 0.28;
      state.smoothTiltX += (targetTiltX - state.smoothTiltX) * 0.08;
      state.smoothTiltY += (targetTiltY - state.smoothTiltY) * 0.08;

      var rotY = state.rotY + state.smoothTiltY;
      var cosY = Math.cos(rotY);
      var sinY = Math.sin(rotY);
      var cosX = Math.cos(state.smoothTiltX);
      var sinX = Math.sin(state.smoothTiltX);

      drawAtmosphericGlow(cx, cy, radius, dark, globalFormation);
      drawOrbitalGuideRing(cx, cy, radius, fov, cosY, sinY, cosX, sinX, dark, 0.42, globalFormation);
      drawOrbitalGuideRing(cx, cy, radius, fov, cosY, sinY, cosX, sinX, dark, -0.58, globalFormation * 0.75);

      // Update and project core sphere particles
      for (var i = 0; i < CORE_COUNT; i++) {
        var node = coreNodes[i];
        var localProgress = state.reducedMotion
          ? 1
          : clamp((elapsedSeconds - 0.65 - node.delay) / 2.35, 0, 1);
        var eased = easeInOutCubic(localProgress);

        var driftFade = 1 - eased;
        var driftAngle = elapsedSeconds * node.driftSpeed + node.driftPhase;
        var driftX = Math.cos(driftAngle) * 0.16 * driftFade;
        var driftY = Math.sin(driftAngle * 1.15) * 0.16 * driftFade;
        var driftZ = Math.sin(driftAngle * 0.85) * 0.14 * driftFade;

        var x = node.sx + (node.tx - node.sx) * eased + driftX;
        var y = node.sy + (node.ty - node.sy) * eased + driftY;
        var z = node.sz + (node.tz - node.sz) * eased + driftZ;

        // Subtle living breath once assembled
        var breathe = 1 + Math.sin(elapsedSeconds * 1.4 + node.pulsePhase) * 0.012 * eased;
        var proj = projectPoint(
          x * breathe,
          y * breathe,
          z * breathe,
          radius,
          fov,
          cx,
          cy,
          cosY,
          sinY,
          cosX,
          sinX
        );

        node.sx2d = proj.sx;
        node.sy2d = proj.sy;
        node.pz = proj.zNorm;
        node.scale = proj.scale;
        node.depthAlpha = clamp((1 - proj.zNorm) * 0.5, 0.14, 1);
        node.localProgress = eased;
      }

      // Draw connecting lines as nodes assemble
      var lineFactor = state.reducedMotion ? 1 : smoothstep(0.32, 0.94, globalFormation);
      if (lineFactor > 0.01) {
        ctx.lineWidth = 0.85;
        for (var e = 0; e < edges.length; e++) {
          var edge = edges[e];
          var na = coreNodes[edge.a];
          var nb = coreNodes[edge.b];
          var avgDepth = (na.depthAlpha + nb.depthAlpha) * 0.5;
          var pairReady = Math.min(na.localProgress, nb.localProgress);
          var alpha = lineFactor * pairReady * avgDepth * (dark ? 0.36 : 0.28);

          if (alpha < 0.02) {
            continue;
          }

          var rgb = palette[edge.colorIdx];
          ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo(na.sx2d, na.sy2d);
          ctx.lineTo(nb.sx2d, nb.sy2d);
          ctx.stroke();
        }
      }

      // Project orbital particles
      var orbitOpacityScale = 0.45 + 0.55 * globalFormation;
      for (var o = 0; o < ORBIT_COUNT; o++) {
        var orb = orbitNodes[o];
        var angle = orb.angle + elapsedSeconds * orb.speed;
        var rOrb = orb.radiusFactor * (1.28 - 0.28 * globalFormation);
        var ox = Math.cos(angle) * rOrb;
        var oz = Math.sin(angle) * rOrb;
        var oy = oz * Math.sin(orb.tiltX) + ox * Math.sin(orb.tiltZ) * 0.35;
        var ozTilted = oz * Math.cos(orb.tiltX);

        var oProj = projectPoint(ox, oy, ozTilted, radius, fov, cx, cy, cosY, sinY, cosX, sinX);
        orb.sx2d = oProj.sx;
        orb.sy2d = oProj.sy;
        orb.pz = oProj.zNorm;
        orb.scale = oProj.scale;
      }

      // Sort core nodes back-to-front only loosely via two passes (back hemisphere, then front)
      for (var pass = 0; pass < 2; pass++) {
        var drawFront = pass === 1;

        for (var k = 0; k < ORBIT_COUNT; k++) {
          var orbNode = orbitNodes[k];
          if ((orbNode.pz < 0) !== drawFront) {
            continue;
          }
          var oDepth = clamp((1 - orbNode.pz / 1.5) * 0.5, 0.2, 0.95);
          var oPulse = 0.72 + 0.28 * Math.sin(elapsedSeconds * 2.1 + orbNode.pulseOffset);
          var oAlpha = oDepth * oPulse * orbitOpacityScale * (dark ? 0.85 : 0.72);
          var oRgb = palette[orbNode.colorIdx];
          var oSize = orbNode.size * orbNode.scale;

          ctx.fillStyle = 'rgba(' + oRgb[0] + ',' + oRgb[1] + ',' + oRgb[2] + ',' + (oAlpha * 0.22).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(orbNode.sx2d, orbNode.sy2d, oSize * 2.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(' + oRgb[0] + ',' + oRgb[1] + ',' + oRgb[2] + ',' + oAlpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(orbNode.sx2d, orbNode.sy2d, oSize, 0, Math.PI * 2);
          ctx.fill();
        }

        for (var n = 0; n < CORE_COUNT; n++) {
          var pNode = coreNodes[n];
          if ((pNode.pz < 0) !== drawFront) {
            continue;
          }
          var pRgb = palette[pNode.colorIdx];
          var pPulse = 0.82 + 0.18 * Math.sin(elapsedSeconds * 2.4 + pNode.pulsePhase);
          var pAlpha = pNode.depthAlpha * pPulse * (dark ? 0.95 : 0.88);
          var pRadius = pNode.size * pNode.scale;

          // Subtle outer glow on foreground nodes
          if (drawFront) {
            ctx.fillStyle = 'rgba(' + pRgb[0] + ',' + pRgb[1] + ',' + pRgb[2] + ',' + (pAlpha * 0.24).toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(pNode.sx2d, pNode.sy2d, pRadius * 2.6, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = 'rgba(' + pRgb[0] + ',' + pRgb[1] + ',' + pRgb[2] + ',' + pAlpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(pNode.sx2d, pNode.sy2d, pRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function tick(now) {
      if (!state.isVisible || document.hidden || state.reducedMotion) {
        state.rafId = 0;
        return;
      }

      if (state.startTime === null) {
        state.startTime = now;
        state.lastTime = now;
      }

      var dt = Math.min((now - state.lastTime) / 1000, 0.05);
      state.lastTime = now;
      state.elapsed = (now - state.startTime) / 1000;
      state.rotY += dt * 0.24;

      renderFrame(state.elapsed);
      state.rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (state.reducedMotion) {
        renderFrame(5.0);
        return;
      }
      if (!state.rafId && state.isVisible && !document.hidden) {
        state.lastTime = performance.now();
        state.rafId = window.requestAnimationFrame(tick);
      }
    }

    function stopLoop() {
      if (state.rafId) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
    }

    // Track pointer gently over the hero container for subtle parallax tilt
    var heroEl = canvas.closest('.hero-section') || canvas;
    heroEl.addEventListener('pointermove', function (event) {
      var rect = heroEl.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return;
      }
      state.pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      state.pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    });

    heroEl.addEventListener('pointerleave', function () {
      state.pointerX = 0;
      state.pointerY = 0;
    });

    if (typeof ResizeObserver === 'function' && canvas.parentElement) {
      var ro = new ResizeObserver(resizeCanvas);
      ro.observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }

    if (typeof IntersectionObserver === 'function') {
      var io = new IntersectionObserver(function (entries) {
        if (!entries || !entries[0]) {
          return;
        }
        state.isVisible = entries[0].isIntersecting;
        if (state.isVisible) {
          startLoop();
        } else {
          stopLoop();
        }
      }, { threshold: 0.05 });
      io.observe(canvas);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    });

    resizeCanvas();
    startLoop();

    return {
      redraw: function () {
        renderFrame(state.reducedMotion ? 5.0 : state.elapsed);
      },
      resize: resizeCanvas,
      pause: stopLoop,
      resume: startLoop
    };
  }

  window.ParticleGlobe = {
    init: initParticleGlobe
  };
})();
