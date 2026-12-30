import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './layouts/Layout.jsx';
import Chat from './pages/Chat.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Inspector from './pages/Inspector.jsx';
import Memory from './pages/Memory.jsx';
import ToolExplorer from './pages/ToolExplorer.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="chat" element={<Chat />} />
        <Route path="memory" element={<Memory />} />
        <Route path="tools" element={<ToolExplorer />} />
        <Route path="inspector/:runId?" element={<Inspector />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
