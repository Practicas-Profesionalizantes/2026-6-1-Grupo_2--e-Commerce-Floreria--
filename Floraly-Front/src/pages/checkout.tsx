import { Navigate } from "react-router-dom";

import { useAuth } from "@/auth/auth-context";
import CheckoutClient from "./checkout-client";

export default function CheckoutPage() {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (!user) {
    return <Navigate to={`/login?callbackUrl=${encodeURIComponent("/checkout")}`} replace />;
  }

  if (user.role !== "Cliente") {
    return <Navigate to="/" replace />;
  }

  return <CheckoutClient />;
}