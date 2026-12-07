import { useEffect, useState } from "react";
import { getUserAccessGrants, peekUserAccess } from "../utils/userAccess";

export function useToolsAccess() {
  const peekedAdmin = peekUserAccess("admin");
  const peekedQuickConcept = peekUserAccess("quickconcept");
  const [ready, setReady] = useState(() => peekedAdmin !== null);
  const [isAdmin, setIsAdmin] = useState(() => peekedAdmin === true);
  const [hasQuickConcept, setHasQuickConcept] = useState(() => peekedQuickConcept === true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const grants = await getUserAccessGrants();
      if (cancelled) return;
      setIsAdmin(grants.admin === true);
      setHasQuickConcept(grants.quickconcept === true);
      setReady(true);
    }

    void load();

    function onAuthChange() {
      // LoggedInUserButton stays mounted across splash → login; re-fetch grants.
      setIsAdmin(peekUserAccess("admin") === true);
      setHasQuickConcept(peekUserAccess("quickconcept") === true);
      setReady(peekUserAccess("admin") !== null);
      void load();
    }

    window.addEventListener("sgf-auth-session-change", onAuthChange);
    return () => {
      cancelled = true;
      window.removeEventListener("sgf-auth-session-change", onAuthChange);
    };
  }, []);

  return {
    ready,
    isAdmin,
    hasQuickConcept,
    showToolsMenu: isAdmin,
  };
}
