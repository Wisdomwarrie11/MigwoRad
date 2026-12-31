import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { MIGWORAD_LOGO_URL } from '../data/defaultCatalog';
import type {
  AdminManagedSettings,
  LanguagePack,
  MigwoRadCatalog,
  ScreenId,
  VoiceGender,
} from '../types/migworad';

interface AdminScreenProps {
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  onCatalogUpdated: (catalog: MigwoRadCatalog) => void;
  onNavigate: (screen: ScreenId) => void;
}

type AdminTab = 'languages' | 'nsl' | 'settings';

export function AdminScreen({
  adminToken,
  onSetAdminToken,
  onCatalogUpdated,
  onNavigate,
}: AdminScreenProps) {
  const [authStatus, setAuthStatus] = useState<{
    loading: boolean;
    needsSetup: boolean;
  }>({ loading: true, needsSetup: false });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [catalog, setCatalog] = useState<MigwoRadCatalog | null>(null);
  const [tab, setTab] = useState<AdminTab>('languages');
  const [selectedLangId, setSelectedLangId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  // Forms
  const [newLangName, setNewLangName] = useState('');
  const [copyDefaults, setCopyDefaults] = useState(true);
  const [editingLangId, setEditingLangId] = useState<string | null>(null);
  const [editingLangName, setEditingLangName] = useState('');

  const [newExamName, setNewExamName] = useState('');
  const [newInstTitle, setNewInstTitle] = useState('');
  const [newInstSpoken, setNewInstSpoken] = useState('');
  const [editingInstId, setEditingInstId] = useState<string | null>(null);
  const [editingInstTitle, setEditingInstTitle] = useState('');
  const [editingInstSpoken, setEditingInstSpoken] = useState('');

  const [newNslTitle, setNewNslTitle] = useState('');
  const audioUploadTarget = useRef<{
    langId: string;
    examId: string;
    instId: string;
    voice: VoiceGender;
  } | null>(null);
  const audioFileRef = useRef<HTMLInputElement | null>(null);

  const nslMediaTarget = useRef<{ nslId: string; kind: 'video' | 'image' } | null>(
    null
  );
  const nslVideoRef = useRef<HTMLInputElement | null>(null);
  const nslImageRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const authHeaders = (token: string | null = adminToken): Record<string, string> =>
    token ? { Authorization: `Bearer ${token}` } : {};

  const loadAdminStatus = async () => {
    try {
      const resp = await fetch('/api/admin/status', {
        headers: authHeaders(),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          needsSetup: boolean;
          authenticated: boolean;
        };
        setAuthStatus({ loading: false, needsSetup: data.needsSetup });
        if (adminToken && !data.authenticated) {
          onSetAdminToken(null);
        }
      } else {
        setAuthStatus({ loading: false, needsSetup: false });
      }
    } catch {
      setAuthStatus({ loading: false, needsSetup: false });
    }
  };

  const loadAdminCatalog = async (token: string) => {
    const resp = await fetch('/api/admin/catalog', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.status === 401) {
      onSetAdminToken(null);
      return;
    }
    if (resp.ok) {
      const data = (await resp.json()) as MigwoRadCatalog;
      setCatalog(data);
      onCatalogUpdated({
        ...data,
        languages: data.languages.filter((l) => l.enabled),
      });
      if (!selectedLangId || !data.languages.some((l) => l.id === selectedLangId)) {
        const firstLang = data.languages[0];
        setSelectedLangId(firstLang?.id ?? '');
        setSelectedExamId(firstLang?.exams[0]?.id ?? '');
      }
    }
  };

  useEffect(() => {
    void loadAdminStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (adminToken) {
      void loadAdminCatalog(adminToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  const applyCatalogResponse = async (resp: Response, successMsg?: string) => {
    if (resp.status === 401) {
      onSetAdminToken(null);
      return;
    }
    const data = (await resp.json()) as MigwoRadCatalog & { error?: string };
    if (!resp.ok) {
      showNotice(data.error || 'Action failed.');
      return;
    }
    setCatalog(data);
    onCatalogUpdated({
      ...data,
      languages: data.languages.filter((l) => l.enabled),
    });
    if (successMsg) showNotice(successMsg);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authStatus.needsSetup) {
      if (password.length < 6) {
        setAuthError('Use at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setSubmittingAuth(true);
    try {
      const endpoint = authStatus.needsSetup
        ? '/api/admin/setup'
        : '/api/admin/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        setAuthError(data.error || 'Sign-in failed.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setAuthStatus({ loading: false, needsSetup: false });
      onSetAdminToken(data.token);
    } catch {
      setAuthError('Cannot reach server.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: authHeaders(),
      }).catch(() => {});
    }
    onSetAdminToken(null);
    setCatalog(null);
  };

  // =========================================================================
  // Login Gate (NO sign-up! One-time password setup only if unconfigured)
  // =========================================================================
  if (!adminToken) {
    return (
      <main className="min-h-screen bg-[#0B0F14] text-slate-100 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-slate-100 min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <div className="rounded-2xl border border-[#232E3D] bg-[#131922] p-6 sm:p-7">
            <img
              src={MIGWORAD_LOGO_URL}
              alt="MigwoRad"
              className="h-10 w-auto object-contain rounded-sm bg-black mb-5"
            />
            <h1 className="text-xl font-bold text-slate-100">
              {authStatus.needsSetup ? 'Set Admin Password' : 'Admin Sign In'}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {authStatus.needsSetup
                ? 'Create the admin password once to lock this portal.'
                : 'Authorized administrators only.'}
            </p>

            {authStatus.loading ? (
              <div className="py-8 flex justify-center">
                <div className="h-6 w-6 rounded-full border-2 border-slate-700 border-t-teal-400 animate-spin" />
              </div>
            ) : (
              <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    autoComplete={
                      authStatus.needsSetup ? 'new-password' : 'current-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[46px] rounded-lg border border-[#232E3D] bg-[#0B0F14] px-3.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none"
                  />
                </div>

                {authStatus.needsSetup && (
                  <div>
                    <label
                      htmlFor="admin-password-confirm"
                      className="block text-xs font-semibold text-slate-300 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="admin-password-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full min-h-[46px] rounded-lg border border-[#232E3D] bg-[#0B0F14] px-3.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none"
                    />
                  </div>
                )}

                {authError && (
                  <p role="alert" className="text-xs font-medium text-red-400">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingAuth}
                  className="w-full min-h-[48px] rounded-xl bg-teal-600 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {submittingAuth
                    ? 'Please wait...'
                    : authStatus.needsSetup
                      ? 'Save & Enter Admin'
                      : 'Sign In'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    );
  }

  const activeLang: LanguagePack | undefined =
    catalog?.languages.find((l) => l.id === selectedLangId) ??
    catalog?.languages[0];
  const activeExam =
    activeLang?.exams.find((e) => e.id === selectedExamId) ??
    activeLang?.exams[0];

  const handleAddLanguage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLangName.trim()) return;
    const resp = await fetch('/api/admin/languages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({
        name: newLangName.trim(),
        copyDefaultExams: copyDefaults,
        enabled: true,
      }),
    });
    setNewLangName('');
    await applyCatalogResponse(resp, 'Language added.');
  };

  const handleRenameLanguage = async (langId: string) => {
    if (!editingLangName.trim()) return;
    const resp = await fetch(`/api/admin/languages/${encodeURIComponent(langId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ name: editingLangName.trim() }),
    });
    setEditingLangId(null);
    await applyCatalogResponse(resp, 'Language updated.');
  };

  const handleToggleLanguageEnabled = async (lang: LanguagePack) => {
    const resp = await fetch(`/api/admin/languages/${encodeURIComponent(lang.id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ enabled: !lang.enabled }),
    });
    await applyCatalogResponse(
      resp,
      lang.enabled ? 'Language hidden from users.' : 'Language published.'
    );
  };

  const handleDeleteLanguage = async (langId: string) => {
    const resp = await fetch(`/api/admin/languages/${encodeURIComponent(langId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await applyCatalogResponse(resp, 'Language removed.');
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLang || !newExamName.trim()) return;
    const resp = await fetch(
      `/api/admin/languages/${encodeURIComponent(activeLang.id)}/exams`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ name: newExamName.trim() }),
      }
    );
    setNewExamName('');
    await applyCatalogResponse(resp, 'Examination added.');
  };

  const handleDeleteExam = async (examId: string) => {
    if (!activeLang) return;
    const resp = await fetch(
      `/api/admin/languages/${encodeURIComponent(activeLang.id)}/exams/${encodeURIComponent(examId)}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    );
    await applyCatalogResponse(resp, 'Examination removed.');
  };

  const handleAddInstruction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLang || !activeExam || !newInstTitle.trim()) return;
    const resp = await fetch(
      `/api/admin/languages/${encodeURIComponent(activeLang.id)}/exams/${encodeURIComponent(activeExam.id)}/instructions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({
          title: newInstTitle.trim(),
          spokenText: newInstSpoken.trim() || newInstTitle.trim(),
        }),
      }
    );
    setNewInstTitle('');
    setNewInstSpoken('');
    await applyCatalogResponse(resp, 'Instruction added.');
  };

  const handleSaveInstructionEdit = async (instId: string) => {
    if (!activeLang || !activeExam || !editingInstTitle.trim()) return;
    const resp = await fetch(
      `/api/admin/languages/${encodeURIComponent(activeLang.id)}/exams/${encodeURIComponent(activeExam.id)}/instructions/${encodeURIComponent(instId)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({
          title: editingInstTitle.trim(),
          spokenText: editingInstSpoken.trim() || editingInstTitle.trim(),
        }),
      }
    );
    setEditingInstId(null);
    await applyCatalogResponse(resp, 'Instruction updated.');
  };

  const handleDeleteInstruction = async (instId: string) => {
    if (!activeLang || !activeExam) return;
    const resp = await fetch(
      `/api/admin/languages/${encodeURIComponent(activeLang.id)}/exams/${encodeURIComponent(activeExam.id)}/instructions/${encodeURIComponent(instId)}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    );
    await applyCatalogResponse(resp, 'Instruction removed.');
  };

  const handleAudioFileSelected = async (file: File | undefined) => {
    const target = audioUploadTarget.current;
    if (!file || !target) return;
    const resp = await fetch(
      `/api/admin/languages/${encodeURIComponent(target.langId)}/exams/${encodeURIComponent(target.examId)}/instructions/${encodeURIComponent(target.instId)}/audio/${target.voice}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'audio/mpeg',
          ...authHeaders(),
        },
        body: file,
      }
    );
    await applyCatalogResponse(
      resp,
      `Uploaded ${target.voice} voice audio.`
    );
  };

  const handleAddNsl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNslTitle.trim()) return;
    const resp = await fetch('/api/admin/nsl', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ title: newNslTitle.trim() }),
    });
    setNewNslTitle('');
    await applyCatalogResponse(resp, 'Sign language item added.');
  };

  const handleDeleteNsl = async (nslId: string) => {
    const resp = await fetch(`/api/admin/nsl/${encodeURIComponent(nslId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await applyCatalogResponse(resp, 'Sign language item removed.');
  };

  const handleNslMediaUpload = async (file: File | undefined) => {
    const target = nslMediaTarget.current;
    if (!file || !target) return;
    const resp = await fetch(
      `/api/admin/nsl/${encodeURIComponent(target.nslId)}/${target.kind}`,
      {
        method: 'POST',
        headers: {
          'Content-Type':
            file.type || (target.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          ...authHeaders(),
        },
        body: file,
      }
    );
    await applyCatalogResponse(
      resp,
      target.kind === 'video' ? 'Video uploaded.' : 'Image updated.'
    );
  };

  const handleUpdateSetting = async (
    key: keyof AdminManagedSettings,
    value: boolean
  ) => {
    const resp = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ [key]: value }),
    });
    await applyCatalogResponse(resp, 'Setting saved.');
  };

  return (
    <main className="min-h-screen bg-[#0B0F14] text-slate-100 pb-16">
      <header className="sticky top-0 z-30 bg-[#0B0F14] border-b border-[#1E2733]">
        <div className="mx-auto max-w-6xl h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="min-h-[40px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-sm font-medium text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#1A222E]"
            >
              <ArrowLeft className="h-4 w-4" />
              App
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-100">
              Admin
            </h1>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="min-h-[40px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5 hover:text-white hover:bg-[#1A222E]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-5">
        {notice && (
          <div className="mb-4 rounded-xl border border-teal-700/60 bg-teal-950/40 px-4 py-2.5 text-sm text-teal-200">
            {notice}
          </div>
        )}

        {/* Hidden File Inputs */}
        <input
          ref={audioFileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            void handleAudioFileSelected(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={nslVideoRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={(e) => {
            void handleNslMediaUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={nslImageRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            void handleNslMediaUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* Tabs */}
        <div className="flex items-center gap-1.5 rounded-xl border border-[#1E2733] bg-[#131922] p-1 w-fit mb-6">
          {(
            [
              { id: 'languages', label: 'Languages' },
              { id: 'nsl', label: 'Sign Language' },
              { id: 'settings', label: 'App Settings' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold whitespace-nowrap ${
                tab === t.id
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* LANGUAGES & EXAMS TAB */}
        {tab === 'languages' && catalog && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Language List */}
            <section className="lg:col-span-4 rounded-2xl border border-[#232E3D] bg-[#131922] p-4 space-y-4">
              <h2 className="text-base font-bold text-slate-100">Languages</h2>

              <form onSubmit={(e) => void handleAddLanguage(e)} className="space-y-2.5">
                <input
                  type="text"
                  value={newLangName}
                  onChange={(e) => setNewLangName(e.target.value)}
                  placeholder="Add language name"
                  className="w-full min-h-[42px] rounded-lg border border-[#232E3D] bg-[#0B0F14] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
                />
                <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={copyDefaults}
                    onChange={(e) => setCopyDefaults(e.target.checked)}
                    className="h-4 w-4 accent-teal-500"
                  />
                  Start with Universal, Chest & Abdomen
                </label>
                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-lg bg-teal-600 text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 hover:bg-teal-500"
                >
                  <Plus className="h-4 w-4" />
                  Add Language
                </button>
              </form>

              <div className="divide-y divide-[#1E2733] border-t border-[#1E2733] pt-1">
                {catalog.languages.map((lang) => {
                  const selected = lang.id === activeLang?.id;
                  const editing = editingLangId === lang.id;
                  return (
                    <div
                      key={lang.id}
                      className={`py-2.5 px-2 rounded-lg flex items-center justify-between gap-2 ${
                        selected ? 'bg-[#1A2431]' : ''
                      }`}
                    >
                      {editing ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingLangName}
                            onChange={(e) => setEditingLangName(e.target.value)}
                            className="flex-1 min-h-[36px] rounded border border-teal-500 bg-[#0B0F14] px-2 text-sm text-white"
                          />
                          <button
                            type="button"
                            onClick={() => void handleRenameLanguage(lang.id)}
                            className="min-h-[36px] min-w-[36px] rounded bg-teal-600 text-white flex items-center justify-center"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLangId(lang.id);
                            setSelectedExamId(lang.exams[0]?.id ?? '');
                          }}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-sm font-semibold text-slate-100 truncate">
                            {lang.name}
                          </div>
                          <div className="text-xs text-slate-400">
                            {lang.enabled ? 'Visible' : 'Hidden'} · {lang.exams.length} exams
                          </div>
                        </button>
                      )}

                      {!editing && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleLanguageEnabled(lang)}
                            title={lang.enabled ? 'Hide from users' : 'Show to users'}
                            className="min-h-[34px] min-w-[34px] rounded hover:bg-[#232E3D] text-slate-400 hover:text-slate-100 flex items-center justify-center"
                          >
                            {lang.enabled ? (
                              <Eye className="h-4 w-4 text-teal-400" />
                            ) : (
                              <EyeOff className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLangId(lang.id);
                              setEditingLangName(lang.name);
                            }}
                            title="Rename"
                            className="min-h-[34px] min-w-[34px] rounded hover:bg-[#232E3D] text-slate-400 hover:text-slate-100 flex items-center justify-center"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLanguage(lang.id)}
                            title="Delete language"
                            className="min-h-[34px] min-w-[34px] rounded hover:bg-red-950/60 text-slate-400 hover:text-red-300 flex items-center justify-center"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Right: Exams & Instructions for selected language */}
            <section className="lg:col-span-8 space-y-5">
              {!activeLang ? (
                <div className="rounded-2xl border border-[#232E3D] bg-[#131922] p-8 text-center text-slate-400">
                  Add a language to get started.
                </div>
              ) : (
                <>
                  {/* Exams Bar Manager */}
                  <div className="rounded-2xl border border-[#232E3D] bg-[#131922] p-4 sm:p-5 space-y-3">
                    <h2 className="text-base font-bold text-slate-100">
                      {activeLang.name} — Examinations
                    </h2>

                    <div className="flex flex-wrap gap-2">
                      {activeLang.exams.map((exam) => {
                        const selected = exam.id === activeExam?.id;
                        return (
                          <div
                            key={exam.id}
                            className={`inline-flex items-center rounded-lg border ${
                              selected
                                ? 'border-teal-500 bg-teal-950/40'
                                : 'border-[#232E3D] bg-[#0B0F14]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedExamId(exam.id)}
                              className={`min-h-[40px] px-3.5 text-sm font-semibold ${
                                selected ? 'text-teal-200' : 'text-slate-300'
                              }`}
                            >
                              {exam.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteExam(exam.id)}
                              aria-label={`Remove ${exam.name}`}
                              className="pr-2.5 text-slate-500 hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={(e) => void handleAddExam(e)}
                      className="flex flex-wrap gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={newExamName}
                        onChange={(e) => setNewExamName(e.target.value)}
                        placeholder="New examination (e.g. Skull, Spine)"
                        className="flex-1 min-w-[200px] min-h-[42px] rounded-lg border border-[#232E3D] bg-[#0B0F14] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="min-h-[42px] px-4 rounded-lg border border-[#232E3D] bg-[#1A2431] text-sm font-semibold text-slate-100 hover:bg-[#232E3D] inline-flex items-center gap-1.5"
                      >
                        <Plus className="h-4 w-4" />
                        Add Exam
                      </button>
                    </form>
                  </div>

                  {/* Instructions & Male/Female Audio Uploads */}
                  {activeExam && (
                    <div className="rounded-2xl border border-[#232E3D] bg-[#131922] p-4 sm:p-5 space-y-4">
                      <h3 className="text-base font-bold text-slate-100">
                        {activeExam.name} — Instructions
                      </h3>

                      <form
                        onSubmit={(e) => void handleAddInstruction(e)}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
                      >
                        <input
                          type="text"
                          value={newInstTitle}
                          onChange={(e) => setNewInstTitle(e.target.value)}
                          placeholder="Card title (e.g. Deep breath in)"
                          className="sm:col-span-5 min-h-[42px] rounded-lg border border-[#232E3D] bg-[#0B0F14] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={newInstSpoken}
                          onChange={(e) => setNewInstSpoken(e.target.value)}
                          placeholder="Full phrase (optional)"
                          className="sm:col-span-5 min-h-[42px] rounded-lg border border-[#232E3D] bg-[#0B0F14] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="sm:col-span-2 min-h-[42px] rounded-lg bg-teal-600 text-sm font-semibold text-white hover:bg-teal-500"
                        >
                          Add
                        </button>
                      </form>

                      <div className="divide-y divide-[#1E2733]">
                        {activeExam.instructions.length === 0 ? (
                          <p className="py-6 text-center text-sm text-slate-400">
                            No instructions added yet.
                          </p>
                        ) : (
                          activeExam.instructions.map((inst) => {
                            const editing = editingInstId === inst.id;
                            return (
                              <div
                                key={inst.id}
                                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                {editing ? (
                                  <div className="flex-1 flex flex-col sm:flex-row gap-2">
                                    <input
                                      type="text"
                                      value={editingInstTitle}
                                      onChange={(e) =>
                                        setEditingInstTitle(e.target.value)
                                      }
                                      className="flex-1 min-h-[38px] rounded border border-teal-500 bg-[#0B0F14] px-2.5 text-sm text-white"
                                    />
                                    <input
                                      type="text"
                                      value={editingInstSpoken}
                                      onChange={(e) =>
                                        setEditingInstSpoken(e.target.value)
                                      }
                                      className="flex-1 min-h-[38px] rounded border border-[#232E3D] bg-[#0B0F14] px-2.5 text-sm text-slate-200"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleSaveInstructionEdit(inst.id)
                                      }
                                      className="min-h-[38px] px-3 rounded bg-teal-600 text-xs font-semibold text-white"
                                    >
                                      Save
                                    </button>
                                  </div>
                                ) : (
                                  <div className="min-w-0 flex-1">
                                    <div className="text-sm font-bold text-slate-100">
                                      {inst.title}
                                    </div>
                                    <div className="text-xs text-slate-400 truncate mt-0.5">
                                      {inst.spokenText}
                                    </div>
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      audioUploadTarget.current = {
                                        langId: activeLang.id,
                                        examId: activeExam.id,
                                        instId: inst.id,
                                        voice: 'female',
                                      };
                                      audioFileRef.current?.click();
                                    }}
                                    className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                                      inst.femaleMediaId
                                        ? 'border-emerald-700 bg-emerald-950/40 text-emerald-300'
                                        : 'border-[#232E3D] bg-[#0B0F14] text-slate-300 hover:bg-[#1A222E]'
                                    }`}
                                  >
                                    <Upload className="h-3.5 w-3.5" />
                                    Female
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      audioUploadTarget.current = {
                                        langId: activeLang.id,
                                        examId: activeExam.id,
                                        instId: inst.id,
                                        voice: 'male',
                                      };
                                      audioFileRef.current?.click();
                                    }}
                                    className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                                      inst.maleMediaId
                                        ? 'border-emerald-700 bg-emerald-950/40 text-emerald-300'
                                        : 'border-[#232E3D] bg-[#0B0F14] text-slate-300 hover:bg-[#1A222E]'
                                    }`}
                                  >
                                    <Upload className="h-3.5 w-3.5" />
                                    Male
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingInstId(inst.id);
                                      setEditingInstTitle(inst.title);
                                      setEditingInstSpoken(inst.spokenText);
                                    }}
                                    className="min-h-[36px] min-w-[36px] rounded-lg border border-[#232E3D] bg-[#0B0F14] text-slate-400 hover:text-white flex items-center justify-center"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleDeleteInstruction(inst.id)
                                    }
                                    className="min-h-[36px] min-w-[36px] rounded-lg border border-[#232E3D] bg-[#0B0F14] text-slate-400 hover:text-red-300 flex items-center justify-center"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* SIGN LANGUAGE (NSL) TAB */}
        {tab === 'nsl' && catalog && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleAddNsl(e)}
              className="flex flex-wrap gap-2.5 max-w-lg"
            >
              <input
                type="text"
                value={newNslTitle}
                onChange={(e) => setNewNslTitle(e.target.value)}
                placeholder="New sign language item"
                className="flex-1 min-w-[200px] min-h-[44px] rounded-lg border border-[#232E3D] bg-[#131922] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-lg bg-teal-600 text-sm font-semibold text-white inline-flex items-center gap-1.5 hover:bg-teal-500"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {catalog.nslItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#232E3D] bg-[#131922] overflow-hidden"
                >
                  <div className="aspect-video bg-black overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-100 truncate">
                        {item.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => void handleDeleteNsl(item.id)}
                        className="min-h-[34px] min-w-[34px] rounded hover:bg-red-950/60 text-slate-400 hover:text-red-300 flex items-center justify-center"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          nslMediaTarget.current = { nslId: item.id, kind: 'video' };
                          nslVideoRef.current?.click();
                        }}
                        className={`flex-1 min-h-[38px] rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                          item.videoMediaId
                            ? 'border-emerald-700 bg-emerald-950/40 text-emerald-300'
                            : 'border-[#232E3D] bg-[#0B0F14] text-slate-200 hover:bg-[#1A222E]'
                        }`}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {item.videoMediaId ? 'Replace Video' : 'Upload Video'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          nslMediaTarget.current = { nslId: item.id, kind: 'image' };
                          nslImageRef.current?.click();
                        }}
                        className="flex-1 min-h-[38px] rounded-lg border border-[#232E3D] bg-[#0B0F14] text-xs font-semibold text-slate-200 hover:bg-[#1A222E]"
                      >
                        Change Photo
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* APP SETTINGS TAB (ADMIN ONLY) */}
        {tab === 'settings' && catalog && (
          <section className="max-w-2xl rounded-2xl border border-[#232E3D] bg-[#131922] divide-y divide-[#1E2733]">
            {[
              {
                key: 'attentionChime' as const,
                label: 'Play chime before each instruction',
              },
              {
                key: 'keepScreenAwake' as const,
                label: 'Keep screen awake during exams',
              },
              {
                key: 'allowVoiceFallback' as const,
                label: 'Use built-in voice when no recording is uploaded',
              },
              {
                key: 'highContrastVisuals' as const,
                label: 'Bright colors on Visual Cues screen',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="p-5 flex items-center justify-between gap-4 cursor-pointer"
              >
                <span className="text-sm font-semibold text-slate-100">
                  {item.label}
                </span>
                <input
                  type="checkbox"
                  checked={catalog.settings[item.key]}
                  onChange={(e) =>
                    void handleUpdateSetting(item.key, e.target.checked)
                  }
                  className="h-5 w-5 accent-teal-500"
                />
              </label>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
