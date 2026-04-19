'use client';

import axios from 'axios';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import {
  APP_NAME,
  APP_STORE_URL,
  NIGERIAN_STATES,
  PLAY_STORE_URL,
  REFRESH_QUERY_KEYS,
  stateParamForPowerProviders,
  STORAGE_KEYS,
  TOKEN_QUERY_KEYS,
} from '@/lib/constants';
import { normalizeNigerianPhoneForApi } from '@/lib/phone';
import {
  estimateKwh,
  formatCurrency,
  formatNumber,
  getEstimatedTariff,
  inferProviderSlugFromProviderName,
  MeterVerificationResponse,
  PowerProvider,
  VendPowerResponse,
} from '@/lib/power';

type SessionState = {
  accessToken: string;
  refreshToken: string;
};

type StoredProfile = {
  firstName: string;
  phone: string;
  maskedPhone: string;
};

type LoginFormState = {
  phone: string;
  password: string;
};

type MeterFormState = {
  state: string;
  providerId: string;
  meterType: 'prepaid' | 'postpaid';
  meterNumber: string;
};

type PurchaseFormState = {
  amount: string;
  passcode: string;
};

type PowerCheckoutContext = {
  verification: MeterVerificationResponse;
  meterType: 'prepaid' | 'postpaid';
  providerSlug: string;
  providerName: string;
};

const initialMeterForm: MeterFormState = {
  state: '',
  providerId: '',
  meterType: 'prepaid',
  meterNumber: '',
};

const initialPurchaseForm: PurchaseFormState = {
  amount: '',
  passcode: '',
};

const initialLoginForm: LoginFormState = {
  phone: '',
  password: '',
};

const navLinks = [
  { label: 'Personal', href: 'https://paymeblue.com/' },
  { label: 'Business', href: 'https://paymeblue.com/' },
  { label: 'Solutions', href: 'https://paymeblue.com/' },
  { label: 'About', href: 'https://paymeblue.com/' },
  { label: 'Contact us', href: 'https://paymeblue.com/' },
] as const;

const getMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ??
      error.response?.data?.error ??
      error.message ??
      'Something went wrong. Please try again.'
    );
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
};

const getFirstQueryValue = (
  params: URLSearchParams,
  keys: readonly string[],
) => {
  for (const key of keys) {
    const value = params.get(key);
    if (value) {
      return value;
    }
  }

  return '';
};

const getInitialSessionState = (): SessionState => {
  if (typeof window === 'undefined') {
    return {
      accessToken: '',
      refreshToken: '',
    };
  }

  const savedAccessToken =
    window.localStorage.getItem(STORAGE_KEYS.accessToken) ?? '';
  const savedRefreshToken =
    window.localStorage.getItem(STORAGE_KEYS.refreshToken) ?? '';
  const params = new URLSearchParams(window.location.search);

  const accessTokenFromQuery = getFirstQueryValue(params, TOKEN_QUERY_KEYS);
  const refreshTokenFromQuery = getFirstQueryValue(params, REFRESH_QUERY_KEYS);

  const accessToken = accessTokenFromQuery || savedAccessToken;
  const refreshToken = refreshTokenFromQuery || savedRefreshToken;

  if (accessTokenFromQuery) {
    window.localStorage.setItem(STORAGE_KEYS.accessToken, accessTokenFromQuery);
  }

  if (refreshTokenFromQuery) {
    window.localStorage.setItem(
      STORAGE_KEYS.refreshToken,
      refreshTokenFromQuery,
    );
  }

  return {
    accessToken,
    refreshToken,
  };
};

const maskPhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) {
    return '**********';
  }
  const visible = digits.slice(-4, -2);
  const head = '*'.repeat(Math.max(digits.length - 4, 0));
  return `${head}${visible}**`;
};

const getInitialProfile = (): StoredProfile | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = window.localStorage.getItem(STORAGE_KEYS.profile);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredProfile>;
    if (!parsed?.firstName || !parsed?.phone) {
      return null;
    }
    return {
      firstName: parsed.firstName,
      phone: parsed.phone,
      maskedPhone: parsed.maskedPhone ?? maskPhone(parsed.phone),
    };
  } catch {
    window.localStorage.removeItem(STORAGE_KEYS.profile);
    return null;
  }
};

const getStoredCheckoutContext = (): PowerCheckoutContext | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  const rawValue = window.sessionStorage.getItem(STORAGE_KEYS.powerCheckout);
  if (!rawValue) {
    return null;
  }

  try {
    return JSON.parse(rawValue) as PowerCheckoutContext;
  } catch {
    window.sessionStorage.removeItem(STORAGE_KEYS.powerCheckout);
    return null;
  }
};

function ArrowLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M15 18L9 12L15 6"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M6 9L12 15L18 9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      {open ? (
        <>
          <path
            d="M2 12C2 12 5.5 5.5 12 5.5C18.5 5.5 22 12 22 12C22 12 18.5 18.5 12 18.5C5.5 18.5 2 12 2 12Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
          />
          <circle
            cx="12"
            cy="12"
            r="3"
            stroke="currentColor"
            strokeWidth="1.7"
          />
        </>
      ) : (
        <>
          <path
            d="M3 3L21 21"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
          />
          <path
            d="M10.58 10.58C10.21 10.95 10 11.45 10 12C10 13.1 10.9 14 12 14C12.55 14 13.05 13.79 13.42 13.42"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
          />
          <path
            d="M9.88 5.68C10.57 5.56 11.28 5.5 12 5.5C18.5 5.5 22 12 22 12C22 12 20.93 13.86 19.07 15.51"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
          />
          <path
            d="M6.38 6.88C3.93 8.5 2 12 2 12C2 12 5.5 18.5 12 18.5C13.63 18.5 15.07 18.09 16.31 17.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
          />
        </>
      )}
    </svg>
  );
}

function ArrowRightIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5 12H19M19 12L13 6M19 12L13 18"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M6 10V7C6 4.79086 7.79086 3 10 3H14C16.2091 3 18 4.79086 18 7V10"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.7"
      />
      <rect
        height="10.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.7"
        width="14"
        x="5"
        y="10"
      />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg className="h-14 w-14 text-white" fill="none" viewBox="0 0 24 24">
      <path
        d="M13 2L4 14H11L10 22L20 9H13L14 2H13Z"
        fill="currentColor"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function GaugeIcon() {
  return (
    <svg className="h-14 w-14 text-white" fill="none" viewBox="0 0 24 24">
      <path
        d="M4 16C4 10.4772 7.58172 7 12 7C16.4183 7 20 10.4772 20 16"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.7"
      />
      <path
        d="M12 16L15.5 11.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
      <circle cx="12" cy="16" fill="currentColor" r="1.3" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg className="h-14 w-14 text-white" fill="none" viewBox="0 0 24 24">
      <path
        d="M12 2L4 5V11.5C4 16.2 7.41 20.4 12 22C16.59 20.4 20 16.2 20 11.5V5L12 2Z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d="M9 12L11 14L15 10"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function MeterIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M7 5H17C18.1046 5 19 5.89543 19 7V17C19 18.1046 18.1046 19 17 19H7C5.89543 19 5 18.1046 5 17V7C5 5.89543 5.89543 5 7 5Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M8 10H16M8 14H11"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
      <path
        d="M15.5 14L16.75 15.25L15.5 16.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-500">
        {label}
      </span>
      {children}
    </label>
  );
}

function PaymentDetailsCard({
  amount,
  name,
  identifier,
  label,
  accent,
  footer,
}: {
  amount: string;
  name: string;
  identifier: string;
  label: string;
  accent: string;
  footer: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(135deg,#123A7A_0%,#1F5AA9_52%,#21739C_100%)] p-5 text-white shadow-[0_28px_70px_rgba(23,47,112,0.3)]">
      <div className="absolute -left-8 top-5 h-24 w-24 rounded-full bg-white/8 blur-md" />
      <div className="absolute right-5 top-5 h-11 w-11 rounded-full border border-white/70 bg-white shadow-[0_0_0_8px_rgba(255,255,255,0.06)]" />
      <div className="absolute bottom-0 left-0 h-20 w-20 rounded-tr-[48px] bg-white/10" />
      <div className="absolute -bottom-6 right-16 h-24 w-24 rounded-full bg-cyan-300/10 blur-xl" />

      <div className="relative">
        <p className="text-xs uppercase tracking-[0.22em] text-white/65">
          Amount
        </p>
        <p className="mt-1 text-3xl font-semibold tracking-[-0.04em]">
          {amount}
        </p>

        <div className="mt-6">
          <p className="text-[0.7rem] uppercase tracking-[0.22em] text-white/55">
            Verified customer
          </p>
          <p className="mt-2 max-w-56 text-lg font-semibold uppercase leading-snug">
            {name}
          </p>
        </div>

        <div className="mt-4">
          <p className="text-[0.7rem] uppercase tracking-[0.22em] text-white/55">
            {label}
          </p>
          <p className="mt-1 text-xl font-semibold tracking-[0.02em]">
            {identifier}
          </p>
        </div>

        <div className="mt-5 flex items-end justify-between gap-3">
          <p className="max-w-56 text-[11px] uppercase tracking-[0.18em] text-white/60">
            {footer}
          </p>
          <span className="rounded-full bg-[rgba(67,232,255,0.18)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#A8F5FF]">
            {accent}
          </span>
        </div>
      </div>
    </div>
  );
}

function formatMeterNumberGrouped(value: string) {
  const digits = value.replace(/\D/g, '');
  if (!digits) {
    return value.trim();
  }
  return digits.match(/.{1,4}/g)?.join(' ') ?? digits;
}

function MeterWalletCard({
  customerName,
  meterNumber,
  providerName,
  meterType,
  minimumAmount,
  serviceCharge,
  customerInfo,
}: {
  customerName: string;
  meterNumber: string;
  providerName: string;
  meterType: string;
  minimumAmount: number;
  serviceCharge: number;
  customerInfo: string;
}) {
  return (
    <div className="relative flex w-full min-h-[240px] flex-col overflow-hidden rounded-[clamp(18px,3vw,28px)] border border-white/12 bg-linear-to-br from-[#0b1020] via-[#141c33] to-[#070a14] p-[clamp(1rem,3.5vw,2rem)] text-white shadow-[0_28px_70px_rgba(8,12,28,0.45)] sm:min-h-[260px] sm:p-7 md:aspect-[100/63] md:min-h-0 md:p-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 top-1/2 h-48 w-48 -translate-y-1/2 rounded-full bg-[#4341CD]/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-[#5B7CFF]/15 blur-2xl"
      />

      <div className="relative flex flex-1 flex-col">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <svg
              aria-hidden
              className="h-8 w-[3.25rem] shrink-0 sm:h-9 sm:w-14"
              viewBox="0 0 64 40"
            >
              <circle cx="26" cy="20" fill="#4341CD" r="18" />
              <circle cx="38" cy="20" fill="#6366F1" opacity="0.88" r="18" />
            </svg>
            <span className="text-lg font-bold tracking-tight text-white sm:text-xl">
              Blue
            </span>
          </div>
        </div>

        <div
          aria-hidden
          className="relative mt-4 h-9 w-11 shrink-0 rounded-[6px] bg-linear-to-br from-[#fff3c4] via-[#e4c15e] to-[#8a6a1e] shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_6px_16px_rgba(0,0,0,0.35)] sm:mt-5 sm:h-10 sm:w-[3.35rem]"
        >
          <span className="absolute inset-x-1 top-1.5 h-px bg-black/10 sm:top-2" />
          <span className="absolute inset-x-1 bottom-2 h-px bg-black/10 sm:bottom-2.5" />
        </div>

        <p className="relative mt-5 font-mono text-[clamp(0.95rem,2.8vw,1.35rem)] font-medium leading-snug tracking-[0.12em] text-white/95 sm:mt-6 sm:tracking-[0.16em]">
          {formatMeterNumberGrouped(meterNumber)}
        </p>

        <div className="relative mt-4 min-w-0 flex-1 space-y-3 sm:mt-5">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-white/45 sm:text-[11px]">
              Cardholder
            </p>
            <p className="mt-1 text-[13px] font-semibold uppercase leading-snug tracking-wide text-white sm:text-sm">
              {customerName}
            </p>
          </div>

          <div className="flex flex-col gap-2 text-[11px] sm:text-xs">
            <p className="leading-snug text-white/80">{providerName}</p>
            <div className="flex flex-col flex-wrap gap-2">
              <span className="w-fit rounded-md bg-white/12 px-2.5 py-1 font-semibold uppercase tracking-wide text-[#c4d0ff] ring-1 ring-white/15">
                {meterType}
              </span>
              <span className="w-fit rounded-md bg-white/8 px-2.5 py-1 text-white/85 ring-1 ring-white/10">
                Min {formatCurrency(minimumAmount)}
              </span>
              <span className="w-fit rounded-md bg-white/8 px-2.5 py-1 text-white/85 ring-1 ring-white/10">
                Fee {formatCurrency(serviceCharge)}
              </span>
            </div>
          </div>

          {customerInfo ? (
            <p className="line-clamp-3 text-[10px] uppercase leading-relaxed tracking-wide text-white/40 sm:text-[11px]">
              {customerInfo}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ElectricityPurchaseExperience({
  screen = 'entry',
}: {
  screen?: 'entry' | 'setup' | 'amount';
}) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<SessionState>({
    accessToken: '',
    refreshToken: '',
  });
  const [profile, setProfile] = useState<StoredProfile | null>(null);
  const [loginForm, setLoginForm] = useState<LoginFormState>(initialLoginForm);
  const [loginDialogOpen, setLoginDialogOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pendingContinue, setPendingContinue] = useState(false);
  const [heroMeterInput, setHeroMeterInput] = useState('');
  const [meterForm, setMeterForm] = useState<MeterFormState>(initialMeterForm);
  const [purchaseForm, setPurchaseForm] =
    useState<PurchaseFormState>(initialPurchaseForm);
  const [providers, setProviders] = useState<PowerProvider[]>([]);
  const [verification, setVerification] =
    useState<MeterVerificationResponse | null>(null);
  const [purchaseContext, setPurchaseContext] =
    useState<PowerCheckoutContext | null>(null);
  const [receipt, setReceipt] = useState<VendPowerResponse | null>(null);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(
    screen === 'amount' ? 2 : 1,
  );
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [tariffApiSnapshot, setTariffApiSnapshot] = useState<{
    ratePerKwh: number;
    estimatedKwh: number;
  } | null>(null);
  const [tariffApiLoading, setTariffApiLoading] = useState(false);

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect --
       Intentional: hydrate from browser storage after mount to avoid SSR/CSR
       mismatch. This is the canonical pattern for reading localStorage /
       sessionStorage into React state in a Next.js app router client
       component. */
    setSession(getInitialSessionState());
    const loadedProfile = getInitialProfile();
    setProfile(loadedProfile);
    if (loadedProfile?.phone) {
      setLoginForm((prev) => ({
        ...prev,
        phone: loadedProfile.phone,
      }));
    }

    const pendingMeter = window.sessionStorage.getItem(
      STORAGE_KEYS.pendingMeter,
    );
    if (pendingMeter) {
      setMeterForm((current) => ({ ...current, meterNumber: pendingMeter }));
    }

    if (screen === 'amount') {
      const storedContext = getStoredCheckoutContext();
      if (storedContext) {
        setPurchaseContext(storedContext);
      }
    }

    if (
      screen === 'setup' &&
      !window.localStorage.getItem(STORAGE_KEYS.accessToken)
    ) {
      setLoginDialogOpen(true);
    }

    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [screen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasTokenInQuery = TOKEN_QUERY_KEYS.some((key) => params.get(key));
    const hasRefreshTokenInQuery = REFRESH_QUERY_KEYS.some((key) =>
      params.get(key),
    );

    if (hasTokenInQuery || hasRefreshTokenInQuery) {
      TOKEN_QUERY_KEYS.forEach((key) => params.delete(key));
      REFRESH_QUERY_KEYS.forEach((key) => params.delete(key));
      const nextQuery = params.toString();
      const nextUrl = nextQuery
        ? `${window.location.pathname}?${nextQuery}`
        : window.location.pathname;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || screen !== 'amount') {
      return;
    }

    if (!session.accessToken) {
      router.replace('/');
      return;
    }

    const storedContext = getStoredCheckoutContext();
    if (!storedContext) {
      router.replace('/');
      return;
    }
  }, [hydrated, router, screen, session.accessToken]);

  useEffect(() => {
    if (
      screen !== 'setup' ||
      !meterForm.state ||
      !session.accessToken ||
      !apiBaseUrl
    ) {
      return;
    }

    let ignore = false;

    const fetchProviders = async () => {
      setLoadingProviders(true);

      try {
        const { data } = await api.get('/power/providers', {
          params: { state: stateParamForPowerProviders(meterForm.state) },
        });

        if (!ignore) {
          setProviders(data?.data ?? []);
        }
      } catch (fetchError) {
        if (!ignore) {
          setProviders([]);
          toast.error(getMessage(fetchError));
        }
      } finally {
        if (!ignore) {
          setLoadingProviders(false);
        }
      }
    };

    fetchProviders();

    return () => {
      ignore = true;
    };
  }, [apiBaseUrl, meterForm.state, screen, session.accessToken]);

  const availableProviders =
    screen === 'setup' && meterForm.state && session.accessToken && apiBaseUrl
      ? providers
      : [];

  const selectedProvider = availableProviders.find(
    (provider) => String(provider.id) === String(meterForm.providerId),
  );
  const activeVerification =
    screen === 'amount'
      ? (purchaseContext?.verification ?? null)
      : verification;
  const activeMeterType =
    screen === 'amount'
      ? (purchaseContext?.meterType ?? meterForm.meterType)
      : meterForm.meterType;
  const activeProviderSlug =
    screen === 'amount'
      ? purchaseContext?.providerSlug?.trim() ||
        inferProviderSlugFromProviderName(activeVerification?.provider ?? '')
      : (selectedProvider?.slug ?? '');
  const activeProviderName =
    screen === 'amount'
      ? (purchaseContext?.providerName ?? activeVerification?.provider ?? '')
      : (selectedProvider?.name ?? '');

  const amountNumber = Number(purchaseForm.amount || 0);
  const tariffEstimate = useMemo(() => {
    if (!activeProviderSlug || !activeVerification) {
      return 0;
    }

    return getEstimatedTariff({
      providerSlug: activeProviderSlug,
      meterType: activeMeterType,
      customerInfo: activeVerification.customer_info,
    });
  }, [activeMeterType, activeProviderSlug, activeVerification]);

  const estimatedUnits = useMemo(() => {
    if (!activeProviderSlug || !activeVerification) {
      return 0;
    }

    return estimateKwh({
      amount: amountNumber,
      providerSlug: activeProviderSlug,
      meterType: activeMeterType,
      customerInfo: activeVerification.customer_info,
    });
  }, [activeMeterType, activeProviderSlug, activeVerification, amountNumber]);

  const totalDebit =
    amountNumber + Number(activeVerification?.service_charge ?? 0);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect --
       Debounced POST to /api/tariff-estimate; loading + snapshot track fetch. */
    if (screen !== 'amount' || !activeVerification || !activeProviderSlug) {
      setTariffApiSnapshot(null);
      setTariffApiLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        setTariffApiLoading(true);
        try {
          const response = await fetch('/api/tariff-estimate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              amount: amountNumber,
              providerSlug: activeProviderSlug,
              meterType: activeMeterType,
              customerInfo: activeVerification.customer_info,
            }),
            signal: controller.signal,
          });
          if (!response.ok) {
            throw new Error('Tariff estimate failed');
          }
          const payload = (await response.json()) as {
            data: { ratePerKwh: number; estimatedKwh: number };
          };
          if (!controller.signal.aborted) {
            setTariffApiSnapshot(payload.data);
          }
        } catch {
          if (!controller.signal.aborted) {
            setTariffApiSnapshot(null);
          }
        } finally {
          if (!controller.signal.aborted) {
            setTariffApiLoading(false);
          }
        }
      })();
    }, 400);

    /* eslint-enable react-hooks/set-state-in-effect */
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    activeMeterType,
    activeProviderSlug,
    activeVerification,
    amountNumber,
    screen,
  ]);

  const displayRate = tariffApiSnapshot?.ratePerKwh ?? tariffEstimate;
  const displayKwh = tariffApiSnapshot?.estimatedKwh ?? estimatedUnits;
  const hasSession = Boolean(session.accessToken);

  const loginUser = async (event: FormEvent) => {
    event.preventDefault();
    setLoggingIn(true);

    if (!apiBaseUrl) {
      toast.error(
        "We can't reach Blue right now. Please try again in a moment.",
      );
      setLoggingIn(false);
      return;
    }

    if (!loginForm.phone.trim()) {
      toast.error('Enter your phone number to continue.');
      setLoggingIn(false);
      return;
    }

    if (!loginForm.password.trim()) {
      toast.error('Enter your password.');
      setLoggingIn(false);
      return;
    }

    try {
      const phoneForApi = normalizeNigerianPhoneForApi(loginForm.phone);
      const { data } = await axios.post(`${apiBaseUrl}/users/auth`, {
        phone: phoneForApi,
        password: loginForm.password,
      });

      const accessToken = data?.data?.token?.accessToken ?? '';
      const refreshToken = data?.data?.token?.refreshToken ?? '';
      if (!accessToken) {
        throw new Error('No access token returned from Blue Personal.');
      }

      window.localStorage.setItem(STORAGE_KEYS.accessToken, accessToken);

      if (refreshToken) {
        window.localStorage.setItem(STORAGE_KEYS.refreshToken, refreshToken);
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.refreshToken);
      }

      const user = data?.data?.user;
      const phoneFromResponse = String(user?.phone ?? phoneForApi ?? '');
      const firstName = String(user?.first_name ?? '').trim();
      const nextProfile: StoredProfile = {
        firstName,
        phone: phoneFromResponse,
        maskedPhone: maskPhone(phoneFromResponse),
      };
      window.localStorage.setItem(
        STORAGE_KEYS.profile,
        JSON.stringify(nextProfile),
      );
      setProfile(nextProfile);

      setSession({
        accessToken,
        refreshToken,
      });
      setLoginForm(initialLoginForm);
      setShowPassword(false);
      setLoginDialogOpen(false);
      setCurrentStep(1);
      toast.success(firstName ? `Welcome back, ${firstName}` : 'Welcome back', {
        description: 'You are now signed in to Blue.',
      });

      if (pendingContinue) {
        setPendingContinue(false);
        if (
          meterForm.state &&
          meterForm.meterNumber.trim() &&
          meterForm.providerId
        ) {
          await submitMeterVerification(accessToken);
        } else if (meterForm.state) {
          toast.message('Almost there', {
            description:
              'Select your electricity provider to continue with meter verification.',
          });
        }
      }
    } catch (loginError) {
      toast.error(getMessage(loginError));
    } finally {
      setLoggingIn(false);
    }
  };

  const clearSession = () => {
    window.localStorage.removeItem(STORAGE_KEYS.accessToken);
    window.localStorage.removeItem(STORAGE_KEYS.refreshToken);
    setSession({ accessToken: '', refreshToken: '' });
    setLoginForm(initialLoginForm);
    setPurchaseForm(initialPurchaseForm);
    setVerification(null);
    setReceipt(null);
    setCurrentStep(1);
    toast.success('You have been signed out.');
  };

  const openLogin = () => {
    setLoginForm({
      phone: profile?.phone ?? '',
      password: '',
    });
    setShowPassword(false);
    setLoginDialogOpen(true);
  };

  const switchAccount = () => {
    window.localStorage.removeItem(STORAGE_KEYS.profile);
    setProfile(null);
    setLoginForm(initialLoginForm);
    setShowPassword(false);
  };

  const validateMeterForm = ({
    requireProvider,
  }: {
    requireProvider: boolean;
  }) => {
    if (!apiBaseUrl) {
      toast.error(
        "We can't reach Blue right now. Please try again in a moment.",
      );
      return false;
    }
    if (!meterForm.state) {
      toast.error('Select your state to continue.');
      return false;
    }
    if (!meterForm.meterNumber.trim()) {
      toast.error('Enter your meter number to continue.');
      return false;
    }
    if (requireProvider && !meterForm.providerId) {
      toast.error('Select your electricity provider to continue.');
      return false;
    }
    return true;
  };

  const submitMeterVerification = async (overrideToken?: string) => {
    const token = overrideToken ?? session.accessToken;
    if (!token) {
      return;
    }

    setVerifying(true);

    try {
      const { data } = await api.post(
        '/power/verify-meter',
        {
          meter_type: meterForm.meterType,
          receiver: meterForm.meterNumber.trim(),
          provider_id: meterForm.providerId,
        },
        overrideToken
          ? { headers: { Authorization: `Bearer ${overrideToken}` } }
          : undefined,
      );
      const nextVerification = data?.data ?? null;
      if (!nextVerification) {
        throw new Error('Unable to verify meter number.');
      }
      const nextPurchaseContext: PowerCheckoutContext = {
        verification: nextVerification,
        meterType: meterForm.meterType,
        providerSlug:
          selectedProvider?.slug ??
          inferProviderSlugFromProviderName(nextVerification.provider ?? ''),
        providerName:
          selectedProvider?.name ?? nextVerification?.provider ?? '',
      };

      window.sessionStorage.setItem(
        STORAGE_KEYS.powerCheckout,
        JSON.stringify(nextPurchaseContext),
      );

      setVerification(nextVerification);
      setPurchaseContext(nextPurchaseContext);
      setPurchaseForm(initialPurchaseForm);
      setCurrentStep(2);
      toast.success('Meter verified', {
        description: nextVerification.customer_name
          ? `${nextVerification.customer_name} \u00b7 ${nextVerification.provider}`
          : 'Enter an amount to see your kWh estimate.',
      });
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(STORAGE_KEYS.pendingMeter);
      }
      router.push('/purchase');
    } catch (verifyError) {
      setVerification(null);
      setCurrentStep(1);
      toast.error(getMessage(verifyError));
    } finally {
      setVerifying(false);
    }
  };

  const handleHeroContinue = (event: FormEvent) => {
    event.preventDefault();

    const number = heroMeterInput.replace(/\D/g, '').trim();
    if (!number) {
      toast.error('Please enter your meter number to continue.');
      return;
    }

    setMeterForm((current) => ({
      ...current,
      meterNumber: number,
    }));

    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(STORAGE_KEYS.pendingMeter, number);
    }

    router.push('/setup');
  };

  const verifyMeter = async (event: FormEvent) => {
    event.preventDefault();

    setReceipt(null);

    const hasAuth = Boolean(session.accessToken);
    if (!validateMeterForm({ requireProvider: hasAuth })) {
      return;
    }

    if (!hasAuth) {
      setPendingContinue(true);
      openLogin();
      return;
    }

    await submitMeterVerification();
  };

  const vendPower = async (event: FormEvent) => {
    event.preventDefault();

    if (!activeVerification) {
      toast.error('Verify the meter before purchasing electricity.');
      return;
    }

    if (amountNumber < Number(activeVerification.minimum_amount)) {
      toast.error(
        `Amount must be at least ${formatCurrency(
          Number(activeVerification.minimum_amount),
        )}.`,
      );
      return;
    }

    if (purchaseForm.passcode.trim().length !== 4) {
      toast.error(
        "Enter the user's 4-digit transaction pin to complete vending.",
      );
      return;
    }

    setPurchasing(true);

    try {
      const { data } = await api.post('/power/vend', {
        transaction_id: activeVerification.transaction_id,
        amount: String(amountNumber),
        passcode: purchaseForm.passcode.trim(),
      });

      const nextReceipt = data?.data ?? null;
      setReceipt(nextReceipt);
      setCurrentStep(3);
      toast.success('Electricity purchase complete', {
        description: nextReceipt?.units
          ? `${nextReceipt.units} units delivered to ${nextReceipt.receiver}.`
          : 'Your token is ready. See the receipt below.',
      });
    } catch (purchaseError) {
      toast.error(getMessage(purchaseError));
    } finally {
      setPurchasing(false);
    }
  };

  const resetFlow = () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(STORAGE_KEYS.powerCheckout);
    }

    setCurrentStep(1);
    setVerification(null);
    setPurchaseContext(null);
    setReceipt(null);
    setMeterForm(initialMeterForm);
    setPurchaseForm(initialPurchaseForm);

    if (screen === 'amount') {
      router.push('/');
    }
  };

  return (
    <main className="min-h-screen bg-[#EEF2FF] text-slate-950">
      {loginDialogOpen ? (
        <div
          aria-labelledby="login-dialog-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog"
        >
          <button
            aria-label="Close sign in"
            className="absolute inset-0 h-full w-full cursor-default"
            onClick={() => {
              setLoginDialogOpen(false);
              setPendingContinue(false);
            }}
            type="button"
          />
          <div className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[32px] bg-white text-slate-950 shadow-[0_40px_120px_rgba(15,23,42,0.35)] sm:max-w-md sm:rounded-[32px]">
            <div className="flex items-center justify-between px-6 pt-6">
              {profile ? (
                <button
                  aria-label="Back"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 transition hover:bg-slate-50"
                  onClick={() => {
                    setLoginDialogOpen(false);
                    setPendingContinue(false);
                  }}
                  type="button"
                >
                  <ArrowLeftIcon />
                </button>
              ) : (
                <div className="h-10 w-10" />
              )}
              <button
                aria-label="Close"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                onClick={() => {
                  setLoginDialogOpen(false);
                  setPendingContinue(false);
                }}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <path
                    d="M6 6L18 18M18 6L6 18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </button>
            </div>

            <form
              className="flex flex-1 flex-col overflow-y-auto px-6 pb-6 pt-2"
              onSubmit={loginUser}
            >
              {profile ? (
                <>
                  <h2
                    className="text-[1.75rem] font-semibold tracking-[-0.02em] text-slate-950"
                    id="login-dialog-title"
                  >
                    Login to your wallet,{' '}
                    <span className="uppercase">
                      {profile.firstName || 'friend'}
                    </span>
                  </h2>
                  <p className="mt-2 text-sm leading-7 text-slate-500">
                    Enter the phone number and password for your Blue account.
                  </p>

                  <div className="mt-6">
                    <label className="block text-sm font-medium text-slate-700">
                      Phone number
                    </label>
                    <input
                      autoComplete="tel"
                      autoFocus={!loginForm.phone.trim()}
                      className="mt-2 w-full rounded-2xl border border-transparent bg-[#F4F5F9] px-4 py-4 text-base outline-none transition focus:border-[#4341CD] focus:bg-white"
                      inputMode="tel"
                      name="phone"
                      onChange={(event) =>
                        setLoginForm((current) => ({
                          ...current,
                          phone: event.target.value,
                        }))
                      }
                      placeholder="e.g. 08012345678"
                      type="tel"
                      value={loginForm.phone}
                    />
                  </div>

                  <div className="mt-5">
                    <label className="block text-sm font-medium text-slate-700">
                      Password
                    </label>
                    <div className="relative mt-2">
                      <input
                        autoComplete="current-password"
                        autoFocus={Boolean(loginForm.phone.trim())}
                        className="w-full rounded-2xl border border-transparent bg-[#F4F5F9] px-4 py-4 pr-12 text-base tracking-wide outline-none transition focus:border-[#4341CD] focus:bg-white"
                        name="password"
                        onChange={(event) =>
                          setLoginForm((current) => ({
                            ...current,
                            password: event.target.value,
                          }))
                        }
                        placeholder="Enter your password"
                        type={showPassword ? 'text' : 'password'}
                        value={loginForm.password}
                      />
                      <button
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute inset-y-0 right-3 flex items-center text-slate-500 transition hover:text-slate-900"
                        onClick={() => setShowPassword((value) => !value)}
                        type="button"
                      >
                        <EyeIcon open={!showPassword} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end">
                    <Link
                      className="text-sm font-medium text-slate-900"
                      href="https://paymeblue.com/"
                      target="_blank"
                    >
                      Forgot password
                    </Link>
                  </div>

                  <p className="mt-6 text-sm text-slate-700">
                    No, I&rsquo;m not{' '}
                    <span className="uppercase">
                      {profile.firstName || 'this user'}
                    </span>
                    !{' '}
                    <button
                      className="font-semibold text-[#4341CD] hover:underline"
                      onClick={switchAccount}
                      type="button"
                    >
                      Click here
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <h2
                    className="text-[1.75rem] font-semibold tracking-[-0.02em] text-slate-950"
                    id="login-dialog-title"
                  >
                    Sign in to Blue
                  </h2>
                  <p className="mt-2 text-sm leading-7 text-slate-500">
                    Use the phone number and password you registered with your
                    Blue account to continue.
                  </p>

                  <div className="mt-6 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700">
                        Phone number
                      </label>
                      <input
                        autoComplete="tel"
                        autoFocus
                        className="mt-2 w-full rounded-2xl border border-transparent bg-[#F4F5F9] px-4 py-4 text-base outline-none transition focus:border-[#4341CD] focus:bg-white"
                        inputMode="tel"
                        name="phone"
                        onChange={(event) =>
                          setLoginForm((current) => ({
                            ...current,
                            phone: event.target.value,
                          }))
                        }
                        placeholder="e.g. 08012345678"
                        value={loginForm.phone}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">
                        Password
                      </label>
                      <div className="relative mt-2">
                        <input
                          className="w-full rounded-2xl border border-transparent bg-[#F4F5F9] px-4 py-4 pr-12 text-base outline-none transition focus:border-[#4341CD] focus:bg-white"
                          onChange={(event) =>
                            setLoginForm((current) => ({
                              ...current,
                              password: event.target.value,
                            }))
                          }
                          placeholder="Enter your password"
                          type={showPassword ? 'text' : 'password'}
                          value={loginForm.password}
                        />
                        <button
                          aria-label={
                            showPassword ? 'Hide password' : 'Show password'
                          }
                          className="absolute inset-y-0 right-3 flex items-center text-slate-500 transition hover:text-slate-900"
                          onClick={() => setShowPassword((value) => !value)}
                          type="button"
                        >
                          <EyeIcon open={!showPassword} />
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="flex-1" />

              <button
                className="mt-8 inline-flex w-full items-center justify-center rounded-2xl bg-[#4341CD] px-6 py-4 text-base font-semibold text-white transition hover:bg-[#3836ae] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={loggingIn}
                type="submit"
              >
                {loggingIn ? 'Signing in...' : 'Login'}
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {screen === 'entry' ? (
        <section className="relative overflow-hidden bg-[#0F1D4E] text-white">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-[0.12]"
            style={{
              background:
                'repeating-conic-gradient(from -95deg at 6% -8%, rgba(255,255,255,0.95) 0deg 2deg, transparent 2deg 14deg)',
            }}
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_8%_-5%,rgba(96,132,255,0.45),transparent_52%),linear-gradient(180deg,rgba(15,29,78,0)_0%,rgba(15,29,78,0.55)_100%)]" />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <header className="flex items-center justify-between gap-4 py-5 sm:py-6">
              <Link
                className="flex shrink-0 items-center"
                href="https://paymeblue.com/"
                target="_blank"
              >
                <Image
                  alt="Blue"
                  className="h-8 w-auto object-contain"
                  height={32}
                  priority
                  src="/logo.png"
                  width={96}
                />
              </Link>

              <nav className="hidden items-center gap-7 text-[14px] text-white/85 md:flex">
                {navLinks.map((item) => (
                  <Link
                    className="transition hover:text-white"
                    href={item.href}
                    key={item.label}
                    target="_blank"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>

              <div className="flex items-center gap-2">
                <button
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
                  onClick={openLogin}
                  type="button"
                >
                  <LockIcon />
                  {hasSession ? 'Account' : 'Sign In'}
                </button>
                <Link
                  className="inline-flex items-center rounded-full bg-[#4B7BFF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#3d69e6]"
                  href={PLAY_STORE_URL}
                  target="_blank"
                >
                  Sign up
                </Link>
              </div>
            </header>

            <div className="grid gap-12 pb-20 pt-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-10 lg:pb-28 lg:pt-14">
              <div className="max-w-2xl">
                <h1 className="text-[2.7rem] font-bold leading-[1.02] tracking-[-0.025em] sm:text-6xl lg:text-[4.2rem]">
                  Know exactly what your naira
                  <br />
                  buys.
                  <br />
                </h1>

                <p className="mt-10 text-2xl font-semibold sm:text-[1.7rem]">
                  Meter Vending
                </p>
                <p className="mt-2 text-base leading-7 text-white/85 sm:text-[17px]">
                  Affordable &amp; Accessible Anytime, Anywhere.
                </p>

                <form
                  className="mt-6 flex w-full max-w-xl items-center gap-2 rounded-full bg-white p-1.5 text-slate-900 shadow-[0_25px_60px_rgba(5,12,40,0.45)]"
                  onSubmit={handleHeroContinue}
                >
                  <input
                    aria-label="Meter number"
                    className="min-w-0 flex-1 rounded-full bg-transparent px-5 py-3 text-[15px] font-medium tracking-wide outline-none placeholder:text-slate-400"
                    inputMode="numeric"
                    onChange={(event) =>
                      setHeroMeterInput(event.target.value.replace(/\D/g, ''))
                    }
                    placeholder="0137220116555"
                    value={heroMeterInput}
                  />
                  <button
                    className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#FF5F78] px-4 py-3 text-xs font-bold uppercase tracking-[0.08em] text-white transition hover:bg-[#ff4868] sm:px-5 sm:text-sm"
                    type="submit"
                  >
                    Let&rsquo;s Go
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </button>
                </form>

                <p className="mt-5 max-w-xl text-sm leading-7 text-white/75">
                  Experience 24/7 electricity vending on a platform that
                  simplifies meter payments. See exactly how many kilowatt-hours
                  your naira buys &mdash;{' '}
                  <span className="text-[#FF8BA7]">
                    real-time kWh estimates
                  </span>{' '}
                  on every purchase, for prepaid and postpaid meters alike.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <p className="text-sm font-semibold text-white">
                    Download App
                  </p>
                  <Link
                    href={APP_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Image
                      alt="Download on the App Store"
                      className="h-10 w-auto"
                      height={40}
                      src="/app-store.png"
                      width={120}
                    />
                  </Link>
                  <Link
                    href={PLAY_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Image
                      alt="Get it on Google Play"
                      className="h-10 w-auto"
                      height={40}
                      src="/google-play.png"
                      width={120}
                    />
                  </Link>
                </div>
              </div>

              <div className="relative mx-auto w-full max-w-[380px] rounded-[36px] border border-white/15 bg-white p-4 text-slate-950 shadow-[0_30px_120px_rgba(13,22,66,0.5)] lg:ml-auto">
                <div className="rounded-[30px] bg-[#F8F9FF] p-4">
                  <div className="flex items-center justify-between px-1 py-2 text-sm font-semibold">
                    <span>17:43</span>
                    <span className="text-slate-400">82%</span>
                  </div>
                  <div className="mb-7 mt-3 flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700">
                    <ArrowLeftIcon />
                  </div>
                  <h3 className="text-[2rem] font-semibold tracking-[-0.03em] text-slate-900">
                    Electricity Payment
                  </h3>
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-white px-4 py-4 shadow-[0_10px_30px_rgba(132,143,187,0.12)]">
                      <p className="text-sm text-slate-400">State</p>
                      <div className="mt-1 flex items-center justify-between font-medium">
                        <span>Select</span>
                        <ChevronDownIcon />
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white px-4 py-4 shadow-[0_10px_30px_rgba(132,143,187,0.12)]">
                      <p className="text-sm text-slate-400">Disco</p>
                      <div className="mt-1 flex items-center justify-between font-medium">
                        <span>Select</span>
                        <ChevronDownIcon />
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 rounded-2xl bg-white px-4 py-4 shadow-[0_10px_30px_rgba(132,143,187,0.12)]">
                    <p className="text-sm text-slate-400">Meter type</p>
                    <div className="mt-1 flex items-center justify-between font-medium">
                      <span>Select</span>
                      <ChevronDownIcon />
                    </div>
                  </div>
                  <div className="mt-3 rounded-2xl bg-white px-4 py-4 shadow-[0_10px_30px_rgba(132,143,187,0.12)]">
                    <p className="text-sm text-slate-400">Meter number</p>
                    <div className="mt-1 flex items-center justify-between font-medium">
                      <span className="font-semibold">Enter meter number</span>
                      <MeterIcon />
                    </div>
                  </div>
                  <div className="mt-10 rounded-full bg-[#F4B18A] px-4 py-4 text-center text-base font-semibold text-white">
                    Continue
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {screen === 'entry' ? (
        <section className="bg-white py-16 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-4xl text-center">
              <h2 className="text-[1.9rem] font-bold leading-[1.15] tracking-[-0.02em] text-slate-950 sm:text-[2.3rem] lg:text-[2.6rem]">
                Receive and make{' '}
                <span className="text-[#4341CD]">electricity</span> on the go
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-sm font-medium text-slate-500 sm:text-[15px]">
                Blue ensures a guaranteed swift, versatile, and seamless way for
                you to top up any meter in Nigeria.
              </p>
            </div>

            <div className="mt-12 rounded-[28px] border border-[#E5EAFF] bg-[#F8FAFF] p-6 shadow-[0_20px_60px_rgba(24,36,85,0.05)] sm:p-10">
              <div className="grid gap-8 md:grid-cols-3 md:divide-x md:divide-[#E5EAFF]">
                {[
                  {
                    title: 'Swift Vending',
                    text: 'Top up any meter instantly — no queues, no paperwork. It only takes a few taps.',
                    icon: <BoltIcon />,
                  },
                  {
                    title: 'Every disco supported',
                    text: 'From AEDC to EKEDC, IKEDC, IBEDC and more — prepaid or postpaid meters nationwide.',
                    icon: <GaugeIcon />,
                  },
                  {
                    title: 'No hidden charges',
                    text: 'See the service charge and expected kWh upfront. What you see is what you pay.',
                    icon: <ShieldIcon />,
                  },
                ].map((item) => (
                  <div
                    className="px-0 md:px-6 md:first:pl-0 md:last:pr-0"
                    key={item.title}
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#4341CD] text-white">
                      <div className="h-6 w-6 [&>svg]:h-6 [&>svg]:w-6">
                        {item.icon}
                      </div>
                    </div>
                    <h3 className="mt-6 text-lg font-semibold text-slate-950">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-7 text-slate-500">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {screen !== 'entry' ? (
        <section className="bg-[#EEF2FF] py-16 sm:py-20">
          <div
            className="mx-auto w-full max-w-4xl px-3 sm:px-6 xl:max-w-5xl 2xl:max-w-6xl 2xl:px-10"
            id="purchase-flow"
          >
            <div className="mb-6 flex items-center justify-between">
              <Link
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-700 shadow-[0_6px_18px_rgba(27,36,84,0.08)] transition hover:text-slate-950"
                href="/"
              >
                <svg
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </Link>
              {hasSession ? (
                <button
                  className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-slate-500 shadow-[0_6px_18px_rgba(27,36,84,0.06)] transition hover:text-slate-800"
                  onClick={clearSession}
                  type="button"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#56E39F]" />
                  {profile?.firstName ? `${profile.firstName}` : 'Signed in'}
                  <span className="text-slate-400">&middot; Sign out</span>
                </button>
              ) : null}
            </div>

            <section className="rounded-[32px] bg-white p-6 shadow-[0_25px_100px_rgba(125,138,200,0.12)] sm:p-8 lg:p-10">
              <div className="pb-6">
                <h1 className="text-[2rem] font-bold leading-tight tracking-tight text-slate-950 sm:text-[2.4rem]">
                  {screen === 'setup'
                    ? 'Electricity Payment'
                    : receipt
                      ? 'Purchase complete'
                      : 'Enter amount'}
                </h1>
                {screen === 'setup' ? (
                  <p className="mt-2 text-sm text-slate-500">
                    Tell us where to send the token &mdash; we&apos;ll verify
                    your meter before you pay.
                  </p>
                ) : null}
              </div>

              {hasSession ? (
                <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-2 rounded-full bg-[#EEF2FF] px-3 py-1 font-semibold text-[#4341CD]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#4341CD]" />
                    Signed in
                    {profile?.firstName ? ` as ${profile.firstName}` : ''}
                  </span>
                  <button
                    className="rounded-full border border-slate-200 px-3 py-1 font-medium text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
                    onClick={clearSession}
                    type="button"
                  >
                    Not you? Sign out
                  </button>
                </div>
              ) : null}

              {screen === 'setup' ? (
                <form className="mt-2 grid gap-4" onSubmit={verifyMeter}>
                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField label="State">
                      <div className="relative">
                        <select
                          className="w-full appearance-none rounded-2xl border border-slate-200 bg-[#F8F9FF] px-4 py-3 pr-12 text-sm outline-none transition focus:border-[#4341CD]"
                          onChange={(event) =>
                            setMeterForm((current) => ({
                              ...current,
                              state: event.target.value,
                              providerId: '',
                            }))
                          }
                          value={meterForm.state}
                        >
                          <option value="">Select state</option>
                          {NIGERIAN_STATES.map((state) => (
                            <option key={state} value={state}>
                              {state}
                            </option>
                          ))}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-slate-400">
                          <ChevronDownIcon />
                        </div>
                      </div>
                    </FormField>

                    <FormField label="Disco">
                      <div className="relative">
                        <select
                          className="w-full appearance-none rounded-2xl border border-slate-200 bg-[#F8F9FF] px-4 py-3 pr-12 text-sm outline-none transition focus:border-[#4341CD] disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={
                            !meterForm.state || loadingProviders || !hasSession
                          }
                          onChange={(event) =>
                            setMeterForm((current) => ({
                              ...current,
                              providerId: event.target.value,
                            }))
                          }
                          value={meterForm.providerId}
                        >
                          <option value="">
                            {!hasSession
                              ? 'Sign in to load providers'
                              : loadingProviders
                                ? 'Loading discos...'
                                : meterForm.state
                                  ? 'Select disco'
                                  : 'Choose state first'}
                          </option>
                          {availableProviders.map((provider) => (
                            <option key={provider.id} value={provider.id}>
                              {provider.name}
                            </option>
                          ))}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-slate-400">
                          <ChevronDownIcon />
                        </div>
                      </div>
                    </FormField>
                  </div>

                  <FormField label="Meter type">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(['prepaid', 'postpaid'] as const).map((value) => (
                        <button
                          className={`rounded-2xl border px-4 py-4 text-left transition ${
                            meterForm.meterType === value
                              ? 'border-[#4341CD] bg-[#EEF2FF] text-[#4341CD]'
                              : 'border-slate-200 bg-[#F8F9FF] text-slate-600'
                          }`}
                          key={value}
                          onClick={() =>
                            setMeterForm((current) => ({
                              ...current,
                              meterType: value,
                            }))
                          }
                          type="button"
                        >
                          <p className="text-base font-semibold capitalize">
                            {value}
                          </p>
                          <p className="mt-1 text-sm text-current/75">
                            Use the meter category required by the provider.
                          </p>
                        </button>
                      ))}
                    </div>
                  </FormField>

                  <FormField label="Meter number">
                    <div className="relative">
                      <input
                        className="w-full rounded-2xl border border-slate-200 bg-[#F8F9FF] px-4 py-3 pr-12 text-base font-semibold outline-none transition placeholder:font-semibold focus:border-[#4341CD]"
                        inputMode="numeric"
                        onChange={(event) =>
                          setMeterForm((current) => ({
                            ...current,
                            meterNumber: event.target.value.replace(/\D/g, ''),
                          }))
                        }
                        placeholder="Enter meter number"
                        value={meterForm.meterNumber}
                      />
                      <div className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-slate-500">
                        <MeterIcon />
                      </div>
                    </div>
                  </FormField>

                  <button
                    className="mt-2 inline-flex items-center justify-center rounded-full bg-[#F4B18A] px-6 py-4 text-base font-semibold text-white transition hover:bg-[#eba377]"
                    disabled={verifying}
                    type="submit"
                  >
                    {verifying
                      ? 'Checking your meter...'
                      : hasSession
                        ? 'Continue'
                        : 'Sign in & continue'}
                  </button>
                </form>
              ) : null}

              {hasSession &&
              screen === 'amount' &&
              activeVerification &&
              !receipt ? (
                <form className="mt-6" onSubmit={vendPower}>
                  <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_32px_80px_rgba(67,65,205,0.1)]">
                    <div className="space-y-6 bg-white p-6 sm:p-8">
                      <div className="space-y-4">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#4341CD]">
                            Electricity checkout
                          </p>
                          <h3 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                            Amount & PIN
                          </h3>
                          <p className="mt-1 max-w-md text-sm text-slate-500">
                            Meter verified. Your kWh estimate syncs as you
                            change the amount.
                          </p>
                        </div>
                      </div>

                      <MeterWalletCard
                        customerInfo={activeVerification.customer_info}
                        customerName={activeVerification.customer_name}
                        meterNumber={activeVerification.receiver}
                        meterType={activeMeterType}
                        minimumAmount={Number(
                          activeVerification.minimum_amount,
                        )}
                        providerName={
                          activeProviderName || activeVerification.provider
                        }
                        serviceCharge={Number(
                          activeVerification.service_charge,
                        )}
                      />

                      <FormField label="Amount (₦)">
                        <div className="relative">
                          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-slate-400">
                            ₦
                          </span>
                          <input
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 py-4 pl-10 pr-4 text-xl font-semibold tracking-tight text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#4341CD] focus:bg-white focus:ring-4 focus:ring-[#4341CD]/15"
                            inputMode="decimal"
                            min={activeVerification.minimum_amount}
                            onChange={(event) =>
                              setPurchaseForm((current) => ({
                                ...current,
                                amount: event.target.value.replace(
                                  /[^0-9.]/g,
                                  '',
                                ),
                              }))
                            }
                            placeholder="0"
                            value={purchaseForm.amount}
                          />
                        </div>
                      </FormField>

                      <FormField label="4-digit transaction PIN">
                        <input
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4 text-lg tracking-[0.4em] outline-none transition focus:border-[#4341CD] focus:bg-white focus:ring-4 focus:ring-[#4341CD]/15"
                          inputMode="numeric"
                          maxLength={4}
                          onChange={(event) =>
                            setPurchaseForm((current) => ({
                              ...current,
                              passcode: event.target.value.replace(/\D/g, ''),
                            }))
                          }
                          placeholder="••••"
                          type="password"
                          value={purchaseForm.passcode}
                        />
                      </FormField>

                      <div className="space-y-3 text-slate-900">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                          Live estimate
                        </p>
                        <p className="text-sm text-slate-600">
                          Tariff recalculated when you change the amount.
                        </p>
                        <p className="text-xs text-slate-500">
                          {tariffApiLoading
                            ? 'Updating estimate…'
                            : 'Estimate in sync.'}
                        </p>
                      </div>

                      <div className="space-y-2 text-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                          Vend amount
                        </p>
                        <p className="text-2xl font-semibold tabular-nums tracking-tight">
                          {amountNumber > 0
                            ? formatCurrency(amountNumber)
                            : '—'}
                        </p>
                      </div>

                      <div className="space-y-5 text-slate-900">
                        <div>
                          <p className="text-sm text-slate-600">
                            Tariff (per kilowatt-hour)
                          </p>
                          <p className="mt-1 text-lg tabular-nums">
                            {formatCurrency(displayRate || 0)} / kWh
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-600">
                            Estimated kilowatt-hours
                          </p>
                          <p className="mt-1 text-lg tabular-nums">
                            {formatNumber(displayKwh)} kWh
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-600">
                            Rate (per kilowatt-hour)
                          </p>
                          <p className="mt-1 text-lg tabular-nums">
                            {formatCurrency(displayRate || 0)} / kWh
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-600">Currency</p>
                          <p className="mt-1 text-lg tabular-nums">NGN</p>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 sm:px-6 sm:py-8">
                        <p className="text-3xl font-black leading-tight tracking-tight text-slate-950 sm:text-4xl">
                          {formatNumber(displayKwh)} kW per hour
                          <span className="font-black text-slate-600">
                            {' '}
                            (estimated)
                          </span>
                        </p>
                      </div>

                      <div className="space-y-4 rounded-2xl border border-slate-200 p-5 text-slate-900">
                        <div>
                          <p className="text-sm text-slate-600">Vend amount</p>
                          <p className="mt-1 text-lg font-bold tabular-nums">
                            {formatCurrency(amountNumber || 0)}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-600">
                            Service charge
                          </p>
                          <p className="mt-1 text-lg font-bold tabular-nums">
                            {formatCurrency(
                              Number(activeVerification.service_charge),
                            )}
                          </p>
                        </div>
                        <div className="border-t border-dashed border-slate-200 pt-4">
                          <p className="text-sm text-slate-600">
                            Estimated debit
                          </p>
                          <p className="mt-1 text-lg font-bold tabular-nums">
                            {formatCurrency(totalDebit || 0)}
                          </p>
                        </div>
                      </div>

                      <button
                        className="inline-flex w-full items-center justify-center rounded-2xl bg-[#4341CD] px-6 py-4 text-base font-semibold text-white shadow-lg shadow-[#4341CD]/25 transition hover:bg-[#3836ae] disabled:opacity-60"
                        disabled={purchasing}
                        type="submit"
                      >
                        {purchasing
                          ? 'Processing payment...'
                          : 'Buy electricity'}
                      </button>

                      <p className="text-center text-[11px] leading-relaxed text-slate-400">
                        By continuing you agree to Blue&apos;s transaction terms
                        for this meter.
                      </p>
                    </div>
                  </div>
                </form>
              ) : null}

              {screen === 'amount' && receipt ? (
                <div className="mt-6 grid gap-5">
                  <div className="rounded-[28px] bg-[#17275A] p-6 text-white">
                    <p className="text-xs uppercase tracking-[0.25em] text-[#A9B8FF]">
                      Purchase complete
                    </p>
                    <h4 className="mt-3 text-3xl font-semibold">
                      Token delivered successfully.
                    </h4>
                    <p className="mt-3 max-w-2xl text-sm leading-7 text-[#D0D8FF]">
                      Your electricity is on its way. Keep the receipt below for
                      reference.
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-[28px] border border-[#D8DEFF] bg-[#F8F9FF] p-5">
                      <p className="text-xs uppercase tracking-[0.25em] text-[#6C73C9]">
                        Receipt
                      </p>
                      <div className="mt-4">
                        <PaymentDetailsCard
                          accent={receipt.status}
                          amount={formatCurrency(Number(receipt.amount))}
                          footer={receipt.provider}
                          identifier={receipt.receiver}
                          label="Meter number"
                          name={receipt.customer_name}
                        />
                      </div>
                      <div className="mt-4 space-y-4">
                        <div>
                          <p className="text-sm text-slate-500">Customer</p>
                          <p className="mt-1 font-semibold text-slate-950">
                            {receipt.customer_name}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-500">Units</p>
                          <p className="mt-1 font-semibold text-slate-950">
                            {receipt.units}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-500">Token</p>
                          <p className="mt-1 break-all font-semibold text-slate-950">
                            {receipt.token}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-500">Reference</p>
                          <p className="mt-1 font-semibold text-slate-950">
                            {receipt.payment_reference}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-[28px] border border-[#D8DEFF] bg-white p-5">
                      <p className="text-xs uppercase tracking-[0.25em] text-[#6C73C9]">
                        Wallet movement
                      </p>
                      <div className="mt-4 space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-500">Amount</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(Number(receipt.amount))}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-500">Service charge</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(Number(receipt.service_charge))}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-500">Balance before</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(
                              Number(receipt.balance_before ?? 0),
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-500">Balance after</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(Number(receipt.balance_after ?? 0))}
                          </span>
                        </div>
                      </div>

                      <button
                        className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[#4341CD] px-6 py-4 text-base font-semibold text-white transition hover:bg-[#3836ae]"
                        onClick={resetFlow}
                        type="button"
                      >
                        Start another purchase
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </section>
      ) : null}

      {screen === 'entry' ? (
        <section className="bg-white py-16 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16 lg:px-8">
            <div className="order-2 lg:order-1">
              <h2 className="text-[2rem] font-bold leading-[1.1] tracking-tight text-slate-950 sm:text-[2.4rem]">
                Discover{' '}
                <span className="italic text-[#4341CD]">BluePersonal</span>
                <sup className="-top-4 text-sm">TM</sup>
              </h2>
              <p className="mt-5 max-w-xl text-sm leading-7 text-slate-500 sm:text-[15px]">
                Designed with individuals in mind, BluePersonal offers a suite
                of features tailored to simplify your everyday payments. Whether
                you&apos;re sending money to friends, receiving money, paying
                bills, or buying electricity, BluePersonal empowers you to do it
                all on the go.
              </p>
              <Link
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#4341CD] hover:text-[#3836ae]"
                href="https://paymeblue.com/"
                target="_blank"
              >
                Learn more
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#4341CD]/10 text-[#4341CD]">
                  <svg
                    fill="none"
                    height="14"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="14"
                  >
                    <path d="M7 17l10-10M7 7h10v10" />
                  </svg>
                </span>
              </Link>
            </div>
            <div className="relative order-1 mx-auto flex w-full max-w-md justify-center lg:order-2">
              <div className="absolute inset-6 rounded-full bg-linear-to-br from-[#EEF2FF] via-[#E0E9FF] to-[#C9D6FF]" />
              <div className="relative w-full max-w-[280px] rounded-[42px] border border-white bg-white p-3 shadow-[0_40px_120px_rgba(27,36,84,0.18)]">
                <div className="rounded-[34px] bg-linear-to-b from-[#F4F6FF] to-white p-5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>9:41</span>
                    <span>Hi, Semira</span>
                  </div>
                  <div className="mt-4 rounded-2xl bg-linear-to-br from-[#4341CD] to-[#7B79F5] p-4 text-white">
                    <p className="text-[10px] uppercase tracking-widest text-white/70">
                      Wallet balance
                    </p>
                    <p className="mt-2 text-2xl font-bold">&#8358;1,248,000</p>
                    <p className="mt-1 text-[10px] text-white/70">
                      Blue ID: 2210123339
                    </p>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-[10px] font-medium text-slate-600">
                    <div className="rounded-xl bg-[#F2F4FF] py-3 text-center">
                      Send
                    </div>
                    <div className="rounded-xl bg-[#F2F4FF] py-3 text-center">
                      Receive
                    </div>
                    <div className="rounded-xl bg-[#F2F4FF] py-3 text-center">
                      Top up
                    </div>
                  </div>
                  <p className="mt-5 text-[11px] font-semibold text-slate-700">
                    Transactions
                  </p>
                  <div className="mt-2 space-y-2 text-[10px] text-slate-600">
                    <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 shadow-[0_6px_16px_rgba(27,36,84,0.06)]">
                      <span>Electricity &middot; EKEDC</span>
                      <span className="font-semibold text-rose-500">
                        &minus;&#8358;5,000
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 shadow-[0_6px_16px_rgba(27,36,84,0.06)]">
                      <span>Airtime &middot; MTN</span>
                      <span className="font-semibold text-rose-500">
                        &minus;&#8358;1,000
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {screen === 'entry' ? (
        <section className="bg-[#F5F7FF] py-16 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8">
            <div className="relative mx-auto flex w-full max-w-md justify-center">
              <div className="absolute inset-4 rounded-[40px] bg-linear-to-br from-[#0F1D4E] via-[#24347F] to-[#2C3E9E]" />
              <div className="relative w-full max-w-[280px] rounded-[42px] border border-white/20 bg-[#0B1538] p-3 text-white shadow-[0_40px_120px_rgba(11,21,56,0.45)]">
                <div className="rounded-[34px] bg-[#111D4C] p-5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-white/70">
                    <span>9:41</span>
                    <span>Business dashboard</span>
                  </div>
                  <div className="mt-4 rounded-2xl bg-white/6 p-4">
                    <p className="text-[10px] uppercase tracking-widest text-white/60">
                      Today&apos;s revenue
                    </p>
                    <p className="mt-2 text-2xl font-bold">&#8358;2,180,400</p>
                    <p className="mt-1 text-[10px] text-[#56E39F]">
                      +18.4% vs yesterday
                    </p>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-[10px] font-medium">
                    <div className="rounded-xl bg-white/6 p-3">
                      <p className="text-white/60">Vends</p>
                      <p className="mt-1 text-sm font-bold">482</p>
                    </div>
                    <div className="rounded-xl bg-white/6 p-3">
                      <p className="text-white/60">Meters</p>
                      <p className="mt-1 text-sm font-bold">126</p>
                    </div>
                  </div>
                  <p className="mt-5 text-[11px] font-semibold">Recent vends</p>
                  <div className="mt-2 space-y-2 text-[10px]">
                    <div className="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
                      <span className="text-white/80">
                        EKEDC &middot; 4501...
                      </span>
                      <span className="font-semibold text-[#56E39F]">
                        &#8358;12,000
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
                      <span className="text-white/80">
                        IKEDC &middot; 2210...
                      </span>
                      <span className="font-semibold text-[#56E39F]">
                        &#8358;8,500
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div>
              <h2 className="text-[2rem] font-bold leading-[1.1] tracking-tight text-slate-950 sm:text-[2.4rem]">
                Discover{' '}
                <span className="italic text-[#4341CD]">BlueBusiness</span>
                <sup className="-top-4 text-sm">TM</sup>
              </h2>
              <p className="mt-5 max-w-xl text-sm leading-7 text-slate-500 sm:text-[15px]">
                BlueBusiness offers a range of features tailored to streamline
                financial operations for businesses. Seamlessly manage incoming
                payments, track finances, and vend electricity for staff and
                tenants — all with Blue&apos;s all-in-one business manager.
              </p>
              <Link
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#4341CD] hover:text-[#3836ae]"
                href="https://paymeblue.com/"
                target="_blank"
              >
                Learn more
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#4341CD]/10 text-[#4341CD]">
                  <svg
                    fill="none"
                    height="14"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="14"
                  >
                    <path d="M7 17l10-10M7 7h10v10" />
                  </svg>
                </span>
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {screen === 'entry' ? (
        <section className="relative overflow-hidden bg-[#0F1D4E] py-16 text-white sm:py-20">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-[0.1]"
            style={{
              background:
                'repeating-conic-gradient(from -95deg at 10% 0%, rgba(255,255,255,0.95) 0deg 2deg, transparent 2deg 14deg)',
            }}
          />
          <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <h3 className="text-sm font-semibold uppercase tracking-[0.3em] text-[#A9B8FF]">
              What are you waiting for?
            </h3>
            <p className="mt-4 text-[1.8rem] font-bold leading-[1.15] sm:text-[2.2rem]">
              Simplify your life with seamless electricity purchases.
              <br />
              Get the Blue app now!
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Image
                  alt="Download on the App Store"
                  height={53}
                  src="/app-store.png"
                  width={159}
                />
              </Link>
              <Link
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Image
                  alt="Get it on Google Play"
                  height={53}
                  src="/google-play.png"
                  width={159}
                />
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      <footer className="bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 md:flex-row lg:px-8">
          <p>&copy; {new Date().getFullYear()} Blue. All rights reserved.</p>
          <div className="flex gap-6">
            <Link
              className="hover:text-slate-800"
              href="https://paymeblue.com/privacy-policy"
              target="_blank"
            >
              Privacy Policy
            </Link>
            <Link
              className="hover:text-slate-800"
              href="https://paymeblue.com/terms-and-conditions"
              target="_blank"
            >
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
