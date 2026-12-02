"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import ActionButton from "@/components/ActionButton";
import { LogIn, UserPlus, KeyRound, Mail, UserRound, LockKeyhole, Eye, EyeOff, ArrowRight, ArrowLeft, FolderOpen, Link2, RotateCcw, Check, CircleAlert, CheckCircle2, Package } from "lucide-react";
const titles = {
  login: "Welcome back",
  register: "Create your account",
  forgot: "Forgot your password?",
  reset: "A fresh start.",
};
export default function AuthForm({ mode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const accountMode = ["login", "register"].includes(mode);
  const hasPassword = ["login", "register", "reset"].includes(mode);
  const schema = z.object({
    email: z.email("Enter a valid email."),
    ...(mode === "register"
      ? {
          name: z.string().trim().min(1, "Enter your name.").max(100, "Use 100 characters or fewer."),
        }
      : {}),
    ...(["login", "register", "reset"].includes(mode)
      ? {
          password: z
            .string()
            .min(
              mode === "login" ? 1 : 12,
              mode === "login"
                ? "Enter your password."
                : "Use at least 12 characters.",
            ),
        }
      : {}),
  });
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const password = watch("password", "");
  const field = "h-11 w-full rounded-lg border bg-white py-2 pl-10 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-60 sm:text-sm dark:bg-slate-950 dark:text-slate-100";
  const border = (invalid) => invalid ? "border-rose-400 dark:border-rose-600" : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600";
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const email = params.get("email");
    if (email) setValue("email", email);
    setMessage(mode === "login" && params.get("reset") === "success" ? "Your password has been reset. Log in with your new password." : "");
    setShowPassword(false);
  }, [mode, setValue]);
  useEffect(() => {
    if (accountMode) router.prefetch(new URLSearchParams(location.search).get("next") === "/send-by-email" ? "/send-by-email" : "/dashboard");
  }, [accountMode, router]);
  async function submit(values) {
    setError("");
    let credentialsAccepted = false;
    try {
      const params = new URLSearchParams(location.search);
      const endpoint = {
        login: "login",
        register: "register",
        forgot: "forgot-password",
        reset: "reset-password",
      }[mode];
      if (["login", "register"].includes(mode)) {
        await queryClient.cancelQueries({ queryKey: ["me"] });
      }
      const result = await api(`auth/${endpoint}`, {
        method: "POST",
        body: {
          ...values,
          password_confirmation: values.password,
          token: params.get("token"),
        },
      });
      if (["login", "register"].includes(mode)) {
        if (!result?.user?.id) {
          throw new Error("The sign-in response could not be verified. Please try again or contact support.");
        }
        credentialsAccepted = true;
        const session = await api("auth/me");
        if (session?.user?.id !== result.user.id) {
          throw new Error("Your login session could not be confirmed. Try a private window or clear this site's cookies.");
        }
        queryClient.setQueryData(["me"], session);
        void queryClient.invalidateQueries({ queryKey: ["capabilities"] });
        router.replace(params.get("next") === "/send-by-email" ? "/send-by-email" : "/dashboard");
      } else if (mode === "reset") {
        router.replace("/login?reset=success");
      } else setMessage(result.message);
    } catch (e) {
      setError(credentialsAccepted && e.status === 401
        ? "Your login session was not saved. Try a private window or clear this site's cookies, then sign in again."
        : e.message);
    }
  }
  return (
    <section aria-labelledby="auth-title" className={`mx-auto my-2 ${accountMode ? "max-w-4xl" : "max-w-md"} overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900`}>
      <div className={`grid ${accountMode ? "lg:grid-cols-[0.9fr_1.1fr]" : ""}`}>
        {accountMode && <aside className="relative hidden flex-col justify-between overflow-hidden bg-linear-to-br from-violet-950 via-slate-950 to-slate-900 p-5 text-white lg:flex">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-violet-500/15 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2 text-base font-bold tracking-tight"><span className="rounded-lg bg-white/10 p-2"><Package size={21} aria-hidden="true" /></span>MaFolder<span className="text-violet-400">.</span></div>
            <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-violet-300">Your sharing workspace</p>
            <h2 className="mt-3 max-w-xs text-3xl font-semibold leading-tight tracking-tight">Less searching.<br />More sharing.</h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-300">A place to organize your transfers and keep your shared files within reach.</p>
            <ul className="mt-6 space-y-4">
              {[
                [FolderOpen, "Keep transfers together", "Find your files and transfer history in one dashboard."],
                [Link2, "Control your shared links", "Manage passwords, expiry dates, and download limits."],
                [RotateCcw, "Pick up where you left off", "Resume an interrupted upload with your original files."],
              ].map(([Icon, title, description]) => <li key={title} className="flex items-start gap-3"><span className="rounded-lg border border-white/10 bg-white/5 p-2 text-violet-300"><Icon size={17} aria-hidden="true" /></span><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-relaxed text-slate-400">{description}</p></div></li>)}
            </ul>
          </div>
          <div className="relative mt-6 border-t border-white/10 pt-4"><p className="text-xs leading-relaxed text-slate-400">Just sending a file? You can share as a guest.</p><Link href="/#create-transfer" className="mt-2 inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-violet-200 hover:text-white">Continue without an account<ArrowRight size={15} aria-hidden="true" /></Link></div>
        </aside>}
        <div className={`min-w-0 p-4 sm:p-5 ${!accountMode ? "mx-auto w-full max-w-md" : ""}`}>
          {accountMode ? <nav aria-label="Account access" className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
            {[["login", "Log in", LogIn], ["register", "Sign up", UserPlus]].map(([value, label, Icon]) => <Link key={value} href={value === "login" ? "/login" : "/register"} aria-current={mode === value ? "page" : undefined} className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${mode === value ? "bg-white text-violet-700 shadow-sm dark:bg-slate-800 dark:text-violet-300" : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"}`}><Icon size={16} aria-hidden="true" />{label}</Link>)}
          </nav> : <Link href="/login" className="mb-4 inline-flex min-h-9 items-center gap-2 text-xs font-medium text-slate-500 hover:text-violet-700 dark:text-slate-400 dark:hover:text-violet-300"><ArrowLeft size={15} aria-hidden="true" />Back to log in</Link>}
          <header className="mb-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400">{mode === "register" ? "Get started with MaFolder" : mode === "login" ? "Your MaFolder account" : "Account recovery"}</p>
            <h1 id="auth-title" className="text-2xl font-bold tracking-tight sm:text-3xl">{titles[mode]}</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{{ login: "Log in to manage your files, transfers, and shared links.", register: "Keep your transfers organized with your own workspace.", forgot: "Enter your account email and we will send a password reset link.", reset: "Choose a new password to regain access to your account." }[mode]}</p>
          </header>
          {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm leading-relaxed text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"><CircleAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0" /><p className="min-w-0 wrap-anywhere">{error}</p></div>}
          {message && <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-sm leading-relaxed text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0" /><p>{message}</p></div>}
          <form noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
            <fieldset disabled={isSubmitting} className="min-w-0 space-y-4 border-0 p-0">
              <legend className="sr-only">Account credentials</legend>
              {mode === "register" && <div>
                <label htmlFor="auth-name" className="mb-1.5 block text-sm font-medium">Your name</label>
                <div className="relative"><UserRound size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400" /><input id="auth-name" autoComplete="name" placeholder="Your full name" maxLength={100} aria-invalid={!!errors.name} aria-describedby={errors.name ? "auth-name-error" : undefined} {...register("name")} className={`${field} ${border(errors.name)}`} /></div>
                {errors.name && <p id="auth-name-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{errors.name.message}</p>}
              </div>}
              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium">Email address</label>
                <div className="relative"><Mail size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400" /><input id="auth-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" aria-invalid={!!errors.email} aria-describedby={errors.email ? "auth-email-error" : undefined} {...register("email")} className={`${field} ${border(errors.email)}`} /></div>
                {errors.email && <p id="auth-email-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{errors.email.message}</p>}
              </div>
              {hasPassword && <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2"><label htmlFor="auth-password" className="text-sm font-medium">Password</label>{mode === "login" && <Link href="/forgot-password" className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400">Forgot password?</Link>}</div>
                <div className="relative"><LockKeyhole size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400" /><input id="auth-password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "login" ? "Enter your password" : "Create a password"} aria-invalid={!!errors.password} aria-describedby={[mode !== "login" && "auth-password-help", errors.password && "auth-password-error"].filter(Boolean).join(" ") || undefined} {...register("password")} className={`${field} pr-12 ${border(errors.password)}`} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)} className="absolute right-1 top-1 inline-flex size-9 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-violet-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">{showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button></div>
                {mode !== "login" && <p id="auth-password-help" className={`mt-1.5 flex items-center gap-1.5 text-xs ${password.length >= 12 ? "text-emerald-700 dark:text-emerald-300" : "text-slate-500 dark:text-slate-400"}`}>{password.length >= 12 ? <Check size={13} aria-hidden="true" /> : <KeyRound size={13} aria-hidden="true" />}Use at least 12 characters.</p>}
                {errors.password && <p id="auth-password-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{errors.password.message}</p>}
              </div>}
              <ActionButton type="submit" variant="primary" icon={mode === "login" ? LogIn : mode === "register" ? UserPlus : KeyRound} busy={isSubmitting} className="w-full">
                {isSubmitting ? "Please wait…" : { login: "Log in", register: "Create account", forgot: "Send reset link", reset: "Reset password" }[mode]}
              </ActionButton>
            </fieldset>
          </form>
          {mode === "register" && <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">By creating an account, you agree to our <Link href="/terms" className="font-medium text-violet-600 hover:underline dark:text-violet-400">Terms of Service</Link>. Learn how we handle your information in our <Link href="/privacy" className="font-medium text-violet-600 hover:underline dark:text-violet-400">Privacy Policy</Link>.</p>}
          <div className="mt-5 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <p className="text-sm text-slate-500 dark:text-slate-400">{mode === "register" ? "Already have an account?" : mode === "login" ? "New to MaFolder?" : "Remember your password?"}{" "}<Link href={mode === "login" ? "/register" : "/login"} className="font-semibold text-violet-600 hover:underline dark:text-violet-400">{mode === "login" ? "Create an account" : "Log in"}</Link></p>
            <Link href="/#create-transfer" className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-violet-700 dark:text-slate-400 dark:hover:text-violet-300">Just sharing a file? Continue as a guest<ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
