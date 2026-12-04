import { featureFlags } from '../../config/featureFlags';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerMoveCard } from './tools/moveCard';
import { registerWriteComment } from './tools/writeComment';
import { registerCreateCard } from './tools/createCard';
import { registerCreateBoard } from './tools/createBoard';
import { registerCreateList } from './tools/createList';
import { registerEditDescription } from './tools/editDescription';
import { registerInviteToBoard } from './tools/inviteToBoard';
import { registerSearchCards } from './tools/searchCards';
import { registerSearchBoard } from './tools/searchBoard';
import { registerGetCard } from './tools/getCard';
import { registerGetStateTransitions } from './tools/getStateTransitions';
import { registerSetStateTransitions } from './tools/setStateTransitions';
import { registerGetStateTransitionRules } from './tools/getStateTransitionRules';
import { registerCopyStateTransitions } from './tools/copyStateTransitions';
import { registerCrmTools } from './tools/crm';
import { registerBoardTools } from './tools/boards';
import { registerQaTools } from './tools/qa';

// token is threaded through to every tool so each API call uses the correct
// credential — the env token for stdio mode, the request's Bearer token for HTTP mode.
export function registerMcpTools(server: McpServer, token: string): void {
  registerMoveCard(server, token);
  registerWriteComment(server, token);
  registerCreateCard(server, token);
  registerCreateBoard(server, token);
  registerCreateList(server, token);
  registerEditDescription(server, token);
  registerInviteToBoard(server, token);
  registerSearchCards(server, token);
  registerSearchBoard(server, token);
  registerGetCard(server, token);
  // State transitions are behind a feature flag (off in Backboard); only offer
  // the tools when the API behind them answers.
  if (featureFlags.STATE_TRANSITIONS_ENABLED) {
    registerGetStateTransitions(server, token);
    registerSetStateTransitions(server, token);
    registerGetStateTransitionRules(server, token);
    registerCopyStateTransitions(server, token);
  }
  // The CRM, with the same rules as the app (Backboard).
  registerCrmTools(server, token);
  // Finding boards and changing cards fully.
  registerBoardTools(server, token);
  // QA: add builds from templates, reports, statuses, results.
  registerQaTools(server, token);
}
