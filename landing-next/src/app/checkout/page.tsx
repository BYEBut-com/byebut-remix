/**
 * Checkout Page - Redirect to Stripe
 * 
 * Query params: plan, segment, cycle, seats
 */

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import CheckoutContent from "./CheckoutContent";

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-emerald-50">
          <div className="text-center p-8">
            <Loader2 className="w-12 h-12 animate-spin text-orange-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-800 mb-2">
              Cargando...
            </h1>
            <p className="text-gray-600">Un momento por favor</p>
          </div>
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
