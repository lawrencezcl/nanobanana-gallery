import { useEffect, useState, type FormEvent } from 'react';
import { Check, Mail, ArrowRight, SlidersHorizontal, CalendarClock, Sparkles } from 'lucide-react';
import type { Language } from '../types/case';
import { validateEmail } from '../lib/growthLogic';
import { subscribeNewsletter } from '../lib/growthApi';
import {
  SUBSCRIPTION_TOPICS,
  formatTopicLabels,
  normalizeSubscriptionTopics,
  type DigestFrequency,
} from '../lib/subscriptionLogic';
import { track } from '../lib/track';

interface NewsletterFormProps {
  lang: Language;
  source: 'footer' | 'modal' | 'post_copy' | 'inline' | 'category';
  compact?: boolean;
  initialTopic?: string;
  onSubscribed?: () => void;
}

export function NewsletterForm({
  lang,
  source,
  compact = false,
  initialTopic,
  onSubscribed,
}: NewsletterFormProps) {
  const isZh = lang === 'zh';
  const [email, setEmail] = useState('');
  const [frequency, setFrequency] = useState<DigestFrequency>('weekly');
  const [selectedTopics, setSelectedTopics] = useState<string[]>(() =>
    initialTopic ? normalizeSubscriptionTopics([initialTopic]) : ['all'],
  );
  const [topicsExpanded, setTopicsExpanded] = useState(!compact);
  const [consent, setConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    message: string;
    topics: string[];
    frequency: DigestFrequency;
    confirmUrl?: string;
    manageUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setSelectedTopics(normalizeSubscriptionTopics([initialTopic]));
    }
  }, [initialTopic]);

  const toggleTopic = (slug: string) => {
    if (slug === 'all') {
      setSelectedTopics(['all']);
      return;
    }
    setSelectedTopics((prev) => {
      const withoutAll = prev.filter((item) => item !== 'all');
      if (withoutAll.includes(slug)) {
        const next = withoutAll.filter((item) => item !== slug);
        return next.length === 0 ? ['all'] : next;
      }
      return [...withoutAll, slug];
    });
  };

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
          ? '请先勾选同意接收提示词灵感邮件（可随时一键退订或修改主题）。'
          : 'Please agree to receive prompt digest emails (one-click unsubscribe anytime).',
      );
      return;
    }

    const normalizedTopics = normalizeSubscriptionTopics(selectedTopics);
    setSubmitting(true);
    track('subscribe_submit', { source, lang, frequency, topicsCount: normalizedTopics.length });
    const res = await subscribeNewsletter({
      email: check.normalized,
      lang,
      source,
      consent,
      topics: normalizedTopics,
      frequency,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(
        res.error ||
          (isZh ? '订阅失败，请稍后重试。' : 'Could not subscribe right now. Please try again.'),
      );
      return;
    }

    const finalTopics = res.topics || normalizedTopics;
    const finalFreq = res.frequency || frequency;

    setSuccessInfo({
      message:
        res.status === 'already_confirmed'
          ? isZh
            ? '您的订阅主题与推送频率已同步更新！'
            : 'Your subscribed topics and delivery cadence have been updated!'
          : res.delivered
            ? isZh
              ? '确认邮件已发送至您的邮箱，请点击邮件中的确认链接开启自动推送。'
              : 'Confirmation email sent! Click the link in your inbox to activate delivery.'
            : isZh
              ? '订阅申请已登记！点击下方链接立即确认邮箱，即可按所选主题与频率接收精选提示词。'
              : 'Subscription saved! Click below to confirm your email and activate delivery.',
      topics: finalTopics,
      frequency: finalFreq,
      confirmUrl: res.confirmPreviewUrl,
      manageUrl: res.manageUrl,
    });
    setEmail('');
    onSubscribed?.();
  };

  if (successInfo) {
    const topicLabels = formatTopicLabels(successInfo.topics, lang);
    const freqText = isZh
      ? successInfo.frequency === 'daily'
        ? '每日灵感（每天 09:00）'
        : '每周精选（每周一 09:00）'
      : successInfo.frequency === 'daily'
        ? 'Daily Inspiration (09:00 UTC+8)'
        : 'Weekly Digest (Mondays 09:00 UTC+8)';

    return (
      <div
        role="status"
        data-testid={`newsletter-success-${source}`}
        className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 text-xs text-emerald-900 dark:text-emerald-200 space-y-2.5"
      >
        <div className="flex items-start gap-2">
          <Check
            className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="leading-relaxed font-medium">{successInfo.message}</p>
        </div>

        <div className="pl-6 space-y-1 text-[11px] text-emerald-800/90 dark:text-emerald-300/90">
          <p>
            <span className="font-semibold">{isZh ? '推送频率：' : 'Cadence: '}</span>
            {freqText}
          </p>
          <p>
            <span className="font-semibold">{isZh ? '订阅主题：' : 'Topics: '}</span>
            {topicLabels.join(' · ')}
          </p>
        </div>

        <div className="pl-6 flex flex-wrap items-center gap-3 pt-0.5">
          {successInfo.confirmUrl && (
            <a
              href={successInfo.confirmUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`newsletter-confirm-link-${source}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors"
            >
              <span>{isZh ? '立即确认邮箱' : 'Confirm Email Now'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
          {successInfo.manageUrl && (
            <a
              href={successInfo.manageUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`newsletter-manage-link-${source}`}
              className="inline-flex items-center gap-1 font-semibold underline underline-offset-4 text-emerald-800 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-emerald-100"
            >
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              <span>{isZh ? '修改订阅主题与频率' : 'Manage Preferences'}</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => setSuccessInfo(null)}
            className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            {isZh ? '换个邮箱订阅' : 'Subscribe another email'}
          </button>
        </div>
      </div>
    );
  }

  const selectedLabels = formatTopicLabels(selectedTopics, lang);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid={`newsletter-form-${source}`}
      className={compact ? 'space-y-2.5' : 'space-y-3.5'}
    >
      {/* Row 1: Cadence selector (Weekly vs Daily) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="radiogroup"
          aria-label={isZh ? '选择邮件推送频率' : 'Select email delivery cadence'}
          className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
        >
          {(
            [
              {
                id: 'weekly' as const,
                zh: '每周精选',
                en: 'Weekly',
              },
              {
                id: 'daily' as const,
                zh: '每日灵感',
                en: 'Daily',
              },
            ] as const
          ).map((opt) => {
            const active = frequency === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`newsletter-freq-${opt.id}-${source}`}
                onClick={() => setFrequency(opt.id)}
                className={`min-h-[30px] px-3 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isZh ? opt.zh : opt.en}</span>
              </button>
            );
          })}
        </div>

        {compact && (
          <button
            type="button"
            onClick={() => setTopicsExpanded((v) => !v)}
            className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
            <span>
              {isZh
                ? `主题：${selectedLabels.slice(0, 2).join('、')}${selectedLabels.length > 2 ? ` +${selectedLabels.length - 2}` : ''}`
                : `Topics: ${selectedLabels.slice(0, 2).join(', ')}${selectedLabels.length > 2 ? ` +${selectedLabels.length - 2}` : ''}`}
            </span>
          </button>
        )}
      </div>

      {/* Row 2: Multi-select Topic Buttons (All Curated + 12 Creative Categories) */}
      {topicsExpanded && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1 font-medium">
              <Sparkles className="w-3 h-3 text-[#CA8A04] dark:text-[#F5C400]" aria-hidden="true" />
              {isZh ? '选择您感兴趣的专业提示词主题（可多选）：' : 'Choose your favorite prompt topics (multi-select):'}
            </span>
            <span className="font-mono text-[10px]">
              {selectedTopics.includes('all')
                ? isZh
                  ? '全部 12 大类'
                  : 'All 12 topics'
                : isZh
                  ? `已选 ${selectedTopics.length} 项`
                  : `${selectedTopics.length} selected`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SUBSCRIPTION_TOPICS.map((topic) => {
              const active = selectedTopics.includes(topic.slug);
              return (
                <button
                  key={topic.slug}
                  type="button"
                  aria-pressed={active}
                  data-testid={`newsletter-topic-${topic.slug}-${source}`}
                  onClick={() => toggleTopic(topic.slug)}
                  className={`min-h-[30px] px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  {isZh ? topic.nameZh : topic.nameEn}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Row 3: Email input + Submit CTA */}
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
                ? frequency === 'daily'
                  ? '输入邮箱，每天早上收专业提示词灵感...'
                  : '输入邮箱，每周一收主题精选提示词...'
                : frequency === 'daily'
                  ? 'you@studio.com — daily curated prompts...'
                  : 'you@studio.com — weekly curated prompts...'
            }
            aria-label={isZh ? '订阅邮箱地址' : 'Email address for prompt digest'}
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
              ? frequency === 'daily'
                ? '免费订阅每日灵感'
                : '免费订阅每周精选'
              : frequency === 'daily'
                ? 'Subscribe Daily'
                : 'Subscribe Weekly'}
        </button>
      </div>

      {/* Row 4: Consent checkbox */}
      <label className="flex items-start gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 accent-zinc-950 dark:accent-[#F5C400]"
        />
        <span>
          {isZh
            ? `同意按所选主题接收${frequency === 'daily' ? '每日' : '每周'}精选 Nano Banana 3 提示词邮件（双确认 DOI，随时一键修改主题或退订，绝不出售邮箱）。`
            : `I agree to receive ${frequency} Nano Banana 3 prompt digests for my chosen topics (double opt-in, manage topics or unsubscribe anytime).`}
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
