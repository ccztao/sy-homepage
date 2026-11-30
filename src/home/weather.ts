import type { WeatherCity, WeatherInfo } from "./types";

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const CACHE_KEY = "sy-homepage-weather-v1";
const CACHE_TTL = 30 * 60 * 1000;
const TIMEOUT = 8000;

export interface WeatherCodeInfo {
    labelKey: string;
    icon: string;
}

export function weatherCodeInfo(code: number): WeatherCodeInfo {
    if (code === 0) return { labelKey: "weatherClear", icon: "iconSyhWeatherSun" };
    if (code === 1) return { labelKey: "weatherMainlyClear", icon: "iconSyhWeatherPartly" };
    if (code === 2) return { labelKey: "weatherPartlyCloudy", icon: "iconSyhWeatherPartly" };
    if (code === 3) return { labelKey: "weatherCloudy", icon: "iconSyhWeatherCloud" };
    if (code === 45 || code === 48) return { labelKey: "weatherFog", icon: "iconSyhWeatherFog" };
    if (code >= 51 && code <= 57) return { labelKey: "weatherDrizzle", icon: "iconSyhWeatherDrizzle" };
    if (code === 61 || code === 63 || code === 65) return { labelKey: "weatherRain", icon: "iconSyhWeatherRain" };
    if (code === 66 || code === 67) return { labelKey: "weatherFreezing", icon: "iconSyhWeatherRain" };
    if (code === 71 || code === 73 || code === 75 || code === 77) return { labelKey: "weatherSnow", icon: "iconSyhWeatherSnow" };
    if (code === 80 || code === 81 || code === 82) return { labelKey: "weatherShowers", icon: "iconSyhWeatherRain" };
    if (code === 85 || code === 86) return { labelKey: "weatherSnowShowers", icon: "iconSyhWeatherSnow" };
    if (code === 95) return { labelKey: "weatherThunder", icon: "iconSyhWeatherThunder" };
    if (code === 96 || code === 99) return { labelKey: "weatherHail", icon: "iconSyhWeatherThunder" };
    return { labelKey: "weatherCloudy", icon: "iconSyhWeatherCloud" };
}

export function cityLabel(city: WeatherCity | null): string {
    if (!city) return "";
    return [city.name, city.admin1, city.country].filter(Boolean).join(" · ");
}

export function cityKey(city: WeatherCity): string {
    return `${city.latitude.toFixed(3)},${city.longitude.toFixed(3)}`;
}

function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT);
    return run(controller.signal).finally(() => window.clearTimeout(timer));
}

async function getJson(url: string, signal: AbortSignal): Promise<any> {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Weather request failed: ${response.status}`);
    return response.json();
}

export async function searchCities(query: string, language = "zh"): Promise<WeatherCity[]> {
    const keyword = query.trim();
    if (!keyword) return [];
    const url = `${GEO_URL}?name=${encodeURIComponent(keyword)}&count=6&language=${language}&format=json`;
    const data = await withTimeout(signal => getJson(url, signal));
    const results = Array.isArray(data?.results) ? data.results : [];
    return results
        .filter((item: any) => typeof item?.latitude === "number" && typeof item?.longitude === "number")
        .map((item: any) => ({
            name: String(item.name || ""),
            latitude: Number(item.latitude),
            longitude: Number(item.longitude),
            timezone: typeof item.timezone === "string" ? item.timezone : undefined,
            admin1: typeof item.admin1 === "string" ? item.admin1 : undefined,
            country: typeof item.country === "string" ? item.country : undefined,
        }));
}

export async function loadWeather(city: WeatherCity | null, force = false): Promise<WeatherInfo | null> {
    if (!city) return null;
    const key = cityKey(city);
    if (!force) {
        try {
            const raw = localStorage.getItem(CACHE_KEY);
            if (raw) {
                const cached = JSON.parse(raw);
                if (cached?.key === key && cached?.info && Date.now() - Number(cached.fetchedAt) < CACHE_TTL) {
                    return cached.info as WeatherInfo;
                }
            }
        } catch {
            // ignore cache errors
        }
    }
    const params = new URLSearchParams({
        latitude: String(city.latitude),
        longitude: String(city.longitude),
        current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m",
        daily: "weather_code,temperature_2m_max,temperature_2m_min",
        timezone: "auto",
        forecast_days: "1",
        temperature_unit: "celsius",
        wind_speed_unit: "kmh",
    });
    const data = await withTimeout(signal => getJson(`${FORECAST_URL}?${params.toString()}`, signal));
    const current = data?.current || {};
    const daily = data?.daily || {};
    const info: WeatherInfo = {
        city,
        temperature: Number(current.temperature_2m) || 0,
        apparent: Number(current.apparent_temperature) || 0,
        humidity: Number(current.relative_humidity_2m) || 0,
        wind: Number(current.wind_speed_10m) || 0,
        code: Number(current.weather_code) || 0,
        isDay: Number(current.is_day) === 1,
        high: Number(Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[0] : 0) || 0,
        low: Number(Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min[0] : 0) || 0,
        updatedAt: Date.now(),
    };
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ key, fetchedAt: Date.now(), info }));
    } catch {
        // ignore cache errors
    }
    return info;
}
