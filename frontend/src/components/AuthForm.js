"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { api } from "@/lib/api";
import ActionButton from "@/components/ActionButton";
import { LogIn, UserPlus, KeyRound } from "lucide-react";
const titles = {
  login: "Welcome back.",
  register: "Make room for your ideas.",
  forgot: "Forgot your password?",
  reset: "A fresh start.",
};
export default function AuthForm({ mode }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const schema = z.object({
    email: z.email("Enter a valid email."),
    ...(mode === "register"
      ? {
          name: z.string().min(1).max(100),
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
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
  });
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
        location.href = "/dashboard";
      } else setMessage(result.message);
    } catch (e) {
      setError(credentialsAccepted && e.status === 401
        ? "Your login session was not saved. Try a private window or clear this site's cookies, then sign in again."
        : e.message);
    }
  }
  return (
    <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 mx-auto my-4 max-w-md [&>h1]:text-2xl">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
        YOUR MAFOLDER WORKSPACE
      </div>
      <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
        {titles[mode]}
      </h1>
      <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        {mode === "register"
          ? "Keep your files organized and your transfers in reach."
          : "A calmer place to share and manage your files."}
      </p>
      {error && (
        <div
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          role="alert"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50"
          role="status"
        >
          {message}
        </div>
      )}
      <form onSubmit={handleSubmit(submit)}>
        {mode === "register" && (
          <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
            <span>Your name</span>
            <input
              autoComplete="name"
              {...register("name")}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
        )}
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="email"
            defaultValue={
              typeof location === "undefined"
                ? ""
                : new URLSearchParams(location.search).get("email") || ""
            }
            {...register("email")}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        {["login", "register", "reset"].includes(mode) && (
          <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
            <span>Password</span>
            <input
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              {...register("password")}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
        )}
        {Object.entries(errors).map(([key, e]) => (
          <p
            className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
            key={key}
            role="alert"
          >
            {e.message}
          </p>
        ))}
        <ActionButton type="submit" variant="primary" icon={mode === "login" ? LogIn : mode === "register" ? UserPlus : KeyRound} busy={isSubmitting}
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600 w-full"
          disabled={isSubmitting}
        >
          {isSubmitting
            ? "Working…"
            : {
                login: "Log in",
                register: "Create account",
                forgot: "Send reset link",
                reset: "Reset password",
              }[mode]}
        </ActionButton>
      </form>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Link
          className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400"
          href={mode === "login" ? "/register" : "/login"}
        >
          {mode === "login" ? "Create an account" : "Back to log in"}
        </Link>
        <Link
          className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400"
          href="/forgot-password"
        >
          Forgot password?
        </Link>
      </div>
    </div>
  );
}
