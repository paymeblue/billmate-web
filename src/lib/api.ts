"use client";

import axios, { AxiosHeaders } from "axios";
import { STORAGE_KEYS } from "@/lib/constants";

const baseURL = process.env.NEXT_PUBLIC_API_BASE_URL;

export const api = axios.create({
  baseURL,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

const getStorageValue = (key: string) => {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage.getItem(key);
};

const attachToken = (headers?: AxiosHeaders) => {
  const accessToken = getStorageValue(STORAGE_KEYS.accessToken);
  const nextHeaders = headers ?? new AxiosHeaders();

  if (accessToken) {
    nextHeaders.set("Authorization", `Bearer ${accessToken}`);
  }

  return nextHeaders;
};

api.interceptors.request.use((config) => {
  const nextHeaders =
    config.headers instanceof AxiosHeaders
      ? config.headers
      : new AxiosHeaders(config.headers);

  config.headers = attachToken(nextHeaders);
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const refreshToken = getStorageValue(STORAGE_KEYS.refreshToken);

    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      refreshToken &&
      baseURL
    ) {
      originalRequest._retry = true;

      try {
        const { data } = await axios.post(`${baseURL}/users/refreshtoken`, {
          refreshToken,
        });

        const nextAccessToken = data?.data?.token?.accessToken;
        if (nextAccessToken && typeof window !== "undefined") {
          window.localStorage.setItem(STORAGE_KEYS.accessToken, nextAccessToken);
          const retryHeaders =
            originalRequest.headers instanceof AxiosHeaders
              ? originalRequest.headers
              : new AxiosHeaders(originalRequest.headers);

          originalRequest.headers = attachToken(retryHeaders);
          return api(originalRequest);
        }
      } catch {
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(STORAGE_KEYS.accessToken);
          window.localStorage.removeItem(STORAGE_KEYS.refreshToken);
        }
      }
    }

    return Promise.reject(error);
  },
);
