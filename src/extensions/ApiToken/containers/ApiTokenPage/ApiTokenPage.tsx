// ApiTokenPage — lists the current user's API tokens with create and revoke actions.
import { useState } from 'react';
import {
  useListTokensQuery,
  useCreateTokenMutation,
  useRevokeTokenMutation,
  type ApiTokenItem,
  type CreateTokenBody,
} from '../../apiToken.slice';
import translations from '../../translations/en.json';
import GenerateTokenModal from './GenerateTokenModal';
import TokenCreatedModal from './TokenCreatedModal';
import RevokeTokenDialog from './RevokeTokenDialog';
import Spinner from '~/common/components/Spinner';
import Button from '~/common/components/Button';

export default function ApiTokenPage() {
  const { data: tokens, isLoading } = useListTokensQuery();
  const [createToken, { isLoading: isCreating }] = useCreateTokenMutation();
  const [revokeToken, { isLoading: isRevoking }] = useRevokeTokenMutation();

  const [showGenerate, setShowGenerate] = useState(false);
  const [newRawToken, setNewRawToken] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiTokenItem | null>(null);

  const handleGenerate = async (body: CreateTokenBody) => {
    const result = await createToken(body).unwrap();
    setShowGenerate(false);
    setNewRawToken(result.data.token);
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    await revokeToken(revokeTarget.id).unwrap();
    setRevokeTarget(null);
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return null;
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-base">Connect your AI</h1>
          <p className="mt-1 text-sm text-subtle">Let Claude, Cursor or Copilot work in Backboard for you. It acts as you, with your permissions.</p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={() => {
            setShowGenerate(true);
          }}
        >
          {translations['ApiTokenPage.generateButton']}
        </Button>
      </div>

      <ConnectAgentPanel />

      <div className="mb-3 mt-10">
        <h2 className="text-[15px] font-semibold text-base">Your tokens</h2>
        <p className="mt-0.5 text-[13px] text-subtle">Each token is shown once when you create it. Revoke one and anything using it stops at once.</p>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-blue-500" />
        </div>
      ) : !tokens || tokens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border-strong px-5 py-8 text-center text-sm text-subtle">No tokens yet. Generate one to connect an agent.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-bg-surface">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-bg-overlay/50 text-[11px] uppercase tracking-[0.06em]">
                <th className="px-4 py-2.5 text-left font-semibold text-subtle">
                  {translations['ApiTokenPage.tableNameCol']}
                </th>
                <th className="px-4 py-2.5 text-left font-semibold text-subtle">
                  {translations['ApiTokenPage.tablePrefixCol']}
                </th>
                <th className="px-4 py-2.5 text-left font-semibold text-subtle">
                  {translations['ApiTokenPage.tableCreatedCol']}
                </th>
                <th className="px-4 py-2.5 text-left font-semibold text-subtle">
                  {translations['ApiTokenPage.tableLastUsedCol']}
                </th>
                <th className="px-4 py-2.5 text-left font-semibold text-subtle">
                  {translations['ApiTokenPage.tableExpiresCol']}
                </th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {tokens.map((token) => (
                <tr key={token.id} className="border-b border-border/50 hover:bg-bg-surface/30">
                  <td className="px-4 py-3 font-medium text-base">{token.name}</td>
                  <td className="px-4 py-3 font-mono text-subtle">{token.prefix}…</td>
                  <td className="px-4 py-3 text-muted">{formatDate(token.createdAt)}</td>
                  <td className="px-4 py-3 text-muted">
                    {token.lastUsedAt
                      ? formatDate(token.lastUsedAt)
                      : translations['ApiTokenPage.noLastUsed']}
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {token.expiresAt
                      ? formatDate(token.expiresAt)
                      : translations['ApiTokenPage.neverExpires']}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setRevokeTarget(token);
                      }}
                      className="!text-danger hover:!bg-danger/10"
                    >
                      {translations['ApiTokenPage.revokeButton']}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showGenerate && (
        <GenerateTokenModal
          onSubmit={handleGenerate}
          onCancel={() => {
            setShowGenerate(false);
          }}
          isLoading={isCreating}
        />
      )}

      {newRawToken && (
        <TokenCreatedModal
          rawToken={newRawToken}
          onDone={() => {
            setNewRawToken(null);
          }}
        />
      )}

      {revokeTarget && (
        <RevokeTokenDialog
          tokenName={revokeTarget.name}
          onConfirm={handleRevoke}
          onCancel={() => {
            setRevokeTarget(null);
          }}
          isLoading={isRevoking}
        />
      )}
    </div>
  );
}

/** Apps that can connect, how, and the exact steps. */
type Client = {
  id: string;
  name: string;
  logo: string;
  color: string;
  status: 'ready' | 'soon';
  blurb: string;
  steps: string[];
  snippet?: (url: string) => string;
  snippetLabel?: string;
};

const CLIENTS: Client[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    logo: '/brands/claude.svg',
    color: '#D97757',
    status: 'ready',
    blurb: 'In the terminal. One command.',
    steps: ['Generate a token below and copy it.', 'Run the command in your terminal, with your token in place of YOUR_TOKEN.', 'Start Claude Code and run /mcp: "backboard" shows as connected.'],
    snippetLabel: 'Terminal',
    snippet: (url) => `claude mcp add --transport http backboard ${url} \\\n  --header "Authorization: Bearer YOUR_TOKEN"`,
  },
  {
    id: 'claude-desktop',
    name: 'Claude Desktop',
    logo: '/brands/claude.svg',
    color: '#D97757',
    status: 'ready',
    blurb: 'The Claude app on Mac or Windows.',
    steps: [
      'Generate a token below and copy it.',
      'In Claude, open Settings → Developer → Edit Config.',
      'Paste this into claude_desktop_config.json (merge it with any servers already there) and put your token in.',
      'Quit and reopen Claude. Backboard appears under the tools icon in a new chat.',
    ],
    snippetLabel: 'claude_desktop_config.json',
    snippet: (url) => JSON.stringify({ mcpServers: { backboard: { command: 'npx', args: ['-y', 'mcp-remote', url, '--header', 'Authorization: Bearer YOUR_TOKEN'] } } }, null, 2),
  },
  {
    id: 'cursor',
    name: 'Cursor',
    logo: '/brands/cursor.svg',
    color: '#111111',
    status: 'ready',
    blurb: 'Agent mode in the editor.',
    steps: ['Generate a token below and copy it.', 'Open Cursor Settings → MCP & Integrations → Add custom MCP (or edit ~/.cursor/mcp.json).', 'Paste this, put your token in, and save. The server turns green when connected.'],
    snippetLabel: '~/.cursor/mcp.json',
    snippet: (url) => JSON.stringify({ mcpServers: { backboard: { url, headers: { Authorization: 'Bearer YOUR_TOKEN' } } } }, null, 2),
  },
  {
    id: 'vscode',
    name: 'VS Code · Copilot',
    logo: '/brands/githubcopilot.svg',
    color: '#111111',
    status: 'ready',
    blurb: 'GitHub Copilot agent mode.',
    steps: ['Generate a token below and copy it.', 'In your project create .vscode/mcp.json (or run "MCP: Add Server").', 'Paste this, put your token in, then press Start above the server in the file.'],
    snippetLabel: '.vscode/mcp.json',
    snippet: (url) => JSON.stringify({ servers: { backboard: { type: 'http', url, headers: { Authorization: 'Bearer YOUR_TOKEN' } } } }, null, 2),
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    logo: '/brands/windsurf.svg',
    color: '#0B6E62',
    status: 'ready',
    blurb: 'Cascade in Windsurf.',
    steps: ['Generate a token below and copy it.', 'Open Windsurf Settings → Cascade → MCP servers → View raw config (~/.codeium/windsurf/mcp_config.json).', 'Paste this, put your token in, save and refresh the server list.'],
    snippetLabel: 'mcp_config.json',
    snippet: (url) => JSON.stringify({ mcpServers: { backboard: { serverUrl: url, headers: { Authorization: 'Bearer YOUR_TOKEN' } } } }, null, 2),
  },
  {
    id: 'gemini',
    name: 'Gemini CLI',
    logo: '/brands/googlegemini.svg',
    color: '#8E75B2',
    status: 'ready',
    blurb: 'Google\'s terminal agent.',
    steps: ['Generate a token below and copy it.', 'Open ~/.gemini/settings.json.', 'Add this under mcpServers, put your token in, then run /mcp in Gemini CLI to check.'],
    snippetLabel: '~/.gemini/settings.json',
    snippet: (url) => JSON.stringify({ mcpServers: { backboard: { httpUrl: url, headers: { Authorization: 'Bearer YOUR_TOKEN' } } } }, null, 2),
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    logo: '/brands/openai.svg',
    color: '#111111',
    status: 'soon',
    blurb: 'Custom connectors in ChatGPT.',
    steps: [
      'ChatGPT adds MCP apps by sign-in (OAuth), not by pasting a token, so it needs a "Sign in with Backboard" step that is being built.',
      'Once it\'s live: ChatGPT → Settings → Apps & Connectors → Advanced → Developer mode, then Create, paste the server URL, and sign in with your Backboard account.',
    ],
  },
  {
    id: 'claude-web',
    name: 'Claude.ai (web)',
    logo: '/brands/claude.svg',
    color: '#D97757',
    status: 'soon',
    blurb: 'Custom connectors on claude.ai.',
    steps: [
      'Claude on the web adds custom connectors by sign-in (OAuth) too. Until that\'s live, use Claude Desktop above: it works today.',
      'Once it\'s live: Settings → Connectors → Add custom connector, paste the server URL, and sign in with Backboard.',
    ],
  },
];

function BrandLogo({ src, color, size = 22 }: { src: string; color: string; size?: number }) {
  // Single-colour brand marks (Simple Icons), drawn in the brand's colour.
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 dark:!bg-white"
      style={{ width: size, height: size, backgroundColor: color, WebkitMask: `url(${src}) center / contain no-repeat`, mask: `url(${src}) center / contain no-repeat` }}
    />
  );
}

/** Connect Claude, Cursor, Copilot… to Backboard's MCP server, with guides. */
function ConnectAgentPanel() {
  const url = `${window.location.origin}/api/mcp`;
  const [pick, setPick] = useState('claude-code');
  const [copied, setCopied] = useState<string | null>(null);
  const client = CLIENTS.find((c) => c.id === pick)!;
  const copy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };
  const ready = CLIENTS.filter((c) => c.status === 'ready');
  const soon = CLIENTS.filter((c) => c.status === 'soon');

  const AppButton = ({ c }: { c: Client }) => (
    <button
      type="button"
      onClick={() => setPick(c.id)}
      aria-pressed={pick === c.id}
      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${pick === c.id ? 'bg-bg-overlay' : 'hover:bg-bg-overlay/60'}`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-surface">
        <BrandLogo src={c.logo} color={c.color} size={18} />
      </span>
      <span className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${c.status === 'soon' ? 'text-muted' : 'text-base'}`}>{c.name}</span>
      {c.status === 'soon' ? <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-subtle">Soon</span> : null}
    </button>
  );

  return (
    <>
      {/* How it works, in three steps. */}
      <ol className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          ['Generate a token', 'It works as your key. Keep it private.'],
          ['Pick your app', 'Claude, Cursor, Copilot and more.'],
          ['Paste the config', 'Your AI can now work in Backboard.'],
        ].map(([title, hint], i) => (
          <li key={title} className="flex items-start gap-3 rounded-xl border border-border bg-bg-surface px-4 py-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-bold text-white">{i + 1}</span>
            <span>
              <span className="block text-[13px] font-semibold text-base">{title}</span>
              <span className="block text-xs text-subtle">{hint}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="grid overflow-hidden rounded-2xl border border-border bg-bg-surface md:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Apps" className="border-b border-border p-2 md:border-b-0 md:border-r">
          <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">Works today</p>
          {ready.map((c) => (
            <AppButton key={c.id} c={c} />
          ))}
          <p className="px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">Needs sign-in</p>
          {soon.map((c) => (
            <AppButton key={c.id} c={c} />
          ))}
        </nav>

        <div className="min-w-0 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border">
                <BrandLogo src={client.logo} color={client.color} size={22} />
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-base">{client.status === 'soon' ? client.name : `Connect ${client.name}`}</h3>
                <p className="text-xs text-subtle">{client.blurb}</p>
              </div>
            </div>
            <button type="button" onClick={() => void copy(url, 'url')} className="inline-flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 font-mono text-[11px] text-muted hover:border-border-strong">
              {url}
              <span className="font-sans font-semibold text-primary">{copied === 'url' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <ol className="mt-5 grid gap-3">
            {client.steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-[13px] leading-relaxed text-muted">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-bg-overlay text-[11px] font-bold text-base">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          {client.snippet ? (
            <div className="mt-5">
              <div className="relative">
                <pre className="whitespace-pre-wrap break-all rounded-xl bg-[#17153b] p-4 pr-16 font-mono text-[12px] leading-relaxed text-white/90">{client.snippet(url)}</pre>
                <button
                  type="button"
                  onClick={() => void copy(client.snippet!(url), client.id)}
                  className="absolute right-2.5 top-2.5 rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                >
                  {copied === client.id ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-2 text-xs text-subtle">
                {client.snippetLabel} · replace YOUR_TOKEN with your token.
              </p>
            </div>
          ) : (
            <p className="mt-5 rounded-xl bg-bg-overlay/60 px-4 py-3 text-[13px] text-muted">Sign-in for connectors is next on the roadmap. Claude Desktop, Claude Code and Cursor work today.</p>
          )}
        </div>
      </div>
    </>
  );
}
