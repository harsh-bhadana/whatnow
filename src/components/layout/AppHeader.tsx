"use client";

import { Link, useTransitionRouter as useRouter } from 'next-view-transitions';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useRef, useCallback } from "react";
import { Search, X, Bookmark, History } from "lucide-react";
import { SearchBar } from "../search/SearchBar";
import { ThemeCustomizer } from "../theme/ThemeCustomizer";
import { motion, AnimatePresence } from "framer-motion";

import type { Session } from "next-auth";

export function AppHeader({ session, children }: { session: Session | null; children: React.ReactNode }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [mobileSearchQuery, setMobileSearchQuery] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);

  useEffect(() => {
    
    // Close menu when clicking outside
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isMobileSearchOpen && searchInputRef.current) {
      // Focus after animation completes
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [isMobileSearchOpen]);

  const handleMobileSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (mobileSearchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(mobileSearchQuery.trim())}`);
      setMobileSearchQuery("");
      setIsMobileSearchOpen(false);
    }
  };

  // Lock body scroll & blur page content when mobile menu is open
  useEffect(() => {
    const isMobile = window.matchMedia("(max-width: 639px)").matches;
    let bgResetTimer: ReturnType<typeof setTimeout>;
    if (isMenuOpen && isMobile) {
      document.body.style.overflow = "hidden";
      const scrollContainer = document.getElementById("main-scroll-container");
      if (scrollContainer) scrollContainer.style.overflow = "hidden";
      document.documentElement.style.backgroundColor = "black";
      document.body.style.backgroundColor = "black";
    } else {
      document.body.style.overflow = "";
      const scrollContainer = document.getElementById("main-scroll-container");
      if (scrollContainer) scrollContainer.style.overflow = "";
      // Delay background reset so it stays black while blur/scale animates out
      bgResetTimer = setTimeout(() => {
        document.documentElement.style.backgroundColor = "";
        document.body.style.backgroundColor = "";
      }, 400);
    }

    const header = headerRef.current;

    // Blur all sibling elements after the header (i.e. the page content)
    if (header) {
      let sibling = header.nextElementSibling as HTMLElement | null;
      while (sibling) {
        sibling.style.transition = "filter 0.35s ease, transform 0.35s ease";
        if (isMenuOpen && isMobile) {
          sibling.style.filter = "blur(8px)";
          sibling.style.transform = "scale(0.98)";
        } else {
          sibling.style.filter = "";
          sibling.style.transform = "";
        }
        sibling = sibling.nextElementSibling as HTMLElement | null;
      }
    }

    return () => {
      clearTimeout(bgResetTimer);
      document.body.style.overflow = "";
      const scrollContainer = document.getElementById("main-scroll-container");
      if (scrollContainer) scrollContainer.style.overflow = "";
      document.documentElement.style.backgroundColor = "";
      document.body.style.backgroundColor = "";
      if (header) {
        let sibling = header.nextElementSibling as HTMLElement | null;
        while (sibling) {
          sibling.style.filter = "";
          sibling.style.transform = "";
          sibling.style.transition = "";
          sibling = sibling.nextElementSibling as HTMLElement | null;
        }
      }
    };
  }, [isMenuOpen]);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 w-full bg-[var(--color-m3-surface)]/80 backdrop-blur-md border-b border-[var(--color-m3-outline)]/20 shadow-sm shrink-0"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link href="/" className="font-heading font-bold text-xl text-[var(--color-m3-primary)] shrink-0 flex items-center gap-2">
          <img src="/icon.svg" alt="WhatNow?" className="w-8 h-8" />
          WhatNow?
        </Link>
        <SearchBar />
        <nav className="flex gap-2 sm:gap-4 items-center shrink-0">
          <button 
            onClick={() => setIsMobileSearchOpen(!isMobileSearchOpen)} 
            aria-label={isMobileSearchOpen ? "Close search" : "Open search"}
            aria-expanded={isMobileSearchOpen}
            className="sm:hidden p-2 text-[var(--color-m3-on-surface-variant)] hover:text-[var(--color-m3-primary)] transition-colors rounded-full hover:bg-[var(--color-m3-surface-variant)]"
          >
            {isMobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
          </button>
          <Link 
            href="/watchlist" 
            className={`hidden sm:flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-full transition-colors ${
              pathname === '/watchlist'
                ? 'bg-[var(--color-m3-secondary-container)] text-[var(--color-m3-on-secondary-container)]'
                : 'text-[var(--color-m3-on-surface-variant)] hover:text-[var(--color-m3-primary)] hover:bg-[var(--color-m3-surface-variant)]'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${pathname === '/watchlist' ? 'fill-current' : ''}`} />
            Watchlist
          </Link>
          <Link 
            href="/history" 
            className={`hidden sm:flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-full transition-colors ${
              pathname === '/history'
                ? 'bg-[var(--color-m3-secondary-container)] text-[var(--color-m3-on-secondary-container)]'
                : 'text-[var(--color-m3-on-surface-variant)] hover:text-[var(--color-m3-primary)] hover:bg-[var(--color-m3-surface-variant)]'
            }`}
          >
            <History className="w-4 h-4" />
            Watch History
          </Link>
          {/* User Profile Dropdown */}
          {session?.user && (
            <div className="relative" ref={menuRef}>
              <button 
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                aria-label="Open account menu"
                aria-expanded={isMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 border-l border-[var(--color-m3-outline)]/20 pl-2 sm:pl-4 ml-1 sm:ml-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-m3-primary)] rounded-full transition-transform hover:scale-105"
              >
                {session.user.image ? (
                   
                  <motion.img layoutId="profile-avatar" src={session.user.image} alt={session.user.name || "User"} className="w-8 h-8 rounded-full border border-[var(--color-m3-outline)]/20 object-cover" />
                ) : (
                  <motion.div layoutId="profile-avatar" className="w-8 h-8 rounded-full bg-[var(--color-m3-primary)] flex items-center justify-center text-[var(--color-m3-on-primary)] text-xs font-bold uppercase">
                    {session.user.name?.charAt(0) || "U"}
                  </motion.div>
                )}
                {/* Desktop Name */}
                <span className="text-sm font-medium text-[var(--color-m3-on-surface)] hidden md:block max-w-[120px] truncate">
                  {session.user.name}
                </span>
              </button>

              {/* Animated Dropdown / Full-screen Mobile Menu */}
              <AnimatePresence>
                {isMenuOpen && (
                  <>
                    {/* Mobile: Full-screen overlay that expands from the header */}
                    <motion.div
                      className="fixed inset-0 sm:hidden z-[100]"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      {/* Dim overlay (page blur is applied to actual content) */}
                      <motion.div 
                        className="absolute inset-0 bg-black/20"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        onClick={closeMenu}
                      />
                      
                      {/* Expanding panel from header — half sheet */}
                      <motion.div
                        className="absolute inset-x-0 top-0 bg-[var(--color-m3-surface-container)] flex flex-col overflow-hidden rounded-b-3xl shadow-2xl"
                        style={{ originY: 0 }}
                        initial={{ 
                          height: "4rem",
                          opacity: 0.6,
                        }}
                        animate={{ 
                          height: "auto",
                          maxHeight: "85dvh",
                          opacity: 1,
                        }}
                        exit={{ 
                          height: "4rem",
                          opacity: 0,
                        }}
                        transition={{ 
                          type: "spring",
                          damping: 28,
                          stiffness: 300,
                          mass: 0.8,
                        }}
                      >
                        {/* Mobile Header — WhatNow? branding + close */}
                        <motion.div 
                          className="flex items-center justify-between px-6 h-16 bg-[var(--color-m3-surface-container)] shrink-0"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: 0.1, duration: 0.2 }}
                        >
                          <span className="font-heading font-bold text-xl text-[var(--color-m3-primary)] flex items-center gap-2">
                            <img src="/icon.svg" alt="WhatNow?" className="w-8 h-8" />
                            WhatNow?
                          </span>
                          <button onClick={closeMenu} aria-label="Close menu" className="p-2 -mr-2 text-[var(--color-m3-on-surface-variant)] hover:bg-[var(--color-m3-surface-variant)] rounded-full transition-colors">
                            <X className="w-6 h-6" />
                          </button>
                        </motion.div>

                        {/* Content that fades/slides in after panel expands */}
                        <motion.div
                          className="flex flex-col overflow-y-auto"
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ delay: 0.12, duration: 0.25 }}
                        >
                          {/* User info with shared-element profile image */}
                          <div className="px-6 py-6 shrink-0 flex items-center gap-4">
                            {session.user.image ? (
                               
                              <motion.img layoutId="profile-avatar" src={session.user.image} alt={session.user.name || "User"} className="w-14 h-14 rounded-full object-cover shrink-0" />
                            ) : (
                              <motion.div layoutId="profile-avatar" className="w-14 h-14 rounded-full bg-[var(--color-m3-primary)] flex items-center justify-center text-[var(--color-m3-on-primary)] text-xl font-bold uppercase shrink-0">
                                {session.user.name?.charAt(0) || "U"}
                              </motion.div>
                            )}
                            <div className="flex flex-col min-w-0">
                              <p className="text-lg font-bold text-[var(--color-m3-on-surface)] truncate">{session.user.name}</p>
                              <p className="text-sm text-[var(--color-m3-on-surface-variant)] truncate">{session.user.email}</p>
                            </div>
                          </div>
                          
                          <div className="h-px bg-[var(--color-m3-outline-variant)]/50 w-full" />
                          
                          {/* Theme Customizer in Mobile Menu */}
                          <div className="px-6 py-6">
                            <ThemeCustomizer />
                          </div>

                          <div className="h-px bg-[var(--color-m3-outline-variant)]/50 w-full" />

                          {/* Nav links with icons */}
                          <div className="flex-1 flex flex-col py-2">
                            <Link 
                              href="/watchlist" 
                              onClick={closeMenu} 
                              className={`px-6 py-4 flex items-center gap-4 transition-colors ${
                                pathname === '/watchlist'
                                  ? 'bg-[var(--color-m3-secondary-container)]'
                                  : 'hover:bg-[var(--color-m3-surface-variant)] active:bg-[var(--color-m3-surface-variant)]'
                              }`}
                            >
                              <Bookmark className={`w-6 h-6 shrink-0 ${
                                pathname === '/watchlist' ? 'fill-current text-[var(--color-m3-on-secondary-container)]' : 'text-[var(--color-m3-on-surface-variant)]'
                              }`} />
                              <span className={`text-base font-medium ${
                                pathname === '/watchlist' ? 'text-[var(--color-m3-on-secondary-container)]' : 'text-[var(--color-m3-on-surface)]'
                              }`}>Watch Later</span>
                            </Link>
                            <Link 
                              href="/history" 
                              onClick={closeMenu} 
                              className={`px-6 py-4 flex items-center gap-4 transition-colors ${
                                pathname === '/history'
                                  ? 'bg-[var(--color-m3-secondary-container)]'
                                  : 'hover:bg-[var(--color-m3-surface-variant)] active:bg-[var(--color-m3-surface-variant)]'
                              }`}
                            >
                              <History className={`w-6 h-6 shrink-0 ${
                                pathname === '/history' ? 'text-[var(--color-m3-on-secondary-container)]' : 'text-[var(--color-m3-on-surface-variant)]'
                              }`} />
                              <span className={`text-base font-medium ${
                                pathname === '/history' ? 'text-[var(--color-m3-on-secondary-container)]' : 'text-[var(--color-m3-on-surface)]'
                              }`}>Watch History</span>
                            </Link>
                          </div>
                          
                          <div className="h-px bg-[var(--color-m3-outline-variant)]/50 w-full" />
                          
                          {/* Sign out / children */}
                          <div className="py-2 shrink-0">
                            {children}
                          </div>
                        </motion.div>
                      </motion.div>
                    </motion.div>

                    {/* Desktop: Small dropdown (unchanged behavior) */}
                    <motion.div
                      className="hidden sm:flex absolute right-0 top-full mt-3 w-80 bg-[var(--color-m3-surface-container)] rounded-[28px] shadow-xl overflow-hidden z-50 flex-col py-2 border border-[var(--color-m3-outline-variant)]/30"
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.96 }}
                      transition={{ type: "spring", damping: 24, stiffness: 400 }}
                    >
                      <div className="px-6 py-4 shrink-0 flex items-center gap-4">
                        {session.user.image ? (
                          <img src={session.user.image} alt="User" className="w-10 h-10 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[var(--color-m3-primary)] flex items-center justify-center text-[var(--color-m3-on-primary)] text-sm font-bold uppercase shrink-0">
                            {session.user.name?.charAt(0) || "U"}
                          </div>
                        )}
                        <div className="flex flex-col min-w-0">
                          <p className="text-base font-bold text-[var(--color-m3-on-surface)] truncate">{session.user.name}</p>
                          <p className="text-xs text-[var(--color-m3-on-surface-variant)] truncate">{session.user.email}</p>
                        </div>
                      </div>
                      
                      <div className="h-px bg-[var(--color-m3-outline-variant)]/50 w-full" />
                      
                      <div className="px-6 py-5">
                        <ThemeCustomizer />
                      </div>

                      <div className="h-px bg-[var(--color-m3-outline-variant)]/50 w-full" />

                      <div className="py-2 shrink-0">
                        {children}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          )}
        </nav>
      </div>

      {/* Expandable Mobile Search Bar */}
      <AnimatePresence>
        {isMobileSearchOpen && (
          <>
            {/* Backdrop */}
            <motion.div 
              key="mobile-search-backdrop"
              className="fixed inset-0 top-[64px] bg-[var(--color-m3-surface-container-highest)]/80 backdrop-blur-sm sm:hidden z-[-1]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setIsMobileSearchOpen(false);
                setMobileSearchQuery("");
              }}
            />
            
            {/* Search Bar Dropdown */}
            <motion.div
              key="mobile-search-bar"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="sm:hidden relative overflow-hidden border-t border-[var(--color-m3-outline)]/10 bg-[var(--color-m3-surface-container)]"
            >
              <form onSubmit={handleMobileSearch} className="px-4 py-3 relative">
                <Search className="absolute left-7 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-m3-on-surface-variant)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={mobileSearchQuery}
                  onChange={(e) => setMobileSearchQuery(e.target.value)}
                  placeholder="Search movies, tv..."
                  className="w-full bg-[var(--color-m3-surface-container-highest)] border border-transparent focus:border-[var(--color-m3-primary)] focus:bg-[var(--color-m3-surface)] rounded-full py-2.5 pl-10 pr-4 text-sm text-[var(--color-m3-on-surface)] placeholder-[var(--color-m3-on-surface-variant)] outline-none transition-all shadow-sm"
                />
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
