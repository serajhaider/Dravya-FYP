import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function BrandLogo({ to = '/' }) {
  const { t } = useI18n();
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 font-bold text-[#10263A] tracking-tight shrink-0">
      <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#087F83] to-[#0B4F6C] text-white flex items-center justify-center shadow-sm ring-1 ring-[#087F83]/20">
        <ShieldCheck className="w-5 h-5" />
      </span>
      <span className="text-xl">{t.brand}</span>
    </Link>
  );
}

export function SiteHeader() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/how-it-works', label: t.nav.howItWorks },
    { to: '/features', label: t.nav.features },
    { to: '/references', label: t.nav.references },
    { to: '/about', label: t.nav.about },
    { to: '/contact', label: t.nav.contact },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E1E8ED]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <BrandLogo />
        <nav className="hidden xl:flex items-center gap-5" aria-label="Primary navigation">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive ? 'text-[#087F83]' : 'text-[#182532] hover:text-[#087F83]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5">
          <LanguageSwitcher />
          {user ? (
            <Link
              to={user.role === 'admin' ? '/admin' : '/dashboard'}
              className="px-4 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {user.role === 'admin' ? t.nav.admin : t.nav.dashboard}
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3 py-2 rounded-lg text-sm font-semibold text-[#10263A] hover:bg-[#F7F9FB] whitespace-nowrap"
              >
                {t.nav.login}
              </Link>
              <Link
                to="/register"
                className="px-3.5 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
              >
                {t.nav.signup || t.nav.getStarted}
              </Link>
              <Link
                to="/login?google=1"
                className="px-3 py-2 rounded-lg border border-[#E1E8ED] bg-white hover:bg-[#F7F9FB] text-xs font-semibold text-[#10263A] whitespace-nowrap"
              >
                {t.nav.googleLogin || 'Google Login'}
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="lg:hidden p-2 rounded-lg text-[#10263A] hover:bg-[#F7F9FB]"
          aria-label="Toggle menu"
          onClick={() => setOpen(!open)}
        >
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {open && (
        <div className="lg:hidden border-t border-[#E1E8ED] bg-white px-4 py-4 space-y-3">
          {navLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className="block py-2 text-base font-medium text-[#182532]"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 border-t border-[#E1E8ED] flex flex-wrap items-center justify-between gap-3">
            <LanguageSwitcher />
            <div className="flex flex-wrap gap-2">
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
                    className="px-3.5 py-2 rounded-lg bg-[#087F83] text-white text-sm font-semibold"
                  >
                    {t.nav.signup || t.nav.getStarted}
                  </Link>
                  <Link
                    to="/login?google=1"
                    onClick={() => setOpen(false)}
                    className="px-3 py-2 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#10263A]"
                  >
                    {t.nav.googleLogin || 'Google Login'}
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
