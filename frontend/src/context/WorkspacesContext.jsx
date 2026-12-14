import { createContext, useContext } from 'react';
import useApi from '../lib/useApi';
import { useSocketEvent } from './SocketContext';

const WorkspacesContext = createContext(null);
export function WorkspacesProvider({ children }) {
  const { data, loading, reload } = useApi('/workspaces');
  // Being added to or removed from a workspace changes the sidebar
  useSocketEvent('workspace:removed', () => reload({ silent: true }), [reload]);
  return <WorkspacesContext.Provider value={{ workspaces: data?.items || [], loading, reload }}>{children}</WorkspacesContext.Provider>;
}
export const useWorkspaces = () => useContext(WorkspacesContext);
