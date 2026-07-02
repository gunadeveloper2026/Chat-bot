import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

const API_BASE = import.meta.env.VITE_API_URL;
const socket = io(API_BASE);

function App() {
  const [user, setUser] = useState(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [contacts, setContacts] = useState([]);
  const [selectedContact, setSelectedContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [text, setText] = useState('');
  const [room, setRoom] = useState('general');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Connecting...');

  useEffect(() => {
    socket.on('connect', () => setStatus('Live now'));
    socket.on('disconnect', () => setStatus('Offline'));
    socket.on('receive-message', (message) => {
      setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('receive-message');
    };
  }, []);

  const registerSocket = (username) => {
    socket.emit('register-user', username);
    socket.emit('join-room', room);
  };

  const loadContacts = async (token) => {
    try {
      const response = await fetch(`${API_BASE}/api/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      setContacts(data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadMessages = async (token, recipient = null) => {
    const query = recipient ? `?recipient=${recipient}` : `?room=${room}`;
    const response = await fetch(`${API_BASE}/api/messages${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    setMessages(data);
  };

  const maxAttachments = 5;

  const handleAttachmentsChange = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > maxAttachments) {
      setError(`You can upload up to ${maxAttachments} files at once.`);
      return;
    }
    setError('');
    setAttachments(files);
  };

  const removeAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  async function handleAuth(event) {
    event.preventDefault();
    setError('');
    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed');
      }

      setUser(data);
      setUsername('');
      setPassword('');
      await loadContacts(data.token);
      await loadMessages(data.token, selectedContact);
      registerSocket(data.username);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    }
  }

  const selectContact = async (contact) => {
    setSelectedContact(contact.username);
    if (user) {
      await loadMessages(user.token, contact.username);
    }
  };

  async function sendMessage(event) {
    event.preventDefault();
    if ((!text && !attachments.length) || !user) return;

    try {
      setError('');
      const formData = new FormData();
      formData.append('text', text);
      formData.append('room', room);
      if (selectedContact) {
        formData.append('recipient', selectedContact);
      }

      attachments.forEach((file) => {
        formData.append('attachments', file);
      });

      const response = await fetch(`${API_BASE}/api/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${user.token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        let errorMessage = 'Could not save message';
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorMessage;
        } catch (parseError) {
          const text = await response.text();
          if (text) errorMessage = text;
        }
        setError(errorMessage);
        return;
      }

      const message = await response.json();
      socket.emit('send-message', message);
      setMessages((prev) => [...prev, message]);
      setText('');
      setAttachments([]);
    } catch (err) {
      console.error('Send message error:', err);
      setError('Could not save message. Please try again.');
    }
  }

  const chatTitle = selectedContact ? `Chat with ${selectedContact}` : room;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_#172554_0%,_#0f172a_55%,_#020617_100%)] text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-7xl items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="flex w-full flex-col gap-6 lg:flex-row">
          <aside className="w-full rounded-[30px] border border-white/10 bg-slate-900/70 p-5 shadow-[0_25px_80px_rgba(2,6,23,0.55)] backdrop-blur-2xl lg:w-[340px]">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-[0.35em] text-slate-400">Realtime Chat</div>
                <h2 className="mt-1 text-2xl font-semibold text-white">Pulse Chat</h2>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.25em] text-emerald-300">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                {status}
              </div>
            </div>

            {!user ? (
              <form onSubmit={handleAuth} className="flex flex-col gap-3">
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm outline-none placeholder:text-slate-500" />
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm outline-none placeholder:text-slate-500" />
                <button type="submit" className="rounded-2xl bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-500 px-4 py-3 font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:translate-y-[-1px] hover:brightness-110">
                  {authMode === 'login' ? 'Login' : 'Register'}
                </button>
                <button type="button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/10">
                  {authMode === 'login' ? 'Create account' : 'Already have an account? Login'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 to-white/5 p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Signed in as</div>
                  <div className="mt-1 text-lg font-semibold">{user.username}</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="text-sm font-semibold text-white">Contacts</div>
                    <span className="rounded-full bg-white/10 px-2 py-1 text-xs text-slate-300">{contacts.length}</span>
                  </div>
                  <div className="space-y-2">
                    {contacts.length ? contacts.map((contact) => (
                      <button
                        key={contact.username}
                        onClick={() => selectContact(contact)}
                        className={`w-full rounded-2xl border px-3 py-3 text-left transition ${selectedContact === contact.username ? 'border-cyan-300/60 bg-cyan-500/10 text-white' : 'border-white/10 bg-slate-950/70 text-slate-200 hover:border-white/20 hover:bg-slate-900/80'}`}
                      >
                        {contact.username}
                      </button>
                    )) : <p className="text-sm text-slate-400">No contacts available yet.</p>}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 to-white/5 p-4">
                  <div className="text-sm font-semibold text-white">Room</div>
                  <div className="mt-3 flex gap-2">
                    <input value={room} onChange={(e) => setRoom(e.target.value)} className="flex-1 rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm outline-none" />
                    <button onClick={() => socket.emit('join-room', room)} className="rounded-2xl border border-white/10 bg-white/10 px-3 py-3 text-sm transition hover:bg-white/20 hover:shadow-md">
                      Join
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-slate-400">Use the general room or select a contact for private chat.</p>
                </div>
              </div>
            )}

            {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}
            {!user ? <p className="mt-3 text-sm leading-6 text-slate-400">Create an account or jump back in to chat instantly with live updates.</p> : null}
          </aside>

          <main className="flex min-h-[70vh] flex-1 flex-col rounded-[30px] border border-white/10 bg-slate-900/70 p-5 shadow-[0_25px_80px_rgba(2,6,23,0.55)] backdrop-blur-2xl">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-[0.3em] text-slate-400">{selectedContact ? 'Private conversation' : 'Live room'}</div>
                <h3 className="mt-1 text-xl font-semibold text-white">{chatTitle}</h3>
              </div>
              <div className="rounded-full border border-white/10 bg-white/10 px-3 py-1 text-sm text-slate-300">
                {user ? 'Online • Live' : 'Offline'}
              </div>
            </div>

            <div className="mb-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200 shadow-[0_0_30px_rgba(16,185,129,0.12)]">
              {selectedContact ? `Private chat with ${selectedContact}` : `Connected to ${room} • messages sync instantly`}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto pr-1">
              {!user ? (
                <div className="mt-auto rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 to-white/5 p-6 text-center shadow-inner">
                  <h4 className="mb-2 text-lg font-semibold">Welcome to Pulse Chat</h4>
                  <p className="m-0 text-sm text-slate-400">Sign in and pick a contact to start private messaging.</p>
                </div>
              ) : (
                messages.map((message) => (
                  <div key={message.id || message.createdAt} className={`flex ${message.sender === user.username ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[78%] rounded-3xl px-4 py-3 ${message.sender === user.username ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-xl' : 'bg-white/10 text-slate-100 shadow-sm'}`}>
                      <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-slate-400">
                        <span>{message.sender === user.username ? 'You' : message.sender}</span>
                        <span>•</span>
                        <span>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <div className="text-sm leading-6">{message.text}</div>
                      {message.attachments?.length ? (
                        <div className="mt-3 grid gap-3">
                          {message.attachments.map((attachment) => (
                            <div key={attachment.url} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                              {attachment.mimeType?.startsWith('image/') ? (
                                <img src={`${API_BASE}${attachment.url}`} alt={attachment.originalName} className="max-h-72 w-full rounded-2xl object-cover" />
                              ) : attachment.mimeType?.startsWith('video/') ? (
                                <video controls src={`${API_BASE}${attachment.url}`} className="max-h-72 w-full rounded-2xl" />
                              ) : attachment.mimeType?.startsWith('audio/') ? (
                                <audio controls src={`${API_BASE}${attachment.url}`} className="w-full" />
                              ) : (
                                <a href={`${API_BASE}${attachment.url}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-cyan-300 underline">
                                  {attachment.originalName}
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>

            {user ? (
              <form onSubmit={sendMessage} className="mt-4 flex flex-col gap-3 rounded-[28px] border border-white/10 bg-slate-950/70 p-4 shadow-[0_20px_60px_rgba(15,23,42,0.45)]">
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <div className="rounded-3xl border border-white/10 bg-slate-950/70 px-4 py-3">
                    <input value={text} onChange={(e) => setText(e.target.value)} placeholder={selectedContact ? 'Write a private message...' : 'Write a room message...'} className="w-full bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500" />
                  </div>
                  <button type="submit" className="inline-flex items-center justify-center rounded-3xl bg-gradient-to-r from-cyan-400 via-sky-500 to-indigo-500 px-6 py-4 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:-translate-y-0.5 hover:brightness-110">
                    <span className="mr-2">Send</span>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                      <path d="M3.64 8.64 12 4l8.36 4.64-1.72 1.64L12 7.33 5.36 10.28 3.64 8.64Zm0 6.72 1.72-1.64L12 16.67l6.64-3.57 1.72 1.64L12 19.36l-8.36-3.99Z" />
                    </svg>
                  </button>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <label className="group flex cursor-pointer items-center gap-3 rounded-3xl border border-white/10 bg-slate-900/80 px-4 py-3 text-sm font-medium text-slate-200 transition hover:border-cyan-300/70 hover:bg-slate-800/90">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-300 transition group-hover:bg-cyan-500/15">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                        <path d="M16.5 12.75h-9a2.25 2.25 0 0 1 0-4.5h9a2.25 2.25 0 0 1 0 4.5Zm0-6.75h-9A4.5 4.5 0 0 0 3 10.5v3A4.5 4.5 0 0 0 7.5 18h9a4.5 4.5 0 0 0 4.5-4.5v-3A4.5 4.5 0 0 0 16.5 6Z" />
                      </svg>
                    </span>
                    <span>{attachments.length ? `${attachments.length} file${attachments.length > 1 ? 's' : ''}` : 'Attach files'}</span>
                    <input type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={handleAttachmentsChange} className="hidden" />
                  </label>
                  <div className="text-sm text-slate-400">Max {maxAttachments} files. Tap to add media or docs.</div>
                </div>

                {attachments.length ? (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {attachments.map((file, index) => (
                      <div key={file.name + file.size} className="group relative rounded-3xl border border-white/10 bg-slate-900/80 p-3 text-xs text-slate-300 shadow-inner">
                        <div className="mb-1 truncate font-medium text-slate-100">{file.name}</div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                          <button type="button" onClick={() => removeAttachment(index)} className="rounded-full bg-white/5 px-2 py-1 text-slate-300 transition hover:bg-red-500/20 hover:text-red-300">
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </form>
            ) : null}
          </main>
        </div>
      </div>
    </div>
  );
}

export default App;
