export function createExporter({
  exportRenderer,
  scene,
  exportCamera,
  width = 720,
  height = 1280,
  onBeforeFrame
}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  let activeAbort = null;
  let activeRecorder = null;

  function resize(w, h) {
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    exportRenderer.setSize(w, h, false);
  }

  function drawFrame(frameIndex, fps, timeSec, shot) {
    if (typeof onBeforeFrame === 'function') {
      onBeforeFrame({ frameIndex, fps, timeSec, shot, width, height });
    }
    exportRenderer.render(scene, exportCamera);
    if (!ctx) return canvas;

    ctx.drawImage(exportRenderer.domElement, 0, 0, width, height);

    const text = (shot?.caption || '').trim();
    if (text) {
      const scale = Math.min(width, height) / 720;
      ctx.save();
      ctx.font = `700 ${Math.round(34 * scale)}px Inter, Roboto, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const padX = 28 * scale;
      const maxW = (720 - 60) * scale;
      const boxW = Math.min(660 * scale, ctx.measureText(text).width + padX * 2);
      const boxH = 68 * scale;
      const boxX = (width - boxW) / 2;
      const pos = shot?.captionPos || 'bottom';
      const bottomSafeY = height > width ? height * 0.78 - boxH - 12 * scale : height * 0.84 - boxH / 2;
      const topSafeY = height > width ? Math.max(height * 0.08, height * 0.14 + 12 * scale) : height * 0.08;
      const boxY = pos === 'top' ? topSafeY : (pos === 'center' ? (height - boxH) / 2 : bottomSafeY);
      ctx.fillStyle = 'rgba(11, 16, 32, 0.78)';
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(text, width / 2, boxY + boxH / 2, maxW);
      ctx.restore();
    }

    if (shot?.transitionStyle === 'fade' && shot.duration > 0) {
      const win = Math.min(0.6, shot.duration * 0.15);
      let alpha = 0;
      if (timeSec < win) alpha = 1 - timeSec / win;
      else if (timeSec > shot.duration - win) alpha = 1 - (shot.duration - timeSec) / win;
      if (alpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(11, 16, 32, ${Math.min(1, alpha).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    return canvas;
  }

  async function canUseWebCodecs(fps, bitrate) {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return false;
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: 'vp8',
        width,
        height,
        bitrate,
        framerate: fps
      });
      return Boolean(support?.supported);
    } catch {
      return false;
    }
  }

  async function encodeWithWebCodecs(shot, fps, bitrate, signal, onProgress) {
    const totalFrames = Math.max(1, Math.round(shot.duration * fps));
    const chunks = [];
    let encoderError = null;

    const encoder = new VideoEncoder({
      output: (chunk) => {
        const buf = new Uint8Array(chunk.byteLength);
        chunk.copyTo(buf);
        chunks.push({
          type: chunk.type,
          timestamp: chunk.timestamp,
          duration: chunk.duration,
          data: buf
        });
      },
      error: (err) => { encoderError = err; }
    });

    encoder.configure({
      codec: 'vp8',
      width,
      height,
      bitrate,
      framerate: fps
    });

    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted || encoderError) break;
      const t = i / fps;
      drawFrame(i, fps, t, shot);

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1_000_000) / fps),
        duration: Math.round(1_000_000 / fps)
      });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();

      if (encoder.encodeQueueSize > 6) {
        await encoder.flush();
      }
      if (typeof onProgress === 'function') onProgress((i + 1) / totalFrames, 'webcodecs');
      await new Promise((r) => requestAnimationFrame(r));
    }

    if (signal.aborted) {
      try { encoder.close(); } catch {}
      return null;
    }
    await encoder.flush();
    encoder.close();
    if (encoderError) throw encoderError;

    // Raw encoded chunk bundle (.webm muxing still benefits from ffmpeg in Termux).
    const totalBytes = chunks.reduce((sum, c) => sum + c.data.byteLength, 0);
    const meta = new TextEncoder().encode(JSON.stringify({
      codec: 'vp8',
      width,
      height,
      fps,
      frames: chunks.map((c) => ({ type: c.type, timestamp: c.timestamp, duration: c.duration, size: c.data.byteLength }))
    }));
    const headerLen = new Uint32Array([meta.byteLength]);
    const payload = new Uint8Array(4 + meta.byteLength + totalBytes);
    payload.set(new Uint8Array(headerLen.buffer), 0);
    payload.set(meta, 4);
    let offset = 4 + meta.byteLength;
    for (const c of chunks) {
      payload.set(c.data, offset);
      offset += c.data.byteLength;
    }
    return { blob: new Blob([payload], { type: 'application/octet-stream' }), mode: 'webcodecs-ivf-bundle' };
  }

  function encodeWithRecorder(shot, fps, bitrate, signal, onProgress) {
    return new Promise((resolve, reject) => {
      if (!canvas.captureStream || typeof MediaRecorder === 'undefined') {
        reject(new Error('Canvas recording unsupported'));
        return;
      }
      const stream = canvas.captureStream(fps);
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
        .find((t) => MediaRecorder.isTypeSupported(t));
      if (!mime) {
        stream.getTracks().forEach((tr) => tr.stop());
        reject(new Error('WebM recording unsupported'));
        return;
      }

      const chunks = [];
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
      activeRecorder = rec;

      const onAbort = () => {
        if (rec.state === 'recording') rec.stop();
      };
      signal.addEventListener('abort', onAbort, { once: true });

      rec.ondataavailable = (e) => {
        if (e.data.size && !signal.aborted) chunks.push(e.data);
      };
      rec.onerror = (e) => {
        signal.removeEventListener('abort', onAbort);
        stream.getTracks().forEach((tr) => tr.stop());
        activeRecorder = null;
        reject(e.error || new Error('MediaRecorder error'));
      };
      rec.onstop = () => {
        signal.removeEventListener('abort', onAbort);
        stream.getTracks().forEach((tr) => tr.stop());
        activeRecorder = null;
        if (signal.aborted || !chunks.length) {
          resolve(null);
          return;
        }
        resolve({ blob: new Blob(chunks, { type: 'video/webm' }), mode: 'mediarecorder-webm' });
      };

      const totalFrames = Math.max(1, Math.round(shot.duration * fps));
      let frameIndex = 0;
      drawFrame(0, fps, 0, shot);
      rec.start(100);
      const start = performance.now();

      const step = (now) => {
        if (signal.aborted || rec.state !== 'recording') {
          if (rec.state === 'recording') rec.stop();
          return;
        }
        const t = Math.min((now - start) / 1000, shot.duration);
        frameIndex = Math.min(totalFrames, Math.floor(t * fps));
        drawFrame(frameIndex, fps, t, shot);
        if (typeof onProgress === 'function') onProgress(t / Math.max(shot.duration, 0.001), 'mediarecorder');
        if (t < shot.duration) requestAnimationFrame(step);
        else rec.stop();
      };
      requestAnimationFrame(step);
    });
  }

  async function exportShot(shot, { fps = 24, bitrate = 7_000_000, preferWebCodecs = false, onProgress } = {}) {
    if (activeAbort) throw new Error('Export already running');
    const controller = new AbortController();
    activeAbort = controller;
    try {
      if (preferWebCodecs && await canUseWebCodecs(fps, bitrate)) {
        return await encodeWithWebCodecs(shot, fps, bitrate, controller.signal, onProgress);
      }
      return await encodeWithRecorder(shot, fps, bitrate, controller.signal, onProgress);
    } finally {
      activeAbort = null;
    }
  }

  function cancel() {
    if (activeAbort) activeAbort.abort();
    if (activeRecorder?.state === 'recording') activeRecorder.stop();
  }

  return { canvas, resize, drawFrame, exportShot, cancel };
}
