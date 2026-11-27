import React, { memo } from 'react';
import { Sun, Moon } from 'lucide-react';

/**
 * Animated Sun ↔ Moon theme switcher button with smooth icon rotation/scale
 * and click-origin coordinates forwarded for the circular View Transition reveal.
 */
const ThemeToggleButton = memo(function ThemeToggleButton({
  theme,
  onToggle,
  className = '',
}) {
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={(e) => onToggle(e)}
      title={isDark ? 'Switch to warm light mode' : 'Switch to dark mode'}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`group relative inline-flex items-center justify-center overflow-hidden border border-claude-border bg-white text-claude-subtext shadow-sm transition-all duration-300 hover:border-claude-terracotta/50 hover:bg-claude-sand hover:text-claude-ink active:scale-90 dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-darkMuted dark:hover:border-claude-terracotta/50 dark:hover:bg-claude-elevated dark:hover:text-claude-cream ${className}`}
    >
      {/* Subtle warm radial glow on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-claude-terracotta/0 transition-colors duration-300 group-hover:bg-claude-terracotta/10"
      />

      {/* Morphing Sun Icon (visible in dark mode to switch to light) */}
      <Sun
        className={`h-4 w-4 text-amber-400 transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          isDark
            ? 'rotate-0 scale-100 opacity-100'
            : 'pointer-events-none absolute rotate-90 scale-0 opacity-0'
        }`}
      />

      {/* Morphing Moon Icon (visible in light mode to switch to dark) */}
      <Moon
        className={`h-4 w-4 text-claude-terracotta transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          !isDark
            ? 'rotate-0 scale-100 opacity-100'
            : 'pointer-events-none absolute -rotate-90 scale-0 opacity-0'
        }`}
      />
    </button>
  );
});

export default ThemeToggleButton;
