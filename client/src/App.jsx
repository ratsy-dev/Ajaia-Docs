import { Navigate, Route, Routes, Link } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Login from './pages/Login.jsx';
import DocList from './pages/DocList.jsx';
import EditorPage from './pages/EditorPage.jsx';

export default function App() {
  const { user, loading, logout } = useAuth();
  if (loading) return <div className="center muted">Loading…</div>;
  if (!user) return <Login />;

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="logo">A</span> Ajaia Docs
        </Link>
        <div className="topbar-right">
          <span className="avatar" title={user.email}>{user.name[0]}</span>
          <span className="muted small">{user.name}</span>
          <button className="btn ghost" onClick={logout}>Log out</button>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<DocList />} />
        <Route path="/d/:id" element={<EditorPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
