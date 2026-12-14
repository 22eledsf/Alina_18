(() => {
  const tg = window.Telegram?.WebApp;
  if (tg) { tg.ready(); tg.expand(); }

  const scenes = [...document.querySelectorAll('.scene')];
  const dots = [...document.querySelectorAll('.progress-dot')];
  const app = document.getElementById('app');
  const flash = document.getElementById('flash');
  const audio = document.getElementById('birthday-audio');
  const soundToggle = document.getElementById('sound-toggle');

  // Пословное проявление слева направо. Каждое слово открывается
  // горизонтальной маской, а не просто становится видимым целиком.
  function wrapWords(container, blockDelay = 0) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let wordIndex = 0;
    nodes.forEach((node) => {
      const parts = node.textContent.split(/(\s+)/);
      if (!parts.some(part => part.trim())) return;
      const fragment = document.createDocumentFragment();
      parts.forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          fragment.appendChild(document.createTextNode(part));
        } else {
          const span = document.createElement('span');
          span.className = 'reveal-word';
          span.style.setProperty('--word-index', wordIndex++);
          span.style.setProperty('--block-delay', `${blockDelay}s`);
          span.textContent = part;
          fragment.appendChild(span);
        }
      });
      node.parentNode.replaceChild(fragment, node);
    });
  }

  scenes.forEach((scene) => {
    // В финальном письме каждый абзац получает свою очередь,
    // а слова внутри абзаца раскрываются слева направо.
    const letter = scene.querySelector('.letter');
    [...scene.children].forEach((block) => {
      if (block === letter || block.classList.contains('sparkle') || block.classList.contains('under-heart')) return;
      wrapWords(block);
    });
    if (letter) {
      [...letter.querySelectorAll('p')].forEach((paragraph, index) => {
        wrapWords(paragraph, index * 0.85);
      });
    }
  });
  scenes[0]?.classList.add('reveal-run');

  // Аудиодорожка пользователя: CUPSIZE — «люби меня, алина».
  const AUDIO_SRC = 'assets/alina-song.m4a';
  audio.src = AUDIO_SRC;
  // Примерно на 18% тише прежнего уровня 0.72.
  audio.volume = 0.59;
  audio.loop = true;

  let current = 0;
  let audioStarted = false;
  let firstPlaybackAttempted = false;

  // Небольшой параллакс: фон и сердца реагируют на движение пальца/мыши.
  const heartField = document.querySelector('.heart-field');
  let parallaxFrame = null;
  function moveWallpaper(clientX, clientY) {
    if (parallaxFrame) cancelAnimationFrame(parallaxFrame);
    parallaxFrame = requestAnimationFrame(() => {
      const px = (clientX / Math.max(1, window.innerWidth) - .5) * 2;
      const py = (clientY / Math.max(1, window.innerHeight) - .5) * 2;
      heartField?.style.setProperty('--px', px.toFixed(2));
      heartField?.style.setProperty('--py', py.toFixed(2));
      app.style.setProperty('--glow-x', `${50 + px * 8}%`);
      app.style.setProperty('--glow-y', `${50 + py * 8}%`);
    });
  }
  app.addEventListener('pointermove', (event) => moveWallpaper(event.clientX, event.clientY), { passive: true });

  function showScene(next) {
    const target = Math.max(0, Math.min(scenes.length - 1, next));
    if (target === current) return;

    const enteringFinal = target === 2 && current !== 2;
    current = target;

    scenes.forEach((scene, index) => {
      scene.classList.toggle('active', index === current);
      if (index === current) {
        scene.classList.remove('reveal-run');
        void scene.offsetWidth;
        scene.classList.add('reveal-run');
      }
    });
    dots.forEach((dot, index) => dot.classList.toggle('active', index === current));

    if (enteringFinal) {
      flash.classList.remove('burst');
      void flash.offsetWidth;
      flash.classList.add('burst');
    }
    if (tg) tg.HapticFeedback?.selectionChanged();
  }

  async function startAudio() {
    try {
      if (!audioStarted && audio.currentTime === 0) audio.currentTime = 0;
      await audio.play();
      audioStarted = true;
      soundToggle.classList.add('playing');
    } catch (error) {
      // На случай ограничений браузера пользователь может включить звук кнопкой.
      soundToggle.classList.remove('playing');
    }
  }

  // Сначала пробуем включить музыку при открытии первой сцены.
  // Если Telegram/браузер запрещает autoplay, повторяем запуск при первом касании.
  function tryInitialPlayback() {
    if (firstPlaybackAttempted) return;
    firstPlaybackAttempted = true;
    startAudio();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tryInitialPlayback, { once: true });
  } else {
    tryInitialPlayback();
  }

  // Нажатие на левую/правую половину экрана меняет сцену.
  // Отдельно исключаем кнопку музыки и вертикальную прокрутку финального письма.
  let pointerStart = null;
  app.addEventListener('pointerdown', (event) => {
    if (!audioStarted && audio.paused) startAudio();
    if (event.target.closest('button')) return;
    pointerStart = { x: event.clientX, y: event.clientY };
  });
  app.addEventListener('pointerup', (event) => {
    if (!pointerStart || event.target.closest('button')) { pointerStart = null; return; }
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    const wasTap = Math.abs(dx) < 12 && Math.abs(dy) < 12;
    pointerStart = null;
    if (!wasTap) return;
    showScene(event.clientX < window.innerWidth / 2 ? current - 1 : current + 1);
  });

  soundToggle.addEventListener('click', async (event) => {
    event.stopPropagation();
    if (audio.paused) {
      await startAudio();
    } else {
      audio.pause();
      soundToggle.classList.remove('playing');
    }
  });

  // Поддержка свайпов как дополнительный способ навигации.
  let startX = null;
  let startY = null;
  document.addEventListener('touchstart', (e) => {
    if (e.target.closest('button')) return;
    startX = e.changedTouches[0].clientX;
    startY = e.changedTouches[0].clientY;
  }, {passive:true});
  document.addEventListener('touchend', (e) => {
    if (startX === null || e.target.closest('button')) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
      showScene(current + (dx < 0 ? 1 : -1));
    }
    startX = startY = null;
  }, {passive:true});
})();
