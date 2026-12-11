import { useState } from 'react';
import { Check, ArrowRight, ShieldCheck, Sparkles, Database, Layers } from 'lucide-react';
import type { Language } from '../types/case';
import type { BillingInterval, MemberPlan } from '../lib/growthLogic';
import type { MemberUser } from '../lib/growthApi';
import { startBillingCheckout } from '../lib/growthApi';
import { track } from '../lib/track';

interface PricingViewProps {
  lang: Language;
  totalPublished: number;
  memberUser: MemberUser | null;
  memberToken: string | null;
  onNavigateLogin: () => void;
  onNavigateAccount: () => void;
  onPlanUpdated: (user: MemberUser) => void;
}

export function PricingView({
  lang,
  totalPublished,
  memberUser,
  memberToken,
  onNavigateLogin,
  onNavigateAccount,
  onPlanUpdated,
}: PricingViewProps) {
  const isZh = lang === 'zh';
  const [interval, setInterval] = useState<BillingInterval>('annual');
  const [loadingPlan, setLoadingPlan] = useState<'pro' | 'studio' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const handleSelectPaidPlan = async (plan: 'pro' | 'studio') => {
    track('pricing_cta', { plan, interval });
    if (!memberUser) {
      onNavigateLogin();
      return;
    }

    setLoadingPlan(plan);
    setStatusNotice(null);
    const res = await startBillingCheckout({ plan, interval }, memberToken);
    setLoadingPlan(null);

    if (!res.ok) {
      setStatusNotice(
        res.error ||
          (isZh ? '发起订阅失败，请稍后重试。' : 'Could not initiate checkout. Please try again.'),
      );
      return;
    }

    if (res.checkoutUrl && /^https:\/\//.test(res.checkoutUrl)) {
      window.location.href = res.checkoutUrl;
      return;
    }

    if (res.activatedPreview && res.user) {
      onPlanUpdated(res.user);
      setStatusNotice(
        isZh
          ? `已为您开启 ${plan.toUpperCase()} 7 天体验权限！现在可以在会员中心体验云端收藏与批量 CSV/JSON 导出。`
          : `${plan.toUpperCase()} 7-day trial activated! Open your Account page to use cloud bookmarks and batch CSV/JSON export.`,
      );
    }
  };

  const currentPlan: MemberPlan = memberUser?.plan || 'free';

  const tiers = [
    {
      id: 'free' as const,
      name: 'Free',
      tagline: isZh ? '面向所有创作者永久免费' : 'Free forever for all creators',
      priceMonthly: 0,
      priceAnnualMonthly: 0,
      annualTotal: 0,
      highlight: false,
      features: isZh
        ? [
            `全量浏览与复制 ${totalPublished.toLocaleString()} 条提示词`,
            '中英双语全文检索与语法结构拆解',
            '沉浸式 Three.js 3D 建筑空间展馆',
            '本地浏览器收藏夹（最多 50 条）',
            '每周精选 10 条提示词邮件周报',
          ]
        : [
            `Browse & copy all ${totalPublished.toLocaleString()} prompts`,
            'Bilingual search & interactive Prompt Anatomy',
            'Full access to the 3D Architectural Pavilion',
            'Local browser bookmarks (up to 50 prompts)',
            'Weekly curated 10-prompt email digest',
          ],
    },
    {
      id: 'pro' as const,
      name: 'Pro',
      tagline: isZh ? '高频设计师与提示词工程师首选' : 'Built for active designers & prompt engineers',
      priceMonthly: 8,
      priceAnnualMonthly: 6,
      annualTotal: 72,
      highlight: true,
      features: isZh
        ? [
            '包含 Free 版全部能力',
            '无限跨设备云端收藏夹与自定义合集',
            '一键批量导出 CSV（UTF-8 BOM）/ JSON（单次 1,000 条）',
            '按模型/画幅/高赞权重的高级筛选组合预设',
            '每月 500 次只读 JSON API 检索额度',
          ]
        : [
            'Everything in Free',
            'Unlimited cross-device cloud bookmarks & collections',
            'Batch export to CSV (UTF-8 BOM) & JSON (1,000 rows/run)',
            'Saved multi-facet filter presets across models & ratios',
            '500/month read-only JSON API quota',
          ],
    },
    {
      id: 'studio' as const,
      name: 'Studio',
      tagline: isZh ? '设计团队、品牌代理商与 AIGC 工作流' : 'For creative teams, agencies & AIGC pipelines',
      priceMonthly: 24,
      priceAnnualMonthly: 18,
      annualTotal: 216,
      highlight: false,
      features: isZh
        ? [
            '包含 Pro 版全部能力（支持 5 个团队席位）',
            '单次批量导出高达 10,000 条结构化提示词',
            '每月 10,000 次高速只读 JSON API 调用',
            '品牌共享合集链接与团队灵感库协作',
            '优先数据溯源核验与专属技术支持',
          ]
        : [
            'Everything in Pro for up to 5 team seats',
            'Bulk export up to 10,000 structured prompts per run',
            '10,000/month high-throughput JSON API requests',
            'Shareable team collections & moodboard folders',
            'Priority provenance verification & direct support',
          ],
    },
  ];

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-8 space-y-12">
      {/* Editorial Hero Header */}
      <section className="space-y-4 max-w-3xl">
        <p className="text-xs font-mono tracking-wider text-zinc-500 dark:text-zinc-400 uppercase">
          {isZh ? '会员方案 · 透明定价 · 随时取消' : 'MEMBERSHIP · TRANSPARENT PRICING · CANCEL ANYTIME'}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {isZh
            ? '全库灵感永久免费，专业工作流按需升级'
            : 'Free archive forever. Upgrade when your workflow scales.'}
        </h1>
        <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {isZh
            ? `浏览、搜索与一键复制全站 ${totalPublished.toLocaleString()} 条 Nano Banana 提示词永久免费。升级 Pro 或 Studio 解锁跨设备云端收藏夹、批量 CSV/JSON 导出与 API 接入。`
            : `Every single one of our ${totalPublished.toLocaleString()} Nano Banana prompts stays free to browse and copy. Pro and Studio unlock cross-device cloud collections, batch CSV/JSON exports, and JSON API access.`}
        </p>

        {/* Billing Cycle Toggle (Strictly inside Pricing page, never in Top Bar) */}
        <div className="pt-2 inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            aria-pressed={interval === 'monthly'}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              interval === 'monthly'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
            }`}
          >
            {isZh ? '按月订阅' : 'Monthly'}
          </button>
          <button
            type="button"
            onClick={() => setInterval('annual')}
            aria-pressed={interval === 'annual'}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              interval === 'annual'
                ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
            }`}
          >
            <span>{isZh ? '按年订阅' : 'Annual'}</span>
            <span className="font-mono text-[10px] opacity-80">
              {isZh ? '省 25%' : 'SAVE 25%'}
            </span>
          </button>
        </div>
      </section>

      {statusNotice && (
        <div
          role="status"
          className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-900 dark:text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={onNavigateAccount}
            className="text-xs font-semibold underline underline-offset-4 shrink-0 cursor-pointer"
          >
            {isZh ? '前往会员中心 →' : 'Go to Member Account →'}
          </button>
        </div>
      )}

      {/* 3-Column Pricing Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {tiers.map((tier) => {
          const displayPrice =
            interval === 'annual' ? tier.priceAnnualMonthly : tier.priceMonthly;
          const isCurrent = memberUser && currentPlan === tier.id;

          return (
            <div
              key={tier.id}
              data-testid={`pricing-tier-${tier.id}`}
              className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border transition-colors ${
                tier.highlight
                  ? 'bg-zinc-950 text-zinc-50 border-zinc-800 shadow-xl'
                  : 'bg-[var(--surface-card)] text-zinc-950 dark:text-zinc-50 border-[var(--border-hairline)] shadow-[var(--shadow-card)]'
              }`}
            >
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold">{tier.name}</h2>
                    {tier.highlight && (
                      <span className="text-[11px] font-mono font-semibold text-[#F5C400]">
                        {isZh ? '最受欢迎 · 7 天免费试用' : 'MOST POPULAR · 7-DAY TRIAL'}
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      tier.highlight ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {tier.tagline}
                  </p>
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-bold tabular-nums">
                    ${displayPrice}
                  </span>
                  <span
                    className={`text-xs ${
                      tier.highlight ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {tier.id === 'free'
                      ? isZh
                        ? '/ 永久免费'
                        : '/ forever'
                      : isZh
                        ? '/ 月'
                        : '/ month'}
                  </span>
                </div>
                {tier.id !== 'free' && interval === 'annual' && (
                  <p
                    className={`text-[11px] font-mono -mt-3 ${
                      tier.highlight ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {isZh
                      ? `按年计费 $${tier.annualTotal}/年（立省 25%）`
                      : `Billed $${tier.annualTotal}/year (save 25%)`}
                  </p>
                )}

                <ul className="space-y-2.5 pt-2 border-t border-zinc-200/20 text-xs sm:text-sm">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          tier.highlight ? 'text-[#F5C400]' : 'text-emerald-600 dark:text-[#F5C400]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={
                          tier.highlight ? 'text-zinc-200' : 'text-zinc-700 dark:text-zinc-300'
                        }
                      >
                        {feat}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2">
                {tier.id === 'free' ? (
                  <button
                    type="button"
                    onClick={memberUser ? onNavigateAccount : onNavigateLogin}
                    className="w-full min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs sm:text-sm font-semibold hover:border-zinc-950 dark:hover:border-[#F5C400] transition-colors cursor-pointer"
                  >
                    {isCurrent
                      ? isZh
                        ? '当前所在方案 · 进入账户'
                        : 'Current Plan · Open Account'
                      : isZh
                        ? '免费注册云端账号'
                        : 'Create Free Account'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={loadingPlan === tier.id}
                    onClick={() => handleSelectPaidPlan(tier.id)}
                    className={`btn-tactile w-full min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                      tier.highlight
                        ? 'bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950'
                        : 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90'
                    }`}
                  >
                    <span>
                      {loadingPlan === tier.id
                        ? isZh
                          ? '正在准备结账...'
                          : 'Starting trial...'
                        : isCurrent
                          ? isZh
                            ? '当前已是此方案'
                            : 'Active Plan'
                          : memberUser
                            ? isZh
                              ? `开启 ${tier.name} 7 天试用`
                              : `Start 7-Day ${tier.name} Trial`
                            : isZh
                              ? `登录后开启 ${tier.name} 试用`
                              : `Sign in for ${tier.name} Trial`}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Value Highlights Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4">
        {[
          {
            icon: Database,
            title: isZh ? 'CSV / JSON 工程级导出' : 'Production CSV & JSON Export',
            desc: isZh
              ? '自动带 UTF-8 BOM 防乱码并内置表格公式注入防护，可直接导入 Notion、Excel 或批量生成脚本。'
              : 'UTF-8 BOM encoded with formula-injection neutralization so spreadsheets open cleanly in Excel, Notion, or Python.',
          },
          {
            icon: Layers,
            title: isZh ? '无密码邮箱登录 + 云端同步' : 'Passwordless Login & Cloud Sync',
            desc: isZh
              ? '无需记住密码，Magic Link 一键登录；本地收藏夹自动合并至云端，桌面与移动端实时同步。'
              : 'Sign in securely with one-click email Magic Links. Existing local bookmarks merge seamlessly to the cloud.',
          },
          {
            icon: ShieldCheck,
            title: isZh ? '透明计费与随时取消' : 'Transparent Billing, Cancel Anytime',
            desc: isZh
              ? '通过 Stripe 安全托管订阅与发票；取消后当期权益完整保留，数据支持一键导出与彻底删除。'
              : 'Managed securely via Stripe with instant self-serve cancellation, data export, and full GDPR deletion controls.',
          },
        ].map((item) => (
          <div
            key={item.title}
            className="p-5 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] space-y-2"
          >
            <item.icon className="w-5 h-5 text-zinc-900 dark:text-[#F5C400]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
              {item.title}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* Pricing FAQ */}
      <section className="p-6 sm:p-8 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#EAB308]" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
            {isZh ? '关于 Pro 会员的常见问题' : 'Pricing & Membership FAQ'}
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {[
            {
              q: isZh ? '不升级付费版，可以继续免费复制提示词吗？' : 'Will browsing and copying prompts stay free?',
              a: isZh
                ? `完全可以。全站 ${totalPublished.toLocaleString()} 条开源提示词的浏览、搜索、拆解与单条复制永久免费。付费仅针对云端多端同步、批量导出与 API 额度。`
                : `Yes. Browsing, bilingual search, prompt anatomy, and single-prompt copy across all ${totalPublished.toLocaleString()} prompts stay free forever.`,
            },
            {
              q: isZh ? '如果我取消订阅，我收藏的提示词会丢失吗？' : 'What happens to my bookmarks if I cancel?',
              a: isZh
                ? '您的收藏记录不会丢失，您依然可以随时在会员中心查看或导出已保存列表，仅批量导出与新增超额云端合集暂停。'
                : 'Your saved prompts remain intact and readable in your account; only Pro batch export and API quotas pause.',
            },
          ].map((faq) => (
            <div key={faq.q} className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
              <p className="font-semibold text-zinc-950 dark:text-zinc-100">{faq.q}</p>
              <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
