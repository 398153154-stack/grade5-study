/**
 * Smooth Pointer-Event drawing canvas for iPad Apple Pencil & touch.
 * Works for both Math scratchpads and Chinese 田字格 writing boxes.
 */
export function attachDrawingCanvas(canvas, options = {}) {
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  let color = options.color || '#1F2933';
  let lineWidth = options.lineWidth || 3;
  let eraser = false;
  let drawing = false;
  let last = null;
  const strokes = [];
  let currentStroke = null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width === targetW && canvas.height === targetH) return;
    // Save existing bitmap
    const snapshot = document.createElement('canvas');
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;
    if (canvas.width > 0 && canvas.height > 0) {
      snapshot.getContext('2d').drawImage(canvas, 0, 0);
    }
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (snapshot.width > 0 && snapshot.height > 0) {
      ctx.drawImage(snapshot, 0, 0, rect.width, rect.height);
    }
  }

  function pos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      p: e.pressure && e.pressure > 0 ? e.pressure : 0.5
    };
  }

  function start(e) {
    e.preventDefault();
    resize();
    canvas.setPointerCapture?.(e.pointerId);
    drawing = true;
    const p = pos(e);
    last = p;
    currentStroke = { color, lineWidth, eraser, pts: [p] };
    ctx.save();
    ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
    ctx.fillStyle = eraser ? 'rgba(0,0,0,1)' : color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (eraser ? 14 : lineWidth) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function move(e) {
    if (!drawing) return;
    e.preventDefault();
    const p = pos(e);
    const width = eraser ? 20 : lineWidth * (0.75 + p.p * 0.7);
    ctx.save();
    ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = eraser ? 'rgba(0,0,0,1)' : color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    last = p;
    if (currentStroke) currentStroke.pts.push(p);
  }

  function end(e) {
    if (!drawing) return;
    e.preventDefault();
    drawing = false;
    if (currentStroke) strokes.push(currentStroke);
    currentStroke = null;
    last = null;
  }

  function redrawAll() {
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    for (const st of strokes) {
      if (!st.pts.length) continue;
      ctx.save();
      ctx.globalCompositeOperation = st.eraser ? 'destination-out' : 'source-over';
      ctx.strokeStyle = st.eraser ? 'rgba(0,0,0,1)' : st.color;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (st.pts.length === 1) {
        const pt = st.pts[0];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, (st.eraser ? 14 : st.lineWidth) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (let i = 1; i < st.pts.length; i++) {
          const a = st.pts[i - 1];
          const b = st.pts[i];
          ctx.lineWidth = st.eraser ? 20 : st.lineWidth * (0.75 + b.p * 0.7);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  canvas.addEventListener('pointerdown', start, { passive: false });
  canvas.addEventListener('pointermove', move, { passive: false });
  canvas.addEventListener('pointerup', end, { passive: false });
  canvas.addEventListener('pointercancel', end, { passive: false });

  requestAnimationFrame(resize);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(canvas);

  return {
    clear() {
      strokes.length = 0;
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
    },
    undo() {
      strokes.pop();
      redrawAll();
    },
    setColor(c) {
      color = c;
      eraser = false;
    },
    setEraser(on) {
      eraser = !!on;
    },
    setLineWidth(w) {
      lineWidth = w;
    },
    destroy() {
      ro?.disconnect();
      canvas.removeEventListener('pointerdown', start);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', end);
      canvas.removeEventListener('pointercancel', end);
    }
  };
}
