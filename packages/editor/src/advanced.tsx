import { createContext, type ReactNode, useContext, useMemo } from "react";

/** The sections of the Design tab a host asked to show under Advanced, by name. */
export const AdvancedContext = createContext<ReadonlySet<string> | undefined>(undefined);

/** Gives the block panel the names of the sections to show under Advanced. */
export function AdvancedProvider({
  advanced,
  children,
}: {
  advanced: readonly string[] | undefined;
  children: ReactNode;
}) {
  const set = useMemo(
    () => (advanced && advanced.length > 0 ? new Set(advanced) : undefined),
    [advanced],
  );
  return <AdvancedContext.Provider value={set}>{children}</AdvancedContext.Provider>;
}

/** The names of the sections shown under Advanced (none when the host gave no list). */
export function useAdvanced(): ReadonlySet<string> | undefined {
  return useContext(AdvancedContext);
}
