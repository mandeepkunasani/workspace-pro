import { useNavigate, useParams } from 'react-router-dom';
import { FolderKanban, Users, Activity, BarChart3, MessageSquare, Settings } from 'lucide-react';
import useApi from '../../../lib/useApi';
import { can, ROLE_LABEL } from '../../../lib/format';
import { useSocketEvent, useWorkspaceRoom } from '../../../context/SocketContext';
import { Badge, ErrorState, PageHeader, Skeleton, Tabs, AvatarStack } from '../../../components/ui';
import ProjectsTab from './ProjectsTab';
import MembersTab from './MembersTab';
import ActivityTab from './ActivityTab';
import AnalyticsTab from './AnalyticsTab';
import ChatTab from './ChatTab';
import SettingsTab from './SettingsTab';

export default function WorkspacePage() {
  const { workspaceId, tab = 'projects' } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, reload, setData } = useApi(`/workspaces/${workspaceId}`);
  useWorkspaceRoom(workspaceId);
  useSocketEvent('workspace:updated', (ws) => ws.id === workspaceId && setData((d) => ({ workspace: { ...d.workspace, ...ws } })), [workspaceId]);
  useSocketEvent('member:added', () => reload({ silent: true }), [reload]);
  useSocketEvent('member:updated', () => reload({ silent: true }), [reload]);
  useSocketEvent('member:removed', () => reload({ silent: true }), [reload]);
  useSocketEvent('workspace:deleted', ({ id }) => id === workspaceId && navigate('/dashboard'), [workspaceId]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-9 w-72" /><Skeleton className="h-5 w-96" /><Skeleton className="mt-6 h-64" /></div>;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const ws = data.workspace;
  const role = ws.myRole;

  const tabs = [
    { value: 'projects', label: 'Projects', icon: FolderKanban, count: ws._count.projects },
    { value: 'members', label: 'Members', icon: Users, count: ws.members.length },
    { value: 'activity', label: 'Activity', icon: Activity },
    { value: 'analytics', label: 'Analytics', icon: BarChart3 },
    { value: 'chat', label: 'Chat', icon: MessageSquare },
    ...(can(role, 'ADMIN') ? [{ value: 'settings', label: 'Settings', icon: Settings }] : []),
  ];
  const props = { workspace: ws, role, reload };

  return (
    <>
      <PageHeader title={ws.name} description={ws.description}
        actions={<div className="flex items-center gap-3"><AvatarStack users={ws.members.map((m) => m.user)} /><Badge tone="outline">{ROLE_LABEL[role]}</Badge><Badge tone={ws.ownerPlan.code === 'FREE' ? 'neutral' : 'marigold'}>{ws.ownerPlan.name}</Badge></div>} />
      <Tabs tabs={tabs} value={tab} onChange={(t) => navigate(`/workspaces/${workspaceId}${t === 'projects' ? '' : `/${t}`}`)} />
      <div className="pt-6">
        {tab === 'projects' && <ProjectsTab {...props} />}
        {tab === 'members' && <MembersTab {...props} />}
        {tab === 'activity' && <ActivityTab {...props} />}
        {tab === 'analytics' && <AnalyticsTab {...props} />}
        {tab === 'chat' && <ChatTab {...props} />}
        {tab === 'settings' && can(role, 'ADMIN') && <SettingsTab {...props} />}
      </div>
    </>
  );
}
