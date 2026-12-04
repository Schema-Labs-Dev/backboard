import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { apiCall } from '../apiClient';

export function registerInviteToBoard(server: McpServer, token: string): void {
  server.registerTool(
    'invite_to_board',
    {
      description: 'Invite a user to a board by email. Requires the token holder to be a board admin.',
      inputSchema: {
        boardId: z.string().describe('ID of the board to invite the user to'),
        email: z.email().describe('Email address of the user to invite'),
        role: z
          .enum(['member', 'observer'])
          .optional()
          .describe('Role to assign; defaults to "member"'),
      },
    },
    async ({ boardId, email, role }) => {
      // The API adds workspace members by user id: find the person by email
      // in the board's workspace first.
      const board = await apiCall<{ data?: { workspace_id?: string; workspaceId?: string } }>({ method: 'GET', path: `/api/v1/boards/${boardId}`, token });
      if ('error' in board) return { content: [{ type: 'text', text: `Error: ${board.error.name}` }], isError: true };
      const workspaceId = board.data.data?.workspace_id ?? board.data.data?.workspaceId;
      const members = await apiCall<{ data?: { userId?: string; user_id?: string; email?: string }[] }>({ method: 'GET', path: `/api/v1/workspaces/${workspaceId}/members`, token });
      if ('error' in members) return { content: [{ type: 'text', text: `Error: ${members.error.name}` }], isError: true };
      const person = (members.data.data ?? []).find((m) => m.email?.toLowerCase() === email.toLowerCase());
      if (!person) {
        return { content: [{ type: 'text', text: `Error: ${email} is not a member of this workspace. Invite them to the workspace first.` }], isError: true };
      }
      const result = await apiCall<{ data: unknown }>({
        method: 'POST',
        path: `/api/v1/boards/${boardId}/members`,
        body: { userId: person.userId ?? person.user_id, role: role === 'observer' ? 'MEMBER' : (role ?? 'member').toUpperCase() },
        token,
      });

      if ('error' in result) {
        // Surface structured error (e.g. current-user-is-not-admin) without crashing
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: result.error }),
            },
          ],
          isError: true,
        };
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(result.data) }],
      };
    }
  );
}
