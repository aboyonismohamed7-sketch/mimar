import { DICTS } from '../i18n';
import { currentProject, getState, setState, updateProject, type AiFile, type ChatMsg } from '../store';
import { applyActions, systemPrompt } from './claude';
import { AllFailed, callAI, PROVIDER } from './providers';

/** Sends a message to the assistant for the open project, applies any changes, and stores the reply. */
export async function ask(text: string, files: AiFile[] = []): Promise<void> {
  const s = getState();
  const p = currentProject(s);
  if (!p || s.aiBusy) return;
  const t = DICTS[s.lang];
  const push = (m: ChatMsg) => setState((x) => ({ chats: { ...x.chats, [p.id]: [...(x.chats[p.id] ?? []), m] } }));
  push({ role: 'user', text, files });
  setState({ aiBusy: true, tab: 'ai', aiStatus: null });
  // Keep the plan file so "read the plan again" works without re-attaching.
  const plan = files.find((f) => f.kind === 'pdf') ?? files.find((f) => f.kind === 'image');
  if (plan) setState((x) => ({ planFiles: { ...x.planFiles, [p.id]: plan } }));
  try {
    // Keep the last 12 turns; only the newest message carries attachments (to keep requests small).
    const history = (getState().chats[p.id] ?? []).filter((m) => !m.error).slice(-12);
    const msgs = history.map((m, i) => (i === history.length - 1 ? m : { ...m, files: undefined }));
    while (msgs[0]?.role === 'assistant') msgs.shift();
    const res = await callAI(
      s.provider,
      s.keys,
      { system: systemPrompt(currentProject()!, s.settings, s.lang), messages: msgs, maxTokens: 12000 },
      { onTry: (id) => setState({ aiStatus: PROVIDER[id].name }) },
    );
    const next = applyActions(currentProject()!, res.text);
    if (next) updateProject(() => next);
    push({ role: 'assistant', text: res.text, applied: !!next, via: PROVIDER[res.provider].name });
  } catch (e) {
    const kind = e instanceof AllFailed ? e.kind : 'busy';
    const why = kind === 'nokey' ? t.ai.errNoKey : kind === 'badkey' ? t.ai.errBadKey : t.ai.errBusy;
    console.warn('AI failed', e);
    push({ role: 'assistant', text: why, error: true, retry: { text } });
  } finally {
    setState({ aiBusy: false, aiStatus: null });
  }
}

/** Sends a failed message again (with the plan file if it had one). */
export function retry(text: string) {
  const s = getState();
  const p = currentProject(s);
  if (!p) return;
  const chat = s.chats[p.id] ?? [];
  const lastUser = [...chat].reverse().find((m) => m.role === 'user' && m.text === text);
  const files = lastUser?.files?.length ? lastUser.files : s.planFiles[p.id] && /plan|خريطة|תוכנית|مخطط/i.test(text) ? [s.planFiles[p.id]] : [];
  // Drop the failed attempt so the conversation stays clean.
  setState((x) => ({ chats: { ...x.chats, [p.id]: chat.filter((m, i) => !(m.error && i === chat.length - 1) && !(m === lastUser)) } }));
  return ask(text, files);
}
