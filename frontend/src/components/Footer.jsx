import React, { memo } from 'react';
import {
  Sparkles,
  Globe,
  Github,
  Mail,
  ArrowUpRight,
  Heart,
} from 'lucide-react';

const CONTACT_LINKS = [
  {
    label: 'Portfolio',
    value: 'ypheareak.site',
    href: 'https://www.ypheareak.site',
    icon: Globe,
    iconBoxClass: 'bg-claude-blue/15 text-claude-blue',
  },
  {
    label: 'GitHub',
    value: 'github.com/PheaRak77',
    href: 'https://github.com/PheaRak77',
    icon: Github,
    iconBoxClass: 'bg-claude-ink/10 text-claude-ink dark:bg-white/10 dark:text-claude-cream',
  },
  {
    label: 'Email',
    value: 'yornpheareak168@gmail.com',
    href: 'mailto:yornpheareak168@gmail.com',
    icon: Mail,
    iconBoxClass: 'bg-claude-terracotta/15 text-claude-terracotta',
  },
];

const Footer = memo(function Footer({ t, uiLang = 'en' }) {
  const highlights =
    uiLang === 'km'
      ? [
          'ផែនទីសិក្សាជាជំហានៗ',
          'ការពន្យល់ងាយយល់',
          'ឯកសារ Markdown ស្អាត',
          'ភាសាអង់គ្លេស និងខ្មែរ',
        ]
      : [
          'Interactive Roadmap',
          'Simple Explanations',
          'Markdown Study Guides',
          'English & Khmer',
        ];

  return (
    <footer className="mt-14 border-t border-claude-border/80 bg-white/75 transition-colors duration-300 dark:border-claude-darkBorder/80 dark:bg-claude-surface/70">
      <div className="mx-auto max-w-5xl px-4 py-9 sm:px-6 lg:px-10">
        {/* Clean Modern 3-Column Layout */}
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Left: Crisp Brand & Short Tagline */}
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-claude-terracotta text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="text-base font-bold tracking-tight text-claude-ink dark:text-claude-cream">
                VidDoc<span className="text-claude-terracotta">Roadmap</span>
              </span>
              <span className="rounded-full bg-claude-terracotta/10 px-2.5 py-0.5 text-[10px] font-semibold text-claude-terracotta">
                EN • ខ្មែរ
              </span>
            </div>

            <p className="max-w-xs text-xs leading-relaxed text-claude-subtext dark:text-claude-darkMuted sm:text-[13px]">
              {uiLang === 'km'
                ? 'បំប្លែងវីដេអូសិក្សាទៅជាផែនទីសិក្សា និងឯកសារបច្ចេកទេសយ៉ាងរហ័ស និងងាយយល់ ។'
                : 'Turn learning videos into clear study roadmaps and technical guides in seconds.'}
            </p>

            <div className="inline-flex items-center gap-2 rounded-full border border-claude-border bg-claude-cream/90 px-3 py-1 text-[11px] font-medium text-claude-subtext dark:border-claude-darkBorder dark:bg-claude-obsidian/60 dark:text-claude-darkMuted">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-claude-olive opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-claude-olive" />
              </span>
              <span>{uiLang === 'km' ? 'ដំណើរការលឿន • គាំទ្រគ្រប់ឧបករណ៍' : 'Fast AI • All Devices'}</span>
            </div>
          </div>

          {/* Middle: Concise Single-Line Highlights */}
          <div className="space-y-3 md:col-span-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-claude-muted dark:text-claude-darkMuted">
              {uiLang === 'km' ? 'មុខងារសំខាន់ៗ' : 'Highlights'}
            </h3>
            <ul className="space-y-2 text-xs font-medium text-claude-subtext dark:text-claude-darkMuted">
              {highlights.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-claude-terracotta/80" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right: Sleek Creator & Contact Cards */}
          <div className="space-y-2.5 md:col-span-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-claude-muted dark:text-claude-darkMuted">
                {t?.footerAuthorTitle || 'Creator'}
              </h3>
              <span className="text-[11px] font-semibold text-claude-ink dark:text-claude-cream">
                Yorn Pheareak
              </span>
            </div>

            <div className="space-y-2">
              {CONTACT_LINKS.map((item) => {
                const Icon = item.icon;
                const isExternal = item.href.startsWith('http');
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    className="gpu-card group flex items-center justify-between gap-2.5 rounded-xl border border-claude-border bg-claude-cream/70 px-3 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-claude-terracotta/45 hover:bg-white hover:shadow-sm dark:border-claude-darkBorder dark:bg-claude-obsidian/55 dark:hover:bg-claude-elevated"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105 ${item.iconBoxClass}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <span className="truncate text-xs font-medium text-claude-ink dark:text-claude-cream">
                        {item.value}
                      </span>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-claude-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-claude-terracotta dark:text-claude-darkMuted" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        {/* Minimal Bottom Bar */}
        <div className="mt-8 flex flex-col items-center justify-between gap-2.5 border-t border-claude-border/80 pt-5 text-xs text-claude-muted dark:border-claude-darkBorder/80 dark:text-claude-darkMuted sm:flex-row">
          <p className="flex items-center gap-1.5">
            <span>© 2026 VidDoc Roadmap</span>
            <span>•</span>
            <Heart className="h-3 w-3 fill-claude-terracotta text-claude-terracotta" />
            <span className="font-medium text-claude-ink dark:text-claude-cream">
              Yorn Pheareak
            </span>
          </p>

          <div className="flex items-center gap-3 font-medium">
            <a
              href="https://github.com/PheaRak77"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-claude-terracotta"
            >
              GitHub
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="https://www.ypheareak.site"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-claude-terracotta"
            >
              Portfolio
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="mailto:yornpheareak168@gmail.com"
              className="transition-colors hover:text-claude-terracotta"
            >
              Contact
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
});

export default Footer;
