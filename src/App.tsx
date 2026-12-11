import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import Dashboard from './pages/Dashboard';
import Obligations from './pages/Obligations';
import Contracts from './pages/Contracts';
import ContractDetail from './pages/ContractDetail';
import CalendarPage from './pages/CalendarPage';
import ActivityLog from './pages/ActivityLog';
import SettingsPage from './pages/SettingsPage';
import { EmptyState } from './components/ui';

function NotFound() {
  return (
    <div className="card">
      <EmptyState
        title="Page not found"
        message="The page you're looking for doesn't exist."
        action={
          <Link to="/" className="btn-primary">
            Back to overview
          </Link>
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="obligations" element={<Obligations />} />
        <Route path="contracts" element={<Contracts />} />
        <Route path="contracts/:id" element={<ContractDetail />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="activity" element={<ActivityLog />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
