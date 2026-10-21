"use client";

/**
 * Root Protected Layout — Enterprise Auth & Back-Button Guard.
 *
 * Prevents unauthenticated access and ensures that pressing the browser's
 * 'Back' button after logout immediately bounces the user back to /login
 * even if restored from the browser's in-memory Back-Forward Cache (bfcache).
 */
import { useEffect } from "react";
import { fetchMe } from "@/features/auth/api/authApi";
import { SessionExpiryModal } from "@/components/auth/SessionExpiryModal";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  useEffect(() => {
    // 1. Verify session on mount
    fetchMe().catch(() => {
      window.location.replace("/login");
    });

    // 2. Intercept bfcache page restoration on browser 'Back' button press
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        fetchMe().catch(() => {
          window.location.replace("/login");
        });
      }
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  return (
    <>
      <SessionExpiryModal />
      {children}
    </>
  );
}
