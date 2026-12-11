import { useEffect, useState } from 'react';
import { Lock, ShieldCheck, Eye, EyeOff, ArrowLeft, KeyRound } from 'lucide-react';
import type { Language } from '../types/case';
import {
  fetchAdminStatus,
  loginAdmin,
  setupAdminAccount,
  type AdminAuthMode,
  type AdminSession,
} from '../lib/adminAuth';
import { getCurrentSiteBrand } from '../lib/siteBrand';

interface AdminLoginGateProps {
  lang: Language;
  onAuthenticated: (session: AdminSession) => void;
  onBackToSite: () => void;
  onToggleLang: () => void;
}

export function AdminLoginGate({
  lang,
  onAuthenticated,
  onBackToSite,
  onToggleLang,
}: AdminLoginGateProps) {
  const [mode, setMode] = useState<AdminAuthMode | 'loading'>('loading');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isZh = lang === 'zh';
  const siteBrand = getCurrentSiteBrand();

  useEffect(() => {
    let mounted = true;
    fetchAdminStatus()
      .then((status) => {
        if (!mounted) return;
        setMode(status.mode);
      })
      .catch(() => {
        if (!mounted) return;
        setMode('env');
        setError(
          isZh
            ? '无法连接管理员认证服务，请确认后端服务正在运行。'
            : 'Unable to reach admin authentication service.',
        );
      });
    return () => {
      mounted = false;
    };
  }, [isZh]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError(isZh ? '请输入管理员账号与密码。' : 'Please enter username and password.');
      return;
    }

    if (mode === 'setup_required') {
      if (password.length < 8) {
        setError(isZh ? '管理员密码长度至少需要 8 位。' : 'Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError(isZh ? '两次输入的密码不一致。' : 'Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const session =
        mode === 'setup_required'
          ? await setupAdminAccount(trimmedUser, password)
          : await loginAdmin(trimmedUser, password);
      onAuthenticated(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isZh
            ? '认证失败，请检查账号和密码。'
            : 'Authentication failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between px-4 py-8">
      {/* Top minimal utility bar */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isZh ? `返回 ${siteBrand.brandName} 前台` : `Back to ${siteBrand.brandName}`}</span>
        </button>

        <button
          type="button"
          onClick={onToggleLang}
          className="px-3 py-1 text-xs font-medium text-zinc-300 border border-zinc-800 hover:border-zinc-600 rounded-lg transition-colors cursor-pointer"
        >
          {isZh ? 'EN' : '中文'}
        </button>
      </div>

      {/* Centered Auth Card */}
      <div className="max-w-md w-full mx-auto my-10">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#F5C400]">
              {mode === 'setup_required' ? (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Lock className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{siteBrand.brandName.toUpperCase()} · OPS CONSOLE</span>
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              {mode === 'loading'
                ? isZh
                  ? '正在校验系统状态...'
                  : 'Checking Console Status...'
                : mode === 'setup_required'
                  ? isZh
                    ? '首次初始化管理员账号'
                    : 'First-Run Admin Setup'
                  : isZh
                    ? '后台管理系统登录'
                    : 'Admin Console Sign In'}
            </h1>

            <p className="text-xs text-zinc-400 leading-relaxed">
              {mode === 'setup_required'
                ? isZh
                  ? '尚未配置环境变量 ADMIN_PASSWORD。请先创建初始管理员账号与密码以进入后台；正式上线建议在 Cloudflare Pages Secrets 中配置 ADMIN_USERNAME 与 ADMIN_PASSWORD。'
                  : 'No server ADMIN_PASSWORD secret detected yet. Create your initial admin credentials below, or set ADMIN_USERNAME & ADMIN_PASSWORD in Cloudflare Pages Secrets.'
                : isZh
                  ? '此入口仅限授权管理员访问，不向普通访客开放，且已禁止搜索引擎收录。'
                  : 'Restricted to authorized administrators only. Hidden from public navigation and excluded from search indexing.'}
            </p>
          </div>

          {mode !== 'loading' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-username" className="block text-xs font-medium text-zinc-300">
                  {isZh ? '管理员账号' : 'Admin Username'}
                </label>
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={isZh ? '例如 admin' : 'e.g. admin'}
                  className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F5C400] transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-xs font-medium text-zinc-300">
                  {isZh ? '登录密码' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'setup_required' ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'setup_required'
                        ? isZh
                          ? '请设置至少 8 位强密码'
                          : 'At least 8 characters'
                        : '••••••••'
                    }
                    className="w-full h-11 pl-3.5 pr-10 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F5C400] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {mode === 'setup_required' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-confirm-password"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    {isZh ? '确认密码' : 'Confirm Password'}
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={isZh ? '再次输入密码' : 'Re-enter password'}
                    className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#F5C400] transition-colors"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-950/60 border border-red-900 text-xs text-red-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 px-4 rounded-xl bg-[#F5C400] hover:bg-[#E5B800] disabled:opacity-60 text-zinc-950 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? isZh
                      ? '正在验证...'
                      : 'Verifying...'
                    : mode === 'setup_required'
                      ? isZh
                        ? '创建管理员并进入后台'
                        : 'Initialize Admin & Enter'
                      : isZh
                        ? '安全登录后台'
                        : 'Sign In to Console'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Footer note */}
      <p className="text-center text-[11px] font-mono text-zinc-600">
        Server-verified HMAC session · Memory-only Bearer token · noindex
      </p>
    </div>
  );
}
