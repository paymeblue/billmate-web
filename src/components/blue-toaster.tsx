"use client";

import { Toaster } from "sonner";

export function BlueToaster() {
  return (
    <Toaster
      closeButton
      duration={4500}
      position="top-right"
      richColors={false}
      toastOptions={{
        unstyled: false,
        classNames: {
          toast:
            "!rounded-2xl !border !px-4 !py-3 !shadow-[0_20px_60px_rgba(15,23,78,0.18)] !text-[13.5px] !leading-relaxed !backdrop-blur-md",
          title: "!font-semibold !text-[14px] !tracking-[-0.005em]",
          description: "!text-[12.5px] !leading-5 !opacity-85",
          actionButton:
            "!bg-[#4341CD] !text-white !rounded-full !px-3 !py-1 !text-xs !font-semibold hover:!bg-[#3836ae]",
          cancelButton:
            "!bg-transparent !text-slate-500 !rounded-full !px-3 !py-1 !text-xs !font-medium hover:!text-slate-900",
          closeButton:
            "!border !border-white/30 !bg-white/80 !text-slate-600 hover:!text-slate-900 hover:!bg-white",
          success:
            "!bg-white !text-slate-900 !border-[#C9EADB] [&_[data-icon]]:!text-[#1F9D6B]",
          error:
            "!bg-white !text-slate-900 !border-[#F5C7CF] [&_[data-icon]]:!text-[#D14361]",
          info: "!bg-white !text-slate-900 !border-[#DDE2FF] [&_[data-icon]]:!text-[#4341CD]",
          warning:
            "!bg-white !text-slate-900 !border-[#FCDFB8] [&_[data-icon]]:!text-[#C97A14]",
          default:
            "!bg-white !text-slate-900 !border-[#DDE2FF] [&_[data-icon]]:!text-[#4341CD]",
        },
        style: {
          fontFamily: "var(--font-grotesque), sans-serif",
        },
      }}
    />
  );
}
