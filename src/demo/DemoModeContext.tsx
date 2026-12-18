import React, { createContext, useContext } from 'react';

interface DemoModeContextValue {
  isDemoMode: boolean;
  demoUsername?: string;
}

const DemoModeContext = createContext<DemoModeContextValue>({
  isDemoMode: false,
});

export const DemoModeProvider: React.FC<{
  value: DemoModeContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>
);

export function useDemoModeFlag(): DemoModeContextValue {
  return useContext(DemoModeContext);
}
