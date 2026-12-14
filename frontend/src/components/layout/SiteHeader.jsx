import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function BrandLogo({ to = '/', inverted = false }) {
  const { t } = useI18n();
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-2.5 font-bold tracking-tight shrink-0 transition-colors ${
        inverted ? 'text-white' : 'text-[#10263A]'
      }`}
    >
      <span className="w-8 h-8 rounded-lg bg-[#087F83] text-white flex items-center justify-center shadow-sm ring-1 ring-white/15">
        <ShieldCheck className="w-4 h-4" />
      </span>
      <span className="text-lg sm:text-xl">{t.brand}</span>
    </Link>
  );
}

export function SiteHeader() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isHome = pathname === '/';
  const transparentMode = isHome && !scrolled && !open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/references', label: lang === 'ne' ? 'DOFE खोज' : 'DOFE Search' },
    { to: '/how-it-works', label: lang === 'ne' ? 'कसरी काम गर्छ' : 'How It Works' },
    { to: '/help', label: t.nav.help },
  ];

  return (
    <header
      className={`${
        isHome ? 'fixed top-0 inset-x-0' : 'sticky top-0'
      } z-30 transition-all duration-300 ${
        transparentMode
          ? 'bg-transparent border-b border-white/10'
          : 'bg-white/95 backdrop-blur-md border-b border-[#E1E8ED] shadow-sm'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <BrandLogo inverted={transparentMode} />

        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative py-1 text-sm font-medium transition-colors whitespace-nowrap group ${
                  transparentMode
                    ? isActive
                      ? 'text-[#5CE1E6]'
                      : 'text-white/90 hover:text-white'
                    : isActive
                    ? 'text-[#087F83]'
                    : 'text-[#182532] hover:text-[#087F83]'
                }`
              }
            >
              {item.label}
              <span
                className={`absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-200 ${
                  transparentMode ? 'bg-[#5CE1E6]' : 'bg-[#087F83]'
                }`}
              />
            </NavLink>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <LanguageSwitcher />
          {user ? (
            <div className="flex items-center gap-2.5">
              <Link
                to="/settings"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  transparentMode
                    ? 'text-white/85 hover:text-white hover:bg-white/10'
                    : 'text-[#64748B] hover:text-[#10263A] hover:bg-[#F7F9FB]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span className="max-w-[120px] truncate">{user.full_name}</span>
              </Link>
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                className="btn-interactive px-4 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold shadow-sm whitespace-nowrap"
              >
                {user.role === 'admin' ? t.nav.admin : t.nav.dashboard}
              </Link>
            </div>
          ) : (
            <>
              <Link
                to="/login"
                className={`px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                  transparentMode
                    ? 'text-white hover:bg-white/10'
                    : 'text-[#10263A] hover:bg-[#F7F9FB]'
                }`}
              >
                {t.nav.login}
              </Link>
              <Link
                to="/register"
                className="btn-interactive px-4 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold shadow-sm whitespace-nowrap"
              >
                {t.nav.getStarted}
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className={`md:hidden p-2 rounded-lg transition-colors ${
            transparentMode
              ? 'text-white hover:bg-white/10'
              : 'text-[#10263A] hover:bg-[#F7F9FB]'
          }`}
          aria-label="Toggle menu"
          onClick={() => setOpen(!open)}
        >
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-[#E1E8ED] bg-white px-4 py-4 space-y-2 shadow-lg">
          {navLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className="block py-2 text-sm font-medium text-[#182532]"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 border-t border-[#E1E8ED] flex flex-wrap items-center justify-between gap-3">
            <LanguageSwitcher />
            <div className="flex gap-2">
              {user ? (
                <Link
                  to={user.role === 'admin' ? '/admin' : '/dashboard'}
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#087F83] text-white text-sm font-semibold"
                >
                  {user.role === 'admin' ? t.nav.admin : t.nav.dashboard}
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="px-3 py-2 text-sm font-semibold text-[#10263A]"
                  >
                    {t.nav.login}
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setOpen(false)}
                    className="px-4 py-2 rounded-lg bg-[#087F83] text-white text-sm font-semibold"
                  >
                    {t.nav.getStarted}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
