import { AudioVisualizer } from './audio-visualizer';
import { finishActiveDrag, resetElementPositions, setPositionsLocked } from './drag-service';
import {
  setLyricsEffect, setLyricsFps, setLyricsModeActive, setLyricsOffset, setLyricsPaused
} from './lyrics-service';
import {
  cleanupTypedInstance, freezeTypedInstance, generateText, getHasStartedInitialRender,
  getIsInitialLoad, getMainContentMode, getStartedWithSource, incrementQuoteGeneration,
  renderMainContent, setHasStartedInitialRender, setIsInitialLoad, setMainContentMode,
  triggerRandomize, unfreezeTypedInstance
} from './quote-renderer';
import {
  applyFontSetting, applyStyleConfiguration, parseColorRgb, setBgType, setPanelColor,
  startClockLoop, stopClockLoop
} from './style-config';
import {
  clearCountdownDisplay, clearRotationTimer, getActiveWallpaper, getBottomLeftMode,
  getNextChangeTime, getPausedRemainingMs, getRotationTimeMs, hasRotationTimer,
  isWallpaperPausedState, scheduleNextRotation, setBottomLeftMode, setPausedRemainingMs,
  setRotationTimeMs, setWallpaperPausedFlag, startCountdown, stopCountdown
} from './wallpaper-rotation';
import { getWallpaperSource, setWallpaperSource } from './wallpaper-service';
import {
  fetchWeather, getWeatherLocation, setWeatherLocation, startWeatherLoop, stopWeatherLoop
} from './weather-service';

function applyMainContentMode(nextMode: string): void {
  const modeChanged = getMainContentMode() !== nextMode;
  setMainContentMode(nextMode);
  const typingEl = document.getElementById('typing');

  if (nextMode === 'lyrics') {
    incrementQuoteGeneration();
    cleanupTypedInstance();
    if (typingEl) typingEl.innerHTML = '';
    setLyricsModeActive(true);
  } else if (nextMode === 'none') {
    incrementQuoteGeneration();
    setLyricsModeActive(false);
    cleanupTypedInstance();
    if (typingEl) {
      typingEl.innerHTML = '';
      typingEl.style.display = 'none';
    }
  } else {
    setLyricsModeActive(false);
    if (typingEl) typingEl.style.display = '';
    if (!getIsInitialLoad() && modeChanged) void renderMainContent(getActiveWallpaper());
  }
}

function applyAudioProperties(props: WallpaperUserProperties, out: AudioVisualizerConfig): void {
  if (props.audiomode) out.mode = props.audiomode.value;
  if (props.audiocolormode) out.colorMode = props.audiocolormode.value;
  if (props.audiocolor) {
    const rgb = parseColorRgb(props.audiocolor.value);
    out.customColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }
  if (props.audiosensitivity) out.sensitivity = Number(props.audiosensitivity.value);
  if (props.audioopacity) out.opacity = Number(props.audioopacity.value) / 100;
  if (props.audioheight) out.heightPct = Number(props.audioheight.value);
  if (props.audiobottomoffsetmode) out.bottomOffsetMode = props.audiobottomoffsetmode.value;
  if (props.audiobottomoffset) out.bottomOffsetPx = Number(props.audiobottomoffset.value);
  if (props.audioglow) out.glow = Boolean(props.audioglow.value);
}

function applyBottomLeftMode(nextBottom: string): void {
  setBottomLeftMode(nextBottom);
  clearCountdownDisplay();
  if (nextBottom === 'countdown') {
    stopWeatherLoop();
    if (!isWallpaperPausedState() && getNextChangeTime() > Date.now()) {
      startCountdown(getNextChangeTime() - Date.now());
    }
  } else if (nextBottom === 'weather') {
    stopCountdown();
    startWeatherLoop();
  } else {
    stopCountdown();
    stopWeatherLoop();
  }
}

export function createWallpaperPropertyListener(
  onCancelInitialTimer: () => void
): WallpaperPropertyListener {
  let lastResetPositionsValue = false;

  return {
    applyUserProperties(properties: WallpaperUserProperties): void {
      const audioUpdate: AudioVisualizerConfig = {};
      if (properties.schemecolor) {
        const rgb = parseColorRgb(properties.schemecolor.value);
        const rgbString = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
        document.body.style.color = rgbString;
        audioUpdate.schemeColor = rgbString;
      }
      if (properties.clockfont) applyFontSetting('clock', properties.clockfont.value);
      if (properties.quotefont) applyFontSetting('typing', properties.quotefont.value, true);
      if (properties.countdownfont) applyFontSetting('countdown', properties.countdownfont.value);

      if (properties.wallpapersource) {
        const newSource = properties.wallpapersource.value;
        const sourceChanged = getWallpaperSource() !== newSource;
        setWallpaperSource(newSource);
        if (!getIsInitialLoad() && sourceChanged) void triggerRandomize();
      }
      if (properties.rotationtime) {
        const newMinutes = parseInt(properties.rotationtime.value, 10);
        if (!isNaN(newMinutes) && newMinutes > 0) {
          const newRotationTime = newMinutes * 60 * 1000;
          if (!getIsInitialLoad() && getRotationTimeMs() !== newRotationTime) {
            setRotationTimeMs(newRotationTime);
            void triggerRandomize();
          } else {
            setRotationTimeMs(newRotationTime);
            if (getNextChangeTime() > 0) scheduleNextRotation(newRotationTime, generateText);
          }
        }
      }

      if (properties.maincontentmode) applyMainContentMode(properties.maincontentmode.value);
      if (properties.lyricseffect) setLyricsEffect(properties.lyricseffect.value);
      if (properties.lyricsoffset) setLyricsOffset(Number(properties.lyricsoffset.value));
      if (properties.bottomleftmode) applyBottomLeftMode(properties.bottomleftmode.value);

      if (properties.weatherlocation) {
        const newLoc = properties.weatherlocation.value;
        const changed = getWeatherLocation() !== newLoc;
        setWeatherLocation(newLoc);
        if (!getIsInitialLoad() && changed && getBottomLeftMode() === 'weather') void fetchWeather();
      }
      if (properties.bgtype) { setBgType(properties.bgtype.value); applyStyleConfiguration(); }
      if (properties.panelcolor) {
        const rgb = parseColorRgb(properties.panelcolor.value);
        setPanelColor(`rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.6)`);
        applyStyleConfiguration();
      }

      applyAudioProperties(properties, audioUpdate);
      if (properties.lockpositions) setPositionsLocked(Boolean(properties.lockpositions.value));
      if (properties.resetpositions) {
        const resetVal = Boolean(properties.resetpositions.value);
        if (!getIsInitialLoad() && resetVal && !lastResetPositionsValue) resetElementPositions();
        lastResetPositionsValue = resetVal;
      }
      if (Object.keys(audioUpdate).length > 0) AudioVisualizer.updateConfig(audioUpdate);

      if (getIsInitialLoad()) {
        setIsInitialLoad(false);
        onCancelInitialTimer();
        if (!getHasStartedInitialRender() || getStartedWithSource() !== getWallpaperSource()) {
          setHasStartedInitialRender(true);
          void generateText();
        }
      }
    },

    applyGeneralProperties(properties: WallpaperGeneralProperties): void {
      if (properties.fps) {
        const fps = Number(properties.fps);
        AudioVisualizer.updateConfig({ fps });
        setLyricsFps(fps);
      }
    },

    setPaused(isPaused: boolean): void {
      const paused = Boolean(isPaused);
      setWallpaperPausedFlag(paused);
      AudioVisualizer.setPaused(paused);
      setLyricsPaused(paused);
      if (paused) {
        finishActiveDrag(); freezeTypedInstance(); stopClockLoop(); stopCountdown(); stopWeatherLoop();
        if (hasRotationTimer()) {
          setPausedRemainingMs(Math.max(0, getNextChangeTime() - Date.now()));
          clearRotationTimer();
        }
      } else {
        unfreezeTypedInstance(); startClockLoop();
        if (getBottomLeftMode() === 'weather') startWeatherLoop();
        const remaining = getPausedRemainingMs();
        if (remaining !== null) {
          if (remaining <= 0) { setPausedRemainingMs(null); void generateText(); }
          else scheduleNextRotation(remaining, generateText);
        }
      }
    }
  };
}
