import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function BrandLogo({ to = '/' }) {
  const { t } = useI18n();
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 font-bold text-[#10263A] tracking-tight shrink-0">
      <span className="w-8 h-8 rounded-lg bg-[#087F83] text-white flex items-center justify-center">
        <ShieldCheck className="w-4 h-4" />
      </span>
      <span className="text-lg sm:text-xl">{t.brand}</span>
    </Link>
  );
}

export function SiteHeader() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/references', label: lang === 'ne' ? 'DOFE खोज' : 'DOFE Search' },
    { to: '/how-it-works', label: lang === 'ne' ? 'कसरी काम गर्छ' : 'How It Works' },
    { to: '/help', label: t.nav.help },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#E1E8ED]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <BrandLogo />

        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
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

        <div className="hidden md:flex items-center gap-3">
          <LanguageSwitcher />
          {user ? (
            <div className="flex items-center gap-2.5">
              <Link
                to="/settings"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#10263A] hover:bg-[#F7F9FB]"
              >
                <User className="w-3.5 h-3.5" />
                <span className="max-w-[120px] truncate">{user.full_name}</span>
              </Link>
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                className="px-4 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {user.role === 'admin' ? t.nav.admin : t.nav.dashboard}
              </Link>
            </div>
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
                className="px-4 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {t.nav.getStarted}
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden p-2 rounded-lg text-[#10263A] hover:bg-[#F7F9FB]"
          aria-label="Toggle menu"
          onClick={() => setOpen(!open)}
        >
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-[#E1E8ED] bg-white px-4 py-4 space-y-2">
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
