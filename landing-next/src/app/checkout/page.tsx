/**
 * Checkout Page - Redirect to Stripe
 * 
 * Query params: plan, segment, cycle, seats
 */

"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

export default function CheckoutPage() {
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const createCheckout = async () => {
      try {
        const plan = searchParams.get("plan");
        const segment = searchParams.get("segment");
        const cycle = searchParams.get("cycle") || "annual";
        const seats = parseInt(searchParams.get("seats") || "1");

        if (!plan || !segment) {
          setError("Missing required parameters");
          return;
        }

        const res = await fetch("/api/stripe/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan, segment, cycle, seats }),
        });

        if (!res.ok) {
          const data = await res.json();
          setError(data.error || "Failed to create checkout session");
          return;
        }

        const { url } = await res.json();
        window.location.href = url;
      } catch (err) {
        setError("Something went wrong. Please try again.");
        console.error(err);
      }
    };

    createCheckout();
  }, [searchParams]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-emerald-50">
      <div className="text-center p-8">
        {error ? (
          <div>
            <h1 className="text-2xl font-bold text-red-600 mb-4">Error</h1>
            <p className="text-gray-600 mb-6">{error}</p>
            <a
              href="/planes"
              className="inline-block px-6 py-3 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition"
            >
              Volver a planes
            </a>
          </div>
        ) : (
          <div>
            <Loader2 className="w-12 h-12 animate-spin text-orange-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-800 mb-2">
              Redirigiendo al checkout...
            </h1>
            <p className="text-gray-600">Un momento por favor</p>
          </div>
        )}
      </div>
    </div>
  );
}
