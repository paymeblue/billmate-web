export type PowerProvider = {
  id: string;
  name: string;
  slug: string;
};

export type VerifyMeterPayload = {
  meter_type: string;
  receiver: string;
  provider_id: string;
};

export type MeterVerificationResponse = {
  transaction_id: string;
  customer_name: string;
  customer_info: string;
  minimum_amount: number;
  service_charge: number;
  receiver: string;
  provider: string;
  status: string;
  meter_type: string;
  created_at: string;
};

export type VendPowerPayload = {
  transaction_id: string;
  amount: string;
  passcode: string;
};

export type VendPowerResponse = {
  transaction_id: string;
  customer_name: string;
  customer_info: string;
  units: string;
  receiver: string;
  provider: string;
  token: string;
  payment_reference: string;
  status: string;
  amount: number;
  service_charge: number;
  meter_type: string;
  created_at: string;
  balance_before?: number;
  balance_after?: number;
  kct_1?: string;
  kct_2?: string;
};

const DISCO_TARIFFS: Record<
  string,
  {
    prepaid: number;
    postpaid: number;
  }
> = {
  abuja: { prepaid: 209, postpaid: 214 },
  aba: { prepaid: 201, postpaid: 206 },
  benin: { prepaid: 214, postpaid: 219 },
  eko: { prepaid: 224, postpaid: 229 },
  enugu: { prepaid: 208, postpaid: 213 },
  ibadan: { prepaid: 212, postpaid: 217 },
  ikeja: { prepaid: 225, postpaid: 230 },
  jos: { prepaid: 198, postpaid: 203 },
  kaduna: { prepaid: 206, postpaid: 211 },
  kano: { prepaid: 204, postpaid: 209 },
  portharcourt: { prepaid: 214, postpaid: 219 },
  yola: { prepaid: 198, postpaid: 203 },
  default: { prepaid: 210, postpaid: 215 },
};

/** Buypower / NERC slug (uppercase) → internal disco tariff row */
const PROVIDER_SLUG_TO_DISCO: Record<string, keyof typeof DISCO_TARIFFS> = {
  AEDC: "abuja",
  IKEDC: "ikeja",
  EKEDC: "eko",
  IBEDC: "ibadan",
  KEDC: "kano",
  KAEDC: "kaduna",
  JEDC: "jos",
  BEDC: "benin",
  EEDC: "enugu",
  PHEDC: "portharcourt",
  APLE: "aba",
  YEDC: "yola",
};

const BAND_TARIFFS: Record<string, number> = {
  A: 235,
  B: 188,
  C: 155,
  D: 115,
  E: 92,
};

export const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amount);

export const formatNumber = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 2,
  }).format(amount);

const getDiscoKey = (providerSlug: string) => {
  const normalized = providerSlug.toLowerCase().replace(/[^a-z]/g, "");
  return Object.keys(DISCO_TARIFFS).find(
    (key) => key !== "default" && normalized.includes(key),
  );
};

/**
 * e.g. "AEDC (Abuja Electricity Distribution Company)" → "AEDC"
 */
export function inferProviderSlugFromProviderName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return "";
  }
  const paren = trimmed.match(/^([A-Za-z]{2,8})\s*\(/);
  if (paren) {
    return paren[1].toUpperCase();
  }
  const word = trimmed.match(/^([A-Za-z]{2,8})\b/);
  return word ? word[1].toUpperCase() : "";
}

export const getEstimatedTariff = ({
  providerSlug,
  meterType,
  customerInfo,
}: {
  providerSlug: string;
  meterType: string;
  customerInfo?: string;
}) => {
  const band = customerInfo?.match(/band\s*([abcde])/i)?.[1]?.toUpperCase();
  if (band && BAND_TARIFFS[band]) {
    return BAND_TARIFFS[band];
  }

  const slugKey = providerSlug.trim().toUpperCase();
  const mapped = PROVIDER_SLUG_TO_DISCO[slugKey];
  if (mapped && DISCO_TARIFFS[mapped]) {
    const tariff = DISCO_TARIFFS[mapped];
    return meterType === "postpaid" ? tariff.postpaid : tariff.prepaid;
  }

  const discoKey = getDiscoKey(providerSlug) ?? "default";
  const tariff = DISCO_TARIFFS[discoKey];
  return meterType === "postpaid" ? tariff.postpaid : tariff.prepaid;
};

export function computeTariffEstimate({
  amount,
  providerSlug,
  meterType,
  customerInfo,
}: {
  amount: number;
  providerSlug: string;
  meterType: string;
  customerInfo?: string;
}) {
  const ratePerKwh = getEstimatedTariff({
    providerSlug,
    meterType,
    customerInfo,
  });
  const estimatedKwh = estimateKwh({
    amount,
    providerSlug,
    meterType,
    customerInfo,
  });
  return { ratePerKwh, estimatedKwh };
}

export const estimateKwh = ({
  amount,
  providerSlug,
  meterType,
  customerInfo,
}: {
  amount: number;
  providerSlug: string;
  meterType: string;
  customerInfo?: string;
}) => {
  if (!amount || amount <= 0) {
    return 0;
  }

  const tariff = getEstimatedTariff({ providerSlug, meterType, customerInfo });
  return amount / tariff;
};

export const maskToken = (value: string) => {
  if (!value) {
    return "";
  }

  if (value.length <= 12) {
    return value;
  }

  return `${value.slice(0, 6)}...${value.slice(-4)}`;
};
