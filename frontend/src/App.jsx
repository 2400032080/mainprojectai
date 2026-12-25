import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from '@/layouts/AppLayout';
import ErrorBoundary from '@/components/ErrorBoundary';
import Dashboard from '@/pages/Dashboard';
import DocumentLibrary from '@/pages/DocumentLibrary';
import AITutor from '@/pages/AITutor';
import QuizGenerator from '@/pages/QuizGenerator';
import StudyPlanner from '@/pages/StudyPlanner';
import { Login, Signup, ForgotPassword } from '@/pages/Auth';
import { AuthProvider, useAuth } from '@/context/AuthContext';
function ProtectedRoute({ children }) {
    const { isAuthenticated, loading } = useAuth();
    if (loading) {
        return <div className="flex min-h-screen items-center justify-center">Loading LearnMate AI...</div>;
    }
    return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace/>;
}
function PublicRoute({ children }) {
    const { isAuthenticated, loading } = useAuth();
    if (loading) {
        return <div className="flex min-h-screen items-center justify-center">Loading LearnMate AI...</div>;
    }
    return isAuthenticated ? <Navigate to="/" replace/> : <>{children}</>;
}
export default function App() {
    return (<ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>}/>
            <Route path="/signup" element={<PublicRoute><Signup /></PublicRoute>}/>
            <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>}/>

            <Route element={<ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>}>
              <Route path="/" element={<Dashboard />}/>
              <Route path="/library" element={<DocumentLibrary />}/>
              <Route path="/tutor" element={<AITutor />}/>
              <Route path="/quiz" element={<QuizGenerator />}/>
              <Route path="/planner" element={<StudyPlanner />}/>
            </Route>

            <Route path="*" element={<Navigate to="/" replace/>}/>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>);
}
