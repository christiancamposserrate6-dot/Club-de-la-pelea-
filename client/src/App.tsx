import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense, useEffect } from "react";
import { toast } from "sonner";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { loginErrorMessage } from "./const";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

const Setup = lazy(() => import("./pages/Setup"));
const Control = lazy(() => import("./pages/Control"));
const Tv = lazy(() => import("./pages/Tv"));
const Stats = lazy(() => import("./pages/Stats"));
const Settings = lazy(() => import("./pages/Settings"));
const Admin = lazy(() => import("./pages/Admin"));

function Router() {
  return (
    <Suspense fallback={<div className="stage-bg min-h-screen" />}>
      <Switch>
        <Route path={"/"} component={Home} />
        <Route path={"/nueva"} component={Setup} />
        <Route path={"/control/:id"} component={Control} />
        <Route path={"/tv/:id"} component={Tv} />
        <Route path={"/estadisticas"} component={Stats} />
        <Route path={"/configuracion"} component={Settings} />
        <Route path={"/admin"} component={Admin} />
        <Route path={"/404"} component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  useEffect(() => {
    const message = loginErrorMessage();
    if (message) toast.error(message);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster theme="dark" position="top-center" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
