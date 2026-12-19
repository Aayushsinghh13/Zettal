import { MotionConfig } from 'framer-motion';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import ProtectedRoute from './components/ProtectedRoute';

// Pages (lazy imports keep the initial bundle small)
const Landing = lazy(() => import('./pages/Landing'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Browse = lazy(() => import('./pages/Browse'));
const ListingDetail = lazy(() => import('./pages/ListingDetail'));
const Profile = lazy(() => import('./pages/Profile'));
const Matches = lazy(() => import('./pages/Matches'));
const Messages = lazy(() => import('./pages/Messages'));
const VideoCall = lazy(() => import('./pages/VideoCall'));
import GlobalCallListener from './components/GlobalCallListener';

// -----------------------------------------------------------------
// App.jsx owns the routing table. Every URL maps to a component.
// AuthProvider wraps everything so any page can access user state.
// BrowserRouter enables history-based navigation (real URLs like
// /browse instead of /#/browse).
// -----------------------------------------------------------------
const Dashboard = lazy(() => import('./pages/Dashboard'));
function App() {
  return (
    <MotionConfig reducedMotion="user"><AuthProvider>
      <BrowserRouter>
        <SocketProvider>
          <GlobalCallListener />
          <Suspense fallback={<p role="status" className="p-10">Loading…</p>}><Routes>
            {/* Public routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/listings/:id" element={<ListingDetail />} />

            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            {/* Protected routes — require login */}
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/matches" element={<ProtectedRoute><Matches /></ProtectedRoute>} />
            <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="/messages/:matchId" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="/call/:matchId" element={<ProtectedRoute><VideoCall /></ProtectedRoute>} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes></Suspense>
        </SocketProvider>
      </BrowserRouter>
    </AuthProvider></MotionConfig>
  );
}

export default App;
