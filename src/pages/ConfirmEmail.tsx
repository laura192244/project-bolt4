import React, { useState } from 'react';
import { Mail } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { mapAuthError } from '../lib/authErrors';

interface Props {
  initialEmail: string;
  status: 'pending' | 'confirmed' | 'invalid' | 'resend';
  onNavigate: (page: string) => void;
}

export const ConfirmEmail: React.FC<Props> = ({ initialEmail, status, onNavigate }) => {
  const { resendConfirmation } = useAuth();
  const { language, t } = useLanguage();
  const hy = language === 'hy';
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const resend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() || sending) return;
    setSending(true);
    setSent(false);
    setError('');
    const { error: resendError } = await resendConfirmation(email);
    setSending(false);
    if (resendError) setError(mapAuthError(resendError, language));
    else setSent(true);
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center px-4 py-12">
      <div className="card w-full space-y-5 p-8">
        <Mail className="text-brand-600" aria-hidden="true" size={28} />
        <h1 className="text-xl font-bold text-slate-900">
          {status === 'confirmed'
            ? (hy ? 'Էլ․ հասցեն հաստատված է' : 'Email confirmed')
            : (hy ? 'Հաստատեք ձեր էլ․ հասցեն' : 'Confirm your email')}
        </h1>
        {status === 'pending' && (
          <p className="text-slate-600">
            {hy ? 'Ստուգեք ձեր էլ․ փոստը և բացեք հաստատման հղումը։' : 'Check your inbox and open the confirmation link.'}
          </p>
        )}
        {status === 'invalid' && (
          <p role="alert" className="text-red-700">
            {hy
              ? 'Հղումն անվավեր է, արդեն օգտագործվել է կամ ժամկետանց է։ Կարող եք նոր նամակ պահանջել։'
              : 'This link is invalid, has already been used, or has expired. You can request a new email.'}
          </p>
        )}
        {status === 'confirmed' ? (
          <button onClick={() => onNavigate('account')} className="btn-primary w-full">
            {hy ? 'Շարունակել' : 'Continue'}
          </button>
        ) : (
          <>
            <form onSubmit={resend} className="space-y-3">
              <label htmlFor="confirmation-email" className="label">{t.auth.email}</label>
              <input id="confirmation-email" type="email" autoComplete="email" required value={email} className="field"
                onChange={(event) => { setEmail(event.target.value); setError(''); setSent(false); }} />
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              {sent && <p role="status" className="text-sm text-emerald-700">
                {hy
                  ? 'Եթե այս հասցեն դեռ հաստատված չէ, ստուգեք փոստը նոր հղման համար։'
                  : 'If this address is awaiting confirmation, check your inbox for a new link.'}
              </p>}
              <button type="submit" disabled={sending} className="btn-primary w-full">
                {sending ? (hy ? 'Ուղարկվում է…' : 'Sending…') : (hy ? 'Նոր հղում ուղարկել' : 'Send a new link')}
              </button>
            </form>
            <button onClick={() => onNavigate('login')} className="font-semibold text-brand-600 hover:text-brand-700">
              {t.nav.login}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
