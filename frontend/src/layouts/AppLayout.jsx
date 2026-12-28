import {
    Home,
    FileText,
    MessagesSquare,
    ListChecks,
    CalendarDays,
    LogOut,
    Sparkles,
    GraduationCap,
    Menu,
    X,
    Zap,
    UserRound,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import Logo from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';

const NAV_ITEMS = [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/library', label: 'Document Library', icon: FileText },
    { to: '/tutor', label: 'AI Tutor', icon: MessagesSquare },
    { to: '/quiz', label: 'Quiz Generator', icon: ListChecks },
    { to: '/planner', label: 'Study Planner', icon: CalendarDays },
];

export default function AppLayout() {
    const [mobileOpen, setMobileOpen] = useState(false);
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout } = useAuth();

    useEffect(() => {
        setMobileOpen(false);
    }, [location.pathname]);

    const handleLogout = async () => {
        try {
            await logout();
        } finally {
            // Navigate even if the backend cannot be reached.
            // The local token is cleared by logoutUser in either case.
            navigate('/login', { replace: true });
        }
    };

    const nav = (
        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
                            isActive
                                ? 'bg-primary-50 text-primary-600 border-l-2 border-primary'
                                : 'text-gray-600 hover:text-ink hover:bg-gray-50 border-l-2 border-transparent'
                        }`
                    }
                >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {label}
                </NavLink>
            ))}
        </nav>
    );

    return (
        <div className="min-h-screen flex bg-surface">
            {mobileOpen && (
                <div
                    className="fixed inset-0 z-30 bg-ink/30 lg:hidden"
                    onClick={() => setMobileOpen(false)}
                    aria-hidden="true"
                />
            )}

            <aside
                className={`fixed lg:sticky top-0 h-screen w-64 shrink-0 bg-white border-r border-line flex flex-col z-40 transition-transform duration-300 ${
                    mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                }`}
            >
                <div className="h-16 flex items-center justify-between px-5 border-b border-line">
                    <Logo />
                    <button
                        className="lg:hidden p-1.5 text-gray-500 hover:text-ink"
                        onClick={() => setMobileOpen(false)}
                        aria-label="Close menu"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {nav}

                <div className="p-4 space-y-3">
                    <div className="rounded-xl2 bg-gradient-to-br from-primary-500 to-primary-700 p-4 text-white">
                        <div className="flex items-center gap-2 mb-2">
                            <Zap className="h-4 w-4 text-secondary-200" />
                            <span className="text-xs font-semibold uppercase tracking-wider text-secondary-200">
                                MVP Features
                            </span>
                        </div>
                        <p className="text-[13px] leading-relaxed text-primary-100">
                            Quiz Generator and Study Planner are frontend MVPs — connect them to your backend for full AI power.
                        </p>
                    </div>

                    <div className="border border-line rounded-xl p-3">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="h-9 w-9 rounded-full bg-primary-50 flex items-center justify-center shrink-0">
                                <UserRound className="h-5 w-5 text-primary-600" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-ink truncate">
                                    {user?.name ?? 'Learner'}
                                </p>
                                <p className="text-xs text-gray-500 truncate">
                                    {user?.email}
                                </p>
                            </div>
                        </div>

                        <button
                            onClick={handleLogout}
                            className="mt-3 w-full flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-gray-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition"
                        >
                            <LogOut className="h-4 w-4" />
                            Logout
                        </button>
                    </div>
                </div>
            </aside>

            <div className="flex-1 flex flex-col min-w-0">
                <header className="h-16 sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 lg:px-8 bg-surface/90 backdrop-blur border-b border-line">
                    <button
                        className="lg:hidden p-2 -ml-2 text-gray-600 hover:text-ink"
                        onClick={() => setMobileOpen(true)}
                        aria-label="Open menu"
                    >
                        <Menu className="h-5 w-5" />
                    </button>

                    <div className="hidden lg:flex items-center gap-2 text-sm text-gray-500">
                        <GraduationCap className="h-4 w-4 text-primary-400" />
                        <span>LearnMate AI</span>
                        <span className="text-gray-300">/</span>
                        <span className="text-ink font-medium">
                            {NAV_ITEMS.find((n) => n.to === location.pathname)?.label ?? 'Account'}
                        </span>
                    </div>

                    <div className="flex items-center gap-3">
                        <span className="hidden sm:flex items-center gap-1.5 text-xs text-gray-500 bg-white border border-line rounded-full px-3 py-1.5">
                            <Sparkles className="h-3.5 w-3.5 text-secondary-500" />
                            Powered by Gemini + RAG
                        </span>

                        <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-primary-50 flex items-center justify-center">
                                <UserRound className="h-4 w-4 text-primary-600" />
                            </div>
                            <span className="hidden md:block text-sm font-medium text-ink max-w-[130px] truncate">
                                {user?.name}
                            </span>
                        </div>
                    </div>
                </header>

                <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1400px] w-full mx-auto">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
