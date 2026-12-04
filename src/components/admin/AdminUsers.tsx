import React, { useEffect, useState } from 'react';
import { ShieldOff, UserPlus, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';

interface ProfileRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  role: 'user' | 'admin';
  created_at: string;
}

export const AdminUsers: React.FC = () => {
  const { language } = useLanguage();
  const { user } = useAuth();
  const hy = language === 'hy';
  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [invites, setInvites] = useState<{ email: string }[]>([]);

  const loadInvites = async () => {
    const { data } = await supabase.from('admin_invites').select('email').order('created_at', { ascending: false });
    setInvites((data ?? []) as { email: string }[]);
  };

  const addAdmin = async () => {
    const email = newEmail.trim().toLowerCase();
    setError('');
    setNotice('');
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError(hy ? 'Գրեք ճիշտ email' : 'Enter a valid email');
      return;
    }
    // Already registered? Promote right away.
    const { data: existing, error: findErr } = await supabase
      .from('profiles')
      .select('id, role')
      .ilike('email', email)
      .maybeSingle();
    if (findErr) {
      setError(findErr.message);
      return;
    }
    if (existing) {
      if (existing.role === 'admin') {
        setNotice(hy ? 'Այս օգտատերն արդեն ադմին է։' : 'This user is already an admin.');
      } else {
        const { error } = await supabase.from('profiles').update({ role: 'admin' }).eq('id', existing.id);
        if (error) {
          setError(error.message);
          return;
        }
        setNotice(hy ? 'Օգտատերը դարձավ ադմին։' : 'User is now an admin.');
      }
    } else {
      // Not registered yet: whoever signs up with this email becomes admin.
      const { error } = await supabase.from('admin_invites').upsert({ email, invited_by: user?.id });
      if (error) {
        setError(error.message);
        return;
      }
      setNotice(
        hy
          ? 'Email-ը պահպանվեց։ Երբ այդ email-ով գրանցվի, ավտոմատ կդառնա ադմին։'
          : 'Saved. When someone signs up with this email they will automatically become an admin.'
      );
    }
    setNewEmail('');
    load();
    loadInvites();
  };

  const removeInvite = async (email: string) => {
    const { error } = await supabase.from('admin_invites').delete().eq('email', email);
    if (error) setError(error.message);
    else loadInvites();
  };

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('id, first_name, last_name, email, role, created_at')
      .eq('role', 'admin')
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    else {
      setRows((data ?? []) as ProfileRow[]);
      setError('');
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    loadInvites();
  }, []);

  const removeAdmin = async (p: ProfileRow) => {
    const name = `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || p.email || '';
    if (!confirm(hy ? `Հանե՞լ ${name}-ի ադմինի իրավունքը։` : `Remove admin rights from ${name}?`)) return;
    setBusyId(p.id);
    const { error } = await supabase.from('profiles').update({ role: 'user' }).eq('id', p.id);
    setBusyId(null);
    if (error) setError(error.message);
    else load();
  };

  return (
    <div className="space-y-3">
      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">{error}</div>}
      {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-lg">{notice}</div>}

      <div className="bg-white rounded-2xl shadow p-5 space-y-3">
        <h3 className="font-bold text-slate-800">{hy ? 'Ավելացնել նոր ադմին' : 'Add a new admin'}</h3>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            value={newEmail}
            onChange={(e) => { setNewEmail(e.target.value); setError(''); setNotice(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') addAdmin(); }}
            placeholder="email@example.com"
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent"
          />
          <button
            onClick={addAdmin}
            className="inline-flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg font-semibold"
          >
            <UserPlus size={18} /> {hy ? 'Ավելացնել' : 'Add'}
          </button>
        </div>
        {invites.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-1">
              {hy ? 'Սպասվում է գրանցում՝' : 'Waiting for sign-up:'}
            </p>
            <div className="flex flex-wrap gap-2">
              {invites.map((i) => (
                <span key={i.email} className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 text-sm px-2 py-1 rounded-full">
                  {i.email}
                  <button onClick={() => removeInvite(i.email)} className="hover:text-amber-900">
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <h3 className="font-bold text-slate-800 pt-2">{hy ? 'Ադմիններ' : 'Admins'}</h3>
      {loading && <p className="text-center text-slate-500">{hy ? 'Բեռնվում է...' : 'Loading...'}</p>}
      {!loading && rows.length === 0 && (
        <p className="text-slate-500">{hy ? 'Ադմիններ չկան։' : 'No admins.'}</p>
      )}

      {rows.map((p) => {
        const isSelf = p.id === user?.id;
        return (
          <div key={p.id} className="bg-white rounded-2xl shadow p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-bold text-slate-800">
                {`${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || (hy ? 'Անանուն' : 'No name')}
              </h3>
              <p className="text-sm text-slate-500 break-all">{p.email ?? '—'}</p>
            </div>
            <button
              onClick={() => removeAdmin(p)}
              disabled={isSelf || busyId === p.id}
              title={isSelf ? (hy ? 'Չեք կարող հանել ինքներդ ձեզ' : 'You cannot remove yourself') : ''}
              className="inline-flex items-center gap-1 bg-red-100 hover:bg-red-200 text-red-700 px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-40 flex-shrink-0"
            >
              <ShieldOff size={16} /> {hy ? 'Հանել ադմինին' : 'Remove admin'}
            </button>
          </div>
        );
      })}
    </div>
  );
};