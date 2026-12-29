// Friendly views of tool results. The raw JSON is always available underneath.
import { Json } from './common.jsx';

const isWebUrl = (url) => /^https?:\/\//i.test(url);

function Weather({ data }) {
  return (
    <div className="text-sm">
      <p className="font-medium">{data.city}, {data.country} — {data.condition}</p>
      <p className="text-slate-600">
        {data.temperature}°C (feels like {data.feelsLike}°C) · humidity {data.humidity}% · wind {data.windSpeed} km/h
      </p>
      {data.forecast && (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {data.forecast.map((day) => (
            <li key={day.date} className="rounded-lg bg-slate-100 p-2 text-xs">
              <p className="font-medium">{day.date}</p>
              <p>{day.condition}</p>
              <p>{day.minTemperature}° / {day.maxTemperature}°C</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-xs text-slate-400">
        <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>
      </p>
    </div>
  );
}

function SearchResults({ data }) {
  if (data.results.length === 0) return <p className="text-sm">{data.message}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {data.results.map((item) => (
        <li key={item.url}>
          {isWebUrl(item.url)
            ? <a className="font-medium text-indigo-600 underline" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
            : <span className="font-medium">{item.title}</span>}
          <span className="ml-2 text-xs text-slate-400">{item.source}</span>
          <p className="line-clamp-2 text-slate-600">{item.snippet}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ToolResult({ data }) {
  let view = null;
  if (data?.city) view = <Weather data={data} />;
  else if (Array.isArray(data?.results)) view = <SearchResults data={data} />;
  else if (data?.expression) view = <p className="font-mono text-sm">{data.expression} = <b>{data.result}</b></p>;

  return (
    <div className="space-y-2">
      {view}
      <details>
        <summary className="cursor-pointer text-xs text-slate-500">Raw JSON</summary>
        <Json value={data} />
      </details>
    </div>
  );
}
