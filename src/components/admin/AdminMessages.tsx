import React, { useEffect, useState } from 'react';
import { Trash2, MailOpen, Mail, Reply, Send, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { supabase } from '../../lib/supabase';

interface MessageRow {
  id: string;
  name: string;
  email: string;
  message: string;
  is_read: boolean;
  created_at: string;
  reply: string | null;
  replied_at: string | null;
}

export const AdminMessages: React.FC<{ onUnreadChange?: (n: number) => void }> = ({ onUnreadChange }) => {
  const { language } = useLanguage();
  const hy = language === 'hy';
  const [rows, setRows] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    else {
      setRows((data ?? []) as MessageRow[]);
      onUnreadChange?.((data ?? []).filter((r: MessageRow) => !r.is_read).length);
      setError('');
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleRead = async (r: MessageRow) => {
    const { error } = await supabase.from('contact_messages').update({ is_read: !r.is_read }).eq('id', r.id);
    if (error) setError(error.message);
    else load();
  };

  const remove = async (r: MessageRow) => {
    if (!confirm(hy ? 'Ջնջե՞լ հաղորդագրությունը։' : 'Delete this message?')) return;
    const { error } = await supabase.from('contact_messages').delete().eq('id', r.id);
    if (error) setError(error.message);
    else load();
  };

  const startReply = (r: MessageRow) => {
    setReplyingId(r.id);
    setReplyText(r.reply ?? '');
  };

  const sendReply = async (r: MessageRow) => {
    if (!replyText.trim()) return;
    setBusy(true);
    const { error } = await supabase
      .from('contact_messages')
      .update({ reply: replyText.trim(), replied_at: new Date().toISOString(), is_read: true })
      .eq('id', r.id);
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setReplyingId(null);
    setReplyText('');
    load();
  };

  return (
    <div className="space-y-3">
      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">{error}</div>}
      {loading && <p className="text-center text-slate-500">{hy ? 'Բեռնվում է...' : 'Loading...'}</p>}
      {!loading && rows.length === 0 && (
        <p className="text-slate-500">{hy ? 'Հաղորդագրություններ չկան։' : 'No messages yet.'}</p>
      )}
      {rows.map((r) => (
        <div key={r.id} className={`bg-white rounded-2xl shadow p-5 ${r.is_read ? '' : 'border-l-4 border-brand-500'}`}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-bold text-slate-800">{r.name}</h3>
              <a href={`mailto:${r.email}`} className="text-sm text-brand-600 break-all">{r.email}</a>
              <p className="text-xs text-slate-400 mt-1">{new Date(r.created_at).toLocaleString()}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 flex-shrink-0">
              <button
                onClick={() => startReply(r)}
                className="inline-flex items-center gap-1 bg-brand-50 hover:bg-brand-100 text-brand-700 px-3 py-2 rounded-lg text-sm font-medium"
              >
                <Reply size={16} /> {r.reply ? (hy ? 'Խմբագրել պատասխանը' : 'Edit reply') : (hy ? 'Պատասխանել' : 'Reply')}
              </button>
              <button
                onClick={() => toggleRead(r)}
                className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg text-sm font-medium"
              >
                {r.is_read ? <Mail size={16} /> : <MailOpen size={16} />}
                {r.is_read ? (hy ? 'Նշել չկարդացված' : 'Mark unread') : (hy ? 'Նշել կարդացված' : 'Mark read')}
              </button>
              <button onClick={() => remove(r)} className="bg-red-100 hover:bg-red-200 text-red-700 px-3 py-2 rounded-lg">
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <p className="mt-3 whitespace-pre-wrap text-slate-700">{r.message}</p>

          {r.reply && replyingId !== r.id && (
            <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 p-4">
              <p className="text-xs font-semibold text-emerald-700 mb-1">
                {hy ? 'Ձեր պատասխանը' : 'Your reply'}
                {r.replied_at && ` · ${new Date(r.replied_at).toLocaleString()}`}
              </p>
              <p className="whitespace-pre-wrap text-slate-700">{r.reply}</p>
            </div>
          )}

          {replyingId === r.id && (
            <div className="mt-4 space-y-2">
              <textarea
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={hy ? 'Գրեք պատասխանը...' : 'Write your reply...'}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => sendReply(r)}
                  disabled={busy || !replyText.trim()}
                  className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg font-semibold disabled:opacity-60"
                >
                  <Send size={16} /> {hy ? 'Ուղարկել' : 'Send'}
                </button>
                <button
                  onClick={() => { setReplyingId(null); setReplyText(''); }}
                  className="inline-flex items-center gap-1 bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 py-2 rounded-lg font-semibold"
                >
                  <X size={16} /> {hy ? 'Չեղարկել' : 'Cancel'}
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};