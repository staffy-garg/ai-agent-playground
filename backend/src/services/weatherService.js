// Open-Meteo: free for non-commercial use, no API key.
// Data is CC BY 4.0, so every place that shows it must credit Open-Meteo.
import { AppError } from '../utils/errors.js';
import { fetchJson } from '../utils/fetchJson.js';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const ATTRIBUTION = 'Weather data by Open-Meteo.com (https://open-meteo.com/), CC BY 4.0';

// WMO weather interpretation codes used by Open-Meteo.
const WEATHER_CODES = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Depositing rime fog',
  51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
  56: 'Light freezing drizzle', 57: 'Dense freezing drizzle',
  61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
  66: 'Light freezing rain', 67: 'Heavy freezing rain',
  71: 'Slight snowfall', 73: 'Moderate snowfall', 75: 'Heavy snowfall', 77: 'Snow grains',
  80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
  85: 'Slight snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with slight hail', 99: 'Thunderstorm with heavy hail',
};

const describe = (code) => WEATHER_CODES[code] ?? `Unknown (code ${code})`;

// Step 1 + 2: city name -> coordinates.
// The geocoder matches names only, so "Delhi, India" is split: we search "Delhi"
// and use "India" to pick among the matches.
export async function geocode(location, { fetchImpl } = {}) {
  const [name, ...qualifiers] = location.split(',').map((part) => part.trim()).filter(Boolean);
  if (!name) throw new AppError('Location is empty', { status: 400, code: 'invalid_location' });

  const url = `${GEOCODING_URL}?${new URLSearchParams({ name, count: '10', language: 'en', format: 'json' })}`;
  const data = await fetchJson(url, { service: 'Open-Meteo geocoding', fetchImpl });
  const results = data.results ?? [];

  const match = qualifiers.length
    ? results.find((place) => {
        const haystack = [place.admin1, place.admin2, place.country, place.country_code]
          .filter(Boolean).join(' ').toLowerCase();
        return qualifiers.every((q) => haystack.includes(q.toLowerCase()));
      })
    : results[0];

  if (!match) {
    throw new AppError(`No city found matching "${location}"`, { status: 404, code: 'location_not_found' });
  }
  return match;
}

// Steps 3-5: coordinates -> forecast -> structured JSON.
async function fetchWeather(location, days, { fetchImpl } = {}) {
  const place = await geocode(location, { fetchImpl });

  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code',
    timezone: 'auto',
  });
  if (days) {
    params.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max');
    params.set('forecast_days', String(days));
  }

  const data = await fetchJson(`${FORECAST_URL}?${params}`, { service: 'Open-Meteo forecast', fetchImpl });
  const current = data.current;
  if (!current || (days && !data.daily)) {
    throw new AppError('Open-Meteo returned no weather data', { status: 502, code: 'upstream_error' });
  }

  const result = {
    city: place.name,
    region: place.admin1 ?? null,
    country: place.country ?? null,
    observedAt: current.time,
    timezone: data.timezone,
    temperature: current.temperature_2m,
    feelsLike: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    windSpeed: current.wind_speed_10m,
    condition: describe(current.weather_code),
    units: { temperature: '°C', humidity: '%', windSpeed: 'km/h' },
  };

  if (days) {
    const daily = data.daily;
    result.forecast = daily.time.map((date, i) => ({
      date,
      condition: describe(daily.weather_code[i]),
      maxTemperature: daily.temperature_2m_max[i],
      minTemperature: daily.temperature_2m_min[i],
      precipitationProbability: daily.precipitation_probability_max?.[i] ?? null,
      maxWindSpeed: daily.wind_speed_10m_max[i],
    }));
  }

  result.attribution = ATTRIBUTION;
  return result;
}

export const getWeather = (location, options) => fetchWeather(location, 0, options);
export const getForecast = (location, days, options) => fetchWeather(location, days, options);
