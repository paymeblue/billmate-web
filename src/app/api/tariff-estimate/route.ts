import { NextResponse } from "next/server";
import { computeTariffEstimate } from "@/lib/power";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      amount?: unknown;
      providerSlug?: unknown;
      meterType?: unknown;
      customerInfo?: unknown;
    };

    const providerSlug =
      typeof body.providerSlug === "string" ? body.providerSlug.trim() : "";
    const meterType =
      typeof body.meterType === "string" ? body.meterType.trim() : "";
    const customerInfo =
      typeof body.customerInfo === "string" ? body.customerInfo : undefined;
    const amount = Number(body.amount);

    if (!providerSlug || !meterType) {
      return NextResponse.json(
        { message: "providerSlug and meterType are required" },
        { status: 400 },
      );
    }

    const { ratePerKwh, estimatedKwh } = computeTariffEstimate({
      amount: Number.isFinite(amount) ? amount : 0,
      providerSlug,
      meterType,
      customerInfo,
    });

    return NextResponse.json({
      data: {
        ratePerKwh,
        estimatedKwh,
        currency: "NGN",
      },
    });
  } catch {
    return NextResponse.json(
      { message: "Unable to compute tariff estimate" },
      { status: 500 },
    );
  }
}
