import { signIn, auth } from "@/auth";
import { redirect } from "next/navigation";
import { LogIn } from "lucide-react";

import { Suspense } from "react";

async function SignInInner() {
  const session = await auth();
  
  if (session) {
    redirect("/");
  }
  
  return (
    <div className="bg-[var(--color-m3-surface)]/40 backdrop-blur-[32px] p-8 rounded-[28px] w-full shadow-2xl border border-[var(--color-m3-outline-variant)] text-center">
      <div className="w-16 h-16 bg-[var(--color-m3-primary-container)] text-[var(--color-m3-on-primary-container)] rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-inner">
        <LogIn size={32} />
      </div>
      
      <p className="text-[var(--color-m3-on-background)]/90 font-medium mb-8">
        Sign in to save your watch history across all your devices.
      </p>
      
      <div className="space-y-4">
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/" });
          }}
        >
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-3 bg-white text-gray-800 hover:bg-gray-50 py-4 px-6 rounded-full font-bold transition-colors shadow-sm hover:shadow-md hover:-translate-y-0.5 duration-200"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Continue with Google
          </button>
        </form>

      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <div className="flex-1 relative flex items-center justify-center p-6 md:p-12 overflow-hidden">
      {/* Atmospheric CSS Backdrop (matches Discover aesthetic) */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-[var(--color-m3-background)] pointer-events-none" aria-hidden="true">
        <div className="absolute -top-24 -left-24 w-[28rem] h-[28rem] rounded-full bg-[var(--color-m3-primary-container)] opacity-55 blur-[100px]" />
        <div className="absolute -bottom-24 -right-24 w-[32rem] h-[32rem] rounded-full bg-[var(--color-m3-secondary-container)] opacity-55 blur-[110px]" />
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[26rem] h-[26rem] rounded-full bg-[var(--color-m3-tertiary-container)] opacity-40 blur-[100px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,transparent_0%,rgba(0,0,0,0.35)_100%)]" />
      </div>

      <div className="relative z-10 w-full max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-12 lg:gap-24">
        {/* Slogan - Middle Left */}
        <div className="flex-1 text-left drop-shadow-2xl">
          <h1 className="text-5xl md:text-7xl font-heading font-extrabold text-[var(--color-m3-on-background)] tracking-tight mb-8">
            WhatNow?
          </h1>
          <p className="text-4xl md:text-6xl font-bold text-[var(--color-m3-on-background)] leading-tight mb-6">
            Stop scrolling. <br /> Start watching.
          </p>
          <p className="text-lg md:text-xl font-medium text-[var(--color-m3-on-surface)] max-w-md">
            Find the perfect movie, show, or anime for any mood.
          </p>
        </div>

        {/* Login Card - Right */}
        <div className="w-full max-w-md shrink-0">
          <Suspense fallback={<div className="w-12 h-12 rounded-full border-4 border-zinc-800 border-t-[var(--color-m3-primary)] animate-spin mx-auto" />}>
            <SignInInner />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
