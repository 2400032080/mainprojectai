import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, GraduationCap, Mail, Lock, User as UserIcon, } from 'lucide-react';
import Logo from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/api';
function AuthShell({ children, title, subtitle, }) {
    return (<div className="min-h-screen flex bg-surface">
      <div className="hidden lg:flex lg:w-[45%] bg-gradient-to-br from-primary-700 via-primary-500 to-secondary-500 text-white flex-col justify-between p-10">
        <Logo />
        <div>
          <h2 className="text-3xl font-bold leading-tight mb-4">
            Your intelligent
            <br />
            personal learning assistant
          </h2>
          <p className="text-primary-100 leading-relaxed max-w-sm">
            Upload your study PDFs, ask questions grounded in their pages,
            and get Gemini-powered answers with exact source references.
          </p>
        </div>
        <p className="text-primary-200 text-xs">
          © {new Date().getFullYear()} LearnMate AI
        </p>
      </div>

      <div className="flex-1 flex flex-col">
        <div className="lg:hidden p-5 border-b border-line">
          <Logo />
        </div>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md">
            <div className="mb-8 text-center lg:text-left">
              <div className="lg:hidden h-12 w-12 rounded-xl bg-primary-50 flex items-center justify-center mx-auto mb-4">
                <GraduationCap className="h-6 w-6 text-primary-600"/>
              </div>
              <h1 className="text-2xl font-bold text-ink mb-1">{title}</h1>
              <p className="text-sm text-gray-500">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>);
}
function PasswordInput({ value, onChange, placeholder, label, autoComplete, }) {
    const [show, setShow] = useState(false);
    return (<div>
      <label className="label" htmlFor={`pw-${label}`}>{label}</label>
      <div className="relative">
        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"/>
        <input id={`pw-${label}`} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} className="input-field pl-9 pr-10"/>
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-ink transition">
          {show ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}
        </button>
      </div>
    </div>);
}
function FieldError({ msg }) {
    if (!msg)
        return null;
    return (<p className="text-xs text-red-600 mt-1.5" role="alert">
      {msg}
    </p>);
}
function ServerError({ message }) {
    if (!message)
        return null;
    return (<div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
      {message}
    </div>);
}
export function Login() {
    const navigate = useNavigate();
    const { login } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [errors, setErrors] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [serverError, setServerError] = useState(null);
    const [loading, setLoading] = useState(false);
    const validate = () => {
        const e = {};
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            e.email = 'Enter a valid email address.';
        }
        if (password.length < 8) {
            e.password = 'Password must be at least 8 characters.';
        }
        return e;
    };
    const onSubmit = async (ev) => {
        ev.preventDefault();
        const e = validate();
        setErrors(e);
        setSubmitted(true);
        setServerError(null);
        if (Object.keys(e).length > 0)
            return;
        setLoading(true);
        try {
            await login(email.trim(), password);
            navigate('/', { replace: true });
        }
        catch (err) {
            setServerError(getErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    };
    return (<AuthShell title="Welcome back" subtitle="Sign in to continue your learning journey.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"/>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className="input-field pl-9"/>
          </div>
          <FieldError msg={submitted ? errors.email : undefined}/>
        </div>

        <PasswordInput label="Password" value={password} onChange={setPassword} placeholder="••••••••" autoComplete="current-password"/>
        <FieldError msg={submitted ? errors.password : undefined}/>

        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-gray-600">
            <input type="checkbox" className="rounded border-line text-primary-600 focus:shadow-focus"/>
            Remember me
          </label>
          <Link to="/forgot-password" className="text-primary-600 hover:text-primary-700 font-medium">
            Forgot password?
          </Link>
        </div>

        <ServerError message={serverError}/>

        <button type="submit" disabled={loading} className="btn-primary w-full !py-3 disabled:opacity-60">
          {loading ? 'Signing in...' : 'Sign in'}
        </button>

        <p className="text-center text-sm text-gray-500">
          Don't have an account?{' '}
          <Link to="/signup" className="text-primary-600 font-medium hover:text-primary-700">
            Sign up
          </Link>
        </p>
      </form>
    </AuthShell>);
}
export function Signup() {
    const navigate = useNavigate();
    const { register } = useAuth();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [errors, setErrors] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [serverError, setServerError] = useState(null);
    const [loading, setLoading] = useState(false);
    const validate = () => {
        const e = {};
        if (name.trim().length < 2) {
            e.name = 'Enter your name (at least 2 characters).';
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            e.email = 'Enter a valid email address.';
        }
        if (password.length < 8) {
            e.password = 'Password must be at least 8 characters.';
        }
        else if (!/\d/.test(password)) {
            e.password = 'Password must include at least one number.';
        }
        if (confirm !== password) {
            e.confirm = 'Passwords do not match.';
        }
        return e;
    };
    const onSubmit = async (ev) => {
        ev.preventDefault();
        const e = validate();
        setErrors(e);
        setSubmitted(true);
        setServerError(null);
        if (Object.keys(e).length > 0)
            return;
        setLoading(true);
        try {
            await register(name.trim(), email.trim(), password);
            navigate('/', { replace: true });
        }
        catch (err) {
            setServerError(getErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    };
    return (<AuthShell title="Create your account" subtitle="Start learning smarter with LearnMate AI.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <div>
          <label htmlFor="name" className="label">Full name</label>
          <div className="relative">
            <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"/>
            <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" autoComplete="name" className="input-field pl-9"/>
          </div>
          <FieldError msg={submitted ? errors.name : undefined}/>
        </div>

        <div>
          <label htmlFor="signup-email" className="label">Email</label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"/>
            <input id="signup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className="input-field pl-9"/>
          </div>
          <FieldError msg={submitted ? errors.email : undefined}/>
        </div>

        <PasswordInput label="Password" value={password} onChange={setPassword} placeholder="At least 8 characters" autoComplete="new-password"/>
        <FieldError msg={submitted ? errors.password : undefined}/>

        <PasswordInput label="Confirm password" value={confirm} onChange={setConfirm} placeholder="Repeat your password" autoComplete="new-password"/>
        <FieldError msg={submitted ? errors.confirm : undefined}/>

        <ServerError message={serverError}/>

        <button type="submit" disabled={loading} className="btn-primary w-full !py-3 disabled:opacity-60">
          {loading ? 'Creating account...' : 'Create account'}
        </button>

        <p className="text-center text-sm text-gray-500">
          Already have an account?{' '}
          <Link to="/login" className="text-primary-600 font-medium hover:text-primary-700">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>);
}
export function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState(null);
    const [sent, setSent] = useState(false);
    const onSubmit = (ev) => {
        ev.preventDefault();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setError('Enter a valid email address.');
            return;
        }
        setError(null);
        setSent(true);
    };
    return (<AuthShell title={sent ? 'Check your inbox' : 'Reset your password'} subtitle={sent ? 'Password reset is not available yet.' : 'Enter your email to continue.'}>
      {sent ? (<div className="space-y-6">
          <div className="rounded-lg border border-secondary-200 bg-secondary-50 p-4">
            <p className="text-sm text-secondary-800 leading-relaxed">
              Password reset functionality has not been connected yet.
              No email was sent for {email}.
            </p>
          </div>
          <Link to="/login" className="btn-primary w-full !py-3">
            Back to sign in
          </Link>
        </div>) : (<form onSubmit={onSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="forgot-email" className="label">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"/>
              <input id="forgot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className="input-field pl-9"/>
            </div>
            <FieldError msg={error ?? undefined}/>
          </div>

          <button type="submit" className="btn-primary w-full !py-3">
            Continue
          </button>

          <p className="text-center text-sm text-gray-500">
            Remembered it?{' '}
            <Link to="/login" className="text-primary-600 font-medium hover:text-primary-700">
              Sign in
            </Link>
          </p>
        </form>)}
    </AuthShell>);
}
