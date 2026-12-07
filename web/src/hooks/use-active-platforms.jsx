import { createContext, useContext } from 'react';

const ActivePlatformsContext = createContext(['tiktok']);

export function ActivePlatformsProvider({ platforms, children }) {
  return <ActivePlatformsContext.Provider value={platforms}>{children}</ActivePlatformsContext.Provider>;
}

export function useActivePlatforms() {
  return useContext(ActivePlatformsContext);
}
