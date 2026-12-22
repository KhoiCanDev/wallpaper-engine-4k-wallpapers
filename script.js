let imageRotationTime = 10 * 60 * 1000; // Minimum time before changing wallpaper again (in milliseconds)
let typedInstance = null;
let isRandomizing = false;
let isWallpaperPaused = false;
let renderGeneration = 0;
let quoteGeneration = 0;

let rotationTimeout = null;
let countdownInterval = null;
let clockInterval = null;
let weatherFetchInterval = null;

let mainContentMode = 'quotes';
let bottomLeftMode = 'off';
let weatherLocation = '';
let nextChangeTime = 0;
let pausedRemainingMs = null;
let lastClockText = '';
let lastCountdownText = '';
let lastResetPositionsValue = false;
let isInitialLoad = true;
let hasStartedInitialRender = false;
let initialStartTimer = null;
let startedWithSource = null;

const STORAGE_KEY_WEATHER = 'we4kw.lastWeather';

const fontMapping = {
  sharetechmono: "'Share Tech Mono', monospace",
  firacode: "'Fira Code', monospace",
  jetbrainsmono: "'JetBrains Mono', monospace",
  robotomono: "'Roboto Mono', monospace",
  sourcecodepro: "'Source Code Pro', monospace",
  inconsolata: "'Inconsolata', monospace",
  ibmplexmono: "'IBM Plex Mono', monospace",
  courierprime: "'Courier Prime', monospace",
  vt323: "'VT323', monospace",
  spacemono: "'Space Mono', monospace",
  monospace: 'monospace'
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function preloadImage(url, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        img.src = '';
        reject(new Error(`Image preload timed out: ${url}`));
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(url);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Image failed to load: ${url}`));
      }
    };
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  });
}

async function updateWallpaper(generation) {
  const bgElement = document.getElementById('bg');
  if (!bgElement) return;

  try {
    const wallpaperData = await fetchRandomWallpaper();
    if (generation !== renderGeneration) return;

    const { url, color } = wallpaperData;

    // Set the body background color to transition to the new color
    document.body.style.backgroundColor = color || '#555555';
    bgElement.classList.add('fading');

    const fadeOutPromise = new Promise((resolve) => setTimeout(resolve, 1000));
    let resolvedUrl = url;
    try {
      await Promise.all([fadeOutPromise, preloadImage(url)]);
      saveCachedWallpaper({ url, color });
    } catch (imgErr) {
      console.warn('Wallpaper image failed to load:', imgErr.message || imgErr);
      const cached = typeof getCachedWallpaper === 'function' ? getCachedWallpaper() : null;
      if (cached && cached.url && cached.url !== url) {
        try {
          await preloadImage(cached.url);
          resolvedUrl = cached.url;
        } catch (cacheErr) {
          resolvedUrl = FALLBACK_WALLPAPER.url;
          await preloadImage(resolvedUrl).catch(() => {});
        }
      } else if (url !== FALLBACK_WALLPAPER.url) {
        resolvedUrl = FALLBACK_WALLPAPER.url;
        await preloadImage(resolvedUrl).catch(() => {});
      }
    }

    if (generation !== renderGeneration) return;

    bgElement.style.backgroundImage = `url("${resolvedUrl}")`;
    bgElement.classList.remove('fading');
  } catch (error) {
    console.error('Error updating wallpaper:', error);
    bgElement.classList.remove('fading');
  }
}

function getWeatherEmoji(code, isDay) {
  if (code === 0) return isDay ? '☀️' : '🌙';
  if ([1, 2].includes(code)) return isDay ? '🌤️' : '🌙';
  if (code === 3) return '☁️';
  if ([45, 48].includes(code)) return '🌫️';
  if ([51, 53, 55, 80, 81, 82].includes(code)) return isDay ? '🌦️' : '🌧️';
  if ([56, 57, 66, 67].includes(code)) return '🧊';
  if ([61, 63, 65].includes(code)) return '🌧️';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return '❄️';
  if ([95, 96, 99].includes(code)) return '⛈️';
  return '🌡️';
}

function getCachedWeather() {
  try {
    return localStorage.getItem(STORAGE_KEY_WEATHER) || '';
  } catch (err) {
    return '';
  }
}

function saveCachedWeather(text) {
  try {
    localStorage.setItem(STORAGE_KEY_WEATHER, text);
  } catch (err) {
    // Ignore storage quota errors
  }
}

async function fetchWeather() {
  const el = document.getElementById('countdown');
  if (!el || bottomLeftMode !== 'weather' || isWallpaperPaused) return;

  try {
    let lat = 51.5074; // Default to London
    let lon = -0.1278;
    let cityName = 'London';
    const loc = weatherLocation.trim();
    let hasCoords = false;

    if (loc && loc.includes(',')) {
      const parts = loc.split(',');
      if (parts.length === 2) {
        const parsedLat = parseFloat(parts[0]);
        const parsedLon = parseFloat(parts[1]);
        if (!isNaN(parsedLat) && !isNaN(parsedLon)) {
          lat = parsedLat;
          lon = parsedLon;
          hasCoords = true;

          // Reverse geocode to get city name for custom coordinates
          try {
            const revData = await fetchJsonWithTimeout(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
              6000
            );
            cityName = revData.city || revData.locality || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
          } catch (err) {
            console.warn('Reverse geocoding failed:', err);
            cityName = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
          }
        }
      }
    }

    if (!hasCoords) {
      // Auto-IP Geolocation (HTTPS + CORS enabled)
      try {
        const ipData = await fetchJsonWithTimeout(
          'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en',
          6000
        );
        if (typeof ipData.latitude === 'number' && typeof ipData.longitude === 'number') {
          lat = ipData.latitude;
          lon = ipData.longitude;
          cityName = ipData.city || ipData.locality || 'Local';
        }
      } catch (err) {
        console.warn('IP Geolocation failed, using default:', err);
      }
    }

    // Query Open-Meteo Forecast API
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day`;
    const data = await fetchJsonWithTimeout(forecastUrl, 8000);
    if (data && data.current) {
      const temp = Math.round(data.current.temperature_2m);
      const isDay = data.current.is_day === 1;
      const emoji = getWeatherEmoji(data.current.weather_code, isDay);
      const weatherText = `${emoji} ${temp}°C ${cityName}`;
      saveCachedWeather(weatherText);
      if (bottomLeftMode === 'weather') {
        el.innerText = weatherText;
        el.style.display = 'block';
        if (typeof clampElementPosition === 'function') clampElementPosition('countdown');
      }
      return;
    }
  } catch (error) {
    console.warn('Error fetching weather:', error);
  }

  // Fallback to cached weather when offline
  const cachedWeather = getCachedWeather();
  if (cachedWeather && bottomLeftMode === 'weather') {
    el.innerText = cachedWeather;
    el.style.display = 'block';
    if (typeof clampElementPosition === 'function') clampElementPosition('countdown');
  }
}

function startWeatherLoop() {
  stopWeatherLoop();
  if (isWallpaperPaused || bottomLeftMode !== 'weather') return;
  fetchWeather();
  weatherFetchInterval = setInterval(fetchWeather, 15 * 60 * 1000);
}

function stopWeatherLoop() {
  if (weatherFetchInterval) {
    clearInterval(weatherFetchInterval);
    weatherFetchInterval = null;
  }
}

function updateCountdownDisplay() {
  const el = document.getElementById('countdown');
  if (!el) return;

  if (bottomLeftMode !== 'countdown') {
    if (bottomLeftMode !== 'weather') {
      el.style.display = 'none';
      lastCountdownText = '';
    }
    return;
  }

  const timeLeft = nextChangeTime - Date.now();
  if (timeLeft <= 0) {
    el.style.display = 'none';
    lastCountdownText = '';
    return;
  }

  el.style.display = 'block';
  const totalSeconds = Math.ceil(timeLeft / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  if (formatted !== lastCountdownText) {
    el.innerText = formatted;
    lastCountdownText = formatted;
    if (typeof clampElementPosition === 'function') clampElementPosition('countdown');
  }
}

function stopCountdown() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

function startCountdown(duration) {
  nextChangeTime = Date.now() + duration;
  stopCountdown();
  updateCountdownDisplay();
  countdownInterval = setInterval(updateCountdownDisplay, 1000);
}

function clearRotationTimer() {
  if (rotationTimeout) {
    clearTimeout(rotationTimeout);
    rotationTimeout = null;
  }
}

function scheduleNextRotation(durationMs) {
  clearRotationTimer();
  pausedRemainingMs = null;

  if (bottomLeftMode === 'countdown') {
    startCountdown(durationMs);
  } else {
    nextChangeTime = Date.now() + durationMs;
  }

  if (isWallpaperPaused) {
    pausedRemainingMs = durationMs;
    return;
  }

  rotationTimeout = setTimeout(() => {
    rotationTimeout = null;
    if (!isWallpaperPaused) {
      generateText();
    }
  }, durationMs);
}

function unfreezeTypedInstance() {
  if (!typedInstance) return;
  try {
    typedInstance.unfreeze();
    // TypeIt only replaces its no-op unfreeze() when a step pauses on statuses.frozen;
    // clearing frozen here prevents a permanent stall if unpaused mid-timer.
    if (typedInstance.statuses) {
      typedInstance.statuses.frozen = false;
    }
  } catch (err) {
    // Ignore if already destroyed
  }
}

function cleanupTypedInstance() {
  if (typedInstance) {
    try {
      typedInstance.freeze();
      typedInstance.destroy(false);
    } catch (err) {
      // Ignore destroy errors if interrupted mid-flight
    }
    typedInstance = null;
  }
  document.head.querySelectorAll('style').forEach((styleEl) => {
    if (styleEl.textContent && styleEl.textContent.includes('[data-typeit-id]')) {
      styleEl.remove();
    }
  });
}

async function renderQuoteContent() {
  const myQuoteGen = ++quoteGeneration;
  cleanupTypedInstance();

  const typingEl = document.getElementById('typing');
  if (!typingEl || mainContentMode !== 'quotes') return;
  typingEl.style.display = '';
  typingEl.innerHTML = '';

  const quoteObj = await fetchRandomQuote();
  if (myQuoteGen !== quoteGeneration || mainContentMode !== 'quotes') return;

  const safeQuote = escapeHtml(quoteObj.quote);
  const safeAuthor = escapeHtml(quoteObj.author);

  await new Promise((resolve) => {
    const targetSpan = document.createElement('span');
    typingEl.replaceChildren(targetSpan);
    typedInstance = new TypeIt(targetSpan, { speed: 40 });
    typedInstance
      .pause(500)
      .type(safeQuote)
      .break()
      .type(`<strong>- ${safeAuthor}</strong>`)
      .exec(() => {
        const cursor = typingEl.querySelector('.ti-cursor');
        if (cursor) {
          if (typeof cursor.getAnimations === 'function') {
            cursor.getAnimations().forEach((anim) => anim.cancel());
          }
          cursor.remove();
        }
        resolve();
      })
      .go();
    if (isWallpaperPaused && typedInstance) {
      try {
        typedInstance.freeze();
      } catch (err) {
        // Ignore if already destroyed
      }
    }
  });

  if (myQuoteGen === quoteGeneration && mainContentMode === 'quotes') {
    if (typeof clampElementPosition === 'function') {
      clampElementPosition('typing');
    }
  }
}

async function generateText() {
  const generation = ++renderGeneration;
  startedWithSource = currentWallpaperSource;
  clearRotationTimer();
  stopCountdown();

  try {
    if (bottomLeftMode === 'countdown') {
      const el = document.getElementById('countdown');
      if (el) el.style.display = 'none';
      lastCountdownText = '';
    }

    // Fetch quote and wallpaper in parallel so slow/failing quotes never block the wallpaper
    if (window.AudioVisualizer && typeof window.AudioVisualizer.randomizeColor === 'function') {
      window.AudioVisualizer.randomizeColor();
    }
    const wallpaperPromise = updateWallpaper(generation);

    if (mainContentMode === 'quotes') {
      const quoteRenderPromise = renderQuoteContent();
      await Promise.all([wallpaperPromise, quoteRenderPromise]);
    } else {
      quoteGeneration++;
      cleanupTypedInstance();
      const typingEl = document.getElementById('typing');
      if (typingEl && mainContentMode === 'none') {
        typingEl.innerHTML = '';
        typingEl.style.display = 'none';
      }
      await wallpaperPromise;
    }

    if (generation !== renderGeneration) return;

    scheduleNextRotation(imageRotationTime);
  } catch (error) {
    console.error('Error generating content:', error);
    if (generation === renderGeneration && !isWallpaperPaused) {
      rotationTimeout = setTimeout(() => {
        rotationTimeout = null;
        generateText();
      }, 5000);
    }
  }
}

async function triggerRandomize() {
  if (isRandomizing) return;
  isRandomizing = true;

  const btn = document.getElementById('randomize-btn');
  if (btn) btn.classList.add('spinning');

  try {
    await generateText();
  } catch (error) {
    console.error('Error triggering randomize:', error);
  } finally {
    // Keep spin active for at least 1s for visual feedback
    setTimeout(() => {
      if (btn) btn.classList.remove('spinning');
      isRandomizing = false;
    }, 1000);
  }
}

function updateClockOnce() {
  const clockEl = document.getElementById('clock');
  if (!clockEl) return;
  const formattedTime = getFormattedTime();
  if (formattedTime !== lastClockText) {
    clockEl.innerText = formattedTime;
    lastClockText = formattedTime;
  }
}

function startClockLoop() {
  stopClockLoop();
  updateClockOnce();
  clockInterval = setInterval(updateClockOnce, 1000);
}

function stopClockLoop() {
  if (clockInterval) {
    clearInterval(clockInterval);
    clockInterval = null;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof initDraggableElements === 'function') {
    initDraggableElements();
  }
  startClockLoop();

  // Defer slightly so Wallpaper Engine's initial applyUserProperties arrives before first fetch
  initialStartTimer = setTimeout(() => {
    initialStartTimer = null;
    if (!hasStartedInitialRender) {
      hasStartedInitialRender = true;
      generateText();
    }
  }, 100);

  const randomizeBtn = document.getElementById('randomize-btn');
  if (randomizeBtn) {
    if (
      typeof window.wallpaperGetUtilities === 'function' &&
      window.wallpaperGetUtilities().isScreensaver()
    ) {
      randomizeBtn.style.display = 'none';
    } else {
      randomizeBtn.addEventListener('click', triggerRandomize);
    }
  }
});

let currentBgType = 'panel';
let currentPanelColor = 'rgba(10, 10, 10, 0.6)';

function applyStyleConfiguration() {
  const elements = [
    { id: 'clock', pad: '0.5rem 1rem' },
    { id: 'typing', pad: '1rem' },
    { id: 'countdown', pad: '0.5rem 1rem' }
  ];

  elements.forEach((item) => {
    const el = document.getElementById(item.id);
    if (!el) return;

    if (currentBgType === 'panel') {
      el.style.backgroundColor = currentPanelColor;
      el.style.textShadow = '2px 2px 4px rgba(0, 0, 0, 0.7), -1px -1px 3px rgba(0, 0, 0, 0.5)';
      el.style.padding = item.pad;
      el.style.borderRadius = '0.5rem';
    } else {
      el.style.backgroundColor = 'transparent';
      el.style.textShadow = `2px 2px 6px ${currentPanelColor}, -1px -1px 4px ${currentPanelColor}`;
      el.style.padding = '0';
      el.style.borderRadius = '0';
    }
  });

  if (typeof clampAllElementPositions === 'function') {
    clampAllElementPositions();
  }
  if (typeof updateLyricsBoxWidth === 'function') {
    updateLyricsBoxWidth();
  }
}

function parseColorRgb(value) {
  return value.split(' ').map((c) => Math.ceil(Number(c) * 255));
}

window.wallpaperPropertyListener = {
  applyUserProperties(properties) {
    const audioUpdate = {};

    if (properties.schemecolor) {
      const customColor = parseColorRgb(properties.schemecolor.value);
      const rgbString = `rgb(${customColor[0]}, ${customColor[1]}, ${customColor[2]})`;
      document.body.style.color = rgbString;
      audioUpdate.schemeColor = rgbString;
    }

    if (properties.clockfont) {
      const el = document.getElementById('clock');
      if (el && fontMapping[properties.clockfont.value]) {
        el.style.fontFamily = fontMapping[properties.clockfont.value];
        if (typeof clampElementPosition === 'function') clampElementPosition('clock');
      }
    }

    if (properties.quotefont) {
      const el = document.getElementById('typing');
      if (el && fontMapping[properties.quotefont.value]) {
        el.style.fontFamily = fontMapping[properties.quotefont.value];
        if (typeof updateLyricsBoxWidth === 'function') updateLyricsBoxWidth();
        if (typeof clampElementPosition === 'function') clampElementPosition('typing');
      }
    }

    if (properties.countdownfont) {
      const el = document.getElementById('countdown');
      if (el && fontMapping[properties.countdownfont.value]) {
        el.style.fontFamily = fontMapping[properties.countdownfont.value];
        if (typeof clampElementPosition === 'function') clampElementPosition('countdown');
      }
    }

    if (properties.wallpapersource) {
      const newSource = properties.wallpapersource.value;
      const sourceChanged = currentWallpaperSource !== newSource;
      currentWallpaperSource = newSource;
      if (!isInitialLoad && sourceChanged) {
        triggerRandomize();
      }
    }

    if (properties.rotationtime) {
      const newMinutes = parseInt(properties.rotationtime.value, 10);
      if (!isNaN(newMinutes) && newMinutes > 0) {
        const newRotationTime = newMinutes * 60 * 1000;
        if (!isInitialLoad && imageRotationTime !== newRotationTime) {
          imageRotationTime = newRotationTime;
          triggerRandomize();
        } else {
          imageRotationTime = newRotationTime;
          if (nextChangeTime > 0) {
            scheduleNextRotation(imageRotationTime);
          }
        }
      }
    }

    if (properties.maincontentmode) {
      const nextMode = properties.maincontentmode.value;
      const modeChanged = mainContentMode !== nextMode;
      mainContentMode = nextMode;

      const typingEl = document.getElementById('typing');
      if (mainContentMode === 'lyrics') {
        quoteGeneration++;
        cleanupTypedInstance();
        if (typingEl) typingEl.innerHTML = '';
        if (typeof setLyricsModeActive === 'function') {
          setLyricsModeActive(true);
        }
      } else if (mainContentMode === 'none') {
        quoteGeneration++;
        if (typeof setLyricsModeActive === 'function') {
          setLyricsModeActive(false);
        }
        cleanupTypedInstance();
        if (typingEl) {
          typingEl.innerHTML = '';
          typingEl.style.display = 'none';
        }
      } else {
        if (typeof setLyricsModeActive === 'function') {
          setLyricsModeActive(false);
        }
        if (typingEl) {
          typingEl.style.display = '';
        }
        if (!isInitialLoad && modeChanged) {
          renderQuoteContent();
        }
      }
    }

    if (properties.lyricseffect && typeof setLyricsEffect === 'function') {
      setLyricsEffect(properties.lyricseffect.value);
    }

    if (properties.lyricsoffset && typeof setLyricsOffset === 'function') {
      setLyricsOffset(Number(properties.lyricsoffset.value));
    }

    if (properties.bottomleftmode) {
      bottomLeftMode = properties.bottomleftmode.value;

      const el = document.getElementById('countdown');
      if (el) el.style.display = 'none';
      lastCountdownText = '';

      if (bottomLeftMode === 'countdown') {
        stopWeatherLoop();
        if (!isWallpaperPaused && nextChangeTime > Date.now()) {
          startCountdown(nextChangeTime - Date.now());
        }
      } else if (bottomLeftMode === 'weather') {
        stopCountdown();
        startWeatherLoop();
      } else {
        stopCountdown();
        stopWeatherLoop();
      }
    }

    if (properties.weatherlocation) {
      const newLoc = properties.weatherlocation.value;
      if (!isInitialLoad && weatherLocation !== newLoc) {
        weatherLocation = newLoc;
        if (bottomLeftMode === 'weather') {
          fetchWeather();
        }
      } else {
        weatherLocation = newLoc;
      }
    }

    if (properties.bgtype) {
      currentBgType = properties.bgtype.value;
      applyStyleConfiguration();
    }

    if (properties.panelcolor) {
      const rgb = parseColorRgb(properties.panelcolor.value);
      currentPanelColor = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.6)`;
      applyStyleConfiguration();
    }

    if (properties.audiomode) {
      audioUpdate.mode = properties.audiomode.value;
    }

    if (properties.audiocolormode) {
      audioUpdate.colorMode = properties.audiocolormode.value;
    }

    if (properties.audiocolor) {
      const rgb = parseColorRgb(properties.audiocolor.value);
      audioUpdate.customColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    }

    if (properties.audiosensitivity) {
      audioUpdate.sensitivity = Number(properties.audiosensitivity.value);
    }

    if (properties.audioopacity) {
      audioUpdate.opacity = Number(properties.audioopacity.value) / 100;
    }

    if (properties.audioheight) {
      audioUpdate.heightPct = Number(properties.audioheight.value);
    }

    if (properties.audiobottomoffsetmode) {
      audioUpdate.bottomOffsetMode = properties.audiobottomoffsetmode.value;
    }

    if (properties.audiobottomoffset) {
      audioUpdate.bottomOffsetPx = Number(properties.audiobottomoffset.value);
    }

    if (properties.audioglow) {
      audioUpdate.glow = Boolean(properties.audioglow.value);
    }

    if (properties.lockpositions && typeof setPositionsLocked === 'function') {
      setPositionsLocked(Boolean(properties.lockpositions.value));
    }

    if (properties.resetpositions) {
      const resetVal = Boolean(properties.resetpositions.value);
      if (!isInitialLoad && resetVal && !lastResetPositionsValue) {
        if (typeof resetElementPositions === 'function') {
          resetElementPositions();
        }
      }
      lastResetPositionsValue = resetVal;
    }

    if (window.AudioVisualizer && Object.keys(audioUpdate).length > 0) {
      window.AudioVisualizer.updateConfig(audioUpdate);
    }

    if (isInitialLoad) {
      isInitialLoad = false;
      if (initialStartTimer) {
        clearTimeout(initialStartTimer);
        initialStartTimer = null;
      }
      if (!hasStartedInitialRender || startedWithSource !== currentWallpaperSource) {
        hasStartedInitialRender = true;
        generateText();
      }
    }
  },

  applyGeneralProperties(properties) {
    if (properties.fps) {
      if (window.AudioVisualizer) {
        window.AudioVisualizer.updateConfig({ fps: Number(properties.fps) });
      }
      if (typeof setLyricsFps === 'function') {
        setLyricsFps(Number(properties.fps));
      }
    }
  },

  setPaused(isPaused) {
    isWallpaperPaused = Boolean(isPaused);
    if (window.AudioVisualizer) {
      window.AudioVisualizer.setPaused(isWallpaperPaused);
    }
    if (typeof setLyricsPaused === 'function') {
      setLyricsPaused(isWallpaperPaused);
    }
    if (isWallpaperPaused) {
      if (typeof finishActiveDrag === 'function') {
        finishActiveDrag();
      }
      if (typedInstance) {
        try {
          typedInstance.freeze();
        } catch (err) {
          // Ignore if already destroyed
        }
      }
      stopClockLoop();
      stopCountdown();
      stopWeatherLoop();
      if (rotationTimeout) {
        pausedRemainingMs = Math.max(0, nextChangeTime - Date.now());
        clearRotationTimer();
      }
    } else {
      unfreezeTypedInstance();
      startClockLoop();
      if (bottomLeftMode === 'weather') {
        startWeatherLoop();
      }
      if (pausedRemainingMs !== null) {
        if (pausedRemainingMs <= 0) {
          pausedRemainingMs = null;
          generateText();
        } else {
          scheduleNextRotation(pausedRemainingMs);
        }
      }
    }
  }
};
