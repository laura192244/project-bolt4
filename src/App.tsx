import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { Navigation } from './components/Navigation';
import { Home } from './pages/Home';
import { Courses } from './pages/Courses';
import { SignUp } from './pages/SignUp';
import { Login } from './pages/Login';
import { About } from './pages/About';
import { AdminPanel } from './pages/AdminPanel';
import { ResetPassword } from './pages/ResetPassword';
import { ConfirmEmail } from './pages/ConfirmEmail';

const initialUrl = new URL(window.location.href);
const confirmationCallback = initialUrl.searchParams.has('confirm-email');
const callbackHash = new URLSearchParams(initialUrl.hash.slice(1));
const confirmationLinkSucceeded = callbackHash.get('type') === 'signup'
  && callbackHash.has('access_token') && !callbackHash.has('error');

function AppShell() {
  const [currentPage, setCurrentPage] = useState(confirmationCallback ? 'confirmation-callback' : 'home');
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const { loading, user, isAdmin, passwordRecovery } = useAuth();
  const { language } = useLanguage();

  const navigate = (page: string) => {
    if (currentPage === 'confirmation-callback') {
      const url = new URL(window.location.href);
      url.searchParams.delete('confirm-email');
      url.hash = '';
      window.history.replaceState(window.history.state, '', url);
    }
    setCurrentPage(page);
  };

  const showConfirmation = (page: 'confirmation-pending' | 'confirmation-resend', email: string) => {
    setConfirmationEmail(email);
    navigate(page);
  };

  const loginPage = () => (
    <Login onNavigate={navigate} onResendConfirmation={(email) => showConfirmation('confirmation-resend', email)} />
  );

  const accountPage = isAdmin ? 'admin' : 'courses';
  const page = currentPage === 'account' ? accountPage : currentPage;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
          <p className="text-sm text-slate-500">{language === 'hy' ? 'Բեռնվում է...' : 'Loading...'}</p>
        </div>
      </div>
    );
  }

  const renderPage = () => {
    switch (page) {
      case 'home':
        return <Home onNavigate={navigate} />;
      case 'courses':
        return user ? <Courses key={user.id} /> : loginPage();
      case 'signup':
        return <SignUp onNavigate={navigate} onConfirmation={(email) => showConfirmation('confirmation-pending', email)} />;
      case 'login':
        return loginPage();
      case 'confirmation-pending':
      case 'confirmation-resend':
        return <ConfirmEmail key={page} initialEmail={confirmationEmail} status={page === 'confirmation-pending' ? 'pending' : 'resend'} onNavigate={navigate} />;
      case 'confirmation-callback':
        return <ConfirmEmail initialEmail="" status={user && confirmationLinkSucceeded ? 'confirmed' : 'invalid'} onNavigate={navigate} />;
      case 'about':
        return <About />;
      case 'admin':
        return user && isAdmin ? <AdminPanel key={user.id} ownerId={user.id} /> : loginPage();
      default:
        return <Home onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navigation currentPage={page} onNavigate={navigate} />
      {/* A password-recovery link takes over the whole view until it's resolved. */}
      {passwordRecovery ? <ResetPassword onNavigate={navigate} /> : renderPage()}
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <AppShell />
      </LanguageProvider>
    </AuthProvider>
  );
}

export default App;
