// Thin holder around the Socket.IO server so services can emit without importing the socket layer.
let io = null;
module.exports = {
  setIO: (instance) => { io = instance; },
  getIO: () => io,
  toUser: (userId, event, payload) => io?.to(`user:${userId}`).emit(event, payload),
  toWorkspace: (workspaceId, event, payload) => io?.to(`ws:${workspaceId}`).emit(event, payload),
  // Force-remove a user's sockets from a workspace room (after removal from the workspace)
  leaveWorkspace: async (userId, workspaceId) => {
    if (!io) return;
    const sockets = await io.in(`user:${userId}`).fetchSockets();
    sockets.forEach((s) => s.leave(`ws:${workspaceId}`));
  },
  disconnectUser: async (userId) => { if (io) io.in(`user:${userId}`).disconnectSockets(true); },
};
