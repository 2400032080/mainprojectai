
import { createContext, useContext, useEffect, useState } from 'react';
import {
    getCurrentUser,
    loginUser,
    logoutUser,
    registerUser,
} from '@/services/api';

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;

        async function loadUser() {
            try {
                const currentUser = await getCurrentUser();

                if (active) {
                    setUser(currentUser);
                }
            } catch {
                if (active) {
                    setUser(null);
                }
            } finally {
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

    async function logout() {
        const loggedOut = await logoutUser();

        if (loggedOut) {
            setUser(null);
        }

        return loggedOut;
    }

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                isAuthenticated: !!user,
                login,
                register,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error('useAuth must be used inside an AuthProvider');
    }

    return context;
}
