import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-block font-semibold rounded-lg transition-all duration-300 cursor-pointer border-none text-center";

  const variants = {
    primary:
      "bg-blue-500 text-white hover:bg-blue-600 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-200",
    secondary:
      "bg-white text-blue-500 border-2 border-blue-500 hover:bg-blue-50",
  };

  const sizes = {
    sm: "px-4 py-2 text-sm",
    md: "px-6 py-3 text-base",
    lg: "px-8 py-4 text-lg",
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
