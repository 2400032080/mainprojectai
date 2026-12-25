import { createContext, useContext, useEffect, useState, } from 'react';
import { getCurrentUser, hasAuthToken, loginUser, logoutUser, registerUser, } from '@/services/api';
const AuthContext = createContext(undefined);
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let active = true;
        async function loadUser() {
            if (!hasAuthToken()) {
                setLoading(false);
                return;
            }
            try {
                const currentUser = await getCurrentUser();
                if (active) {
                    setUser(currentUser);
                }
            }
            catch {
                logoutUser();
                if (active) {
                    setUser(null);
                }
            }
            finally {
                if (active) {
                    setLoading(false);
                }
            }
        }
        loadUser();
        return () => {
            active = false;
        };
    }, []);
    async function login(email, password) {
        await loginUser(email, password);
        const currentUser = await getCurrentUser();
        setUser(currentUser);
    }
    async function register(name, email, password) {
        await registerUser(name, email, password);
        await login(email, password);
    }
    function logout() {
        logoutUser();
        setUser(null);
    }
    return (<AuthContext.Provider value={{
            user,
            loading,
            isAuthenticated: !!user,
            login,
            register,
            logout,
        }}>
      {children}
    </AuthContext.Provider>);
}
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used inside an AuthProvider');
    }
    return context;
}
