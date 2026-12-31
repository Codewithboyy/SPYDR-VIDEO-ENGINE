
  import { createStoryEngine } from './story-engine.js?spydr=20261231fix';

  const initializeStoryDirector = async () => {
    if (window.__SPYDR_STORY_DIRECTOR_INIT__) return;
    window.__SPYDR_STORY_DIRECTOR_INIT__ = true;
    const host = document.querySelector('#spydr-inspector') || document.body;
    if (!document.querySelector('#spydr-story-panel')) {
      const panel = document.createElement('div');
      panel.id = 'spydr-story-panel';
      panel.style.cssText = 'width:100%;margin:10px 0;padding:10px;border-radius:8px;background:rgba(15,23,42,0.75);border:1px solid rgba(255,255,255,0.16);display:flex;flex-direction:column;gap:8px;';
      panel.innerHTML = `
        <div style="font-size:13px;font-weight:700;">JSON Story Director (story.json)</div>
        <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;">
          <button type="button" id="storyLoadBtn">Load JSON</button>
          <button type="button" id="storyPlayBtn">Play Story</button>
          <button type="button" id="storyStopBtn">Pause</button>
          <button type="button" id="storySaveBtn">Export JSON</button>
        </div>
        <input type="file" id="storyNarrationFile" accept="audio/*,.mp3,.m4a,.wav,.ogg" aria-label="Choose narration audio" />
        <select id="storyExportResolution" style="width:100%;background:#020617;color:#e2e8f0;padding:7px;border:1px solid #334155;border-radius:6px;">
          <option value="720">720p vertical</option>
          <option value="1080">1080p vertical</option>
        </select>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button type="button" id="storyExportBtn">Export Full Story + Audio</button>
          <button type="button" id="storyExportCancelBtn" disabled>Cancel Export</button>
        </div>
        <input type="range" id="storyScrub" min="0" max="66" step="0.1" value="0" />
        <div id="storyCaptionBar" style="font-size:12px;color:#fde68a;min-height:18px;"></div>
        <textarea id="storyJsonEditor" rows="10" style="width:100%;font-family:monospace;font-size:11px;background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:6px;padding:8px;"></textarea>
        <div id="storyStatus" style="font-size:12px;color:#94a3b8;">Booting...</div>
      `;
      host.appendChild(panel);
    }

    const editor = document.querySelector('#storyJsonEditor');
    const statusEl = document.querySelector('#storyStatus');
    const captionEl = document.querySelector('#storyCaptionBar');
    const scrubEl = document.querySelector('#storyScrub');
    const captionOverlay = document.querySelector('#captionOverlay');
    let narratorActive = false;

    function speakStoryShot(shot) {
      if (!narratorActive || !('speechSynthesis' in window) || !shot) return;

      const config = shot.narration && typeof shot.narration === 'object'
        ? shot.narration : {};
      if (shot.narration === false || config.enabled === false) return;

      const narrationText = typeof shot.narration === 'string'
    ? shot.narration : (config.text || '');
  const dialogueText = Array.isArray(shot.dialogue)
    ? shot.dialogue
        .map(line => {
          if (typeof line === 'string') return line;
          const speaker = String(line.speaker || '').trim();
          const words = String(line.text || '').trim();
          return [speaker, words].filter(Boolean).join(': ');
        })
        .filter(Boolean)
        .join(' ')
    : '';
  const spokenText = [narrationText, dialogueText]
    .filter(Boolean)
    .join(' ');
      if (!String(spokenText).trim()) return;

      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(String(spokenText));
      utterance.rate = Math.max(0.7, Math.min(1.4, Number(config.rate ?? 0.98)));
      utterance.pitch = Math.max(0.7, Math.min(2, Number(config.pitch ?? 1.0)));
      utterance.volume = Math.max(0, Math.min(1, Number(config.volume ?? 1)));

      const voices = window.speechSynthesis.getVoices();
      const voice = voices.find(v => v.name === config.voice)
        || voices.find(v => /^en/i.test(v.lang) && /google.*english|english.*(us|uk)/i.test(v.name))
        || voices.find(v => /^en/i.test(v.lang));

      if (voice) utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    }

    function updateCaptionPosition() {
      if (!captionOverlay) return;
      const position = document.querySelector('#captionPos')?.value || 'bottom';
      captionOverlay.style.top = position === 'top' ? '12px'
        : position === 'center' ? '50%' : 'auto';
      captionOverlay.style.bottom = position === 'bottom' ? '12px' : 'auto';
      captionOverlay.style.transform = position === 'center' ? 'translateY(-50%)' : 'none';
    }

    document.querySelector('#captionPos')?.addEventListener('change', updateCaptionPosition);
    updateCaptionPosition();

    // Replace the static "Booting..." placeholder immediately: whatever
    // happens from here on should always end with an explicit status, never
    // silence. (Previously, if fetch failed or anything below threw, the
    // "Booting..." text just sat there forever with no error ever shown.)
    statusEl.textContent = 'Fetching story.json...';
    let fetchedOk = false;
    const fetchErrors = [];
    for (const url of ['./story.json']) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          editor.value = await res.text();
          fetchedOk = true;
          break;
        }
        fetchErrors.push(`${url}: HTTP ${res.status}`);
      } catch (err) {
        fetchErrors.push(`${url}: ${err.message}`);
      }
    }
    if (!fetchedOk) {
      statusEl.textContent = `Could not load a story file (${fetchErrors.join(' / ')}). Paste JSON below and tap Load JSON.`;
    } else {
      statusEl.textContent = 'Story file fetched — starting 3D engine...';
    }

    try {

    const waitForEngineCtx = () => new Promise((resolve, reject) => {
      const isReady = (ctx) =>
        ctx?.scene && ctx?.camera && ctx?.renderer &&
        typeof ctx.renderer.render === 'function';

      const existing = window.__SPYDR_CTX__ || window.spydrEngine;
      if (isReady(existing)) {
        resolve(existing);
        return;
      }

      let elapsed = 0;
      const interval = 100;
      const timeout = 10000;

      const timer = setInterval(() => {
        elapsed += interval;
        const ctx = window.__SPYDR_CTX__ || window.spydrEngine;

        if (isReady(ctx)) {
          clearInterval(timer);
          resolve(ctx);
          return;
        }

        if (elapsed >= timeout) {
          clearInterval(timer);
          reject(new Error(
            'Main 3D engine did not initialize within 10 seconds. ' +
            'Check the app.js startup error in the browser console.'
          ));
        }
      }, interval);
    });

    const ctx = await waitForEngineCtx();

    const syncSize = () => {
      const viewport = document.querySelector('#viewport');
      if (!viewport || !ctx.renderer || !ctx.camera) return;
      const w = Math.max(1, viewport.clientWidth);
      const h = Math.max(1, viewport.clientHeight);
      ctx.camera.aspect = w / h;
      ctx.camera.updateProjectionMatrix();
      if (ctx.ownsLoop) {
        ctx.renderer.setSize(w, h, false);
      }
    };
    syncSize();
    window.addEventListener('resize', syncSize);

    const engine = createStoryEngine({
      scene: ctx.scene,
      camera: ctx.camera,
      selectableObjects: ctx.selectableObjects || [],
      physics: ctx.physics || null,
      onCaption: (txt) => {
        captionEl.textContent = txt ? `Caption: ${txt}` : '';
        if (captionOverlay) {
          captionOverlay.textContent = txt || '';
          captionOverlay.style.display = txt ? 'block' : 'none';
          captionOverlay.style.position = 'absolute';
          captionOverlay.style.left = '10px';
          captionOverlay.style.right = '10px';
          captionOverlay.style.zIndex = '20';
          captionOverlay.style.pointerEvents = 'none';
          captionOverlay.style.textAlign = 'center';
          captionOverlay.style.whiteSpace = 'normal';
          captionOverlay.style.overflowWrap = 'anywhere';
          captionOverlay.style.fontSize = '15px';
          captionOverlay.style.fontWeight = '800';
          captionOverlay.style.lineHeight = '1.35';
          captionOverlay.style.letterSpacing = '0';
          captionOverlay.style.color = '#ffffff';
          captionOverlay.style.background = 'rgba(0,0,0,0.72)';
          captionOverlay.style.padding = '9px 12px';
          captionOverlay.style.borderRadius = '9px';
          captionOverlay.style.textShadow = '0 1px 3px #000';
          updateCaptionPosition();
        }
        const capInput = document.querySelector('#captionInput');
        if (capInput && txt) capInput.value = txt;
      },
      onShotChange: (shot) => speakStoryShot(shot),
      onStatus: (msg) => { statusEl.textContent = msg; },
    });
    window.__SPYDR_STORY__ = engine;

    if (window.__SPYDR_STORY_TIMER__) {
      clearInterval(window.__SPYDR_STORY_TIMER__);
      window.__SPYDR_STORY_TIMER__ = null;
    }

    let lastFrame = performance.now();
    const renderTick = (now) => {
      const dt = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;
      engine.update(dt);
      if (ctx.ownsLoop && ctx.renderer && ctx.scene && ctx.camera) {
        ctx.renderer.render(ctx.scene, ctx.camera);
      }
      if (scrubEl && document.activeElement !== scrubEl) {
        const total = engine.getTotalDuration();
        if (total > 0) scrubEl.max = String(total);
      }
      requestAnimationFrame(renderTick);
    };
    requestAnimationFrame(renderTick);

    const loadFromEditor = () => {
      try {
        const parsed = JSON.parse(editor.value);
        const res = engine.loadStory(parsed);
        if (res.ok) {
          window.__SPYDR_STORY_CAMERA_ACTIVE__ = parsed.shots?.some(shot => shot.camera) || false;
          if (scrubEl) scrubEl.max = String(Math.max(1, engine.getTotalDuration()));
        }
      } catch (err) {
        statusEl.textContent = `JSON Parse Error: ${err.message}`;
      }
    };

    document.querySelector('#storyLoadBtn')?.addEventListener('click', loadFromEditor);
    document.querySelector('#storyPlayBtn')?.addEventListener('click', () => {
      narratorActive = true;
      engine.play();
    });
    document.querySelector('#storyStopBtn')?.addEventListener('click', () => {
      narratorActive = false;
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      engine.stop();
    });
    scrubEl?.addEventListener('input', () => {
      narratorActive = false;
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      engine.stop();
      engine.seek(Number(scrubEl.value));
      if (ctx.ownsLoop && ctx.renderer && ctx.scene && ctx.camera) {
        ctx.renderer.render(ctx.scene, ctx.camera);
      }
    });
    document.querySelector('#storySaveBtn')?.addEventListener('click', () => {
      const blob = new Blob([editor.value], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'story.json';
      a.click();
      URL.revokeObjectURL(url);
    });


    const narrationFileEl = document.querySelector('#storyNarrationFile');
    const resolutionEl = document.querySelector('#storyExportResolution');
    const exportBtn = document.querySelector('#storyExportBtn');
    const cancelBtn = document.querySelector('#storyExportCancelBtn');
    let storyRecorder = null;
    let cancelStoryExport = false;

    cancelBtn.addEventListener('click', () => {
      cancelStoryExport = true;
      if (storyRecorder?.state === 'recording') storyRecorder.stop();
    });

    exportBtn.addEventListener('click', async () => {
      const file = narrationFileEl.files?.[0];
      const total = engine.getTotalDuration();
      if (storyRecorder || !total) return;
      if (!file) {
        statusEl.textContent = 'Choose your narration audio file first.';
        return;
      }
      if (!ctx.renderer.domElement.captureStream || !window.MediaRecorder) {
        statusEl.textContent = 'Canvas recording is not supported by this browser.';
        return;
      }

      const width = resolutionEl.value === '1080' ? 1080 : 720;
      const height = Math.round(width * 16 / 9);
      const fps = 30;
      const canvas = ctx.renderer.domElement;
      const viewport = document.querySelector('#viewport');
      const saved = {
        aspect: ctx.camera.aspect,
        fov: ctx.camera.fov,
        position: ctx.camera.position.clone(),
        quaternion: ctx.camera.quaternion.clone(),
        up: ctx.camera.up.clone(),
        zoom: ctx.camera.zoom,
        pixelRatio: ctx.renderer.getPixelRatio()
      };

      let stream, audioContext, audio, audioUrl, recorder;
      cancelStoryExport = false;
      exportBtn.disabled = true;
      cancelBtn.disabled = false;
      narrationFileEl.disabled = true;
      resolutionEl.disabled = true;
      narratorActive = false;
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      engine.stop();

      try {
        ctx.renderer.setPixelRatio(1);
        ctx.renderer.setSize(width, height, false);
        ctx.camera.aspect = width / height;
        ctx.camera.updateProjectionMatrix();
        engine.seek(0);
        ctx.renderer.render(ctx.scene, ctx.camera);

        stream = canvas.captureStream(fps);
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('Web Audio is unavailable.');
        audioContext = new AC();
        const destination = audioContext.createMediaStreamDestination();
        audio = new Audio();
        audio.preload = 'auto';
        audioUrl = URL.createObjectURL(file);
        audio.src = audioUrl;
        const source = audioContext.createMediaElementSource(audio);
        source.connect(destination);
        stream.addTrack(destination.stream.getAudioTracks()[0]);
        await audioContext.resume();

        const mime = [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm'
        ].find(t => MediaRecorder.isTypeSupported(t));
        if (!mime) throw new Error('WebM recording is unsupported.');

        const chunks = [];
        recorder = new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: width === 1080 ? 12000000 : 6000000
        });
        storyRecorder = recorder;
        recorder.ondataavailable = e => {
          if (e.data?.size) chunks.push(e.data);
        };

        const finished = new Promise((resolve, reject) => {
          recorder.onerror = e => reject(e.error || new Error('Recording failed.'));
          recorder.onstop = () => resolve(
            chunks.length ? new Blob(chunks, {type:'video/webm'}) : null
          );
        });

        recorder.start(250);
        await audio.play();
        statusEl.textContent = 'Recording full story...';

        let start = performance.now();
        let previous = start;
        const frame = now => {
          if (cancelStoryExport || recorder.state !== 'recording') {
            if (recorder.state === 'recording') recorder.stop();
            return;
          }
          const dt = Math.min(0.1, Math.max(0, (now - previous) / 1000));
          previous = now;
          const t = Math.min(total, (now - start) / 1000);
          engine.update(dt);
          engine.seek(t);
          ctx.renderer.render(ctx.scene, ctx.camera);
          if (scrubEl) scrubEl.value = String(t);
          statusEl.textContent =
            `Recording story · ${Math.round(t / total * 100)}% · ${t.toFixed(1)} / ${total.toFixed(1)}s`;
          if (t >= total) recorder.stop();
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);

        const blob = await finished;
        if (blob && !cancelStoryExport) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'spydr-full-story-with-narration.webm';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
          statusEl.textContent =
            `Export complete · ${(blob.size / 1048576).toFixed(1)} MB · ${width}×${height}`;
        } else {
          statusEl.textContent = 'Export cancelled.';
        }
      } catch (err) {
        if (recorder?.state === 'recording') recorder.stop();
        statusEl.textContent = `Export failed: ${err.message}`;
      } finally {
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        if (stream) stream.getTracks().forEach(t => t.stop());
        if (audioContext && audioContext.state !== 'closed') {
          try { await audioContext.close(); } catch {}
        }
        storyRecorder = null;
        engine.stop();
        engine.seek(0);
        ctx.camera.position.copy(saved.position);
        ctx.camera.quaternion.copy(saved.quaternion);
        ctx.camera.up.copy(saved.up);
        ctx.camera.fov = saved.fov;
        ctx.camera.zoom = saved.zoom;
        ctx.camera.aspect = saved.aspect;
        ctx.camera.updateProjectionMatrix();
        ctx.renderer.setPixelRatio(saved.pixelRatio);
        if (viewport) {
          ctx.renderer.setSize(
            Math.max(1, viewport.clientWidth),
            Math.max(1, viewport.clientHeight),
            false
          );
        }
        ctx.renderer.render(ctx.scene, ctx.camera);
        if (scrubEl) scrubEl.value = '0';
        exportBtn.disabled = false;
        cancelBtn.disabled = true;
        narrationFileEl.disabled = false;
        resolutionEl.disabled = false;
      }
    });

    if (editor.value.trim()) loadFromEditor();

    } catch (err) {
      // Anything above throwing used to leave "Booting..." on screen forever
      // with no clue why. Now any failure is reported here instead.
      statusEl.textContent = `Story Director failed to start: ${err.message}`;
      console.error('[Story Director] init failed:', err);
    }
  };

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initializeStoryDirector, { once: true });
  } else {
    initializeStoryDirector();
  }
