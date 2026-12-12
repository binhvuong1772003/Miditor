import { createContext, type ReactNode, useContext, useMemo } from "react";

/** A tab a host adds to the block panel, between Design and Advanced. */
export interface HostTab {
  /** What tells the tab apart; `design` and `advanced` are taken. */
  id: string;
  /** The words on the tab. */
  label: string;
  /** The sections it shows, by name: `props.background`, `props.border`, `props.effects`, `fields.<group>`. */
  sections: readonly string[];
}

/** Where a host asked the sections of a block panel to be shown. */
export interface Placement {
  tabs: readonly HostTab[];
  /** The id of the tab a section is shown in: `design` unless the host asked for another. */
  placeOf: (section: string) => string;
}

const NO_PLACEMENT: Placement = { tabs: [], placeOf: () => "design" };

export const PlacementContext = createContext<Placement>(NO_PLACEMENT);

/** Tells the block panel which tab each section goes in. */
export function PlacementProvider({
  advanced,
  tabs,
  children,
}: {
  advanced: readonly string[] | undefined;
  tabs: readonly HostTab[] | undefined;
  children: ReactNode;
}) {
  const value = useMemo<Placement>(() => {
    if (!advanced?.length && !tabs?.length) return NO_PLACEMENT;
    const places = new Map<string, string>();
    for (const section of advanced ?? []) places.set(section, "advanced");
    // A tab of the host's own wins over `advanced`.
    for (const tab of tabs ?? []) for (const section of tab.sections) places.set(section, tab.id);
    return { tabs: tabs ?? [], placeOf: (section) => places.get(section) ?? "design" };
  }, [advanced, tabs]);
  return <PlacementContext.Provider value={value}>{children}</PlacementContext.Provider>;
}

/** Which tab each section of the block panel is shown in. */
export function usePlacement(): Placement {
  return useContext(PlacementContext);
}
