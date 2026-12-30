import { Bot, Brain, LayoutDashboard, MessageSquare, SearchCode, Wrench } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/chat', label: 'Agent Chat', icon: MessageSquare },
  { to: '/memory', label: 'Memory Inspector', icon: Brain },
  { to: '/tools', label: 'Tool Explorer', icon: Wrench },
  { to: '/inspector', label: 'Execution Inspector', icon: SearchCode },
];

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="bg-slate-900 p-4 text-slate-300 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
        <div className="mb-4 flex items-center gap-2 font-semibold text-white">
          <Bot size={22} /> AI Agent Playground
        </div>
        <nav className="flex flex-wrap gap-1 md:flex-col">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`
              }
            >
              <Icon size={16} /> {label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-4 text-xs text-slate-400 md:absolute md:inset-x-4 md:bottom-4">
          <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>
          {' '}(<a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>)
        </p>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
