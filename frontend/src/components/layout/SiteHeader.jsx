import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function BrandLogo({ to = '/' }) {
  const { t } = useI18n();
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 max-[340px]:gap-1 font-bold text-[#0B252E] tracking-tight min-[340px]:shrink-0">
      <span className="w-8 h-8 shrink-0 rounded-lg bg-[#0D7A7A] text-white flex items-center justify-center">
        <ShieldCheck className="w-4 h-4" />
      </span>
      <span className="text-lg max-[340px]:text-sm sm:text-xl">{t.brand}</span>
    </Link>
  );
}

export function SiteHeader() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const toggleBtnRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && open) {
        setOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const navLinks = [
    { to: '/', label: t.nav.home, end: true },
    { to: '/references', label: lang === 'ne' ? 'DOFE खोज' : 'DOFE Search' },
    { to: '/#how-it-works', label: lang === 'ne' ? 'कसरी काम गर्छ' : 'How It Works', anchor: true },
    { to: '/help', label: t.nav.help },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#E1E8ED]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-[#0B252E] focus:text-white focus:text-xs"
      >
        {lang === 'ne' ? 'मुख्य सामग्रीमा जानुहोस्' : 'Skip to main content'}
      </a>

      <div className="max-w-[1200px] mx-auto px-4 max-[340px]:px-2 sm:px-6 h-16 flex items-center justify-between gap-3 max-[340px]:gap-1">
        <BrandLogo />

        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {navLinks.map((item) =>
            item.anchor ? (
              <a
                key={item.to}
                href={item.to}
                className="text-sm font-medium text-[#182532] hover:text-[#0D7A7A] whitespace-nowrap"
              >
                {item.label}
              </a>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `text-sm font-medium whitespace-nowrap ${
                    isActive ? 'text-[#0D7A7A]' : 'text-[#182532] hover:text-[#0D7A7A]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        <div className="flex items-center gap-2 max-[340px]:gap-1 sm:gap-3">
          <LanguageSwitcher />

          <div className="hidden md:flex items-center gap-2.5">
            {user ? (
              <>
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#0B252E]"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="max-w-[110px] truncate">{user.full_name}</span>
                </Link>
                <Link
                  to={user.role === 'admin' ? '/admin' : '/dashboard'}
                  className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-lg bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold whitespace-nowrap"
                >
                  {user.role === 'admin' ? t.nav.admin : t.nav.dashboard}
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="min-h-[40px] inline-flex items-center px-3 py-2 rounded-lg text-sm font-semibold text-[#0B252E] hover:bg-[#F7F9FB] whitespace-nowrap"
                >
                  {t.nav.login}
                </Link>
                <Link
                  to="/register"
                  className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-lg bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold whitespace-nowrap"
                >
                  {lang === 'ne' ? 'दर्ता' : 'Register'}
                </Link>
              </>
            )}
          </div>

          <button
            ref={toggleBtnRef}
            type="button"
            className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#0B252E] hover:bg-[#F7F9FB]"
            aria-label="Toggle navigation menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-[#E1E8ED] bg-white px-4 py-4 space-y-2 shadow-lg">
          {navLinks.map((item) =>
            item.anchor ? (
              <a
                key={item.to}
                href={item.to}
                onClick={() => setOpen(false)}
                className="block py-2.5 text-sm font-medium text-[#182532]"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="block py-2.5 text-sm font-medium text-[#182532]"
              >
                {item.label}
              </Link>
            )
          )}
          <div className="pt-3 border-t border-[#E1E8ED] flex gap-2">
            {user ? (
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                onClick={() => setOpen(false)}
                className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-lg bg-[#0D7A7A] text-white text-sm font-semibold"
              >
                {user.role === 'admin' ? t.nav.admin : t.nav.dashboard}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-lg border border-[#E1E8ED] text-sm font-semibold text-[#0B252E]"
                >
                  {t.nav.login}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-lg bg-[#0D7A7A] text-white text-sm font-semibold"
                >
                  {lang === 'ne' ? 'दर्ता' : 'Register'}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
