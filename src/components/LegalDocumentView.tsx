import type { Language } from '../types/case';

export type LegalDocId = 'terms' | 'privacy' | 'aup';

interface LegalDocumentViewProps {
  lang: Language;
  doc: LegalDocId;
}

const SUPPORT_EMAIL = 'support@bananagallery.art';

export function LegalDocumentView({ lang, doc }: LegalDocumentViewProps) {
  const isZh = lang === 'zh';

  if (doc === 'terms') {
    return (
      <article className="max-w-3xl mx-auto py-4 sm:py-8 space-y-8">
        <header className="space-y-3">
          <p className="text-xs font-mono tracking-wider text-zinc-500 dark:text-zinc-400 uppercase">
            {isZh ? '法律条款' : 'Legal'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            {isZh ? '服务条款' : 'Terms of Service'}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {isZh
              ? '本条款适用于 BananaGallery（bananagallery.art）提供的提示词检索、会员订阅与数字商品。继续使用本站即表示您同意这些条款。'
              : 'These terms govern BananaGallery (bananagallery.art), including prompt discovery, paid memberships, and digital goods. By using the site you agree to these terms.'}
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">{isZh ? '服务说明' : 'Service description'}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? 'BananaGallery 是独立的 AI 提示词策展与展示平台，提供中英双语检索、提示词结构拆解、收藏与导出工具。核心浏览与单条复制保持免费。Pro、Studio 与 Curated Prompt Pack 为可选付费能力。'
              : 'BananaGallery is an independent AI prompt curation and showcase platform. It provides bilingual search, prompt anatomy, bookmarks, and export tools. Browsing and single-prompt copy stay free. Pro, Studio, and the Curated Prompt Pack are optional paid features.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">
            {isZh ? '数字商品与订阅' : 'Digital goods and subscriptions'}
          </h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? '付费方案包括按月或按年的 Pro / Studio 订阅，以及一次性 Curated Prompt Pack。结账由 Creem 作为 Merchant of Record 处理。订阅将按所选周期自动续费，直至您取消。取消后，已付费周期内的权益通常保留至当期结束。'
              : 'Paid offerings include monthly or yearly Pro and Studio subscriptions, plus a one-time Curated Prompt Pack. Checkout is processed by Creem as Merchant of Record. Subscriptions renew automatically for the selected interval until canceled. After cancellation, paid access generally continues through the end of the current billing period.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">{isZh ? '退款政策' : 'Refund policy'}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? '数字商品与订阅在交付后原则上不予退款，但若出现重复扣款、未交付权益或适用法律要求的情形，请在购买后 14 天内联系我们。经核实后，我们将通过 Creem 处理退款，并相应撤销相关权益。'
              : 'Digital goods and subscriptions are generally non-refundable after delivery, except for duplicate charges, undelivered entitlements, or where required by applicable law. Contact us within 14 days of purchase. Verified refunds are processed through Creem, and the related entitlement is revoked.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">
            {isZh ? '禁止内容' : 'Prohibited content'}
          </h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? '禁止使用本站生成、上传、展示或分发 NSFW、色情、性明示或性暗示内容，以及任何违法或剥削未成年人的内容。完整限制见《可接受使用政策》。'
              : 'You may not use this site to generate, upload, display, or distribute NSFW, pornographic, sexually explicit, or sexually suggestive content, or any illegal content or content that exploits minors. The Acceptable Use Policy has the full restrictions.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">{isZh ? '知识产权' : 'Intellectual property'}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? '本站的品牌、界面与原创编排归 BananaGallery 所有。收录的提示词与示例图保留原始作者与来源署名。您可在遵守来源许可与《可接受使用政策》的前提下学习与复用提示词，不得将本站内容用于侵权、冒充官方或再分发完整目录。'
              : 'BananaGallery owns its brand, interface, and original compilation. Indexed prompts and example images retain original creator and source attribution. You may study and reuse prompts subject to source licenses and the Acceptable Use Policy. You may not use site content for infringement, impersonation, or redistribution of the full catalog.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">{isZh ? '联系我们' : 'Contact'}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh ? '条款、账单或账户问题请发送邮件至 ' : 'For terms, billing, or account questions, email '}
            <a className="underline underline-offset-4" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>
      </article>
    );
  }

  if (doc === 'privacy') {
    return (
      <article className="max-w-3xl mx-auto py-4 sm:py-8 space-y-8">
        <header className="space-y-3">
          <p className="text-xs font-mono tracking-wider text-zinc-500 dark:text-zinc-400 uppercase">
            {isZh ? '隐私' : 'Privacy'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            {isZh ? '隐私政策' : 'Privacy Policy'}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {isZh
              ? '本政策说明 BananaGallery（bananagallery.art）如何收集、使用与删除个人数据。'
              : 'This policy explains how BananaGallery (bananagallery.art) collects, uses, and deletes personal data.'}
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">
            {isZh ? '账户与 Magic Link 登录' : 'Accounts and Magic Link authentication'}
          </h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? '会员登录使用邮箱 Magic Link，无需设置密码。我们保存您的邮箱、会员方案、订阅状态与云端收藏，以便提供登录、同步与账单履约。'
              : 'Member sign-in uses email Magic Links and does not require a password. We store your email, membership plan, subscription status, and cloud bookmarks to provide login, sync, and billing fulfillment.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">{isZh ? 'D1 存储' : 'D1 storage'}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? '会员、收藏、订阅邮件、账单事件与版权工单存储在 Cloudflare D1。我们仅将数据用于运营本站、防止滥用与履行法律义务。'
              : 'Member records, bookmarks, newsletter subscriptions, billing events, and takedown tickets are stored in Cloudflare D1. We use this data only to operate the site, prevent abuse, and meet legal obligations.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">
            {isZh ? '支付处理' : 'Payment processing'}
          </h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? 'Creem 作为 Merchant of Record 处理付款、发票、税务与退款。BananaGallery 不会存储完整银行卡号。我们会接收 Creem 回传的订单、订阅与客户邮箱，以便开通或撤销权益。'
              : 'Creem acts as Merchant of Record for payments, invoices, tax, and refunds. BananaGallery does not store full card numbers. We receive order, subscription, and customer email details from Creem so we can grant or revoke entitlements.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">
            {isZh ? 'Cookie 与分析' : 'Cookies and analytics'}
          </h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh
              ? '我们使用必要的会话 Cookie 维持登录状态，并可能使用隐私友好的访问统计来了解站点性能。您可通过浏览器设置限制非必要 Cookie。'
              : 'We use an essential session cookie to keep you signed in, and may use privacy-conscious analytics to understand site performance. You can limit non-essential cookies in your browser settings.'}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">{isZh ? '数据删除' : 'Data deletion'}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {isZh ? '如需访问、更正或删除您的账户数据，请发送邮件至 ' : 'To access, correct, or delete your account data, email '}
            <a className="underline underline-offset-4" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            {isZh
              ? '。我们将在核实身份后处理请求，法律要求保留的账单记录除外。'
              : '. We will process verified requests, except billing records we must retain by law.'}
          </p>
        </section>
      </article>
    );
  }

  return (
    <article className="max-w-3xl mx-auto py-4 sm:py-8 space-y-8">
      <header className="space-y-3">
        <p className="text-xs font-mono tracking-wider text-zinc-500 dark:text-zinc-400 uppercase">
          {isZh ? '合规' : 'Compliance'}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {isZh ? '可接受使用政策' : 'Acceptable Use Policy'}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {isZh
            ? 'BananaGallery 对违规内容采取零容忍政策。使用本站即表示您同意下列限制。'
            : 'BananaGallery has a zero-tolerance policy for prohibited content. By using the site you agree to the restrictions below.'}
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">{isZh ? '禁止内容' : 'Prohibited content'}</h2>
        <ul className="list-disc pl-5 space-y-2 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <li>
            {isZh
              ? '任何 NSFW、色情、性明示内容。'
              : 'Any NSFW, pornographic, or sexually explicit content.'}
          </li>
          <li>
            {isZh
              ? '暗示性、擦边或边缘成人内容，包括以性暗示方式呈现的人物或场景。'
              : 'Suggestive, borderline, or adult-adjacent content, including sexualized depictions of people or scenes.'}
          </li>
          <li>
            {isZh
              ? '违法内容，包括但不限于剥削未成年人、暴力犯罪协助或欺诈。'
              : 'Illegal content, including child exploitation, assistance with violent crime, or fraud.'}
          </li>
          <li>
            {isZh
              ? '侵犯版权或商标的内容，以及未经授权使用第三方品牌、角色或作品。'
              : 'Copyright or trademark infringement, including unauthorized use of third-party brands, characters, or works.'}
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">{isZh ? '执行与下架' : 'Enforcement and takedown'}</h2>
        <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          {isZh
            ? '我们可在不事先通知的情况下移除违规内容、暂停账户或拒绝服务。版权、商标或滥用举报请发送至 '
            : 'We may remove violating content, suspend accounts, or refuse service without prior notice. For copyright, trademark, or abuse reports, email '}
          <a className="underline underline-offset-4" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          {isZh ? '，或使用关于页面的 24 小时下架通道。' : ', or use the 24-hour takedown channel on the About page.'}
        </p>
      </section>
    </article>
  );
}
