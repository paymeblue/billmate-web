export const APP_NAME = "Blue U-Mate Web";

export const APP_STORE_URL =
  "https://apps.apple.com/ng/app/paymeblue/id6452384963";
export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.roman_dev.blueMobile";

export const STORAGE_KEYS = {
  accessToken: "customerToken",
  refreshToken: "refreshToken",
  powerCheckout: "bluePowerCheckout",
  profile: "blueProfile",
  pendingMeter: "bluePendingMeter",
} as const;

export const TOKEN_QUERY_KEYS = ["token", "customerToken", "accessToken"] as const;
export const REFRESH_QUERY_KEYS = ["refreshToken"] as const;

export const NIGERIAN_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
] as const;

/**
 * `power_providers.locations` in Blue Personal uses "ABUJA" for AEDC, while the
 * UI state list uses "FCT". Map UI labels to the query string the API expects.
 */
const POWER_PROVIDERS_STATE_QUERY: Record<string, string> = {
  FCT: "Abuja",
};

export function stateParamForPowerProviders(uiState: string): string {
  return POWER_PROVIDERS_STATE_QUERY[uiState] ?? uiState;
}
