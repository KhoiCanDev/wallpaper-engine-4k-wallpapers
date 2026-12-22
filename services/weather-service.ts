import { clampElementPosition } from './drag-service';
import { getBottomLeftMode, isWallpaperPausedState } from './wallpaper-rotation';
import { fetchJsonWithTimeout } from './wallpaper-service';

const STORAGE_KEY_WEATHER = 'we4kw.lastWeather';
const WEATHER_POLL_MS = 15 * 60 * 1000;

interface BigDataCloudResponse {
  city?: string;
  locality?: string;
  latitude?: number;
  longitude?: number;
}

interface OpenMeteoResponse {
  current?: { temperature_2m: number; weather_code: number; is_day: number };
}

let weatherLocation = '';
let weatherFetchInterval: ReturnType<typeof setInterval> | null = null;

export function setWeatherLocation(location: string): void { weatherLocation = location; }
export function getWeatherLocation(): string { return weatherLocation; }

function getWeatherEmoji(code: number, isDay: boolean): string {
  if (code === 0) return isDay ? '☀️' : '🌙';
  if (code === 1 || code === 2) return isDay ? '🌤️' : '🌙';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if ([51, 53, 55, 80, 81, 82].includes(code)) return isDay ? '🌦️' : '🌧️';
  if ([56, 57, 66, 67].includes(code)) return '🧊';
  if ([61, 63, 65].includes(code)) return '🌧️';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return '❄️';
  if ([95, 96, 99].includes(code)) return '⛈️';
  return '🌡️';
}

function getCachedWeather(): string {
  try { return localStorage.getItem(STORAGE_KEY_WEATHER) || ''; } catch { return ''; }
}

function saveCachedWeather(text: string): void {
  try { localStorage.setItem(STORAGE_KEY_WEATHER, text); } catch { /* Ignore quota errors */ }
}

function renderWeatherText(el: HTMLElement, text: string): void {
  if (getBottomLeftMode() === 'weather') {
    el.innerText = text;
    el.style.display = 'block';
    clampElementPosition('countdown');
  }
}

async function resolveCoordinates(): Promise<{ lat: number; lon: number; cityName: string }> {
  let lat = 51.5074;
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
        try {
          const rev = await fetchJsonWithTimeout<BigDataCloudResponse>(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
            6000
          );
          cityName = rev.city || rev.locality || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
        } catch (err) {
          console.warn('Reverse geocoding failed:', err);
          cityName = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
        }
      }
    }
  }

  if (!hasCoords) {
    try {
      const ipData = await fetchJsonWithTimeout<BigDataCloudResponse>(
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

  return { lat, lon, cityName };
}

export async function fetchWeather(): Promise<void> {
  const el = document.getElementById('countdown');
  if (!el || getBottomLeftMode() !== 'weather' || isWallpaperPausedState()) return;

  try {
    const { lat, lon, cityName } = await resolveCoordinates();
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day`;
    const data = await fetchJsonWithTimeout<OpenMeteoResponse>(forecastUrl, 8000);
    if (data?.current) {
      const temp = Math.round(data.current.temperature_2m);
      const isDay = data.current.is_day === 1;
      const emoji = getWeatherEmoji(data.current.weather_code, isDay);
      const weatherText = `${emoji} ${temp}°C ${cityName}`;
      saveCachedWeather(weatherText);
      renderWeatherText(el, weatherText);
      return;
    }
  } catch (error) {
    console.warn('Error fetching weather:', error);
  }

  const cachedWeather = getCachedWeather();
  if (cachedWeather) renderWeatherText(el, cachedWeather);
}

export function startWeatherLoop(): void {
  stopWeatherLoop();
  if (isWallpaperPausedState() || getBottomLeftMode() !== 'weather') return;
  void fetchWeather();
  weatherFetchInterval = setInterval(() => { void fetchWeather(); }, WEATHER_POLL_MS);
}

export function stopWeatherLoop(): void {
  if (weatherFetchInterval !== null) {
    clearInterval(weatherFetchInterval);
    weatherFetchInterval = null;
  }
}
