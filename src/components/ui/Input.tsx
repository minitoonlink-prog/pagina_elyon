import { InputHTMLAttributes, forwardRef } from "react";
import clsx from "clsx";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={clsx(
          "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-vino focus:ring-1 focus:ring-vino",
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";
