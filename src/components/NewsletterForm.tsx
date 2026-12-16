import { useState, type FormEvent } from 'react';
import { Check, Mail, ArrowRight } from 'lucide-react';
import type { Language } from '../types/case';
import { validateEmail } from '../lib/growthLogic';
import { subscribeNewsletter } from '../lib/growthApi';
import { track } from '../lib/track';

interface NewsletterFormProps {
  lang: Language;
  source: 'footer' | 'modal' | 'post_copy' | 'inline';
  compact?: boolean;
  onSubscribed?: () => void;
}

export function NewsletterForm({
  lang,
  source,
  compact = false,
  onSubscribed,
}: NewsletterFormProps) {
  const isZh = lang === 'zh';
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmUrl, setConfirmUrl] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateEmail(email);
    if (!check.valid) {
      setError(
        check.reason === 'disposable_domain'
          ? isZh
            ? '请使用常用邮箱，不支持临时一次性邮箱。'
            : 'Please use a regular email address (disposable domains are blocked).'
          : isZh
            ? '请输入有效的电子邮箱地址。'
            : 'Please enter a valid email address.',
      );
      return;
    }

    if (!consent) {
      setError(
        isZh
          ? '请先勾选同意接收每周精选提示词邮件（可随时一键退订）。'
          : 'Please agree to receive weekly prompt digests (one-click unsubscribe anytime).',
      );
      return;
    }

    setSubmitting(true);
    track('subscribe_submit', { source, lang });
    const res = await subscribeNewsletter({
      email: check.normalized,
      lang,
      source,
      consent,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(
        res.error ||
          (isZh ? '订阅失败，请稍后重试。' : 'Could not subscribe right now. Please try again.'),
      );
      return;
    }

    setSuccessMsg(
      res.status === 'already_confirmed'
        ? isZh
          ? '您已订阅每周精选提示词，感谢支持！'
          : 'You are already subscribed to the weekly digest.'
        : isZh
          ? '确认邮件已发送，请查收收件箱并点击确认链接完成订阅。'
          : 'Confirmation email sent! Check your inbox to confirm your subscription.',
    );
    if (res.confirmPreviewUrl) {
      setConfirmUrl(res.confirmPreviewUrl);
    }
    setEmail('');
    onSubscribed?.();
  };

  if (successMsg) {
    return (
      <div
        role="status"
        data-testid={`newsletter-success-${source}`}
        className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 text-xs text-emerald-900 dark:text-emerald-200 space-y-2"
      >
        <div className="flex items-start gap-2">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed font-medium">{successMsg}</p>
        </div>
        {confirmUrl && (
          <a
            href={confirmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold underline underline-offset-4 text-emerald-800 dark:text-emerald-300"
          >
            <span>{isZh ? '点击立即完成邮箱确认' : 'Confirm email subscription now'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid={`newsletter-form-${source}`}
      className={compact ? 'space-y-2.5' : 'space-y-3'}
    >
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Mail
            className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(null);
            }}
            placeholder={
              isZh
                ? '输入邮箱，每周收 50 条高分提示词（含本期爆款）...'
                : 'you@studio.com — 50 top prompts weekly (incl. trending)...'
            }
            aria-label={isZh ? '订阅邮箱地址' : 'Email address for weekly prompt digest'}
            required
            className="w-full min-h-[42px] pl-9 pr-3 text-xs sm:text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-[#F5C400]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="btn-tactile min-h-[42px] px-4 text-xs sm:text-sm font-semibold bg-[#F5C400] hover:bg-[#E5B800] disabled:opacity-60 text-zinc-950 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
        >
          {submitting
            ? isZh
              ? '提交中...'
              : 'Subscribing...'
            : isZh
              ? '免费订阅周报'
              : 'Subscribe Free'}
        </button>
      </div>

      <label className="flex items-start gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 accent-zinc-950 dark:accent-[#F5C400]"
        />
        <span>
          {isZh
            ? '同意接收每周精选 Nano Banana 提示词邮件（双确认 DOI，随时一键退订，绝不出售邮箱）。'
            : 'I agree to receive the weekly Nano Banana prompt digest (double opt-in, one-click unsubscribe anytime).'}
        </span>
      </label>

      {error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium">
          {error}
        </p>
      )}
    </form>
  );
}
