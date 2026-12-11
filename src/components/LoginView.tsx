import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Mail, ShieldCheck, KeyRound } from 'lucide-react';
import type { Language } from '../types/case';
import { validateEmail } from '../lib/growthLogic';
import {
  requestMagicLink,
  verifyMagicLinkToken,
  type MemberSession,
} from '../lib/growthApi';
import { getCurrentSiteBrand } from '../lib/siteBrand';

interface LoginViewProps {
  lang: Language;
  initialToken?: string | null;
  onAuthenticated: (session: MemberSession) => void;
  onNavigatePricing: () => void;
}

export function LoginView({
  lang,
  initialToken = null,
  onAuthenticated,
  onNavigatePricing,
}: LoginViewProps) {
  const isZh = lang === 'zh';
  const siteBrand = getCurrentSiteBrand();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [previewToken, setPreviewToken] = useState<string | null>(null);

  const handleVerifyToken = async (token: string) => {
    setVerifying(true);
    setError(null);
    const res = await verifyMagicLinkToken(token);
    setVerifying(false);
    if (!res.ok || !res.session) {
      setError(
        res.error ||
          (isZh ? '登录链接无效或已过期，请重新获取。' : 'Login link is invalid or expired.'),
      );
      return;
    }
    onAuthenticated(res.session);
  };

  useEffect(() => {
    if (initialToken) {
      handleVerifyToken(initialToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateEmail(email);
    if (!check.valid) {
      setError(
        check.reason === 'disposable_domain'
          ? isZh
            ? '请使用常用邮箱登录，不支持临时一次性邮箱。'
            : 'Disposable email addresses are not supported.'
          : isZh
            ? '请输入有效的电子邮箱地址。'
            : 'Please enter a valid email address.',
      );
      return;
    }

    setSubmitting(true);
    const res = await requestMagicLink({ email: check.normalized, lang });
    setSubmitting(false);

    if (!res.ok) {
      setError(
        res.error ||
          (isZh ? '发送登录链接失败，请稍后重试。' : 'Could not send login link. Please try again.'),
      );
      return;
    }

    setSentEmail(check.normalized);
    if (res.verifyPreviewToken) {
      setPreviewToken(res.verifyPreviewToken);
    }
  };

  return (
    <div className="max-w-lg mx-auto py-8 sm:py-14">
      <div className="p-6 sm:p-8 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
            <KeyRound className="w-4 h-4 text-[#EAB308]" aria-hidden="true" />
            <span>{isZh ? '无密码邮箱登录 · MAGIC LINK' : 'PASSWORDLESS SIGN IN · MAGIC LINK'}</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
            {isZh ? `登录 ${siteBrand.brandName}` : `Sign in to ${siteBrand.brandName}`}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {isZh
              ? '输入您的邮箱，我们将发送一次性安全登录链接。无需设置密码，登录后自动同步您的本地收藏夹。'
              : 'Enter your email to receive a one-time secure sign-in link. No password required — your local bookmarks sync automatically.'}
          </p>
        </div>

        {verifying ? (
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-700 dark:text-zinc-300">
            {isZh ? '正在验证您的安全登录令牌...' : 'Verifying your secure login link...'}
          </div>
        ) : sentEmail ? (
          <div
            data-testid="magic-link-sent"
            className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-4"
          >
            <div className="flex items-start gap-2.5">
              <Check
                className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 text-xs sm:text-sm text-emerald-950 dark:text-emerald-100">
                <p className="font-semibold">
                  {isZh ? '登录链接已发送' : 'Magic link sent'}
                </p>
                <p className="text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  {isZh
                    ? `请查收 ${sentEmail} 的收件箱，15 分钟内点击链接即可完成登录。`
                    : `Check ${sentEmail} and click the sign-in link within 15 minutes.`}
                </p>
              </div>
            </div>

            {previewToken && (
              <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-800/80 space-y-2">
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                  {isZh
                    ? '当前环境未配置 Resend SMTP，可直接点击下方一次性验证按钮完成登录：'
                    : 'Email delivery is in instant verification mode — click below to complete sign-in:'}
                </p>
                <button
                  type="button"
                  data-testid="magic-link-instant-verify"
                  onClick={() => handleVerifyToken(previewToken)}
                  className="btn-tactile w-full min-h-[42px] px-4 rounded-xl bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{isZh ? '一键验证并进入会员中心' : 'Verify & Open Member Account'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSentEmail(null);
                setPreviewToken(null);
              }}
              className="text-xs font-medium text-emerald-800 dark:text-emerald-300 underline underline-offset-4 cursor-pointer"
            >
              {isZh ? '更换其他邮箱' : 'Use a different email'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="magic-login-email"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {isZh ? '电子邮箱' : 'Email address'}
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="magic-login-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="creator@studio.com"
                  required
                  className="w-full min-h-[44px] pl-10 pr-4 text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-[#F5C400]"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              data-testid="magic-link-submit"
              className="btn-tactile w-full min-h-[44px] px-4 rounded-xl bg-[#F5C400] hover:bg-[#E5B800] disabled:opacity-60 text-zinc-950 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {submitting
                  ? isZh
                    ? '正在发送...'
                    : 'Sending link...'
                  : isZh
                    ? '发送一次性登录链接'
                    : 'Send Magic Sign-In Link'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            {isZh ? '仅用于账号登录，绝不发送垃圾邮件' : 'Encrypted HMAC tokens · zero spam'}
          </span>
          <button
            type="button"
            onClick={onNavigatePricing}
            className="font-medium text-zinc-900 dark:text-zinc-100 underline underline-offset-4 cursor-pointer text-left sm:text-right"
          >
            {isZh ? '查看 Pro 权益 →' : 'View Pro benefits →'}
          </button>
        </div>
      </div>
    </div>
  );
}
