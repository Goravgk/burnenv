import { Analytics } from '@vercel/analytics/react';
import CreateSecret from "./pages/CreateSecret";
import ViewSecret from "./pages/ViewSecret";

const SECRET_ROUTE_REGEX =
  /^\/s\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

function App() {
  const pathname = window.location.pathname;
  const secretMatch = pathname.match(SECRET_ROUTE_REGEX);

  let page;

  if (pathname === "/") {
    page = <CreateSecret />;
  } else if (secretMatch) {
    page = <ViewSecret secretId={secretMatch[1]} />;
  } else {
    page = (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <h2 className="text-3xl font-bold text-zinc-100">404</h2>
        <p className="mt-3 text-sm text-zinc-400">
          This page doesn't exist.
        </p>
        <a
          href="/"
          className="mt-6 rounded-lg border border-zinc-700 px-5 py-2.5 text-sm text-zinc-200 transition hover:border-emerald-500 hover:text-emerald-400"
        >
          Back to Burnenv
        </a>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#161920] text-zinc-100">
      <header className="w-full border-b border-white/[0.08] bg-[#161920]/90 backdrop-blur-md">
        <div className="flex w-full items-center justify-between px-6 py-4 sm:px-8">
          <a href="/" className="text-lg font-semibold tracking-tight text-white">
            Burnenv<span className="text-emerald-400">.</span>
          </a>
        </div>
      </header>

      <main className="mx-auto min-w-0 w-full max-w-[760px] flex-1 px-5 pt-6 pb-12 sm:px-8 sm:pt-8">
        {page}
      </main>

      <footer className="w-full border-t border-white/[0.08]">
        <div className="flex w-full items-center justify-between px-6 py-5 text-xs text-zinc-400 sm:px-8">
          <p>© {new Date().getFullYear()} Burnenv</p>
        </div>
      </footer>
      <Analytics />
    </div>
  );
}

export default App;
