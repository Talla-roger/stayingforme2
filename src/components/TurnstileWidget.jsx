import { useEffect, useRef } from "react";

const SCRIPT_ID = "cloudflare-turnstile-api";

export default function TurnstileWidget({ siteKey, onToken }) {
  const containerRef = useRef(null);
  const callbackRef = useRef(onToken);

  useEffect(() => { callbackRef.current = onToken; }, [onToken]);

  useEffect(() => {
    if (!siteKey || !containerRef.current) return undefined;
    let widgetId;
    let cancelled = false;

    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: token => callbackRef.current?.(token),
        "expired-callback": () => callbackRef.current?.(""),
        "error-callback": () => callbackRef.current?.(""),
        theme: "light",
      });
    };

    let script = document.getElementById(SCRIPT_ID);
    if (window.turnstile) renderWidget();
    else if (script) script.addEventListener("load", renderWidget, { once: true });
    else {
      script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.addEventListener("load", renderWidget, { once: true });
      script.addEventListener("error", () => callbackRef.current?.(""), { once: true });
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey]);

  return <div ref={containerRef} className="turnstile-widget" aria-label="Vérification anti-robot" />;
}
