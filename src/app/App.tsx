import { RouterProvider } from "react-router";
import { router } from "./routes";
import { Toaster } from "./components/ui/sonner";
import { useEffect, useState } from "react";
import { initFromDB } from "./lib/db";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "./components/ui/button";

export default function App() {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadData = () => {
    setReady(false);
    setLoadError("");
    initFromDB()
      .catch((err) => {
        console.error("Database initialization failed:", err);
        setLoadError(
          err instanceof Error
            ? err.message
            : "FINS could not connect to the database.",
        );
      })
      .finally(() => setReady(true));
  };

  useEffect(() => {
    loadData();
  }, []);

  // Disable browser inspect / DevTools access
  useEffect(() => {
    const blockContext = (e: MouseEvent) => e.preventDefault();

    const blockKeys = (e: KeyboardEvent) => {
      // F12
      if (e.key === 'F12') { e.preventDefault(); return; }
      // Ctrl+Shift+I / Ctrl+Shift+J / Ctrl+Shift+C (DevTools)
      if (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase())) { e.preventDefault(); return; }
      // Ctrl+U (View Source)
      if (e.ctrlKey && e.key.toUpperCase() === 'U') { e.preventDefault(); return; }
      // Ctrl+S (Save page)
      if (e.ctrlKey && e.key.toUpperCase() === 'S') { e.preventDefault(); return; }
    };

    document.addEventListener('contextmenu', blockContext);
    document.addEventListener('keydown', blockKeys);

    return () => {
      document.removeEventListener('contextmenu', blockContext);
      document.removeEventListener('keydown', blockKeys);
    };
  }, []);

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-border border-t-primary" />
          <p className="text-sm text-muted-foreground">Loading FINS data…</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50">
            <AlertCircle className="h-6 w-6 text-rose-600" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">
            Database connection failed
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            FINS did not load local fallback records because they could be stale.
            Check Supabase access, then retry.
          </p>
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-left text-xs text-slate-600">
            {loadError}
          </div>
          <Button onClick={loadData} className="mt-6">
            <RefreshCw className="mr-2 h-4 w-4" />
            Retry connection
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
}
